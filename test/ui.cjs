/* UI 冒烟测试: node test/ui.cjs
 * 需要 jsdom（临时目录安装）
 *
 * 注意：generate() 是 180ms 防抖的，任何改了 state 的操作后必须
 * 先 await settle() 再断言 YAML / issues，否则读到的是上一帧。
 */
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.join(__dirname, '..');
let JSDOM;
try {
  JSDOM = require(path.join(os.tmpdir(), 'uitest', 'node_modules', 'jsdom')).JSDOM;
} catch (e) {
  console.log('SKIP: jsdom 未安装（npm i jsdom --prefix <tmp>/uitest）');
  process.exit(0);
}

let pass = 0, fail = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 比 180ms 防抖 + 一点余量，确保 generate() 已经跑过
const settle = () => sleep(260);

async function check(name, fn) {
  try {
    await fn();
    pass++;
    console.log('  ok   ' + name);
  } catch (e) {
    fail++;
    console.log('  FAIL ' + name + '\n       ' + e.message);
  }
}

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost/', pretendToBeVisual: true, runScripts: 'outside-only' });
const { window } = dom;

window.IntersectionObserver = class {
  constructor() {}
  observe() {} unobserve() {} disconnect() {}
};
window.matchMedia = window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {} }));
window.confirm = () => true;

const errors = [];
window.addEventListener('error', (e) => errors.push(e.message));
const origError = window.console.error;
window.console.error = (...a) => { errors.push(a.join(' ')); origError.apply(window.console, a); };

function run(file) {
  window.eval(fs.readFileSync(path.join(ROOT, file), 'utf8'));
}

run('vendor/js-yaml.min.js');
run('assets/js/generator.js');
run('assets/js/subscribe.js');
run('assets/js/store.js');
run('assets/js/app.js');

const doc = window.document;
const $ = (s) => doc.querySelector(s);
const $$ = (s) => Array.from(doc.querySelectorAll(s));
const yamlText = () => $('#yaml-out').textContent;

function click(el) { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); }
function input(el, v) { el.value = v; el.dispatchEvent(new window.Event('input', { bubbles: true })); }
function change(el, v) { el.value = v; el.dispatchEvent(new window.Event('change', { bubbles: true })); }

(async () => {

console.log('\n[UI 1] 初始渲染');
await check('无 JS 运行时错误', () => {
  if (errors.length) throw new Error(errors.join(' | '));
});
await check('统计数字已填充', () => {
  if ($('#stat-groups').textContent !== '12') throw new Error('groups=' + $('#stat-groups').textContent);
  if (Number($('#stat-rules').textContent) < 5) throw new Error('rules=' + $('#stat-rules').textContent);
});
await check('YAML 预览已生成', () => {
  const t = yamlText();
  if (!t.includes('mixed-port: 7890')) throw new Error('预览为空');
  if (!t.includes('proxy-groups:')) throw new Error('缺少 proxy-groups');
});
await check('静态字段已回填', () => {
  if ($('[data-path="basic.mixedPort"]').value !== '7890') throw new Error('mixedPort');
  if ($('[data-path="tun.stack"]').value !== 'mixed') throw new Error('stack');
  if ($('[data-path="dns.enhancedMode"]').value !== 'fake-ip') throw new Error('enhancedMode');
});
await check('策略组卡片渲染完整', () => {
  const items = $$('#policies-list .item');
  if (items.length !== 12) throw new Error('策略组数量 ' + items.length);
  if (!items[0].textContent.includes('🚀 节点选择')) throw new Error('首个组名不对');
});
await check('DNS 预设高亮', () => {
  const on = $$('#dns-presets button.on');
  if (on.length !== 1 || on[0].dataset.dnsPreset !== 'antileak') throw new Error('高亮异常');
});

console.log('\n[UI 2] 订阅交互');
await check('点击「填充示例」生成订阅卡片', async () => {
  click($('[data-action="add-sub-demo"]'));
  await settle();
  const cards = $$('#subs-list .item[data-sub]');
  if (cards.length !== 1) throw new Error('卡片数 ' + cards.length);
  if (!cards[0].textContent.includes('示例机场 A')) throw new Error('名称缺失');
  if (!cards[0].querySelector('select')) throw new Error('模式选择缺失');
});

await check('切换订阅模式会重渲染并保留数据', async () => {
  change($('#subs-list select[data-field="mode"]'), 'inline');
  await settle();
  const sel2 = $('#subs-list select[data-field="mode"]');
  if (sel2.value !== 'inline') throw new Error('模式未保留: ' + sel2.value);
});

await check('修改订阅名称同步标题', async () => {
  input($('#subs-list input[data-field="name"]'), '我的机场');
  await settle();
  const title = $('#subs-list .item-title');
  if (!title.textContent.includes('我的机场')) throw new Error('标题未同步: ' + title.textContent);
});

console.log('\n[UI 3] 节点与节点组');
await check('粘贴分享链接添加节点', async () => {
  const ta = $('#manual-nodes');
  ta.value = [
    'trojan://pw@1.2.3.4:443?sni=example.com#%F0%9F%87%AD%F0%9F%87%B0%20%E9%A6%99%E6%B8%AF%2001',
    'trojan://pw@5.6.7.8:443#%F0%9F%87%AF%F0%9F%87%B5%20%E6%97%A5%E6%9C%AC%2001',
  ].join('\n');
  click($('[data-action="add-manual-nodes"]'));
  await settle();
  const nodes = $$('#nodes-list .node');
  if (nodes.length !== 2) throw new Error('节点数 ' + nodes.length);
  if (!nodes[0].textContent.includes('香港')) throw new Error('节点名未解码: ' + nodes[0].textContent);
});

await check('一键地区组生成节点组', async () => {
  click($('[data-action="add-all-preset-groups"]'));
  await settle();
  const groups = $$('#groups-list .item[data-group]');
  if (groups.length !== 6) throw new Error('组数 ' + groups.length);
  if (!groups[0].textContent.includes('香港')) throw new Error('组名缺失');
});

await check('节点组改名同步策略组成员', async () => {
  const nameInput = $('#groups-list input[data-field="name"]');
  nameInput.dispatchEvent(new window.Event('focusin', { bubbles: true }));
  change(nameInput, 'HK 专线');
  await settle();
  const yaml = yamlText();
  if (!yaml.includes('HK 专线')) throw new Error('新组名未出现在配置');
  if (yaml.includes('name: 🇭🇰 香港\n')) throw new Error('旧组名仍在配置');
});

await check('节点停用后从节点组剔除', async () => {
  // 列表第一个是「🇭🇰 香港 01」，停用它
  const cb = $('#nodes-list input[type="checkbox"]');
  cb.checked = false;
  cb.dispatchEvent(new window.Event('change', { bubbles: true }));
  await settle();
  const yaml = yamlText();
  if (yaml.includes('香港 01')) throw new Error('停用节点仍在配置里');
  // 香港组此时已无可用节点，生成器应移除该组并给出提示
  const issues = $('#issues').textContent;
  if (!issues.includes('HK 专线')) throw new Error('未提示空组被移除: ' + issues.slice(0, 160));
});

console.log('\n[UI 4] DNS / 规则 / 生成');
await check('切换 DNS 预设为关闭', async () => {
  click($('[data-dns-preset="off"]'));
  await settle();
  if (!yamlText().includes('dns:\n  enable: false')) throw new Error('DNS 未关闭: ' + yamlText().slice(0, 80));
  if ($('#dns-body').style.display !== 'none') throw new Error('DNS 面板未隐藏');
});

await check('切回防泄漏预设', async () => {
  click($('[data-dns-preset="antileak"]'));
  await settle();
  const yaml = yamlText();
  if (!yaml.includes('enhanced-mode: fake-ip')) throw new Error('未恢复 fake-ip');
  if (!yaml.includes('respect-rules: true')) throw new Error('未恢复 respect-rules');
});

await check('切换规则预设', async () => {
  click($$('#rule-presets button')[1]);
  await settle();
  if (!$('#rules-text').value.includes('MATCH,🚀 节点选择')) {
    throw new Error('规则未切换: ' + $('#rules-text').value.slice(0, 60));
  }
});

await check('规则引用不存在的组报错', async () => {
  input($('#rules-text'), 'DOMAIN-SUFFIX,x.com,不存在的组\nMATCH,DIRECT');
  await settle();
  const issues = $('#issues').textContent;
  if (!issues.includes('不存在的组')) throw new Error('未提示错误: ' + issues.slice(0, 120));
});

await check('最终配置可被 YAML 解析', async () => {
  input($('#rules-text'), 'GEOSITE,cn,DIRECT\nMATCH,DIRECT');
  await settle();
  const parsed = window.jsyaml.load(yamlText());
  if (parsed['mixed-port'] !== 7890) throw new Error('mixed-port');
  if (!Array.isArray(parsed.rules)) throw new Error('rules');
  if (!parsed.dns || parsed.dns.enable !== true) throw new Error('dns');
});

console.log('\n[UI 5] 策略组编辑');
await check('默认策略组都有唯一 id', () => {
  const ids = $$('#policies-list .item').map((x) => x.dataset.policy);
  const bad = ids.filter((x) => !x || x === 'undefined');
  if (bad.length) throw new Error('无效 data-id 数量 ' + bad.length);
  if (new Set(ids).size !== ids.length) throw new Error('data-id 有重复');
});

await check('编辑策略组名立即生效并同步成员引用', async () => {
  const el = $('#policies-list input[data-field="name"]');
  input(el, '主入口');
  await settle();
  const yaml = yamlText();
  if (!yaml.includes('主入口')) throw new Error('新组名没进 YAML');
  if ($('#policies-list .item-title').textContent !== '主入口') {
    throw new Error('卡片标题没同步: ' + $('#policies-list .item-title').textContent);
  }
  const parsed = window.jsyaml.load(yaml);
  // mihomo 的 proxies 字段既可以是策略组名，也可以是节点名
  const names = new Set([
    ...parsed['proxy-groups'].map((g) => g.name),
    ...(parsed.proxies || []).map((x) => x.name),
  ]);
  const dangling = [];
  parsed['proxy-groups'].forEach((g) => (g.proxies || []).forEach((m) => {
    if (!names.has(m) && !['DIRECT', 'REJECT', 'PASS'].includes(m)) dangling.push(g.name + ' -> ' + m);
  }));
  if (dangling.length) throw new Error('悬空引用: ' + dangling.join(', '));
  const fish = parsed['proxy-groups'].find((g) => g.name === '🐟 漏网之鱼');
  if (!fish || !fish.proxies.includes('主入口')) {
    throw new Error('成员引用未同步: ' + JSON.stringify(fish && fish.proxies));
  }
});

await check('策略组成员可上下移动', async () => {
  const chipNames = () => Array.from($$('#policies-list .item')[0].querySelectorAll('.chip'))
    .map((c) => (c.childNodes[0] ? c.childNodes[0].textContent : '').trim());
  const before = chipNames();
  if (before.length < 2) throw new Error('成员太少，无法测排序: ' + before.join('|'));
  const down = $('#policies-list .item [data-action="move-member"][data-dir="1"]');
  if (!down) throw new Error('缺少下移按钮');
  click(down);
  await settle();
  const after = chipNames();
  if (after.length !== before.length) throw new Error('成员数量变化');
  if (after[0] === before[0]) throw new Error('顺序未变化: ' + after.join(' | '));
  if (after[0] !== before[1] || after[1] !== before[0]) {
    throw new Error('移动结果不对: ' + before.slice(0, 2).join('|') + ' -> ' + after.slice(0, 2).join('|'));
  }
});

await check('一键向导：默认收起，点开可见', async () => {
  const wz = $('#wizard');
  if (!wz) throw new Error('缺少 #wizard');
  if (!wz.hidden) throw new Error('向导初始应该隐藏');
  click($('[data-action="open-wizard"]'));
  await settle();
  if (wz.hidden) throw new Error('点「一键生成」后向导没打开');
  // 已经在用订阅时会把地址带进来（省得重敲），有值也合规；只要求是可编辑输入框
  const inp = $('#wz-url');
  if (!inp || inp.disabled) throw new Error('订阅地址输入框不可用');
  if (!/^https?:\/\//i.test(inp.value) && inp.value !== '') {
    throw new Error('预填内容不是合法 URL: ' + inp.value);
  }
});

await check('一键向导：非法地址给出内联错误', async () => {
  $('#wz-url').value = 'not-a-url';
  click($('[data-action="wizard-go"]'));
  await sleep(80);
  const err = $('#wz-err');
  if (err.hidden || !err.textContent) throw new Error('没有提示错误');
  if (!/https?:\/\//.test(err.textContent)) throw new Error('错误文案没提协议: ' + err.textContent);
});

await check('一键向导：provider 模式出结果并进入第 2 步', async () => {
  $('#wz-url').value = 'https://air.example.com/api/v1/client/subscribe?token=abc';
  $('#wz-mode').value = 'provider';
  click($('[data-action="wizard-go"]'));
  await sleep(150);
  const pane2 = $('#wizard .wz-body[data-pane="2"]');
  if (pane2.hidden) throw new Error('没进入第 2 步，错误: ' + ($('#wz-err').textContent || '无'));
  const html2 = $('#wz-result').innerHTML;
  if (!/provider 模式/.test(html2)) throw new Error('结果里没说明 provider 模式');
  if (!/6/.test(html2)) throw new Error('没显示地区组数量');
  // 预览只截前 40 行，proxy-providers 段可能不在里面；
  // 真正的校验放在「应用到编辑器」那一步，这里只确认有预览节点
  const pre = $('#wz-result pre');
  if (!pre || pre.textContent.length < 200) throw new Error('没有 YAML 预览');
  if (!/mixed-port|mode:/.test(pre.textContent)) throw new Error('预览不像 mihomo 配置');
});

await check('一键向导：应用到编辑器后配置真的换了', async () => {
  click($('[data-action="wizard-apply"]'));
  await settle();
  if (!$('#wizard').hidden) throw new Error('应用后向导没关');
  const parsed = window.jsyaml.load(yamlText());
  if (!parsed['proxy-providers']) throw new Error('主编辑器里没有 proxy-providers');
  const keys = Object.keys(parsed['proxy-providers']);
  if (keys.length !== 1) throw new Error('订阅源数量 = ' + keys.length);
  const groups = parsed['proxy-groups'].map((g) => g.name);
  if (!groups.includes('🚀 节点选择')) throw new Error('策略组没重建: ' + groups.join(','));
});

await check('一键向导：inline 模式跨域失败时给出 provider 建议', async () => {
  const origFetch = window.fetch;
  window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
  click($('[data-action="open-wizard"]'));
  await sleep(50);
  $('#wz-url').value = 'https://air.example.com/api/v1/client/subscribe?token=abc';
  $('#wz-mode').value = 'inline';
  click($('[data-action="wizard-go"]'));
  await sleep(150);
  const err = $('#wz-err');
  if (err.hidden) throw new Error('跨域失败应该报错');
  if (!/provider/.test(err.textContent)) throw new Error('没引导改用 provider: ' + err.textContent);
  window.fetch = origFetch;
  click($('[data-action="close-wizard"]'));
  await sleep(50);
});

await check('全程无运行时错误', () => {
  if (errors.length) throw new Error(errors.join(' | '));
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

})();
