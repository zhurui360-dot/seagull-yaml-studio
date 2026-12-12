/* ============================================================
 * subscribe.js — 订阅内容解析
 * 支持: Clash/mihomo YAML、JSON、base64 编码订阅、分享链接列表
 * ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SG = Object.assign(root.SG || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function b64decode(str) {
    let s = String(str).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    if (typeof atob === 'function') {
      const bin = atob(s);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder('utf-8').decode(bytes);
    }
    return Buffer.from(s, 'base64').toString('utf-8');
  }

  function safeDecodeURI(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  function parseQuery(qs) {
    const out = {};
    String(qs || '').replace(/^\?/, '').split('&').forEach((pair) => {
      if (!pair) return;
      const i = pair.indexOf('=');
      const k = i < 0 ? pair : pair.slice(0, i);
      const v = i < 0 ? '' : pair.slice(i + 1);
      out[decodeURIComponent(k)] = safeDecodeURI(v);
    });
    return out;
  }

  function truthy(v) {
    return v === '1' || v === 'true' || v === 'True' || v === true;
  }

  function splitHostPort(s) {
    // s = host:port
    const i = s.lastIndexOf(':');
    if (i < 0) return { host: s, port: 0 };
    return { host: s.slice(0, i).replace(/^\[|\]$/g, ''), port: Number(s.slice(i + 1)) || 0 };
  }

  /* ---------- share links ---------- */

  function parseSS(url) {
    let body = url.slice(5);
    let tag = '';
    const hash = body.indexOf('#');
    if (hash >= 0) { tag = safeDecodeURI(body.slice(hash + 1)); body = body.slice(0, hash); }
    let query = '';
    const qi = body.indexOf('?');
    if (qi >= 0) { query = body.slice(qi + 1); body = body.slice(0, qi); }
    body = body.replace(/\/$/, '');

    let method, password, host, port;
    if (body.includes('@')) {
      const at = body.lastIndexOf('@');
      const userinfo = body.slice(0, at);
      const hp = body.slice(at + 1);
      let decoded = userinfo;
      if (!userinfo.includes(':')) decoded = b64decode(userinfo);
      const c = decoded.indexOf(':');
      method = decoded.slice(0, c);
      password = decoded.slice(c + 1);
      const r = splitHostPort(hp);
      host = r.host; port = r.port;
    } else {
      const decoded = b64decode(body);
      const at = decoded.lastIndexOf('@');
      const c = decoded.indexOf(':');
      method = decoded.slice(0, c);
      password = decoded.slice(c + 1, at);
      const r = splitHostPort(decoded.slice(at + 1));
      host = r.host; port = r.port;
    }
    if (!host || !port) return null;
    const p = { name: tag || `${host}:${port}`, type: 'ss', server: host, port, cipher: method, password, udp: true };
    const q = parseQuery(query);
    if (q.plugin) {
      const [pluginName, ...rest] = q.plugin.split(';');
      const opts = {};
      rest.forEach((kv) => { const [k, v] = kv.split('='); if (k) opts[k] = v === undefined ? true : v; });
      p.plugin = pluginName;
      if (Object.keys(opts).length) p['plugin-opts'] = opts;
    }
    return p;
  }

  function parseVmess(url) {
    let raw = url.slice(8);
    let tag = '';
    const hash = raw.indexOf('#');
    if (hash >= 0) { tag = safeDecodeURI(raw.slice(hash + 1)); raw = raw.slice(0, hash); }
    let j;
    try { j = JSON.parse(b64decode(raw)); } catch (e) { return null; }
    if (!j || !j.add) return null;
    const p = {
      name: j.ps || tag || `${j.add}:${j.port}`,
      type: 'vmess',
      server: j.add,
      port: Number(j.port) || 443,
      uuid: j.id,
      alterId: Number(j.aid) || 0,
      cipher: j.scy || 'auto',
      udp: true,
    };
    const net = (j.net || 'tcp').toLowerCase();
    if (net === 'ws') {
      p.network = 'ws';
      p['ws-opts'] = { path: j.path || '/', headers: j.host ? { Host: j.host } : undefined };
      if (!p['ws-opts'].headers) delete p['ws-opts'].headers;
    } else if (net === 'grpc') {
      p.network = 'grpc';
      p['grpc-opts'] = { 'grpc-service-name': j.path || '' };
    } else if (net === 'h2') {
      p.network = 'h2';
      p['h2-opts'] = { path: j.path || '/', host: j.host ? [j.host] : undefined };
    } else if (net === 'http') {
      p.network = 'http';
    }
    if (j.tls === 'tls' || j.tls === true) {
      p.tls = true;
      if (j.sni || j.host) p.servername = j.sni || j.host;
      if (j.alpn) p.alpn = String(j.alpn).split(',').map((s) => s.trim()).filter(Boolean);
      if (truthy(j.allowInsecure) || truthy(j['skip-cert-verify'])) p['skip-cert-verify'] = true;
    }
    return p;
  }

  function parseTrojan(url) {
    const u = url.slice(9);
    const hash = u.indexOf('#');
    const tag = hash >= 0 ? safeDecodeURI(u.slice(hash + 1)) : '';
    const body = hash >= 0 ? u.slice(0, hash) : u;
    const qi = body.indexOf('?');
    const q = parseQuery(qi >= 0 ? body.slice(qi + 1) : '');
    const hp = qi >= 0 ? body.slice(0, qi) : body;
    const at = hp.lastIndexOf('@');
    if (at < 0) return null;
    const password = safeDecodeURI(hp.slice(0, at));
    const r = splitHostPort(hp.slice(at + 1));
    if (!r.host) return null;
    const p = {
      name: tag || `${r.host}:${r.port}`,
      type: 'trojan',
      server: r.host,
      port: r.port,
      password,
      udp: true,
    };
    if (q.sni) p.sni = q.sni;
    if (q.alpn) p.alpn = q.alpn.split(',').map((s) => s.trim()).filter(Boolean);
    if (truthy(q.allowInsecure) || truthy(q.insecure) || truthy(q.skipCertVerify)) p['skip-cert-verify'] = true;
    if (q.type === 'ws') {
      p.network = 'ws';
      p['ws-opts'] = { path: q.path || '/', headers: q.host ? { Host: q.host } : undefined };
      if (!p['ws-opts'].headers) delete p['ws-opts'].headers;
    }
    return p;
  }

  function parseVless(url) {
    const u = url.slice(8);
    const hash = u.indexOf('#');
    const tag = hash >= 0 ? safeDecodeURI(u.slice(hash + 1)) : '';
    const body = hash >= 0 ? u.slice(0, hash) : u;
    const qi = body.indexOf('?');
    const q = parseQuery(qi >= 0 ? body.slice(qi + 1) : '');
    const hp = qi >= 0 ? body.slice(0, qi) : body;
    const at = hp.lastIndexOf('@');
    if (at < 0) return null;
    const uuid = safeDecodeURI(hp.slice(0, at));
    const r = splitHostPort(hp.slice(at + 1));
    if (!r.host) return null;
    const p = {
      name: tag || `${r.host}:${r.port}`,
      type: 'vless',
      server: r.host,
      port: r.port,
      uuid,
      udp: true,
    };
    if (q.flow) p.flow = q.flow;
    if (q.security === 'tls' || q.security === 'reality') {
      p.tls = true;
      if (q.sni) p.servername = q.sni;
      if (q.fp) p['client-fingerprint'] = q.fp;
      if (q.alpn) p.alpn = q.alpn.split(',').map((s) => s.trim()).filter(Boolean);
      if (truthy(q.allowInsecure) || truthy(q.insecure)) p['skip-cert-verify'] = true;
      if (q.security === 'reality') {
        p['reality-opts'] = {};
        if (q.pbk) p['reality-opts']['public-key'] = q.pbk;
        if (q.sid) p['reality-opts']['short-id'] = q.sid;
      }
    }
    const net = (q.type || 'tcp').toLowerCase();
    if (net === 'ws') {
      p.network = 'ws';
      p['ws-opts'] = { path: q.path || '/', headers: q.host ? { Host: q.host } : undefined };
      if (!p['ws-opts'].headers) delete p['ws-opts'].headers;
    } else if (net === 'grpc') {
      p.network = 'grpc';
      p['grpc-opts'] = { 'grpc-service-name': q.serviceName || q.servicename || '' };
    } else if (net === 'h2') {
      p.network = 'h2';
      p['h2-opts'] = { path: q.path || '/' };
    }
    return p;
  }

  function parseHysteria2(url) {
    const u = url.replace(/^(hysteria2|hy2):\/\//, '');
    const hash = u.indexOf('#');
    const tag = hash >= 0 ? safeDecodeURI(u.slice(hash + 1)) : '';
    const body = hash >= 0 ? u.slice(0, hash) : u;
    const qi = body.indexOf('?');
    const q = parseQuery(qi >= 0 ? body.slice(qi + 1) : '');
    const hp = qi >= 0 ? body.slice(0, qi) : body;
    const at = hp.lastIndexOf('@');
    if (at < 0) return null;
    const password = safeDecodeURI(hp.slice(0, at));
    const r = splitHostPort(hp.slice(at + 1).replace(/\/$/, ''));
    if (!r.host) return null;
    const p = {
      name: tag || `${r.host}:${r.port}`,
      type: 'hysteria2',
      server: r.host,
      port: r.port || 443,
      password,
    };
    if (q.sni) p.sni = q.sni;
    if (truthy(q.insecure) || truthy(q.allowInsecure)) p['skip-cert-verify'] = true;
    if (q.obfs) { p.obfs = q.obfs; if (q['obfs-password']) p['obfs-password'] = q['obfs-password']; }
    if (q.up) p.up = q.up;
    if (q.down) p.down = q.down;
    return p;
  }

  function parseTuic(url) {
    const u = url.slice(7);
    const hash = u.indexOf('#');
    const tag = hash >= 0 ? safeDecodeURI(u.slice(hash + 1)) : '';
    const body = hash >= 0 ? u.slice(0, hash) : u;
    const qi = body.indexOf('?');
    const q = parseQuery(qi >= 0 ? body.slice(qi + 1) : '');
    const hp = qi >= 0 ? body.slice(0, qi) : body;
    const at = hp.lastIndexOf('@');
    if (at < 0) return null;
    const userinfo = hp.slice(0, at);
    const c = userinfo.indexOf(':');
    const uuid = c < 0 ? userinfo : userinfo.slice(0, c);
    const password = c < 0 ? '' : userinfo.slice(c + 1);
    const r = splitHostPort(hp.slice(at + 1).replace(/\/$/, ''));
    if (!r.host) return null;
    const p = {
      name: tag || `${r.host}:${r.port}`,
      type: 'tuic',
      server: r.host,
      port: r.port || 443,
      uuid,
      password,
      udp: true,
    };
    if (q.sni) p.sni = q.sni;
    if (q.alpn) p.alpn = q.alpn.split(',').map((s) => s.trim()).filter(Boolean);
    if (q.congestion_control) p['congestion-controller'] = q.congestion_control;
    if (q.udp_relay_mode) p['udp-relay-mode'] = q.udp_relay_mode;
    if (truthy(q.insecure) || truthy(q.allowInsecure)) p['skip-cert-verify'] = true;
    return p;
  }

  const LINK_PARSERS = [
    ['ss://', parseSS],
    ['vmess://', parseVmess],
    ['trojan://', parseTrojan],
    ['vless://', parseVless],
    ['hysteria2://', parseHysteria2],
    ['hy2://', parseHysteria2],
    ['tuic://', parseTuic],
  ];

  function parseLink(line) {
    const s = String(line).trim();
    for (const [prefix, fn] of LINK_PARSERS) {
      if (s.toLowerCase().startsWith(prefix)) {
        try { return fn(s); } catch (e) { return null; }
      }
    }
    return null;
  }

  /* ---------- yaml / json ---------- */

  function extractFromClash(obj) {
    const proxies = Array.isArray(obj.proxies) ? obj.proxies : [];
    return proxies.filter((p) => p && p.name && p.type).map((p) => JSON.parse(JSON.stringify(p)));
  }

  function looksLikeClash(text) {
    return /^\s*proxies\s*:/m.test(text) || /^\s*proxy-groups\s*:/m.test(text) || /"proxies"\s*:/.test(text);
  }

  function getYamlLib() {
    const g = typeof globalThis !== 'undefined' ? globalThis
      : (typeof window !== 'undefined' ? window : null);
    if (g && g.jsyaml) return g.jsyaml;
    if (typeof require === 'function') {
      try { return require('js-yaml'); } catch (e) { /* not installed */ }
    }
    return null;
  }

  function tryParseStructured(text) {
    const t = text.trim();
    if (!t) return null;
    // JSON
    if (t.startsWith('{') || t.startsWith('[')) {
      try {
        const obj = JSON.parse(t);
        if (Array.isArray(obj)) return { nodes: obj.filter((p) => p && p.name && p.type), kind: 'json-array' };
        if (obj.proxies) return { nodes: extractFromClash(obj), kind: 'json' };
      } catch (e) { /* ignore */ }
    }
    // YAML
    const yamlLib = getYamlLib();
    if (looksLikeClash(t) && yamlLib) {
      try {
        const obj = yamlLib.load(t);
        if (obj && typeof obj === 'object') {
          const nodes = extractFromClash(obj);
          if (nodes.length) return { nodes, kind: 'clash-yaml' };
        }
      } catch (e) { /* ignore */ }
    }
    return null;
  }

  function parseLinkList(text) {
    const nodes = [];
    String(text).split(/\r?\n/).forEach((line) => {
      const p = parseLink(line);
      if (p) nodes.push(p);
    });
    return nodes;
  }

  /**
   * 主入口
   * @returns {{ok:boolean, nodes:Array, kind:string, message:string}}
   */
  function parseSubscription(text) {
    if (!text || !String(text).trim()) {
      return { ok: false, nodes: [], kind: 'empty', message: '内容为空' };
    }
    let raw = String(text).trim();

    // 1. 直接结构化
    let r = tryParseStructured(raw);
    if (r && r.nodes.length) return { ok: true, nodes: r.nodes, kind: r.kind, message: `解析到 ${r.nodes.length} 个节点` };

    // 2. base64 解码后再试
    if (!/[:/]\/\//.test(raw) || /^[A-Za-z0-9+/=_\-\s]+$/.test(raw)) {
      try {
        const decoded = b64decode(raw);
        if (decoded && decoded !== raw) {
          const r2 = tryParseStructured(decoded);
          if (r2 && r2.nodes.length) {
            return { ok: true, nodes: r2.nodes, kind: r2.kind + '+b64', message: `base64 解码后解析到 ${r2.nodes.length} 个节点` };
          }
          const links = parseLinkList(decoded);
          if (links.length) return { ok: true, nodes: links, kind: 'links+b64', message: `base64 解码后解析到 ${links.length} 个节点` };
        }
      } catch (e) { /* ignore */ }
    }

    // 3. 明文链接列表
    const links = parseLinkList(raw);
    if (links.length) return { ok: true, nodes: links, kind: 'links', message: `解析到 ${links.length} 个节点` };

    return {
      ok: false,
      nodes: [],
      kind: 'unknown',
      message: '无法识别的订阅格式（需要 Clash YAML / base64 / 分享链接）',
    };
  }

  return { parseSubscription, parseLink, b64decode };
});
