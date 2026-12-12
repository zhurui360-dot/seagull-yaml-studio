/* ============================================================
 * generator.js — mihomo (Clash.Meta) 配置生成核心
 * 纯函数，无 DOM 依赖，可被浏览器与 Node 同时加载。
 * ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SG = Object.assign(root.SG || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- YAML emitter ---------------- */

  const PLAIN_NUM = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
  const BOOLISH = /^(?:true|false|null|yes|no|on|off|y|n|~)$/i;

  function needsQuote(s) {
    if (s === '') return true;
    if (/^[\s]|[\s]$/.test(s)) return true;
    if (/^[-?:,[\]{}#&*!|>'"%@`]/.test(s)) return true;
    if (/: |:$/.test(s)) return true;
    if (/\s#/.test(s)) return true;
    if (/[\n\r\t]/.test(s)) return true;
    if (BOOLISH.test(s)) return true;
    if (PLAIN_NUM.test(s)) return true;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return true;
    return false;
  }

  function scalar(v) {
    if (v === null) return 'null';
    if (typeof v === 'number') return String(v);
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    const s = String(v);
    if (!needsQuote(s)) return s;
    return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  function key(k) {
    const s = String(k);
    if (/^[A-Za-z0-9_.\-\/]+$/.test(s) && !BOOLISH.test(s) && !PLAIN_NUM.test(s)) return s;
    return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  const isComment = (v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.__c === 'string';
  const isScalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
  const definedEntries = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null ? true : v === null);

  function emitMap(obj, indent, lines) {
    const pad = ' '.repeat(indent);
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      if (isComment(v)) { lines.push(pad + '# ' + v.__c); continue; }
      const kk = key(k);
      if (isScalar(v)) {
        lines.push(pad + kk + ': ' + scalar(v));
      } else if (Array.isArray(v)) {
        if (v.length === 0) lines.push(pad + kk + ': []');
        else { lines.push(pad + kk + ':'); emitSeq(v, indent + 2, lines); }
      } else {
        const entries = Object.entries(v).filter(([, x]) => x !== undefined);
        if (entries.length === 0) lines.push(pad + kk + ': {}');
        else { lines.push(pad + kk + ':'); emitMap(v, indent + 2, lines); }
      }
    }
  }

  function emitSeq(arr, indent, lines) {
    const pad = ' '.repeat(indent);
    for (const item of arr) {
      if (item === undefined) continue;
      if (isComment(item)) { lines.push(pad + '# ' + item.__c); continue; }
      if (isScalar(item)) { lines.push(pad + '- ' + scalar(item)); continue; }
      if (Array.isArray(item)) {
        lines.push(pad + '-');
        emitSeq(item, indent + 2, lines);
        continue;
      }
      const entries = Object.entries(item).filter(([, x]) => x !== undefined);
      if (entries.length === 0) { lines.push(pad + '- {}'); continue; }
      const [k0, v0] = entries[0];
      const kk0 = key(k0);
      if (isScalar(v0)) {
        lines.push(pad + '- ' + kk0 + ': ' + scalar(v0));
      } else if (Array.isArray(v0)) {
        if (v0.length === 0) lines.push(pad + '- ' + kk0 + ': []');
        else { lines.push(pad + '- ' + kk0 + ':'); emitSeq(v0, indent + 4, lines); }
      } else {
        const sub = Object.entries(v0).filter(([, x]) => x !== undefined);
        if (sub.length === 0) lines.push(pad + '- ' + kk0 + ': {}');
        else { lines.push(pad + '- ' + kk0 + ':'); emitMap(v0, indent + 4, lines); }
      }
      const rest = {};
      for (let i = 1; i < entries.length; i++) rest[entries[i][0]] = entries[i][1];
      if (Object.keys(rest).length) emitMap(rest, indent + 2, lines);
    }
  }

  function dump(obj) {
    const lines = [];
    emitMap(obj, 0, lines);
    return lines.join('\n');
  }

  /* ---------------- helpers ---------------- */

  const C = (text) => ({ __c: text });
  const uniq = (arr) => Array.from(new Set(arr));
  const hasComma = (s) => /[,]/.test(s);

  // 兼容 PCRE 风格内联标志 (?i) —— Go 正则支持，JS 不支持
  function compileRegex(pattern, flags) {
    let p = String(pattern);
    let f = flags || '';
    if (p.includes('(?i)')) { p = p.split('(?i)').join(''); f = 'i'; }
    p = p.split('(?-i)').join('');
    return new RegExp(p, f);
  }

  function safeProviderName(name, idx) {
    let s = String(name || '').trim();
    if (!s) s = 'provider-' + (idx + 1);
    return s.replace(/[^\w\u4e00-\u9fa5.\-]/g, '-');
  }

  function dedupeNames(items) {
    const seen = new Map();
    for (const it of items) {
      let name = it.name;
      if (!seen.has(name)) { seen.set(name, 1); continue; }
      let n = seen.get(name);
      let candidate;
      do { n += 1; candidate = name + ' ' + n; } while (seen.has(candidate));
      seen.set(name, n);
      seen.set(candidate, 1);
      it.name = candidate;
      it.__renamed = true;
    }
    return items;
  }

  /* ---------------- DNS ---------------- */

  const FAKE_IP_FILTER = [
    '*.lan', '*.local', '*.localdomain', '*.home.arpa', '*.direct',
    'localhost.ptlogin2.qq.com',
    '*.msftconnecttest.com', '*.msftncsi.com',
    '+.srv.nintendo.net', '+.stun.playstation.net',
    'xbox.*.microsoft.com', '+.xboxlive.com',
    '+.stun.*.*', '+.stun.*.*.*',
    'time.*.com', 'ntp.*.com', '+.pool.ntp.org',
    '*.battlenet.com.cn', '*.blizzard.com', '+.logon.battlenet.com.cn',
    '*.playstation.net', '+.playstation.com',
    '*.bilibili.com', '+.bilivideo.com',
    'WORKGROUP',
  ];

  const DEFAULT_POLICY_EXTRA = '';

  function buildDns(dns, warn) {
    const preset = dns.preset || 'antileak';
    if (preset === 'off' || dns.enable === false) {
      return { enable: false };
    }

    const domestic = (dns.domestic || []).filter(Boolean);
    const foreign = (dns.foreign || []).filter(Boolean);
    const bootstrap = (dns.bootstrap || []).filter(Boolean);
    if (!domestic.length) warn('DNS: 国内 DNS 列表为空，回落为 DoH 默认值');
    if (!foreign.length) warn('DNS: 国外 DNS 列表为空，回落为 DoH 默认值');
    const dom = domestic.length ? domestic : ['https://doh.pub/dns-query', 'https://dns.alidns.com/dns-query'];
    const frn = foreign.length ? foreign : ['https://dns.google/dns-query', 'https://cloudflare-dns.com/dns-query'];
    const boot = bootstrap.length ? bootstrap : ['223.5.5.5', '119.29.29.29'];

    const out = {
      enable: true,
      ipv6: !!dns.ipv6,
      'prefer-h3': false,
      listen: dns.listen || '0.0.0.0:1053',
      'enhanced-mode': dns.enhancedMode || (preset === 'redir' ? 'redir-host' : 'fake-ip'),
      'use-hosts': dns.useHosts !== false,
      'use-system-hosts': !!dns.useSystemHosts,
    };

    if (out['enhanced-mode'] === 'fake-ip') {
      out['fake-ip-range'] = dns.fakeIpRange || '198.18.0.1/16';
      out['fake-ip-filter-mode'] = 'blacklist';
      const filter = String(dns.fakeIpFilter || '')
        .split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
      out['fake-ip-filter'] = filter.length ? filter : FAKE_IP_FILTER.slice();
    }

    out['respect-rules'] = dns.respectRules !== false;
    out['default-nameserver'] = boot;

    // 解析代理服务器域名必须直连可用，否则 respect-rules 会死锁
    out['proxy-server-nameserver'] = dom;

    out.nameserver = dom;

    const policy = {};
    if (dns.preset !== 'redir') {
      policy['geosite:cn,private'] = dom;
      policy['geosite:geolocation-!cn'] = frn;
    } else {
      policy['geosite:cn,private'] = dom;
    }
    // 用户自定义: 每行 "pattern=ns1,ns2"
    String(dns.policyText || '').split('\n').forEach((line) => {
      const t = line.trim();
      if (!t || t.startsWith('#')) return;
      const i = t.indexOf('=');
      if (i < 0) return;
      const k = t.slice(0, i).trim();
      const v = t.slice(i + 1).split(',').map((x) => x.trim()).filter(Boolean);
      if (k && v.length) policy[k] = v;
    });
    if (Object.keys(policy).length) out['nameserver-policy'] = policy;

    if (preset === 'redir') {
      // 老式 fallback 分流：不依赖 respect-rules
      out.fallback = frn;
      out['fallback-filter'] = {
        geoip: true,
        'geoip-code': 'CN',
        ipcidr: ['240.0.0.0/4', '0.0.0.0/32'],
        domain: ['+.google.com', '+.facebook.com', '+.youtube.com', '+.twitter.com'],
      };
      delete out['respect-rules'];
      delete out['proxy-server-nameserver'];
    }

    return out;
  }

  /* ---------------- rules ---------------- */

  const POLICY_WORDS = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE', 'GLOBAL']);

  function parseRuleText(text) {
    const out = [];
    String(text || '').split('\n').forEach((raw) => {
      let line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) return;
      line = line.replace(/^-\s*/, '');       // 允许 yaml 列表风格
      line = line.replace(/^['"]|['"]$/g, '');
      if (!line) return;
      out.push(line);
    });
    return out;
  }

  /* ---------------- main ---------------- */

  function buildConfig(state, opts) {
    opts = opts || {};
    const issues = [];
    const warn = (msg) => issues.push({ level: 'warn', msg });
    const err = (msg) => issues.push({ level: 'error', msg });

    const b = state.basic || {};
    const tun = state.tun || {};
    const now = opts.now || new Date();

    /* ---- 1. inline proxies ---- */
    const srcNodes = (state.nodes || []).filter((n) => n.enabled !== false && n.config && n.config.name);
    const inlineNodes = srcNodes.map((n) => JSON.parse(JSON.stringify(n.config)));
    dedupeNames(inlineNodes);
    const subIdByName = new Map();
    inlineNodes.forEach((n, i) => subIdByName.set(n.name, srcNodes[i].subId));

    /* ---- 2. providers ---- */
    const providers = {};
    const providerMeta = [];
    (state.subs || []).forEach((sub, i) => {
      if (sub.enabled === false) return;
      if (sub.mode !== 'provider') return;
      if (!sub.url) { err(`订阅「${sub.name}」为 provider 模式但 URL 为空`); return; }
      const pname = safeProviderName(sub.name, i);
      const p = {
        type: 'http',
        url: sub.url,
        interval: Number(sub.interval) || 3600,
        path: `./providers/${pname}.yaml`,
        'health-check': {
          enable: true,
          url: sub.healthUrl || 'https://www.gstatic.com/generate_204',
          interval: Number(sub.healthInterval) || 300,
        },
      };
      if (sub.ua) p.header = { 'User-Agent': [sub.ua] };
      if (sub.overrideUdp) p.override = { udp: true };
      providers[pname] = p;
      providerMeta.push({ pname, sub });
    });

    /* ---- 3. node groups ---- */
    const groupNames = [];
    const groupObjs = [];
    const skippedGroups = new Set();

    (state.groups || []).forEach((g, i) => {
      const name = String(g.name || '').trim();
      if (!name) { err(`节点组 #${i + 1} 名称为空，已跳过`); return; }
      if (hasComma(name)) { err(`节点组「${name}」名称包含逗号，核心会解析失败，请改名`); }
      if (groupNames.includes(name)) { err(`节点组名称重复：「${name}」`); return; }

      const obj = { name, type: g.type || 'url-test' };
      const ref = String(g.sourceRef || 'all');
      const sub = ref.startsWith('sub:') ? (state.subs || []).find((s) => s.id === ref.slice(4)) : null;
      const isProvider = !!(sub && sub.mode === 'provider');

      if (isProvider) {
        const idx = (state.subs || []).indexOf(sub);
        const pname = safeProviderName(sub.name, idx);
        if (!providers[pname]) {
          warn(`节点组「${name}」依赖的订阅「${sub.name}」未启用或地址为空，已跳过该组`);
          skippedGroups.add(name);
          return;
        }
        obj.use = [pname];
        if (g.filter) obj.filter = g.filter;
        if (g.exclude) obj['exclude-filter'] = g.exclude;
      } else {
        let pool = inlineNodes;
        if (sub) pool = inlineNodes.filter((n) => subIdByName.get(n.name) === sub.id);
        let re = null, ex = null;
        try { if (g.filter) re = compileRegex(g.filter, 'i'); } catch (e) { err(`节点组「${name}」过滤正则无效：${e.message}`); }
        try { if (g.exclude) ex = compileRegex(g.exclude, 'i'); } catch (e) { err(`节点组「${name}」排除正则无效：${e.message}`); }
        let matched = pool.filter((n) => (!re || re.test(n.name)) && (!ex || !ex.test(n.name)));
        if (g.sort === 'name') matched = matched.slice().sort((x, y) => x.name.localeCompare(y.name, 'zh-Hans-CN'));
        obj.proxies = matched.map((n) => n.name);
        if (!obj.proxies.length) {
          warn(`节点组「${name}」没有匹配到任何节点，已从配置中移除`);
          skippedGroups.add(name);
          return;
        }
      }

      if (['url-test', 'fallback', 'load-balance'].includes(obj.type)) {
        obj.url = g.testUrl || 'https://www.gstatic.com/generate_204';
        obj.interval = Number(g.interval) || 300;
        if (obj.type !== 'load-balance') obj.tolerance = Number(g.tolerance) || 50;
        obj.lazy = g.lazy !== false;
      }
      if (obj.type === 'load-balance') {
        obj.strategy = g.strategy || 'consistent-hashing';
      }
      if (g.icon) obj.icon = g.icon;

      groupNames.push(name);
      groupObjs.push(obj);
    });

    /* ---- 4. policy groups ---- */
    const policyNames = [];
    const policyObjs = [];
    const allGroupNames = () => uniq([...groupNames, ...policyNames]);

    (state.policies || []).forEach((p) => {
      const name = String(p.name || '').trim();
      if (!name) { err('存在名称为空的策略组，已跳过'); return; }
      if (hasComma(name)) err(`策略组「${name}」名称包含逗号，核心会解析失败`);
      if (groupNames.includes(name) || policyNames.includes(name)) { err(`组名重复：「${name}」`); return; }

      const members = [];
      for (const m of (p.members || [])) {
        if (m === '@node-groups') {
          groupNames.forEach((g) => { if (!skippedGroups.has(g)) members.push(g); });
        } else if (m === '@policies') {
          policyNames.forEach((g) => members.push(g));
        } else if (m === '@all-groups') {
          allGroupNames().forEach((g) => members.push(g));
        } else if (m) {
          members.push(m);
        }
      }
      const clean = [];
      for (const m of uniq(members)) {
        if (m === name) { err(`策略组「${name}」不能引用自己`); continue; }
        if (skippedGroups.has(m)) continue;
        if (!POLICY_WORDS.has(m) && !groupNames.includes(m) && !policyNames.includes(m)) {
          // 可能是稍后定义的策略组，二次校验在下面处理
          clean.push(m);
          continue;
        }
        clean.push(m);
      }

      const obj = { name, type: p.type || 'select' };
      if (['url-test', 'fallback', 'load-balance'].includes(obj.type)) {
        if (clean.length) obj.proxies = clean;
        obj.url = p.testUrl || 'https://www.gstatic.com/generate_204';
        obj.interval = Number(p.interval) || 300;
        if (obj.type !== 'load-balance') obj.tolerance = Number(p.tolerance) || 50;
        obj.lazy = p.lazy !== false;
        if (obj.type === 'load-balance') obj.strategy = p.strategy || 'consistent-hashing';
      } else {
        if (clean.length) obj.proxies = clean;
      }
      if (p.disableUdp) obj['disable-udp'] = true;
      if (p.hidden) obj.hidden = true;
      if (p.icon) obj.icon = p.icon;

      policyNames.push(name);
      policyObjs.push(obj);
    });

    // 二次校验：策略组成员必须是已存在的组；节点组的成员是节点名，不参与此检查
    const existing = new Set([...groupNames, ...policyNames, ...POLICY_WORDS]);
    const fixMembers = (obj) => {
      if (!obj.proxies) return;
      const keep = obj.proxies.filter((m) => {
        if (existing.has(m)) return true;
        warn(`「${obj.name}」引用了不存在的组「${m}」，已移除`);
        return false;
      });
      obj.proxies = uniq(keep);
    };
    policyObjs.forEach(fixMembers);

    /* ---- 5. topological sort of groups ---- */
    const byName = new Map();
    [...groupObjs, ...policyObjs].forEach((g) => byName.set(g.name, g));
    const sorted = [];
    const mark = new Map(); // 0 unvisited, 1 visiting, 2 done
    const badEdges = [];
    let cycle = false;
    function visit(name, stack) {
      const st = mark.get(name) || 0;
      if (st === 2) return;
      if (st === 1) {
        cycle = true;
        err(`策略组存在循环引用：${stack.concat(name).join(' → ')}`);
        if (stack.length) badEdges.push([stack[stack.length - 1], name]);
        return;
      }
      const g = byName.get(name);
      if (!g) return;
      mark.set(name, 1);
      (g.proxies || []).forEach((m) => { if (byName.has(m)) visit(m, stack.concat(name)); });
      mark.set(name, 2);
      sorted.push(g);
    }
    [...groupObjs, ...policyObjs].forEach((g) => visit(g.name, []));
    if (cycle) {
      // 破环：只移除真正的回边，其余引用保留
      for (const [from, to] of badEdges) {
        const g = byName.get(from);
        if (!g || !g.proxies) continue;
        const before = g.proxies.length;
        g.proxies = g.proxies.filter((m) => m !== to);
        if (g.proxies.length !== before) warn(`已切断循环引用：${from} → ${to}`);
      }
    }

    // 断环之后再补空组兜底，否则刚被清空的组会漏掉
    const ensureNonEmpty = (obj) => {
      if (obj.use && obj.use.length) return;
      if (!obj.proxies || !obj.proxies.length) {
        warn(`策略组「${obj.name}」没有可用成员，已加入 DIRECT 兜底`);
        obj.proxies = ['DIRECT'];
      }
    };
    groupObjs.forEach(ensureNonEmpty);
    policyObjs.forEach(ensureNonEmpty);

    /* ---- 6. rules ---- */
    const ruleLines = parseRuleText(
      state.rules && state.rules.text && state.rules.text.trim()
        ? state.rules.text
        : (opts.presetRules || [])
    );
    const rules = [];
    ruleLines.forEach((line) => {
      const parts = line.split(',').map((s) => s.trim());
      if (parts.length < 2) { err(`规则格式错误：${line}`); return; }
      const type = parts[0].toUpperCase();
      if (type === 'MATCH' || type === 'FINAL') {
        const target = parts[1];
        if (!existing.has(target)) { err(`规则「${line}」指向不存在的策略组「${target}」`); return; }
        rules.push(`MATCH,${target}`);
        return;
      }
      const target = parts[parts.length - 1] === 'no-resolve' || parts[parts.length - 1] === 'src'
        ? parts[parts.length - 2]
        : parts[parts.length - 1];
      if (!existing.has(target)) { err(`规则「${line}」指向不存在的策略组「${target}」`); return; }
      rules.push(parts.join(','));
    });
    if (!rules.some((r) => r.startsWith('MATCH,'))) {
      const fallback = policyNames.includes('🐟 漏网之鱼') ? '🐟 漏网之鱼'
        : policyNames[0] || (groupNames[0] || 'DIRECT');
      rules.push('MATCH,' + fallback);
      warn(`规则缺少兜底 MATCH，已自动补：MATCH,${fallback}`);
    } else {
      // MATCH 必须在最后，否则后面的规则永远不会命中
      const idx = rules.findIndex((r) => r.startsWith('MATCH,'));
      if (idx !== rules.length - 1) {
        const [m] = rules.splice(idx, 1);
        rules.push(m);
        warn('MATCH 规则不在最后，已移到末尾');
      }
    }

    /* ---- 7. compose ---- */
    const doc = {};
    doc['mixed-port'] = Number(b.mixedPort) || 7890;
    if (b.port) doc.port = Number(b.port);
    if (b.socksPort) doc['socks-port'] = Number(b.socksPort);
    doc['allow-lan'] = !!b.allowLan;
    if (b.allowLan) doc['bind-address'] = b.bindAddress || '*';
    doc.mode = b.mode || 'rule';
    doc['log-level'] = b.logLevel || 'info';
    doc.ipv6 = !!b.ipv6;
    doc['unified-delay'] = b.unifiedDelay !== false;
    doc['tcp-concurrent'] = b.tcpConcurrent !== false;
    doc['find-process-mode'] = b.findProcess || 'off';
    if (b.fingerprint && b.fingerprint !== 'none') doc['global-client-fingerprint'] = b.fingerprint;
    doc['keep-alive-interval'] = Number(b.keepAlive) || 30;
    if (b.externalController) doc['external-controller'] = b.externalController;
    if (b.secret) doc.secret = b.secret;
    if (b.geodataAutoUpdate) {
      doc['geodata-mode'] = false;
      doc['geo-auto-update'] = true;
      doc['geo-update-interval'] = 24;
    }

    doc.profile = {
      'store-selected': b.storeSelected !== false,
      'store-fake-ip': b.storeFakeIp !== false,
    };

    if (b.sniffer !== false) {
      doc.sniffer = {
        enable: true,
        'force-dns-mapping': true,
        'parse-pure-ip': true,
        'override-destination': false,
        sniff: {
          HTTP: { ports: [80, '8080-8880'] },
          TLS: { ports: [443, 8443] },
          QUIC: { ports: [443, 8443] },
        },
      };
    }

    if (tun.enable !== false) {
      doc.tun = {
        enable: true,
        stack: tun.stack || 'mixed',
        'auto-route': tun.autoRoute !== false,
        'auto-redirect': !!tun.autoRedirect,
        'auto-detect-interface': tun.autoDetectInterface !== false,
        'strict-route': tun.strictRoute !== false,
        'dns-hijack': tun.dnsHijack === false ? undefined : ['any:53', 'tcp://any:53'],
        mtu: Number(tun.mtu) || 9000,
      };
      if (!doc.tun['dns-hijack']) delete doc.tun['dns-hijack'];
    }

    const dns = buildDns(state.dns || {}, warn);
    doc.dns = dns;
    if (dns.enable && doc.tun && !doc.tun['dns-hijack']) {
      warn('TUN 已开启但 dns-hijack 关闭，DNS 可能绕过内核造成泄漏');
    }
    if (dns.enable && (state.dns || {}).ipv6 === false && b.ipv6 === true) {
      warn('全局 ipv6 已开但 DNS ipv6 关闭，AAAA 记录可能异常');
    }

    if (inlineNodes.length) doc.proxies = inlineNodes;
    if (Object.keys(providers).length) doc['proxy-providers'] = providers;
    doc['proxy-groups'] = sorted.length ? sorted : [{ name: '🚀 节点选择', type: 'select', proxies: ['DIRECT'] }];
    doc.rules = rules;

    /* ---- 8. header ---- */
    const stats = {
      nodes: inlineNodes.length,
      providers: Object.keys(providers).length,
      groups: sorted.length,
      rules: rules.length,
    };

    const header = [];
    const stamp = now instanceof Date ? now : new Date(now);
    const pad2 = (n) => String(n).padStart(2, '0');
    const ts = `${stamp.getFullYear()}-${pad2(stamp.getMonth() + 1)}-${pad2(stamp.getDate())} ` +
      `${pad2(stamp.getHours())}:${pad2(stamp.getMinutes())}:${pad2(stamp.getSeconds())}`;
    if (b.includeComments !== false) {
      header.push('# ============================================================');
      header.push('# mihomo / Clash.Meta 配置');
      header.push('# 由 Seagull YAML Studio 生成 · ' + ts);
      header.push('# ------------------------------------------------------------');
      header.push(`# 内联节点 ${stats.nodes} · 订阅 ${stats.providers} · 策略组 ${stats.groups} · 规则 ${stats.rules}`);
      header.push('# 用法: mihomo -d . -f config.yaml');
      header.push('# ============================================================');
      header.push('');
    }

    const yaml = header.join('\n') + dump(doc) + '\n';

    if (!inlineNodes.length && !Object.keys(providers).length) {
      warn('没有任何节点或订阅，配置里所有策略组只能走 DIRECT');
    }

    return { yaml, issues, stats, doc };
  }

  return {
    buildConfig,
    dump,
    scalar,
    FAKE_IP_FILTER,
    DEFAULT_POLICY_EXTRA,
    parseRuleText,
    _internal: { needsQuote, emitMap, emitSeq },
  };
});
