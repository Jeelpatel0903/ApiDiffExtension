/**
 * panel.js — Main DevTools Panel Controller
 * Handles state, message listening, diff computation, and UI rendering.
 */

// ── State ──────────────────────────────────────────────────────────────────
const state = {
  requests:       [],        // All captured requests
  selectedIds:    [],        // [leftId, rightId] for comparison
  activeRequestId: null,     // Single selected for details
  captureEnabled: true,
  currentDiff:    null,      // Latest diff result
  environments:   [],        // User-configured envs
  savedDiffs:     [],
  filterMethod:   'ALL',
  filterStatus:   'ALL',
  filterSearch:   '',
  selectMode:     false,
  timingChart:    null,
  settings: {
    ignorePaths: ['updatedAt', 'createdAt', 'requestId', 'timestamp', 'date'],
  },
};

// ── Storage helpers (inline — panel can't import ES modules easily) ─────────
function storageGet(keys) {
  return new Promise((r) => chrome.storage.local.get(keys, r));
}
function storageSet(data) {
  return new Promise((r) => chrome.storage.local.set(data, r));
}

async function loadFromStorage() {
  const data = await storageGet(['capturedRequests', 'environments', 'savedDiffs', 'settings']);
  state.requests     = data.capturedRequests || [];
  state.environments = data.environments     || [];
  state.savedDiffs   = data.savedDiffs       || [];
  if (data.settings) state.settings = { ...state.settings, ...data.settings };
}

async function persistRequests() {
  await storageSet({ capturedRequests: state.requests.slice(-500) });
}

async function persistEnvironments() {
  await storageSet({ environments: state.environments });
}

async function persistSavedDiffs() {
  await storageSet({ savedDiffs: state.savedDiffs });
}

// ── Toast ──────────────────────────────────────────────────────────────────
function toast(msg, type = 'info', duration = 2500) {
  const wrap = document.getElementById('toast-wrap');
  const el   = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => { el.remove(); }, duration);
}

// ── Environment detection (inline) ────────────────────────────────────────
const BUILT_INS = [
  { id: 'bi_local',   name: 'Local',   urlPattern: 'localhost',    color: '#a78bfa' },
  { id: 'bi_local2',  name: 'Local',   urlPattern: '127.0.0.1',    color: '#a78bfa' },
  { id: 'bi_stg',     name: 'Staging', urlPattern: '*.staging.*',  color: '#fbbf24' },
  { id: 'bi_stg2',    name: 'Staging', urlPattern: '*-staging.*',   color: '#fbbf24' },
  { id: 'bi_prev',    name: 'Preview', urlPattern: '*.vercel.app', color: '#60a5fa' },
  { id: 'bi_prev2',   name: 'Preview', urlPattern: '*.netlify.app',color: '#60a5fa' },
  { id: 'bi_dev',     name: 'Dev',     urlPattern: '*.dev.*',       color: '#34d399' },
];

function patRegex(p) {
  return new RegExp(p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'), 'i');
}

function detectEnv(url) {
  const all = [...state.environments, ...BUILT_INS];
  try {
    const host = new URL(url).hostname;
    for (const e of all) {
      if (patRegex(e.urlPattern).test(host)) return e;
    }
  } catch {}
  return null;
}

// ── Message listener — receives captures from devtools.js ─────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== 'REQUEST_CAPTURED') return;
  if (!state.captureEnabled) return;

  const req = msg.payload;
  const env = detectEnv(req.url);
  req.envId   = env?.id   || null;
  req.envName = env?.name || null;
  req.envColor= env?.color|| null;

  state.requests.push(req);
  persistRequests();
  renderRequestList();
  updateTopBar();
});

// ── Rendering — Top Bar ────────────────────────────────────────────────────
function updateTopBar() {
  document.getElementById('req-count').textContent = state.requests.length;
  const vis = getFilteredRequests().length;
  document.getElementById('visible-count').textContent = vis;

  const toggle = document.getElementById('capture-toggle');
  const label  = document.getElementById('capture-label');
  if (state.captureEnabled) {
    toggle.classList.remove('paused');
    label.textContent = 'Capturing';
  } else {
    toggle.classList.add('paused');
    label.textContent = 'Paused';
  }
}

// ── Filtering ─────────────────────────────────────────────────────────────
function getFilteredRequests() {
  return state.requests.filter((r) => {
    const matchMethod = state.filterMethod === 'ALL' || r.method === state.filterMethod;
    const statusClass = Math.floor(r.status / 100) + 'xx';
    const matchStatus = state.filterStatus === 'ALL' || statusClass === state.filterStatus;
    const matchSearch = !state.filterSearch || r.url.toLowerCase().includes(state.filterSearch.toLowerCase());
    return matchMethod && matchStatus && matchSearch;
  });
}

// ── Rendering — Request List ───────────────────────────────────────────────
function renderRequestList() {
  const list    = document.getElementById('request-list');
  const empty   = document.getElementById('empty-requests');
  const filtered = getFilteredRequests();

  document.getElementById('visible-count').textContent = filtered.length;

  if (filtered.length === 0) {
    empty.style.display = 'flex';
    // Remove all items except empty state
    [...list.querySelectorAll('.request-item')].forEach(e => e.remove());
    return;
  }
  empty.style.display = 'none';

  // Build new elements and diff into DOM for performance
  const existing = new Map([...list.querySelectorAll('.request-item')].map(el => [el.dataset.id, el]));
  const toKeep   = new Set();

  filtered.slice().reverse().forEach((req) => {
    toKeep.add(req.id);
    if (existing.has(req.id)) return; // already rendered

    const el = document.createElement('div');
    el.className = 'request-item' +
      (state.selectedIds.includes(req.id) ? ' selected' : '') +
      (req.replayed ? ' replayed' : '');
    el.dataset.id = req.id;

    const statusClass = Math.floor(req.status / 100);
    const urlObj = (() => { try { return new URL(req.url); } catch { return { pathname: req.url, hostname: '' }; } })();
    const pathname = urlObj.pathname || req.url;

    el.innerHTML = `
      <div class="req-row1">
        <span class="method-badge method-${req.method}">${req.method}</span>
        <span class="req-url" title="${req.url}">${pathname}</span>
        <span class="status-code status-${statusClass}xx">${req.status}</span>
      </div>
      <div class="req-row2">
        ${req.envName ? `<span class="env-badge" style="background:${req.envColor}22;color:${req.envColor};border:1px solid ${req.envColor}55">${req.envName}</span>` : ''}
        <span class="req-timing">${req.timing}ms</span>
        <span class="req-time">${new Date(req.timestamp).toLocaleTimeString()}</span>
      </div>
    `;

    el.addEventListener('click', (e) => onRequestClick(req.id, e));
    list.insertBefore(el, list.firstChild);
    if (list.firstChild !== empty) list.insertBefore(el, empty.nextSibling);
  });

  // Remove stale items
  existing.forEach((el, id) => {
    if (!toKeep.has(id)) el.remove();
  });

  // Update selection highlights
  list.querySelectorAll('.request-item').forEach((el) => {
    el.classList.toggle('selected', state.selectedIds.includes(el.dataset.id));
  });
}

// ── Request click handler ─────────────────────────────────────────────────
function onRequestClick(id, evt) {
  if (state.selectMode || evt.ctrlKey || evt.metaKey) {
    // Multi-select mode: pick up to 2
    const idx = state.selectedIds.indexOf(id);
    if (idx >= 0) {
      state.selectedIds.splice(idx, 1);
    } else {
      if (state.selectedIds.length >= 2) state.selectedIds.shift();
      state.selectedIds.push(id);
    }
    renderRequestList();
    if (state.selectedIds.length === 2) {
      document.getElementById('btn-compare').disabled = false;
    }
  } else {
    // Single select — show details
    state.activeRequestId = id;
    state.selectedIds = [id];
    renderRequestList();
    showRequestDetails(id);
  }

  updateReplayControls();
}

// ── Request Details ───────────────────────────────────────────────────────
function showRequestDetails(id) {
  const req = state.requests.find((r) => r.id === id);
  if (!req) return;

  document.getElementById('details-empty').style.display = 'none';
  document.getElementById('details-body').style.display  = 'block';

  document.getElementById('d-url').textContent    = req.url;
  document.getElementById('d-url').title          = req.url;
  document.getElementById('d-method').textContent = req.method;
  document.getElementById('d-status').textContent = req.status;
  document.getElementById('d-env').textContent    = req.envName || '— undetected —';
  document.getElementById('d-time').textContent   = new Date(req.timestamp).toLocaleString();

  // Timing bar
  const timing = req.timing || 0;
  const bar    = document.getElementById('timing-bar');
  const label  = document.getElementById('timing-label');
  const thresh = document.getElementById('timing-threshold');
  const maxT   = 3000;
  const pct    = Math.min((timing / maxT) * 100, 100);
  bar.style.width = pct + '%';
  label.textContent = `${timing}ms`;
  if (timing > 3000)      { bar.className = 'timing-bar-fill timing-slow'; thresh.textContent = '● Slow (>3s)'; }
  else if (timing > 1000) { bar.className = 'timing-bar-fill timing-warn'; thresh.textContent = '● Moderate (>1s)'; }
  else                    { bar.className = 'timing-bar-fill timing-ok';   thresh.textContent = '● Fast'; }

  // Response preview
  document.getElementById('response-preview').textContent =
    JSON.stringify(req.body, null, 2).slice(0, 2000);

  // Timing chart — show trend for same endpoint
  const sameEndpoint = state.requests
    .filter((r) => { try { return new URL(r.url).pathname === new URL(req.url).pathname; } catch { return false; } })
    .slice(-10);

  const chartSection = document.getElementById('timing-chart-section');
  if (sameEndpoint.length > 1) {
    chartSection.style.display = 'block';
    renderTimingChart(sameEndpoint);
  } else {
    chartSection.style.display = 'none';
  }

  updateReplayControls();
}

// ── Timing Chart ──────────────────────────────────────────────────────────
function renderTimingChart(requests) {
  const canvas = document.getElementById('timing-chart');
  if (state.timingChart) state.timingChart.destroy();

  state.timingChart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: requests.map((r) => new Date(r.timestamp).toLocaleTimeString()),
      datasets: [{
        label: 'Response Time (ms)',
        data: requests.map((r) => r.timing),
        backgroundColor: requests.map((r) =>
          r.timing > 3000 ? 'rgba(239,68,68,0.7)' :
          r.timing > 1000 ? 'rgba(245,158,11,0.7)' :
                            'rgba(34,197,94,0.7)'
        ),
        borderRadius: 3,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#64748b', font: { size: 9 } }, grid: { color: '#373d4e' } },
        y: { ticks: { color: '#64748b', font: { size: 9 } }, grid: { color: '#373d4e' } },
      }
    }
  });
}

// ── Diff Computation ──────────────────────────────────────────────────────
function computeAndRenderDiff(leftId, rightId) {
  const left  = state.requests.find((r) => r.id === leftId);
  const right = state.requests.find((r) => r.id === rightId);
  if (!left || !right) return;

  const jsonPath    = document.getElementById('jsonpath-input').value.trim();
  const ignorePaths = document.getElementById('ignore-paths-input').value
    .split(',').map((s) => s.trim()).filter(Boolean);

  const result = window.DiffEngine.computeDiff(left.body, right.body, {
    jsonPath,
    ignorePaths: [...ignorePaths, ...state.settings.ignorePaths],
  });

  state.currentDiff = { result, left, right };
  renderDiff(result, left, right);
}

function renderDiff(result, left, right) {
  const { delta, html, summary, hasDiff, schemaDrift } = result;

  // Labels
  const shortUrl = (r) => { try { return new URL(r.url).pathname; } catch { return r.url; } };
  document.getElementById('diff-left-label').textContent  = `${shortUrl(left)} (${left.envName || '?'})`;
  document.getElementById('diff-right-label').textContent = `${shortUrl(right)} (${right.envName || '?'})`;

  // Summary chips
  document.getElementById('chip-no-diff').style.display = hasDiff ? 'none' : '';
  ['added', 'removed', 'changed'].forEach((t) => {
    const chip = document.getElementById(`chip-${t}`);
    chip.style.display = hasDiff && summary[t] > 0 ? '' : 'none';
    if (hasDiff) document.getElementById(`cnt-${t}`).textContent = summary[t];
  });

  // Diff stat badge
  document.getElementById('diff-stat').style.display = hasDiff ? '' : 'none';

  // Diff output
  const placeholder = document.getElementById('diff-placeholder');
  const output      = document.getElementById('diff-output');
  placeholder.style.display = 'none';
  output.style.display = 'block';

  if (!hasDiff) {
    output.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-muted)">
      <div style="font-size:40px;margin-bottom:10px">✅</div>
      <div style="font-size:14px;color:var(--text-secondary);font-weight:600">No Differences Found</div>
      <div style="font-size:12px;margin-top:6px">Both responses are identical</div>
    </div>`;
  } else {
    output.innerHTML = html;
  }

  // Schema drift
  const driftSection = document.getElementById('schema-drift-section');
  const driftList    = document.getElementById('drift-list');
  if (schemaDrift && schemaDrift.length > 0) {
    driftSection.style.display = 'block';
    driftList.innerHTML = schemaDrift.map((d) => `
      <div class="drift-item">
        <span class="drift-path">${d.path}</span>
        <span class="drift-type drift-${d.issue}">${
          d.issue === 'type_change' ? `${d.from} → ${d.to}` : d.issue
        }</span>
      </div>
    `).join('');
  } else {
    driftSection.style.display = 'none';
  }

  // Enable export buttons
  ['json', 'md', 'pdf', 'copy'].forEach((t) => {
    document.getElementById(`btn-export-${t}`)?.removeAttribute('disabled');
  });
  document.getElementById('btn-copy-diff')?.removeAttribute('disabled');
}

// ── Replay Controls ───────────────────────────────────────────────────────
function updateReplayControls() {
  const req = state.requests.find((r) => r.id === state.activeRequestId);
  const btn = document.getElementById('btn-replay');
  btn.disabled = !req;

  // Populate env selector
  const sel = document.getElementById('replay-env-select');
  sel.innerHTML = '<option value="">Replay to same URL</option>';
  state.environments.forEach((e) => {
    const opt = document.createElement('option');
    opt.value = e.urlPattern;
    opt.textContent = `Replay to ${e.name} (${e.urlPattern})`;
    sel.appendChild(opt);
  });
}

// ── Env Config Rendering ──────────────────────────────────────────────────
function renderEnvList() {
  const list = document.getElementById('env-list');
  if (state.environments.length === 0) {
    list.innerHTML = '<p style="font-size:11px;color:var(--text-muted);margin-bottom:8px">No custom environments. Using built-in defaults.</p>';
    return;
  }
  list.innerHTML = state.environments.map((e) => `
    <div class="env-item">
      <div class="env-color-dot" style="background:${e.color}"></div>
      <div class="env-info">
        <div class="env-name">${e.name}</div>
        <div class="env-pattern">${e.urlPattern}</div>
      </div>
      <button class="env-delete" data-id="${e.id}" title="Delete">✕</button>
    </div>
  `).join('');

  list.querySelectorAll('.env-delete').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.environments = state.environments.filter((e) => e.id !== btn.dataset.id);
      await persistEnvironments();
      renderEnvList();
      toast('Environment removed', 'info');
    });
  });
}

// ── Saved Diffs Rendering ─────────────────────────────────────────────────
function renderSavedDiffs() {
  const list = document.getElementById('saved-diff-list');
  if (state.savedDiffs.length === 0) {
    list.innerHTML = '<p style="font-size:11px;color:var(--text-muted)">No saved diffs yet.</p>';
    return;
  }
  list.innerHTML = state.savedDiffs.map((d) => `
    <div class="saved-diff-item" data-id="${d.id}">
      <div class="saved-diff-name">${d.name}</div>
      <div class="saved-diff-meta">${new Date(d.createdAt).toLocaleString()} · +${d.summary?.added||0} −${d.summary?.removed||0} ~${d.summary?.changed||0}</div>
    </div>
  `).join('');
}

// ── Event Listeners ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await loadFromStorage();
  renderRequestList();
  renderEnvList();
  renderSavedDiffs();
  updateTopBar();
  updateReplayControls();

  // Preload ignore paths from settings
  document.getElementById('ignore-paths-input').value = state.settings.ignorePaths.join(', ');

  // ── Tab switching
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`)?.classList.add('active');
    });
  });

  // ── Capture toggle
  document.getElementById('capture-toggle').addEventListener('click', () => {
    state.captureEnabled = !state.captureEnabled;
    updateTopBar();
    toast(state.captureEnabled ? 'Capture resumed' : 'Capture paused', 'info');
  });

  // ── Clear requests
  document.getElementById('btn-clear').addEventListener('click', async () => {
    state.requests = [];
    state.selectedIds = [];
    state.currentDiff = null;
    await storageSet({ capturedRequests: [] });
    renderRequestList();
    updateTopBar();
    document.getElementById('diff-output').style.display = 'none';
    document.getElementById('diff-placeholder').style.display = 'flex';
    document.getElementById('diff-stat').style.display = 'none';
    toast('Requests cleared', 'info');
  });

  // ── Compare selected
  document.getElementById('btn-compare').addEventListener('click', () => {
    if (state.selectedIds.length === 2) {
      computeAndRenderDiff(state.selectedIds[0], state.selectedIds[1]);
      // Switch to details tab
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
      document.querySelector('.tab[data-tab="details"]').classList.add('active');
      document.getElementById('tab-details').classList.add('active');
    }
  });

  // ── Apply filter button
  document.getElementById('btn-apply-filter').addEventListener('click', () => {
    if (state.currentDiff) {
      computeAndRenderDiff(state.selectedIds[0], state.selectedIds[1]);
      toast('Filter applied', 'info');
    }
  });

  // ── Method pills
  document.getElementById('method-pills').addEventListener('click', (e) => {
    if (!e.target.classList.contains('pill')) return;
    document.querySelectorAll('#method-pills .pill').forEach((p) => p.classList.remove('active'));
    e.target.classList.add('active');
    state.filterMethod = e.target.dataset.method;
    renderRequestList();
    updateTopBar();
  });

  // ── Status pills
  document.getElementById('status-pills').addEventListener('click', (e) => {
    if (!e.target.classList.contains('pill')) return;
    document.querySelectorAll('#status-pills .pill').forEach((p) => p.classList.remove('active'));
    e.target.classList.add('active');
    state.filterStatus = e.target.dataset.status;
    renderRequestList();
    updateTopBar();
  });

  // ── Search
  document.getElementById('search-input').addEventListener('input', (e) => {
    state.filterSearch = e.target.value;
    renderRequestList();
    updateTopBar();
  });

  // ── Select mode toggle
  document.getElementById('btn-select-mode').addEventListener('click', () => {
    state.selectMode = !state.selectMode;
    const btn = document.getElementById('btn-select-mode');
    btn.style.background = state.selectMode ? 'var(--accent-subtle)' : '';
    btn.style.color      = state.selectMode ? 'var(--accent-hover)'  : '';
    btn.textContent      = state.selectMode ? '✓ Click 2 Requests' : 'Select 2 to Compare';
    toast(state.selectMode ? 'Click two requests to compare' : 'Select mode off', 'info');
  });

  // ── Toggle unchanged in diff
  document.getElementById('btn-show-all-histories').addEventListener('click', () => {
    const hidden = document.querySelector('.jsondiffpatch-unchanged-inner');
    if (hidden) {
      document.querySelectorAll('.jsondiffpatch-unchanged-inner').forEach((el) => {
        el.style.display = el.style.display === 'none' || !el.style.display ? 'block' : 'none';
      });
    }
  });

  // ── Request Replay
  document.getElementById('btn-replay').addEventListener('click', async () => {
    const req = state.requests.find((r) => r.id === state.activeRequestId);
    if (!req) return;

    const targetPattern = document.getElementById('replay-env-select').value;
    const btn = document.getElementById('btn-replay');
    btn.textContent = 'Replaying…';
    btn.disabled = true;

    try {
      const hostname = targetPattern && !targetPattern.includes('*') ? targetPattern : null;
      const result = await window.RequestReplayer.replayRequest(req, { overrideHostname: hostname });
      state.requests.push(result);
      await persistRequests();
      renderRequestList();
      updateTopBar();
      toast('Request replayed successfully', 'success');
    } catch (err) {
      toast('Replay failed: ' + err.message, 'error');
    } finally {
      btn.textContent = 'Replay Request';
      btn.disabled = false;
    }
  });

  // ── Export buttons
  document.getElementById('btn-export-json').addEventListener('click', () => {
    if (!state.currentDiff) return;
    const { result, left, right } = state.currentDiff;
    const url = (() => { try { return new URL(left.url).pathname; } catch { return left.url; } })();
    window.ExportEngine.exportJSON(result, {
      endpoint: url,
      leftLabel:  `${left.envName || '?'} @ ${new Date(left.timestamp).toLocaleString()}`,
      rightLabel: `${right.envName || '?'} @ ${new Date(right.timestamp).toLocaleString()}`,
    });
    toast('JSON exported', 'success');
  });

  document.getElementById('btn-export-md').addEventListener('click', () => {
    if (!state.currentDiff) return;
    const { result, left, right } = state.currentDiff;
    const url = (() => { try { return new URL(left.url).pathname; } catch { return left.url; } })();
    window.ExportEngine.exportMarkdown(result, {
      endpoint: url,
      leftLabel:  left.envName || '?',
      rightLabel: right.envName || '?',
    });
    toast('Markdown exported', 'success');
  });

  document.getElementById('btn-export-pdf').addEventListener('click', async () => {
    if (!state.currentDiff) return;
    const { result, left, right } = state.currentDiff;
    const url = (() => { try { return new URL(left.url).pathname; } catch { return left.url; } })();
    await window.ExportEngine.exportPDF(result, {
      endpoint: url,
      leftLabel:  left.envName || '?',
      rightLabel: right.envName || '?',
    }, document.getElementById('diff-output'));
    toast('PDF exported', 'success');
  });

  document.getElementById('btn-copy-diff').addEventListener('click', async () => {
    if (!state.currentDiff) return;
    await window.ExportEngine.copyToClipboard(JSON.stringify(state.currentDiff.result.delta, null, 2));
    toast('Delta copied to clipboard', 'success');
  });

  // ── Save diff
  document.getElementById('btn-save-diff').addEventListener('click', async () => {
    if (!state.currentDiff) { toast('No diff to save', 'error'); return; }
    const name = document.getElementById('diff-save-name').value.trim() || 'Untitled Diff';
    const { result, left, right } = state.currentDiff;
    const saved = {
      id: `diff_${Date.now()}`,
      name,
      leftReqId:  left.id,
      rightReqId: right.id,
      delta:   result.delta,
      summary: result.summary,
      createdAt: Date.now(),
    };
    state.savedDiffs.unshift(saved);
    await persistSavedDiffs();
    renderSavedDiffs();
    document.getElementById('diff-save-name').value = '';
    toast(`Diff "${name}" saved`, 'success');
  });

  // ── Add environment
  document.getElementById('btn-add-env').addEventListener('click', () => {
    document.getElementById('add-env-form').style.display = 'flex';
  });

  document.getElementById('cancel-add-env').addEventListener('click', () => {
    document.getElementById('add-env-form').style.display = 'none';
  });

  document.getElementById('confirm-add-env').addEventListener('click', async () => {
    const name    = document.getElementById('new-env-name').value.trim();
    const pattern = document.getElementById('new-env-pattern').value.trim();
    const color   = document.getElementById('new-env-color').value;
    if (!name || !pattern) { toast('Name and pattern required', 'error'); return; }

    const env = { id: `env_${Date.now()}`, name, urlPattern: pattern, color };
    state.environments.push(env);
    await persistEnvironments();
    renderEnvList();
    document.getElementById('add-env-form').style.display = 'none';
    document.getElementById('new-env-name').value = '';
    document.getElementById('new-env-pattern').value = '';
    toast(`Environment "${name}" added`, 'success');
    updateReplayControls();
  });
});
