/* ============================================================
 * app.js — UI 绑定与交互
 * ============================================================ */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const esc = (s) => String(s === undefined || s === null ? '' : s)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const uid = () => Math.random().toString(36).slice(2, 9);

  /* ---------------- state ---------------- */

  let state;
  try {
    const h = location.hash || '';
    if (h.startsWith('#c=')) {
      const decoded = SG.decodeShare(h.slice(3));
      state = decoded || SG.load();
      if (decoded) history.replaceState(null, '', location.pathname + location.search);
    } else {
      state = SG.load();
    }
  } catch (e) {
    state = SG.defaultState();
  }

  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), obj);
  }
  function setPath(obj, path, val) {
    const keys = path.split('.');
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!o[keys[i]] || typeof o[keys[i]] !== 'object') o[keys[i]] = {};
      o = o[keys[i]];
    }
    o[keys[keys.length - 1]] = val;
  }

  let saveTimer = null;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => SG.save(state), 200);
  }

  let genTimer = null;
  function scheduleGenerate() {
    clearTimeout(genTimer);
    genTimer = setTimeout(generate, 180);
  }

  /* ---------------- toast ---------------- */

  let toastTimer = null;
  function toast(msg, isErr) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, 2200);
  }

  /* ---------------- static fields ---------------- */

  function fillStaticFields() {
    $$('[data-path]').forEach((el) => {
      const v = getPath(state, el.dataset.path);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.dataset.list) el.value = Array.isArray(v) ? v.join('\n') : (v || '');
      else el.value = v === undefined || v === null ? '' : v;
    });
  }

  function applyPath(el) {
    const path = el.dataset.path;
    let v;
    if (el.type === 'checkbox') v = el.checked;
    else if (el.dataset.list) v = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
    else {
      v = el.value;
      const cur = getPath(state, path);
      if (typeof cur === 'number' || el.type === 'number') v = v === '' ? 0 : Number(v);
    }
    setPath(state, path, v);
    // 手动改规则后取消预设高亮，避免误以为还在用某个预设
    if (path === 'rules.text' && state.rules.preset) {
      const p = SG.RULE_PRESETS[state.rules.preset];
      if (!p || String(v).trim() !== String(p.text).trim()) {
        state.rules.preset = '';
        renderRulePresets();
      }
    }
    persist();
    scheduleGenerate();
  }

  /* ---------------- subscriptions ---------------- */

  function renderSubs() {
    const box = $('#subs-list');
    if (!state.subs.length) {
      box.innerHTML = '<div class="item" style="text-align:center;color:var(--muted-2);border-style:dashed">还没有订阅。点下面「添加订阅」，或先用「填充示例」看效果。</div>';
      return;
    }
    box.innerHTML = state.subs.map((s) => {
      const isProvider = s.mode === 'provider';
      const count = state.nodes.filter((n) => n.subId === s.id).length;
      return `
      <div class="item" data-sub="${s.id}">
        <div class="item-head">
          <span class="dot ${s.enabled === false ? 'off' : ''}"></span>
          <span class="item-title">${esc(s.name || '未命名订阅')}</span>
          <span class="item-sub" title="${esc(s.url)}">${esc(isProvider ? 'provider' : 'inline')} · ${count} 节点</span>
          <div class="item-actions">
            <button class="btn ghost small" data-action="fetch-sub" data-id="${s.id}">${isProvider ? '测试拉取' : '拉取节点'}</button>
            <button class="icon-btn" data-action="del-sub" data-id="${s.id}" title="删除">✕</button>
          </div>
        </div>
        <div class="grid">
          <label class="field"><span>名称</span><input type="text" data-scope="sub" data-id="${s.id}" data-field="name" value="${esc(s.name)}"></label>
          <label class="field"><span>模式</span>
            <select data-scope="sub" data-id="${s.id}" data-field="mode">
              <option value="provider" ${isProvider ? 'selected' : ''}>provider · 核心拉取（推荐）</option>
              <option value="inline" ${!isProvider ? 'selected' : ''}>inline · 浏览器解析</option>
            </select>
          </label>
          <label class="field" style="grid-column:1/-1"><span>订阅地址 <em>Clash / base64 / 分享链接</em></span>
            <input type="text" data-scope="sub" data-id="${s.id}" data-field="url" value="${esc(s.url)}" placeholder="https://example.com/api/v1/client/subscribe?token=...">
          </label>
          <label class="field"><span>更新间隔 <em>秒</em></span><input type="number" data-scope="sub" data-id="${s.id}" data-field="interval" value="${esc(s.interval || 3600)}" min="600"></label>
          <label class="field"><span>User-Agent <em>可选</em></span><input type="text" data-scope="sub" data-id="${s.id}" data-field="ua" value="${esc(s.ua || '')}" placeholder="clash.meta"></label>
        </div>
        <div class="switches" style="margin-top:10px;padding-top:10px">
          <label class="switch"><input type="checkbox" data-scope="sub" data-id="${s.id}" data-field="enabled" ${s.enabled === false ? '' : 'checked'}><i></i><span>启用此订阅</span></label>
          <label class="switch"><input type="checkbox" data-scope="sub" data-id="${s.id}" data-field="overrideUdp" ${s.overrideUdp ? 'checked' : ''}><i></i><span>覆写 UDP <em>override.udp</em></span></label>
        </div>
        <div class="hint" data-status="${s.id}"></div>
      </div>`;
    }).join('');
  }

  function addSub(demo) {
    const n = state.subs.length + 1;
    state.subs.push({
      id: uid(),
      name: demo ? '示例机场 A' : '机场 ' + n,
      url: demo ? 'https://example.com/api/v1/client/subscribe?token=REPLACE_ME' : '',
      mode: 'provider',
      interval: 3600,
      ua: '',
      enabled: true,
      overrideUdp: false,
    });
    renderSubs();
    persist();
    scheduleGenerate();
  }

  function deleteSub(id) {
    state.subs = state.subs.filter((s) => s.id !== id);
    state.nodes = state.nodes.filter((n) => n.subId !== id);
    renderSubs();
    renderNodes();
    renderGroups();
    persist();
    scheduleGenerate();
  }

  async function fetchSub(id) {
    const sub = state.subs.find((s) => s.id === id);
    if (!sub) return;
    if (!sub.url) { toast('订阅地址为空', true); return; }
    const statusEl = $(`[data-status="${id}"]`);
    if (statusEl) statusEl.textContent = '拉取中…';

    let url = sub.url;
    if (state.proxy && state.proxy.includes('{url}')) {
      url = state.proxy.replace('{url}', encodeURIComponent(sub.url));
    }
    try {
      const resp = await fetch(url, { redirect: 'follow' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const text = await resp.text();
      const res = SG.parseSubscription(text);
      if (!res.ok) throw new Error(res.message);

      state.nodes = state.nodes.filter((n) => n.subId !== id);
      const baseName = sub.name || '订阅';
      res.nodes.forEach((cfg) => {
        if (!cfg.name) cfg.name = baseName + ' 节点';
        state.nodes.push({
          id: uid(),
          subId: id,
          name: cfg.name,
          enabled: true,
          config: cfg,
        });
      });
      if (statusEl) statusEl.textContent = `✓ ${res.message}（${res.kind}）`;
      renderSubs();
      renderNodes();
      renderGroups();
      persist();
      scheduleGenerate();
      toast(`已导入 ${res.nodes.length} 个节点`);
    } catch (e) {
      const msg = /Failed to fetch|NetworkError|Load failed/i.test(e.message)
        ? '跨域被拦截。请改用 provider 模式，或填写 CORS 代理模板'
        : e.message;
      if (statusEl) statusEl.textContent = '✗ ' + msg;
      toast(msg, true);
    }
  }

  /* ---------------- nodes ---------------- */

  function nodeFilter() {
    const q = ($('#node-search').value || '').trim().toLowerCase();
    const subId = $('#node-sub-filter').value;
    return state.nodes.filter((n) => {
      if (subId && n.subId !== subId) return false;
      if (!q) return true;
      const c = n.config || {};
      return (n.name || '').toLowerCase().includes(q) || String(c.server || '').toLowerCase().includes(q);
    });
  }

  function renderNodeSubFilter() {
    const sel = $('#node-sub-filter');
    const cur = sel.value;
    const opts = ['<option value="">全部来源</option>'];
    state.subs.forEach((s) => {
      const c = state.nodes.filter((n) => n.subId === s.id).length;
      opts.push(`<option value="${s.id}">${esc(s.name)} (${c})</option>`);
    });
    if (state.nodes.some((n) => n.subId === 'manual')) {
      opts.push(`<option value="manual">手动添加</option>`);
    }
    sel.innerHTML = opts.join('');
    sel.value = cur;
    if (sel.value !== cur) sel.value = '';
  }

  function renderNodes() {
    renderNodeSubFilter();
    const list = nodeFilter();
    const box = $('#nodes-list');
    if (!state.nodes.length) {
      box.innerHTML = '<div class="node empty">暂无节点。先添加订阅并「拉取节点」，或手动粘贴分享链接。</div>';
      return;
    }
    if (!list.length) {
      box.innerHTML = '<div class="node empty">没有匹配的节点</div>';
      return;
    }
    box.innerHTML = list.map((n) => `
      <div class="node">
        <input type="checkbox" data-node="${n.id}" ${n.enabled !== false ? 'checked' : ''} title="启用/停用">
        <span class="n-name" title="${esc(n.name)}">${esc(n.name)}</span>
        <span class="n-type">${esc((n.config && n.config.type) || '?')}</span>
        <button class="n-del" data-action="del-node" data-id="${n.id}" title="删除">✕</button>
      </div>`).join('');
  }

  function addManualNodes() {
    const text = $('#manual-nodes').value;
    if (!text.trim()) { toast('先粘贴点内容', true); return; }
    const res = SG.parseSubscription(text);
    if (!res.ok || !res.nodes.length) { toast(res.message || '解析失败', true); return; }
    res.nodes.forEach((cfg) => {
      state.nodes.push({ id: uid(), subId: 'manual', name: cfg.name, enabled: true, config: cfg });
    });
    $('#manual-nodes').value = '';
    renderNodes();
    renderGroups();
    persist();
    scheduleGenerate();
    toast(`已添加 ${res.nodes.length} 个节点`);
  }

  /* ---------------- groups ---------------- */

  function renderGroupPresets() {
    $('#group-presets').innerHTML = SG.GROUP_PRESETS.map((g) =>
      `<button class="btn small ghost" data-action="quick-group" data-name="${esc(g.name)}" data-filter="${esc(g.filter)}">${esc(g.name)}</button>`
    ).join('');
  }

  function renderGroups() {
    const box = $('#groups-list');
    if (!state.groups.length) {
      box.innerHTML = '<div class="item" style="text-align:center;color:var(--muted-2);border-style:dashed">还没有节点组。用上面的地区快捷按钮，或手动添加一条正则规则。</div>';
      return;
    }
    box.innerHTML = state.groups.map((g) => {
      const isProvider = String(g.sourceRef || '').startsWith('sub:') &&
        (state.subs.find((s) => s.id === g.sourceRef.slice(4)) || {}).mode === 'provider';
      const isLoadBalance = g.type === 'load-balance';
      return `
      <div class="item" data-group="${g.id}">
        <div class="item-head">
          <span class="dot"></span>
          <span class="item-title">${esc(g.name)}</span>
          <span class="item-sub">${esc(g.type)} · ${isProvider ? 'provider' : 'inline'}</span>
          <div class="item-actions">
            <button class="icon-btn" data-action="del-group" data-id="${g.id}" title="删除">✕</button>
          </div>
        </div>
        <div class="grid">
          <label class="field"><span>组名</span><input type="text" data-scope="group" data-id="${g.id}" data-field="name" value="${esc(g.name)}"></label>
          <label class="field"><span>类型</span>
            <select data-scope="group" data-id="${g.id}" data-field="type">
              ${['url-test', 'select', 'fallback', 'load-balance'].map((t) => `<option value="${t}" ${g.type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>节点来源</span>
            <select data-scope="group" data-id="${g.id}" data-field="sourceRef">
              <option value="all" ${!g.sourceRef || g.sourceRef === 'all' ? 'selected' : ''}>全部内联节点</option>
              ${state.subs.map((s) => `<option value="sub:${s.id}" ${g.sourceRef === 'sub:' + s.id ? 'selected' : ''}>${esc(s.name)}（${s.mode}）</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>名称过滤 <em>正则，忽略大小写</em></span><input type="text" data-scope="group" data-id="${g.id}" data-field="filter" value="${esc(g.filter || '')}" placeholder="(?i)香港|HK|Hong ?Kong"></label>
          <label class="field"><span>排除 <em>正则，可选</em></span><input type="text" data-scope="group" data-id="${g.id}" data-field="exclude" value="${esc(g.exclude || '')}" placeholder="(?i)过期|剩余|官网"></label>
          <label class="field"><span>排序</span>
            <select data-scope="group" data-id="${g.id}" data-field="sort">
              <option value="none" ${g.sort !== 'name' ? 'selected' : ''}>保持订阅顺序</option>
              <option value="name" ${g.sort === 'name' ? 'selected' : ''}>按名称排序</option>
            </select>
          </label>
          ${['url-test', 'fallback', 'load-balance'].includes(g.type) ? `
          <label class="field"><span>测速地址 <em>url</em></span><input type="text" data-scope="group" data-id="${g.id}" data-field="testUrl" value="${esc(g.testUrl || 'https://www.gstatic.com/generate_204')}"></label>
          <label class="field"><span>测速间隔 <em>秒</em></span><input type="number" data-scope="group" data-id="${g.id}" data-field="interval" value="${esc(g.interval || 300)}"></label>` : ''}
          ${!isLoadBalance && ['url-test', 'fallback'].includes(g.type) ? `
          <label class="field"><span>容差 <em>tolerance</em></span><input type="number" data-scope="group" data-id="${g.id}" data-field="tolerance" value="${esc(g.tolerance || 50)}"></label>` : ''}
          ${isLoadBalance ? `
          <label class="field"><span>负载策略 <em>strategy</em></span>
            <select data-scope="group" data-id="${g.id}" data-field="strategy">
              ${['consistent-hashing', 'round-robin', 'sticky-sessions'].map((s) => `<option value="${s}" ${g.strategy === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </label>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  function addGroup(name, filter) {
    state.groups.push({
      id: uid(),
      name: name || '新节点组',
      type: 'url-test',
      sourceRef: 'all',
      filter: filter || '',
      exclude: '',
      sort: 'none',
      testUrl: 'https://www.gstatic.com/generate_204',
      interval: 300,
      tolerance: 50,
      lazy: true,
    });
    renderGroups();
    persist();
    scheduleGenerate();
  }

  function deleteGroup(id) {
    const g = state.groups.find((x) => x.id === id);
    if (!g) return;
    state.groups = state.groups.filter((x) => x.id !== id);
    state.policies.forEach((p) => { p.members = (p.members || []).filter((m) => m !== g.name); });
    renderGroups();
    renderPolicies();
    persist();
    scheduleGenerate();
  }

  /* ---------------- policies ---------------- */

  function renderPolicies() {
    const box = $('#policies-list');
    const groupNames = state.groups.map((g) => g.name).filter(Boolean);
    const policyNames = state.policies.map((p) => p.name).filter(Boolean);

    box.innerHTML = state.policies.map((p) => {
      const members = p.members || [];
      const chips = members.map((m, i) => {
        const special = m.startsWith('@') || ['DIRECT', 'REJECT', 'PASS'].includes(m);
        const label = m === '@node-groups' ? '⟨所有节点组⟩' : m === '@all-groups' ? '⟨全部组⟩' : m;
        const up = i > 0
          ? `<button data-action="move-member" data-id="${p.id}" data-idx="${i}" data-dir="-1" title="上移（提高优先级）">↑</button>`
          : '';
        const down = i < members.length - 1
          ? `<button data-action="move-member" data-id="${p.id}" data-idx="${i}" data-dir="1" title="下移（降低优先级）">↓</button>`
          : '';
        return `<span class="chip ${special ? 'special' : ''}">${esc(label)}${up}${down}<button data-action="del-member" data-id="${p.id}" data-idx="${i}" title="移除">✕</button></span>`;
      }).join('');

      const opts = [];
      opts.push('<optgroup label="特殊">');
      opts.push('<option value="@node-groups">⟨所有节点组⟩</option>');
      opts.push('<option value="@all-groups">⟨全部组⟩</option>');
      opts.push('<option value="DIRECT">DIRECT</option>');
      opts.push('<option value="REJECT">REJECT</option>');
      opts.push('<option value="PASS">PASS</option>');
      opts.push('</optgroup>');
      if (groupNames.length) {
        opts.push('<optgroup label="节点组">');
        groupNames.forEach((n) => opts.push(`<option value="${esc(n)}">${esc(n)}</option>`));
        opts.push('</optgroup>');
      }
      const others = policyNames.filter((n) => n !== p.name);
      if (others.length) {
        opts.push('<optgroup label="策略组">');
        others.forEach((n) => opts.push(`<option value="${esc(n)}">${esc(n)}</option>`));
        opts.push('</optgroup>');
      }

      const isAuto = ['url-test', 'fallback', 'load-balance'].includes(p.type);
      return `
      <div class="item" data-policy="${p.id}">
        <div class="item-head">
          <span class="dot"></span>
          <span class="item-title">${esc(p.name)}</span>
          <span class="item-sub">${esc(p.type)}</span>
          <div class="item-actions">
            <button class="icon-btn" data-action="del-policy" data-id="${p.id}" title="删除">✕</button>
          </div>
        </div>
        <div class="grid">
          <label class="field"><span>组名</span><input type="text" data-scope="policy" data-id="${p.id}" data-field="name" value="${esc(p.name)}"></label>
          <label class="field"><span>类型</span>
            <select data-scope="policy" data-id="${p.id}" data-field="type">
              ${['select', 'url-test', 'fallback', 'load-balance'].map((t) => `<option value="${t}" ${p.type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </label>
          ${isAuto ? `
          <label class="field"><span>测速地址</span><input type="text" data-scope="policy" data-id="${p.id}" data-field="testUrl" value="${esc(p.testUrl || 'https://www.gstatic.com/generate_204')}"></label>
          <label class="field"><span>间隔 <em>秒</em></span><input type="number" data-scope="policy" data-id="${p.id}" data-field="interval" value="${esc(p.interval || 300)}"></label>` : ''}
        </div>
        <div style="margin-top:10px">
          <div class="chips">${chips || '<span style="color:var(--muted-2);font-size:12px">还没有成员</span>'}</div>
          <div class="chip-add">
            <select data-add-member="${p.id}">${opts.join('')}</select>
            <button class="btn small" data-action="add-member" data-id="${p.id}">添加</button>
          </div>
        </div>
      </div>`;
    }).join('');
  }

  function addPolicy() {
    state.policies.push({
      id: uid(),
      name: '新策略组',
      type: 'select',
      members: ['DIRECT'],
      testUrl: 'https://www.gstatic.com/generate_204',
      interval: 300,
      tolerance: 50,
    });
    renderPolicies();
    persist();
    scheduleGenerate();
  }

  /* ---------------- dns / rules ---------------- */

  function renderDns() {
    $$('#dns-presets button').forEach((b) => {
      b.classList.toggle('on', b.dataset.dnsPreset === (state.dns.preset || 'antileak'));
    });
    const off = state.dns.preset === 'off';
    $('#dns-body').style.display = off ? 'none' : '';
    $$('#dns-body [data-path]').forEach((el) => {
      const v = getPath(state, el.dataset.path);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.dataset.list) el.value = Array.isArray(v) ? v.join('\n') : (v || '');
      else el.value = v === undefined || v === null ? '' : v;
    });
  }

  function applyDnsPreset(preset) {
    state.dns.preset = preset;
    if (preset === 'antileak') {
      state.dns.enable = true;
      state.dns.enhancedMode = 'fake-ip';
      state.dns.respectRules = true;
      state.dns.ipv6 = false;
      state.tun.dnsHijack = true;
    } else if (preset === 'redir') {
      state.dns.enable = true;
      state.dns.enhancedMode = 'redir-host';
      state.dns.respectRules = false;
      state.tun.dnsHijack = true;
    } else {
      state.dns.enable = false;
    }
    renderDns();
    persist();
    scheduleGenerate();
  }

  function renderRulePresets() {
    $('#rule-presets').innerHTML = Object.entries(SG.RULE_PRESETS).map(([k, v]) =>
      `<button data-rule-preset="${k}" class="${state.rules.preset === k ? 'on' : ''}">${esc(v.label)}</button>`
    ).join('');
  }

  function applyRulePreset(k) {
    const p = SG.RULE_PRESETS[k];
    if (!p) return;
    state.rules.preset = k;
    state.rules.text = p.text;
    $('#rules-text').value = p.text;
    renderRulePresets();
    persist();
    scheduleGenerate();
  }

  /* ---------------- generate ---------------- */

  let lastYaml = '';

  function generate() {
    const preset = SG.RULE_PRESETS[state.rules.preset];
    let res;
    try {
      res = SG.buildConfig(state, { presetRules: preset ? preset.text : '' });
    } catch (e) {
      $('#yaml-out').textContent = '# 生成失败\n# ' + e.message;
      return;
    }
    lastYaml = res.yaml;
    $('#yaml-out').textContent = res.yaml;
    $('#preview-size').textContent = (new Blob([res.yaml]).size / 1024).toFixed(1) + ' KB · ' + res.yaml.split('\n').length + ' 行';

    $('#stat-nodes').textContent = res.stats.nodes;
    $('#stat-providers').textContent = res.stats.providers;
    $('#stat-groups').textContent = res.stats.groups;
    $('#stat-rules').textContent = res.stats.rules;

    const errors = res.issues.filter((i) => i.level === 'error');
    const warns = res.issues.filter((i) => i.level === 'warn');
    const box = $('#issues');
    if (!errors.length && !warns.length) {
      box.innerHTML = '<div class="issue ok">✓ 校验通过，可直接交给内核运行</div>';
    } else {
      box.innerHTML = errors.map((i) => `<div class="issue error">✗ ${esc(i.msg)}</div>`).join('') +
        warns.map((i) => `<div class="issue warn">! ${esc(i.msg)}</div>`).join('');
    }
  }

  /* ---------------- 新手引导：一键生成 ---------------- */

  // 向导内部暂存：step 2 下载时不再重新算一遍
  let wzPending = null;

  function openWizard() {
    const box = $('#wizard');
    if (!box) return;
    box.hidden = false;
    wzGoStep(1);
    wzPending = null;
    const err = $('#wz-err');
    if (err) { err.hidden = true; err.textContent = ''; }
    // 已经在用某个订阅的时候，把地址带进来省得重敲
    const urlInput = $('#wz-url');
    if (urlInput && !urlInput.value && state.subs.length === 1 && state.subs[0].url) {
      urlInput.value = state.subs[0].url;
      if ($('#wz-name')) $('#wz-name').value = state.subs[0].name || '';
    }
    setTimeout(() => { if (urlInput) urlInput.focus(); }, 30);
  }

  function closeWizard() {
    const box = $('#wizard');
    if (box) box.hidden = true;
    wzPending = null;
  }

  function wzGoStep(n) {
    $$('#wizard .wz-body').forEach((p) => { p.hidden = Number(p.dataset.pane) !== n; });
    $$('#wizard .wz-steps li').forEach((li) => {
      li.classList.toggle('on', Number(li.dataset.step) === n);
      li.classList.toggle('done', Number(li.dataset.step) < n);
    });
    // 回到第 1 步时把上次的错误清掉，不然改完链接还挂着一行红的
    if (n === 1) {
      const err = $('#wz-err');
      if (err) { err.hidden = true; err.textContent = ''; }
    }
  }

  function wzError(msg) {
    const el = $('#wz-err');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }

  async function wizardGo() {
    const url = ($('#wz-url').value || '').trim();
    const mode = $('#wz-mode').value;
    const name = ($('#wz-name').value || '').trim() || '我的机场';

    if (!/^https?:\/\//i.test(url)) {
      wzError('订阅地址必须以 http:// 或 https:// 开头');
      return;
    }

    const errBox = $('#wz-err');
    if (errBox) { errBox.hidden = true; errBox.textContent = ''; }

    const goBtn = $('[data-action="wizard-go"]');
    if (goBtn) { goBtn.disabled = true; goBtn.textContent = '处理中…'; }

    try {
      let nodes = [];
      let regions = [];

      if (mode === 'inline') {
        // inline 要真去拉一次。跨域挂了就给出明确建议，不静默失败。
        let fetchUrl = url;
        if (state.proxy && state.proxy.includes('{url}')) {
          fetchUrl = state.proxy.replace('{url}', encodeURIComponent(url));
        }
        try {
          const resp = await fetch(fetchUrl, { redirect: 'follow' });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          const text = await resp.text();
          const res = SG.parseSubscription(text);
          if (!res.ok || !res.nodes.length) throw new Error(res.message || '没解析出节点');
          nodes = res.nodes;
        } catch (e) {
          const cross = /Failed to fetch|NetworkError|Load failed/i.test(e.message);
          wzError(cross
            ? '浏览器跨域被拦，拿不到订阅内容。把「拉取方式」改成 provider 再试 —— 由内核自己拉，不受这个限制。'
            : '拉取失败：' + e.message);
          return;
        }
        regions = SG.detectRegions(nodes.map((n) => n.name)).map((r) => r.name);
      }

      const res = SG.applyQuickSetup(url, { mode, name, nodes, regions });
      if (!res.ok) { wzError(res.message); return; }

      // 先用一份临时状态算 YAML，确认能过校验再让用户落地
      const built = SG.buildConfig(res.state, { presetRules: res.state.rules.text });
      const errors = built.issues.filter((i) => i.level === 'error');
      if (errors.length) {
        wzError('生成的配置有错误：' + errors.map((i) => i.msg).join('；'));
        return;
      }

      wzPending = { res, built };
      renderWzResult(res, built);
      wzGoStep(2);
    } catch (e) {
      wzError('出错了：' + e.message);
    } finally {
      if (goBtn) { goBtn.disabled = false; goBtn.textContent = '生成配置 →'; }
    }
  }

  function renderWzResult(res, built) {
    const box = $('#wz-result');
    if (!box) return;
    const s = built.stats;
    const providerMode = res.mode === 'provider';
    const warns = built.issues.filter((i) => i.level === 'warn');

    const nodeLine = providerMode
      ? `<span class="ok">provider 模式</span> · 节点由内核运行时从订阅拉取（生成时 0 个内联节点属正常）`
      : `<span class="ok">${s.nodes} 个节点已写入配置</span>`;

    box.innerHTML = `
      <div class="wz-stat">
        <div><b>${s.nodes}</b><span>内联节点</span></div>
        <div><b>${s.providers}</b><span>订阅源</span></div>
        <div><b>${s.groups}</b><span>策略组</span></div>
        <div><b>${s.rules}</b><span>规则</span></div>
      </div>
      <div class="wz-line">${nodeLine}</div>
      ${res.regions.length
        ? `<div class="wz-line">地区组：${res.regions.map((n) => `<span class="tag">${esc(n)}</span>`).join('')}</div>`
        : `<div class="wz-line muted">${providerMode
          ? '未生成地区组，只走「🚀 节点选择」直通全部节点。想要地区分组，去「节点组」页手动加。'
          : '节点名里没识别出地区，只生成了总入口组。'}</div>`}
      <div class="wz-line">
        DNS：fake-ip + respect-rules · TUN：开启且劫持 53 端口 · 规则：均衡预设
      </div>
      ${warns.length ? `<div class="wz-warn">${warns.slice(0, 4).map((i) => esc(i.msg)).join('<br>')}</div>` : ''}
      <details class="wz-peek"><summary>看一眼生成的 YAML（前 40 行）</summary>
        <pre>${esc(built.yaml.split('\n').slice(0, 40).join('\n'))}</pre>
      </details>
    `;
  }

  function wizardDownload() {
    if (!wzPending) return;
    const { built } = wzPending;
    const name = (state.output && state.output.filename) || 'config.yaml';
    download(name, built.yaml);
    toast('已下载 ' + name);
  }

  function wizardApply() {
    if (!wzPending) return;
    const { res } = wzPending;
    // 用向导结果替换当前状态，然后整页重渲染。比逐项打补丁可靠。
    state = res.state;
    SG.save(state);
    fillStaticFields();
    renderSubs();
    renderNodes();
    renderGroups();
    renderPolicies();
    renderDns();
    renderRulePresets();
    generate();
    closeWizard();
    toast('已应用，可以继续微调');
  }

  /* ---------------- actions ---------------- */

  function download(filename, content, type) {
    const blob = new Blob([content], { type: type || 'text/yaml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  async function copyYaml() {
    if (!lastYaml) return;
    try {
      await navigator.clipboard.writeText(lastYaml);
      toast('YAML 已复制');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = lastYaml;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast('YAML 已复制');
    }
  }

  function shareLink() {
    const code = SG.encodeShare(state);
    const url = location.origin + location.pathname + '#c=' + code;
    history.replaceState(null, '', '#c=' + code);
    if (url.length > 8000) {
      toast('配置较大，链接可能被浏览器或平台截断，建议导出工程', true);
    }
    navigator.clipboard.writeText(url).then(() => toast('分享链接已复制'), () => toast('链接已写入地址栏'));
  }

  function exportJson() {
    download('seagull-project.json', JSON.stringify(state, null, 2), 'application/json');
  }

  function importJsonFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      try {
        const obj = JSON.parse(text);
        if (!obj || typeof obj !== 'object') throw new Error('不是有效的工程文件');
        state = SG.migrate(obj);
        SG.save(state);
        refreshAll();
        toast('工程已导入');
      } catch (e) {
        // 当作节点文本解析
        const res = SG.parseSubscription(text);
        if (res.ok && res.nodes.length) {
          res.nodes.forEach((cfg) => state.nodes.push({ id: uid(), subId: 'manual', name: cfg.name, enabled: true, config: cfg }));
          renderNodes(); renderGroups(); persist(); scheduleGenerate();
          toast(`已作为节点导入 ${res.nodes.length} 个`);
        } else {
          toast('导入失败：' + e.message, true);
        }
      }
    };
    reader.readAsText(file);
  }

  function refreshAll() {
    fillStaticFields();
    renderSubs();
    renderNodes();
    renderGroups();
    renderPolicies();
    renderDns();
    renderRulePresets();
    generate();
  }

  /* ---------------- events ---------------- */

  function bindEvents() {
    // 静态字段
    $$('[data-path]').forEach((el) => {
      el.addEventListener('input', () => applyPath(el));
      el.addEventListener('change', () => applyPath(el));
    });

    // 列表字段（input 与 change 都走同一套，避免个别控件只触发 change）
    function handleScopedField(el) {
      if (!el.dataset || !el.dataset.scope) return false;
      const { scope, id, field } = el.dataset;
      const list = scope === 'sub' ? state.subs : scope === 'group' ? state.groups : state.policies;
      const item = list.find((x) => x.id === id);
      if (!item) return false;
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'number') v = Number(v) || 0;

      if (field === 'name' && (scope === 'group' || scope === 'policy')) {
        // 名字变了要同步所有策略组成员里的引用。用上一帧的 item.name 做增量映射，
        // 这样连续输入每个字符都能正确接上，且不会重渲染打断输入。
        const oldName = item.name;
        const newName = String(v).trim();
        item.name = newName;
        if (oldName && newName && oldName !== newName) {
          state.policies.forEach((p) => {
            p.members = (p.members || []).map((m) => (m === oldName ? newName : m));
          });
        }
        const card = el.closest('.item');
        const title = card && card.querySelector('.item-title');
        if (title) title.textContent = newName || '未命名';
      } else {
        item[field] = v;
        if (field === 'name') {
          const card = el.closest('.item');
          const title = card && card.querySelector('.item-title');
          if (title) title.textContent = v || '未命名订阅';
        }
      }

      persist();
      scheduleGenerate();
      return true;
    }

    $('#content').addEventListener('input', (e) => handleScopedField(e.target));

    // 结构性变化（change 后重渲染）
    $('#content').addEventListener('change', (e) => {
      const el = e.target;
      handleScopedField(el);
      const { scope, field } = el.dataset;
      if (!scope) return;
      if (scope === 'sub' && field === 'mode') { renderSubs(); scheduleGenerate(); }
      if (scope === 'group' && (field === 'type' || field === 'sourceRef')) { renderGroups(); scheduleGenerate(); }
      if (scope === 'policy' && field === 'type') { renderPolicies(); scheduleGenerate(); }
    });

    // 改名后刷新依赖旧名的展示（chips / 组卡片标题）。此时已 blur，重渲染安全。
    $('#content').addEventListener('change', (e) => {
      const el = e.target;
      if (el.dataset.field !== 'name') return;
      const { scope } = el.dataset;
      if (scope === 'policy') { renderPolicies(); persist(); scheduleGenerate(); }
      else if (scope === 'group') { renderPolicies(); renderGroups(); persist(); scheduleGenerate(); }
    });

    // 节点勾选
    $('#nodes-list').addEventListener('change', (e) => {
      const id = e.target.dataset.node;
      if (!id) return;
      const n = state.nodes.find((x) => x.id === id);
      if (n) n.enabled = e.target.checked;
      persist();
      scheduleGenerate();
    });

    $('#node-search').addEventListener('input', renderNodes);
    $('#node-sub-filter').addEventListener('change', renderNodes);

    // 点击委托
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      switch (action) {
        case 'add-sub': addSub(false); break;
        case 'add-sub-demo': addSub(true); break;
        case 'del-sub': deleteSub(id); break;
        case 'fetch-sub': fetchSub(id); break;
        case 'add-manual-nodes': addManualNodes(); break;
        case 'del-node': {
          state.nodes = state.nodes.filter((n) => n.id !== id);
          renderNodes(); renderGroups(); persist(); scheduleGenerate();
          break;
        }
        case 'clear-nodes': {
          if (!state.nodes.length) break;
          if (!confirm('清空全部内联节点？订阅本身不会被删除。')) break;
          state.nodes = [];
          renderNodes(); renderGroups(); persist(); scheduleGenerate();
          break;
        }
        case 'toggle-all-nodes': {
          const list = nodeFilter();
          const allOn = list.every((n) => n.enabled !== false);
          list.forEach((n) => { n.enabled = !allOn; });
          renderNodes(); persist(); scheduleGenerate();
          break;
        }
        case 'add-group': addGroup(); break;
        case 'quick-group': addGroup(btn.dataset.name, btn.dataset.filter); break;
        case 'add-all-preset-groups': {
          SG.GROUP_PRESETS.forEach((g) => {
            if (!state.groups.some((x) => x.name === g.name)) addGroup(g.name, g.filter);
          });
          break;
        }
        case 'del-group': deleteGroup(id); break;
        case 'add-policy': addPolicy(); break;
        case 'del-policy': {
          const p = state.policies.find((x) => x.id === id);
          state.policies = state.policies.filter((x) => x.id !== id);
          if (p) state.policies.forEach((q) => { q.members = (q.members || []).filter((m) => m !== p.name); });
          renderPolicies(); persist(); scheduleGenerate();
          break;
        }
        case 'reset-policies': {
          if (!confirm('恢复默认策略组？自定义的组会被覆盖。')) break;
          state.policies = JSON.parse(JSON.stringify(SG.DEFAULT_POLICIES)).map((p) => Object.assign({ id: uid() }, p));
          renderPolicies(); persist(); scheduleGenerate();
          break;
        }
        case 'add-member': {
          const p = state.policies.find((x) => x.id === id);
          const sel = $(`[data-add-member="${id}"]`);
          if (!p || !sel) break;
          const v = sel.value;
          p.members = p.members || [];
          if (!p.members.includes(v)) p.members.push(v);
          renderPolicies(); persist(); scheduleGenerate();
          break;
        }
        case 'del-member': {
          const p = state.policies.find((x) => x.id === id);
          const idx = Number(btn.dataset.idx);
          if (!p) break;
          p.members.splice(idx, 1);
          renderPolicies(); persist(); scheduleGenerate();
          break;
        }
        case 'move-member': {
          const p = state.policies.find((x) => x.id === id);
          if (!p || !Array.isArray(p.members)) break;
          const i = Number(btn.dataset.idx);
          const j = i + Number(btn.dataset.dir);
          if (i < 0 || i >= p.members.length || j < 0 || j >= p.members.length) break;
          const [m] = p.members.splice(i, 1);
          p.members.splice(j, 0, m);
          renderPolicies(); persist(); scheduleGenerate();
          break;
        }
        case 'copy': copyYaml(); break;
        case 'open-wizard': openWizard(); break;
        case 'close-wizard': closeWizard(); break;
        case 'wizard-go': wizardGo(); break;
        case 'wizard-back': wzGoStep(1); break;
        case 'wizard-download': wizardDownload(); break;
        case 'wizard-apply': wizardApply(); break;
        case 'download': {
          generate();
          download(state.output.filename || 'config.yaml', lastYaml);
          break;
        }
        case 'share': shareLink(); break;
        case 'export-json': exportJson(); break;
        case 'import-json': $('#file-input').click(); break;
        default: break;
      }
    });

    // DNS 预设
    $('#dns-presets').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dns-preset]');
      if (b) applyDnsPreset(b.dataset.dnsPreset);
    });

    // 规则预设
    $('#rule-presets').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rule-preset]');
      if (b) applyRulePreset(b.dataset.rulePreset);
    });

    // 文件导入
    $('#file-input').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (f) importJsonFile(f);
      e.target.value = '';
    });

    // 拖拽导入
    document.addEventListener('dragover', (e) => { e.preventDefault(); });
    document.addEventListener('drop', (e) => {
      e.preventDefault();
      const f = e.dataTransfer && e.dataTransfer.files[0];
      if (f) importJsonFile(f);
    });

    // 导航高亮
    const sections = $$('.content section.card');
    const links = $$('.nav-item');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const id = en.target.id;
        links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === '#' + id));
      });
    }, { rootMargin: '-70px 0px -70% 0px', threshold: 0 });
    sections.forEach((s) => io.observe(s));

    // 快捷键
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        generate();
        download(state.output.filename || 'config.yaml', lastYaml);
      }
    });

    // 向导：回车直接下一步，Esc 关闭
    const wz = $('#wizard');
    if (wz) {
      wz.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') {
          e.preventDefault();
          wizardGo();
        }
        if (e.key === 'Escape') closeWizard();
      });
      // 点遮罩空白处关闭，点面板内部不关
      wz.addEventListener('click', (e) => {
        if (e.target === wz) closeWizard();
      });
    }
  }

  /* ---------------- boot ---------------- */

  fillStaticFields();
  renderGroupPresets();
  renderSubs();
  renderNodes();
  renderGroups();
  renderPolicies();
  renderDns();
  renderRulePresets();
  bindEvents();
  generate();

  // 首次访问给点引导
  if (!state.subs.length && !state.nodes.length) {
    setTimeout(() => toast('从「机场订阅」开始，或先点「填充示例」'), 600);
  }
})();
