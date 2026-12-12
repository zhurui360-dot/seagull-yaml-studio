/* 生成器回归测试: node test/run.cjs */
const assert = require('assert');
const path = require('path');
const yaml = require(path.join(__dirname, '..', 'vendor', 'js-yaml.min.js'));
const SG = require(path.join(__dirname, '..', 'assets', 'js', 'generator.js'));
const ST = require(path.join(__dirname, '..', 'assets', 'js', 'store.js'));

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

function node(name, type, server) {
  return { id: name, subId: 's1', name, enabled: true, config: { name, type: type || 'ss', server: server || '1.2.3.4', port: 8388, cipher: 'aes-128-gcm', password: 'x' } };
}

console.log('\n[1] 默认状态');
test('生成可被 YAML 解析的配置', () => {
  const s = ST.defaultState();
  const r = SG.buildConfig(s, { now: new Date('2026-12-13T04:33:05') });
  const doc = yaml.load(r.yaml);
  assert.ok(doc['mixed-port'] === 7890, 'mixed-port');
  assert.ok(Array.isArray(doc.rules) && doc.rules.length > 0, 'rules');
  assert.ok(doc.rules[doc.rules.length - 1].startsWith('MATCH,'), 'MATCH 兜底');
  assert.ok(doc.dns && doc.dns.enable === true, 'dns 开启');
  assert.strictEqual(r.issues.filter((i) => i.level === 'error').length, 0, JSON.stringify(r.issues));
});

test('DNS 防泄漏关键字段', () => {
  const r = SG.buildConfig(ST.defaultState(), {});
  const doc = yaml.load(r.yaml);
  const d = doc.dns;
  assert.strictEqual(d['enhanced-mode'], 'fake-ip');
  assert.strictEqual(d['respect-rules'], true);
  assert.ok(Array.isArray(d['default-nameserver']) && d['default-nameserver'].length, 'default-nameserver');
  assert.ok(Array.isArray(d['proxy-server-nameserver']) && d['proxy-server-nameserver'].length, 'proxy-server-nameserver');
  assert.ok(d['fake-ip-filter'].includes('*.lan'), 'fake-ip-filter');
  assert.ok(d['nameserver-policy']['geosite:cn,private'], 'nameserver-policy cn');
  assert.ok(doc.tun['dns-hijack'].includes('any:53'), 'tun dns-hijack');
});

console.log('\n[2] 内联节点 + 节点组');
function stateWithNodes() {
  const s = ST.defaultState();
  s.nodes = [
    node('🇭🇰 香港 01'), node('🇭🇰 香港 02'), node('🇯🇵 日本 01'),
    node('🇺🇸 美国 01', 'trojan'), node('剩余流量：12GB'), node('官网 example.com'),
  ];
  s.groups = [
    { id: 'g1', name: '🇭🇰 香港', type: 'url-test', sourceRef: 'all', filter: '(?i)香港|HK', exclude: '(?i)剩余|官网' },
    { id: 'g2', name: '🇯🇵 日本', type: 'select', sourceRef: 'all', filter: '(?i)日本|JP' },
  ];
  return s;
}

test('节点组按正则筛选并排除广告节点', () => {
  const r = SG.buildConfig(stateWithNodes(), {});
  const doc = yaml.load(r.yaml);
  const hk = doc['proxy-groups'].find((g) => g.name === '🇭🇰 香港');
  assert.ok(hk, '香港组存在');
  assert.deepStrictEqual(hk.proxies, ['🇭🇰 香港 01', '🇭🇰 香港 02']);
  assert.strictEqual(hk.type, 'url-test');
  assert.strictEqual(hk.tolerance, 50);
  assert.strictEqual(hk.lazy, true);
  const jp = doc['proxy-groups'].find((g) => g.name === '🇯🇵 日本');
  assert.deepStrictEqual(jp.proxies, ['🇯🇵 日本 01']);
  assert.strictEqual(jp.url, undefined, 'select 组不该有 url');
});

test('策略组通过 @node-groups 展开全部节点组', () => {
  const r = SG.buildConfig(stateWithNodes(), {});
  const doc = yaml.load(r.yaml);
  const sel = doc['proxy-groups'].find((g) => g.name === '🚀 节点选择');
  assert.ok(sel.proxies.includes('🇭🇰 香港') && sel.proxies.includes('🇯🇵 日本'), JSON.stringify(sel.proxies));
  assert.ok(sel.proxies.includes('DIRECT'));
});

test('组顺序: 被引用组在前', () => {
  const r = SG.buildConfig(stateWithNodes(), {});
  const doc = yaml.load(r.yaml);
  const names = doc['proxy-groups'].map((g) => g.name);
  assert.ok(names.indexOf('🇭🇰 香港') < names.indexOf('🚀 节点选择'));
  assert.ok(names.indexOf('♻️ 自动选择') < names.indexOf('🚀 节点选择'));
});

console.log('\n[3] Provider 订阅');
function stateWithProvider() {
  const s = ST.defaultState();
  s.subs = [{
    id: 's1', name: 'Airport A', url: 'https://sub.example.com/api?token=abc',
    mode: 'provider', interval: 3600, ua: 'clash.meta', enabled: true,
  }];
  s.groups = [
    { id: 'g1', name: '🇭🇰 香港', type: 'url-test', sourceRef: 'sub:s1', filter: '(?i)香港|HK' },
  ];
  return s;
}

test('provider 生成 use + filter', () => {
  const r = SG.buildConfig(stateWithProvider(), {});
  const doc = yaml.load(r.yaml);
  assert.ok(doc['proxy-providers']['Airport-A'], 'provider 名');
  const p = doc['proxy-providers']['Airport-A'];
  assert.strictEqual(p.type, 'http');
  assert.strictEqual(p.url, 'https://sub.example.com/api?token=abc');
  assert.strictEqual(p.interval, 3600);
  assert.deepStrictEqual(p.header['User-Agent'], ['clash.meta']);
  const g = doc['proxy-groups'].find((x) => x.name === '🇭🇰 香港');
  assert.deepStrictEqual(g.use, ['Airport-A']);
  assert.strictEqual(g.filter, '(?i)香港|HK');
  assert.strictEqual(g.proxies, undefined);
});

test('provider 组不因无内联节点被移除', () => {
  const r = SG.buildConfig(stateWithProvider(), {});
  assert.strictEqual(r.issues.filter((i) => i.level === 'error').length, 0, JSON.stringify(r.issues));
  assert.ok(!r.issues.some((i) => /没有匹配到任何节点/.test(i.msg)));
});

console.log('\n[4] 校验与容错');
test('规则引用不存在的组会报错', () => {
  const s = ST.defaultState();
  s.rules.text = 'DOMAIN-SUFFIX,google.com,不存在的组\nMATCH,DIRECT';
  const r = SG.buildConfig(s, {});
  assert.ok(r.issues.some((i) => i.level === 'error' && /不存在的组/.test(i.msg)));
});

test('缺少 MATCH 自动补兜底', () => {
  const s = ST.defaultState();
  s.rules.text = 'DOMAIN-SUFFIX,google.com,DIRECT';
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  assert.ok(doc.rules[doc.rules.length - 1].startsWith('MATCH,'), JSON.stringify(doc.rules));
  assert.ok(r.issues.some((i) => /自动补/.test(i.msg)));
});

test('空节点组被移除且引用被清理', () => {
  const s = ST.defaultState();
  s.groups = [{ id: 'g1', name: '空组', type: 'select', sourceRef: 'all', filter: '不存在的东西' }];
  s.policies[0].members = ['空组', 'DIRECT'];
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  assert.ok(!doc['proxy-groups'].some((g) => g.name === '空组'), '空组应被移除');
  assert.ok(r.issues.some((i) => /没有匹配到任何节点/.test(i.msg)));
  const sel = doc['proxy-groups'].find((g) => g.name === '🚀 节点选择');
  assert.deepStrictEqual(sel.proxies, ['DIRECT']);
});

test('循环引用被检测并断开', () => {
  const s = ST.defaultState();
  s.policies = [
    { id: 'p1', name: 'A', type: 'select', members: ['B'] },
    { id: 'p2', name: 'B', type: 'select', members: ['A'] },
  ];
  s.rules.text = 'MATCH,A';
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  assert.ok(r.issues.some((i) => i.level === 'error' && /循环引用/.test(i.msg)), '应报循环');
  const a = doc['proxy-groups'].find((g) => g.name === 'A');
  const b = doc['proxy-groups'].find((g) => g.name === 'B');
  // 只切断回边，剩余链仍可运行，空组补 DIRECT
  assert.ok(!a.proxies.includes('A'), 'A 不能自引用');
  assert.ok(!(a.proxies.includes('B') && b.proxies.includes('A')), '不能残留环');
  assert.ok(b.proxies.includes('DIRECT') || a.proxies.includes('DIRECT'), '必须有 DIRECT 兜底');
});

test('组名含逗号会报错', () => {
  const s = ST.defaultState();
  s.groups = [{ id: 'g1', name: '香港,日本', type: 'select', sourceRef: 'all' }];
  s.nodes = [node('🇭🇰 香港 01')];
  const r = SG.buildConfig(s, {});
  assert.ok(r.issues.some((i) => /逗号/.test(i.msg)));
});

test('重名节点自动加后缀', () => {
  const s = ST.defaultState();
  s.nodes = [node('香港'), node('香港'), node('香港')];
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  const names = doc.proxies.map((p) => p.name);
  assert.deepStrictEqual(names, ['香港', '香港 2', '香港 3']);
});

test('无节点无订阅时配置仍可运行', () => {
  const s = ST.defaultState();
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  assert.ok(Array.isArray(doc['proxy-groups']) && doc['proxy-groups'].length);
  assert.ok(doc.rules.length);
  assert.strictEqual(r.issues.filter((i) => i.level === 'error').length, 0);
});

console.log('\n[5] 特殊字符与 YAML 安全');
test('含冒号/井号/数字样式的组名被正确引用', () => {
  const s = ST.defaultState();
  s.nodes = [node('节点: 香港 #1'), node('123'), node('true')];
  s.groups = [{ id: 'g1', name: '组: A#B', type: 'select', sourceRef: 'all' }];
  s.policies = [{ id: 'p1', name: 'P', type: 'select', members: ['组: A#B', 'DIRECT'] }];
  s.rules.text = 'MATCH,P';
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  assert.deepStrictEqual(doc.proxies.map((p) => p.name), ['节点: 香港 #1', '123', 'true']);
  assert.strictEqual(doc['proxy-groups'].find((g) => g.name === '组: A#B').name, '组: A#B');
});

test('DNS 关闭时只输出 enable:false', () => {
  const s = ST.defaultState();
  s.dns.preset = 'off';
  s.dns.enable = false;
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  assert.deepStrictEqual(doc.dns, { enable: false });
});

test('redir-host 预设使用 fallback-filter', () => {
  const s = ST.defaultState();
  s.dns.preset = 'redir';
  s.dns.enhancedMode = 'redir-host';
  s.dns.respectRules = false;
  const r = SG.buildConfig(s, {});
  const doc = yaml.load(r.yaml);
  assert.strictEqual(doc.dns['enhanced-mode'], 'redir-host');
  assert.ok(doc.dns['fallback-filter'].geoip === true);
  assert.strictEqual(doc.dns['fake-ip-filter'], undefined);
  assert.strictEqual(doc.dns['respect-rules'], undefined);
});

console.log('\n[6] 分享编码');
test('state 可编码/解码往返', () => {
  const s = stateWithNodes();
  const code = ST.encodeShare(s);
  const back = ST.decodeShare(code);
  assert.strictEqual(back.nodes.length, s.nodes.length);
  assert.strictEqual(back.groups[0].name, '🇭🇰 香港');
});

console.log('\n[7] 订阅解析');
globalThis.jsyaml = yaml;
const SUB = require(path.join(__dirname, '..', 'assets', 'js', 'subscribe.js'));
test('解析 Clash YAML 订阅', () => {
  const text = `proxies:\n  - name: "香港 01"\n    type: ss\n    server: 1.2.3.4\n    port: 8388\n    cipher: aes-128-gcm\n    password: pass\n  - name: "日本 01"\n    type: trojan\n    server: 5.6.7.8\n    port: 443\n    password: pw\n`;
  const r = SUB.parseSubscription(text);
  assert.ok(r.ok, r.message);
  assert.strictEqual(r.nodes.length, 2);
  assert.strictEqual(r.nodes[0].name, '香港 01');
});

test('解析 base64 链接订阅', () => {
  const links = [
    'ss://' + Buffer.from('aes-128-gcm:pass').toString('base64') + '@1.2.3.4:8388#%E9%A6%99%E6%B8%AF',
    'trojan://pw@5.6.7.8:443?sni=x.com#JP',
  ].join('\n');
  const b64 = Buffer.from(links).toString('base64');
  const r = SUB.parseSubscription(b64);
  assert.ok(r.ok, r.message);
  assert.strictEqual(r.nodes.length, 2);
  assert.strictEqual(r.nodes[0].type, 'ss');
  assert.strictEqual(r.nodes[0].server, '1.2.3.4');
  assert.strictEqual(r.nodes[1].type, 'trojan');
  assert.strictEqual(r.nodes[1].sni, 'x.com');
});

test('解析 vmess 链接', () => {
  const j = { v: '2', ps: 'US-01', add: 'a.com', port: '443', id: 'uuid-x', aid: '0', net: 'ws', path: '/ws', host: 'a.com', tls: 'tls' };
  const url = 'vmess://' + Buffer.from(JSON.stringify(j)).toString('base64');
  const r = SUB.parseSubscription(url);
  assert.ok(r.ok, r.message);
  const p = r.nodes[0];
  assert.strictEqual(p.type, 'vmess');
  assert.strictEqual(p.network, 'ws');
  assert.strictEqual(p.tls, true);
  assert.strictEqual(p['ws-opts'].path, '/ws');
});

test('无法识别的内容返回失败', () => {
  const r = SUB.parseSubscription('hello world this is not a subscription');
  assert.strictEqual(r.ok, false);
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
