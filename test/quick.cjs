/* 一键生成（applyQuickSetup）单元测试 */
const path = require('path');
const yaml = require(path.join(__dirname, '../vendor/js-yaml.min.js'));
globalThis.jsyaml = yaml;

const SG = require(path.join(__dirname, '../assets/js/store.js'));
const GEN = require(path.join(__dirname, '../assets/js/generator.js'));

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); console.log('  ok   ' + name); pass++; }
  catch (e) { console.log('  FAIL ' + name + '\n         ' + e.message); fail++; }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert failed'); }

console.log('\n[一键生成] provider 模式');

check('provider 模式生成合法 YAML', () => {
  const r = SG.applyQuickSetup('https://air.example.com/api/v1/client/subscribe?token=abc');
  assert(r.ok, r.message);
  const res = GEN.buildConfig(r.state, { presetRules: r.state.rules.text });
  const errors = res.issues.filter((i) => i.level === 'error');
  assert(!errors.length, '有错误: ' + errors.map((e) => e.msg).join('; '));
  const doc = yaml.load(res.yaml);
  assert(doc['proxy-providers'], '缺 proxy-providers');
  assert(doc['proxy-groups'], '缺 proxy-groups');
  assert(doc.rules, '缺 rules');
});

check('provider 模式不写空的 proxies 段', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  const res = GEN.buildConfig(r.state, {});
  assert(!/^proxies:/m.test(res.yaml), 'provider 模式下不应有 proxies 段');
});

check('provider 模式生成 6 个地区组', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  assert(r.regions.length === 6, '地区组数 = ' + r.regions.length);
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const names = doc['proxy-groups'].map((g) => g.name);
  r.regions.forEach((n) => assert(names.includes(n), '缺组: ' + n));
});

check('地区组用 use + filter 引用 provider', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const hk = doc['proxy-groups'].find((g) => g.name.includes('香港'));
  assert(hk, '没有香港组');
  assert(Array.isArray(hk.use) && hk.use.length === 1, 'use 缺失');
  assert(hk.filter, 'filter 缺失');
  assert(hk.proxies === undefined, 'provider 组不该有 proxies');
});

check('provider 名经过 safeProviderName（不含特殊字符）', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1', { name: '云端 / 极速（HK）' });
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const keys = Object.keys(doc['proxy-providers']);
  assert(keys.length === 1, 'provider 数不对');
  assert(!/[\/()（）\s]/.test(keys[0]), 'provider key 含非法字符: ' + keys[0]);
});

check('策略组成员展成地区组', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const main = doc['proxy-groups'].find((g) => g.name === '🚀 节点选择');
  assert(main, '没有主入口组');
  assert(main.proxies.includes('♻️ 自动选择'), '成员里没有自动选择');
  assert(main.proxies.some((m) => m.includes('香港')), '成员里没有香港组: ' + main.proxies);
});

check('DNS 防泄漏字段齐全', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const d = doc.dns;
  assert(d.enable === true, 'dns 未启用');
  assert(d['enhanced-mode'] === 'fake-ip', '不是 fake-ip');
  assert(d['respect-rules'] === true, '缺 respect-rules');
  assert(d['proxy-server-nameserver'], '缺 proxy-server-nameserver（会死锁）');
  assert(d['nameserver-policy'], '缺 nameserver-policy');
});

check('TUN 开启且劫持 53', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  assert(doc.tun && doc.tun.enable === true, 'tun 未启用');
  assert(JSON.stringify(doc.tun['dns-hijack']).includes('53'), 'dns-hijack 没劫持 53');
});

check('规则里 MATCH 在最后', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const last = doc.rules[doc.rules.length - 1];
  assert(String(last).startsWith('MATCH,'), '最后一条不是 MATCH: ' + last);
});

console.log('\n[一键生成] inline 模式');

const SAMPLE_NODES = [
  { name: '🇭🇰 香港 01', type: 'ss', server: 'h1.example.com', port: 443, cipher: 'aes-128-gcm', password: 'x' },
  { name: '🇭🇰 香港 02', type: 'ss', server: 'h2.example.com', port: 443, cipher: 'aes-128-gcm', password: 'x' },
  { name: '🇯🇵 日本 01', type: 'ss', server: 'j1.example.com', port: 443, cipher: 'aes-128-gcm', password: 'x' },
  { name: '🇸🇬 新加坡 01', type: 'ss', server: 's1.example.com', port: 443, cipher: 'aes-128-gcm', password: 'x' },
  { name: '剩余流量：12GB', type: 'ss', server: 'x.example.com', port: 443, cipher: 'aes-128-gcm', password: 'x' },
  { name: '官网 example.com', type: 'ss', server: 'y.example.com', port: 443, cipher: 'aes-128-gcm', password: 'x' },
];

check('inline 模式写入节点', () => {
  const regions = SG.detectRegions(SAMPLE_NODES.map((n) => n.name)).map((r) => r.name);
  const r = SG.applyQuickSetup('https://a.com/sub?token=1', { mode: 'inline', nodes: SAMPLE_NODES, regions });
  assert(r.ok, r.message);
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  assert((doc.proxies || []).length === SAMPLE_NODES.length, 'proxies 数 = ' + (doc.proxies || []).length);
});

check('inline 只建真有节点的地区组（不含美国/台湾/韩国）', () => {
  const regions = SG.detectRegions(SAMPLE_NODES.map((n) => n.name)).map((r) => r.name);
  assert(regions.length === 3, '识别到 ' + regions.length + ' 个地区: ' + regions);
  const r = SG.applyQuickSetup('https://a.com/sub?token=1', { mode: 'inline', nodes: SAMPLE_NODES, regions });
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const names = doc['proxy-groups'].map((g) => g.name);
  assert(!names.some((n) => n.includes('美国')), '不该有美国组');
  assert(names.some((n) => n.includes('香港')), '缺香港组');
});

check('广告/流量节点被 exclude 过滤掉', () => {
  const regions = SG.detectRegions(SAMPLE_NODES.map((n) => n.name)).map((r) => r.name);
  const r = SG.applyQuickSetup('https://a.com/sub?token=1', { mode: 'inline', nodes: SAMPLE_NODES, regions });
  const doc = yaml.load(GEN.buildConfig(r.state, {}).yaml);
  const allMembers = doc['proxy-groups'].filter((g) => g.proxies).flatMap((g) => g.proxies);
  assert(!allMembers.some((m) => /剩余流量|官网/.test(m)), '广告节点混进组了: ' + allMembers.join(','));
});

check('inline 模式下来源能按订阅过滤', () => {
  const regions = SG.detectRegions(SAMPLE_NODES.map((n) => n.name)).map((r) => r.name);
  const r = SG.applyQuickSetup('https://a.com/sub?token=1', { mode: 'inline', nodes: SAMPLE_NODES, regions });
  const hk = r.state.groups.find((g) => g.name.includes('香港'));
  assert(hk.sourceRef === 'sub:' + r.subId, 'sourceRef = ' + hk.sourceRef);
});

console.log('\n[一键生成] 边界');

check('非法 URL 被拒绝', () => {
  const r = SG.applyQuickSetup('ftp://x.com/sub');
  assert(!r.ok, '应该拒绝 ftp');
});

check('空 URL 被拒绝', () => {
  assert(!SG.applyQuickSetup('').ok, '应该拒绝空');
});

check('inline 无节点被拒绝', () => {
  const r = SG.applyQuickSetup('https://a.com/sub', { mode: 'inline', nodes: [] });
  assert(!r.ok, '应该拒绝');
});

check('detectRegions 空输入不崩', () => {
  assert(SG.detectRegions([]).length === 0, '应为空');
  assert(SG.detectRegions(null).length === 0, '应容忍 null');
});

check('一键生成的状态能被 migrate 往返', () => {
  const r = SG.applyQuickSetup('https://a.com/sub?token=1');
  const back = SG.migrate(JSON.parse(JSON.stringify(r.state)));
  assert(back.subs.length === 1, '订阅丢了');
  assert(back.policies.every((p) => p.id), '策略组 id 丢了');
  assert(back.groups.every((g) => g.id), '节点组 id 丢了');
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
