const path = require('path');
const root = 'C:/Users/36018/WorkBuddy/2026-12-13-04-33-01';
const SG = require(path.join(root, 'assets/js/generator.js'));
const ST = require(path.join(root, 'assets/js/store.js'));

const s = ST.defaultState();
s.subs = [
  { id: 'a', name: 'Airport A', url: 'https://sub.example.com/api/v1/client/subscribe?token=abc', mode: 'provider', interval: 3600, ua: 'clash.meta', enabled: true },
  { id: 'b', name: 'Airport B', url: 'https://b.example.com/sub', mode: 'inline', interval: 3600, enabled: true },
];
const mk = (name, subId, type) => ({ id: name, subId, name, enabled: true, config: { name, type: type || 'ss', server: '1.2.3.4', port: 8388, cipher: 'aes-128-gcm', password: 'x', udp: true } });
s.nodes = [
  mk('🇭🇰 香港 01', 'b'), mk('🇭🇰 香港 02', 'b'),
  mk('🇯🇵 日本 01', 'b'), mk('🇸🇬 新加坡 01', 'b'),
  mk('剩余流量：12GB', 'b'), mk('官网 example.com', 'b'),
];
s.groups = [
  { id: 'g1', name: '🇭🇰 香港', type: 'url-test', sourceRef: 'sub:b', filter: '(?i)香港|HK', exclude: '(?i)剩余|官网', interval: 300, tolerance: 50 },
  { id: 'g2', name: '🇯🇵 日本', type: 'url-test', sourceRef: 'sub:b', filter: '(?i)日本|JP' },
  { id: 'g3', name: '🇸🇬 新加坡', type: 'select', sourceRef: 'sub:b', filter: '(?i)新加坡|SG' },
  { id: 'g4', name: '🌐 机场 A 全部', type: 'url-test', sourceRef: 'sub:a', filter: '' },
];
s.policies = [
  { id: 'p1', name: '🚀 节点选择', type: 'select', members: ['♻️ 自动选择', '🔯 故障转移', '@node-groups', 'DIRECT'] },
  { id: 'p2', name: '♻️ 自动选择', type: 'url-test', members: ['@node-groups'], testUrl: 'https://www.gstatic.com/generate_204', interval: 300, tolerance: 50 },
  { id: 'p3', name: '🔯 故障转移', type: 'fallback', members: ['@node-groups'], testUrl: 'https://www.gstatic.com/generate_204', interval: 300 },
  { id: 'p4', name: '📺 国际媒体', type: 'select', members: ['🚀 节点选择', 'DIRECT'] },
  { id: 'p5', name: '📲 电报消息', type: 'select', members: ['🚀 节点选择', 'DIRECT'] },
  { id: 'p6', name: '🎯 全球直连', type: 'select', members: ['DIRECT', '🚀 节点选择'] },
  { id: 'p7', name: '🛑 广告拦截', type: 'select', members: ['REJECT', 'DIRECT'] },
  { id: 'p8', name: '🐟 漏网之鱼', type: 'select', members: ['🚀 节点选择', 'DIRECT'] },
];
s.rules.preset = 'balanced';
s.rules.text = ST.RULE_PRESETS.balanced.text;

const r = SG.buildConfig(s, { now: new Date('2026-12-13T04:33:05') });
console.log(r.yaml);
console.log('--- issues ---');
console.log(r.issues.map(i => i.level + ': ' + i.msg).join('\n') || '(none)');
