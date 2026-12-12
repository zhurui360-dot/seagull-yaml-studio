/* ============================================================
 * store.js — 默认状态 / 预设 / 持久化 / 分享编码
 * ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SG = Object.assign(root.SG || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const uid = () => Math.random().toString(36).slice(2, 9);

  const RULE_PRESETS = {
    balanced: {
      label: '均衡（推荐）',
      text: [
        'GEOSITE,private,🎯 全球直连',
        'GEOIP,private,🎯 全球直连,no-resolve',
        'GEOSITE,category-ads-all,🛑 广告拦截',
        'GEOSITE,telegram,📲 电报消息',
        'GEOSITE,youtube,📺 国际媒体',
        'GEOSITE,netflix,📺 国际媒体',
        'GEOSITE,disney,📺 国际媒体',
        'GEOSITE,bilibili,🎯 全球直连',
        'GEOSITE,cn,🎯 全球直连',
        'GEOIP,CN,🎯 全球直连,no-resolve',
        'MATCH,🐟 漏网之鱼',
      ].join('\n'),
    },
    minimal: {
      label: '极简（CN 直连）',
      text: [
        'GEOSITE,private,🎯 全球直连',
        'GEOIP,private,🎯 全球直连,no-resolve',
        'GEOSITE,cn,🎯 全球直连',
        'GEOIP,CN,🎯 全球直连,no-resolve',
        'MATCH,🚀 节点选择',
      ].join('\n'),
    },
    global: {
      label: '全局代理',
      text: ['GEOSITE,private,🎯 全球直连', 'GEOIP,private,🎯 全球直连,no-resolve', 'MATCH,🚀 节点选择'].join('\n'),
    },
    media: {
      label: '流媒体强化',
      text: [
        'GEOSITE,private,🎯 全球直连',
        'GEOIP,private,🎯 全球直连,no-resolve',
        'GEOSITE,category-ads-all,🛑 广告拦截',
        'GEOSITE,telegram,📲 电报消息',
        'GEOSITE,youtube,📺 国际媒体',
        'GEOSITE,netflix,📺 国际媒体',
        'GEOSITE,disney,📺 国际媒体',
        'GEOSITE,hbo,📺 国际媒体',
        'GEOSITE,primevideo,📺 国际媒体',
        'GEOSITE,spotify,🎵 音乐流媒体',
        'GEOSITE,apple-music,🎵 音乐流媒体',
        'GEOSITE,apple,🍎 苹果服务',
        'GEOSITE,microsoft,Ⓜ️ 微软服务',
        'GEOSITE,steam,🎮 游戏平台',
        'GEOSITE,epicgames,🎮 游戏平台',
        'GEOSITE,bilibili,🎯 全球直连',
        'GEOSITE,cn,🎯 全球直连',
        'GEOIP,CN,🎯 全球直连,no-resolve',
        'MATCH,🐟 漏网之鱼',
      ].join('\n'),
    },
  };

  const DEFAULT_POLICIES = [
    { name: '🚀 节点选择', type: 'select', members: ['♻️ 自动选择', '🔯 故障转移', '@node-groups', 'DIRECT'] },
    { name: '♻️ 自动选择', type: 'url-test', members: ['@node-groups'], testUrl: 'https://www.gstatic.com/generate_204', interval: 300, tolerance: 50 },
    { name: '🔯 故障转移', type: 'fallback', members: ['@node-groups'], testUrl: 'https://www.gstatic.com/generate_204', interval: 300 },
    { name: '📺 国际媒体', type: 'select', members: ['🚀 节点选择', 'DIRECT'] },
    { name: '📲 电报消息', type: 'select', members: ['🚀 节点选择', 'DIRECT'] },
    { name: '🎵 音乐流媒体', type: 'select', members: ['🚀 节点选择', 'DIRECT'] },
    { name: '🍎 苹果服务', type: 'select', members: ['DIRECT', '🚀 节点选择'] },
    { name: 'Ⓜ️ 微软服务', type: 'select', members: ['DIRECT', '🚀 节点选择'] },
    { name: '🎮 游戏平台', type: 'select', members: ['DIRECT', '🚀 节点选择'] },
    { name: '🎯 全球直连', type: 'select', members: ['DIRECT', '🚀 节点选择'] },
    { name: '🛑 广告拦截', type: 'select', members: ['REJECT', 'DIRECT'] },
    { name: '🐟 漏网之鱼', type: 'select', members: ['🚀 节点选择', 'DIRECT'] },
  ];

  const GROUP_PRESETS = [
    { name: '🇭🇰 香港', filter: '(?i)香港|HK|Hong ?Kong|🇭🇰' },
    { name: '🇯🇵 日本', filter: '(?i)日本|JP|Japan|东京|大阪|🇯🇵' },
    { name: '🇸🇬 新加坡', filter: '(?i)新加坡|狮城|SG|Singapore|🇸🇬' },
    { name: '🇺🇸 美国', filter: '(?i)美国|US|United ?States|洛杉矶|圣何塞|西雅图|🇺🇸' },
    { name: '🇹🇼 台湾', filter: '(?i)台湾|台灣|TW|Taiwan|🇹🇼' },
    { name: '🇰🇷 韩国', filter: '(?i)韩国|韓國|KR|Korea|首尔|🇰🇷' },
  ];

  // 一键生成时用得上的地区关键词。和上面的 presets 分开维护：
  // 这里的 name 会直接落成节点组名，filter 用超集，宁可多匹配也别漏。
  const REGION_RULES = [
    { name: '🇭🇰 香港', re: /香港|HK|Hong\s?Kong|🇭🇰/i },
    { name: '🇯🇵 日本', re: /日本|JP|Japan|东京|大阪|🇯🇵/i },
    { name: '🇸🇬 新加坡', re: /新加坡|狮城|SG|Singapore|🇸🇬/i },
    { name: '🇺🇸 美国', re: /美国|US|United\s?States|洛杉矶|圣何塞|西雅图|🇺🇸/i },
    { name: '🇹🇼 台湾', re: /台湾|台灣|TW|Taiwan|🇹🇼/i },
    { name: '🇰🇷 韩国', re: /韩国|韓國|KR|Korea|首尔|🇰🇷/i },
  ];

  // 每条记录必须有稳定 id：UI 用 data-id 定位记录，缺 id 会渲染成
  // data-id="undefined"，编辑事件 find() 全部落空 —— 表现就是「改不动」。
  function ensureIds(list) {
    if (!Array.isArray(list)) return list;
    const seen = new Set();
    list.forEach((x) => {
      if (!x || typeof x !== 'object') return;
      if (!x.id || seen.has(x.id)) x.id = uid();
      seen.add(x.id);
    });
    return list;
  }

  function defaultState() {
    return {
      v: 1,
      basic: {
        mixedPort: 7890,
        port: 0,
        socksPort: 0,
        allowLan: false,
        bindAddress: '*',
        mode: 'rule',
        logLevel: 'info',
        ipv6: false,
        unifiedDelay: true,
        tcpConcurrent: true,
        findProcess: 'off',
        fingerprint: 'chrome',
        keepAlive: 30,
        externalController: '127.0.0.1:9090',
        secret: '',
        storeSelected: true,
        storeFakeIp: true,
        sniffer: true,
        geodataAutoUpdate: true,
        includeComments: true,
      },
      tun: {
        enable: true,
        stack: 'mixed',
        autoRoute: true,
        autoRedirect: false,
        autoDetectInterface: true,
        strictRoute: true,
        dnsHijack: true,
        mtu: 9000,
      },
      dns: {
        preset: 'antileak',
        enable: true,
        ipv6: false,
        enhancedMode: 'fake-ip',
        listen: '0.0.0.0:1053',
        fakeIpRange: '198.18.0.1/16',
        fakeIpFilter: [
          '*.lan', '*.local', '*.localdomain', '*.home.arpa',
          'localhost.ptlogin2.qq.com',
          '*.msftconnecttest.com', '*.msftncsi.com',
          '+.srv.nintendo.net', '+.stun.playstation.net',
          'xbox.*.microsoft.com', '+.xboxlive.com',
          '+.stun.*.*', '+.stun.*.*.*',
          'time.*.com', 'ntp.*.com', '+.pool.ntp.org',
          '*.battlenet.com.cn', '*.blizzard.com',
          '*.playstation.net', '+.playstation.com',
          '*.bilibili.com', '+.bilivideo.com',
        ].join('\n'),
        domestic: ['https://doh.pub/dns-query', 'https://dns.alidns.com/dns-query'],
        foreign: ['https://dns.google/dns-query', 'https://cloudflare-dns.com/dns-query'],
        bootstrap: ['223.5.5.5', '119.29.29.29'],
        respectRules: true,
        useHosts: true,
        useSystemHosts: false,
        policyText: '',
      },
      rules: { preset: 'balanced', text: RULE_PRESETS.balanced.text },
      subs: [],
      nodes: [],
      groups: [],
      policies: ensureIds(JSON.parse(JSON.stringify(DEFAULT_POLICIES))),
      proxy: '',
      output: { filename: 'config.yaml' },
    };
  }

  function migrate(s) {
    const base = defaultState();
    const out = Object.assign(base, s || {});
    out.basic = Object.assign(base.basic, (s && s.basic) || {});
    out.tun = Object.assign(base.tun, (s && s.tun) || {});
    out.dns = Object.assign(base.dns, (s && s.dns) || {});
    out.rules = Object.assign(base.rules, (s && s.rules) || {});
    out.output = Object.assign(base.output, (s && s.output) || {});
    if (!Array.isArray(out.subs)) out.subs = [];
    if (!Array.isArray(out.nodes)) out.nodes = [];
    if (!Array.isArray(out.groups)) out.groups = [];
    if (!Array.isArray(out.policies) || !out.policies.length) out.policies = JSON.parse(JSON.stringify(DEFAULT_POLICIES));
    // 旧数据 / 手工导入的工程可能缺 id，统一补齐
    ensureIds(out.subs);
    ensureIds(out.nodes);
    ensureIds(out.groups);
    ensureIds(out.policies);
    return out;
  }

  const KEY = 'seagull-yaml-studio-v1';

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      return migrate(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    return defaultState();
  }

  /* ---------- 一键生成 ---------- */

  /**
   * 从节点名列表里嗅出地区，返回命中的 REGION_RULES。
   * 只在真正有节点时使用；拿不到节点名就返回空数组，不瞎猜。
   */
  function detectRegions(names) {
    const list = Array.isArray(names) ? names : [];
    return REGION_RULES.filter((r) => list.some((n) => r.re.test(String(n || ''))));
  }

  /**
   * 一键生成：把「一个订阅 URL」变成一份可直接跑的完整状态。
   *
   * mode = 'provider'：核心自己拉，最稳，不依赖浏览器能跨域。
   * mode = 'inline'  ：节点已经由浏览器解析好，直接写进配置。
   *
   * regionNames 为空时只生成「全部节点」组，绝不硬造地区组 ——
   * 硬造出来的空组会被生成器整组删掉，反而让策略组成员错位。
   */
  function applyQuickSetup(url, opts) {
    opts = opts || {};
    const href = String(url || '').trim();
    if (!/^https?:\/\//i.test(href)) {
      return { ok: false, message: '订阅地址必须以 http:// 或 https:// 开头' };
    }

    const state = defaultState();
    const mode = opts.mode === 'inline' ? 'inline' : 'provider';
    const subId = uid();

    state.subs = [{
      id: subId,
      name: opts.name || '我的机场',
      url: href,
      mode,
      interval: 3600,
      ua: opts.ua || '',
      enabled: true,
      overrideUdp: false,
    }];

    if (mode === 'inline') {
      const nodes = Array.isArray(opts.nodes) ? opts.nodes : [];
      if (!nodes.length) return { ok: false, message: '内联模式需要先解析出至少一个节点' };
      nodes.forEach((cfg) => {
        if (!cfg || !cfg.name) return;
        state.nodes.push({ id: uid(), subId, name: cfg.name, enabled: true, config: cfg });
      });
    }

    // 策略组：固定用默认那套，成员用 @node-groups 占位，
    // 这样不管有几个地区组都能自动铺进「节点选择 / 自动选择 / 故障转移」。
    state.policies = ensureIds(JSON.parse(JSON.stringify(DEFAULT_POLICIES)));

    // 地区组：优先用调用方给的名单（已按实际节点名过滤过），否则按默认地区顺序
    const wanted = Array.isArray(opts.regions) && opts.regions.length
      ? opts.regions
      : REGION_RULES.map((r) => r.name);
    const regions = REGION_RULES.filter((r) => wanted.includes(r.name));

    if (mode === 'provider') {
      // provider 模式下浏览器看不到节点名，只能按地区全铺；
      // 生成器会把没匹配到节点的组自动删掉，所以全铺是安全的。
      regions.forEach((r) => {
        state.groups.push({
          id: uid(),
          name: r.name,
          type: 'url-test',
          sourceRef: 'sub:' + subId,
          filter: r.re.source,
          exclude: '(?i)官网|剩余|流量|到期|过期|重置|订阅|客服|邀请|expire|官网',
          sort: 'none',
          testUrl: 'https://www.gstatic.com/generate_204',
          interval: 300,
          tolerance: 50,
          lazy: true,
        });
      });
    } else {
      // inline 模式下能精确知道哪些地区真有节点，只建这些组
      regions.forEach((r) => {
        state.groups.push({
          id: uid(),
          name: r.name,
          type: 'url-test',
          sourceRef: subId ? 'sub:' + subId : 'all',
          filter: r.re.source,
          exclude: '(?i)官网|剩余|流量|到期|过期|重置|订阅|客服|邀请|expire',
          sort: 'none',
          testUrl: 'https://www.gstatic.com/generate_204',
          interval: 300,
          tolerance: 50,
          lazy: true,
        });
      });
    }

    // 规则 / DNS：一键路径不给选择，直接用最稳的那套
    state.rules.preset = 'balanced';
    state.rules.text = RULE_PRESETS.balanced.text;
    state.dns.preset = 'antileak';
    state.tun.enable = true;
    state.tun.dnsHijack = true;
    state.basic.includeComments = true;

    ensureIds(state.groups);
    ensureIds(state.nodes);

    return {
      ok: true,
      state,
      subId,
      mode,
      regions: regions.map((r) => r.name),
      message: mode === 'provider'
        ? `已配置 provider 订阅，生成 ${regions.length} 个地区组`
        : `已导入 ${state.nodes.length} 个节点，生成 ${regions.length} 个地区组`,
    };
  }

  /* ---------- share codec (base64url of utf-8 json) ---------- */
  function encodeShare(state) {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeShare(code) {
    try {
      let s = code.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const bin = atob(s);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const json = new TextDecoder().decode(bytes);
      return migrate(JSON.parse(json));
    } catch (e) {
      return null;
    }
  }

  return {
    uid,
    ensureIds,
    defaultState,
    migrate,
    load,
    save,
    reset,
    encodeShare,
    decodeShare,
    applyQuickSetup,
    detectRegions,
    RULE_PRESETS,
    DEFAULT_POLICIES,
    GROUP_PRESETS,
    REGION_RULES,
  };
});
