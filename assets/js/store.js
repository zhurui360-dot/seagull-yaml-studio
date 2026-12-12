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
    RULE_PRESETS,
    DEFAULT_POLICIES,
    GROUP_PRESETS,
  };
});
