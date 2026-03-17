// options.js
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

function storageGet(k) { return new Promise(r => chrome.storage.local.get(k, r)); }
function storageSet(d) { return new Promise(r => chrome.storage.local.set(d, r)); }

async function load() {
  const data = await storageGet(['settings']);
  const s = {
    maxHistory: 500,
    ignorePaths: ['updatedAt', 'createdAt', 'requestId', 'timestamp', 'date'],
    autoDetectEnv: true,
    filterMethods: METHODS,
    captureEnabled: true,
    stripAuth: false,
    ...(data.settings || {}),
  };

  document.getElementById('maxHistory').value    = s.maxHistory;
  document.getElementById('autoDetectEnv').checked = s.autoDetectEnv;
  document.getElementById('ignorePaths').value   = (s.ignorePaths || []).join(', ');
  document.getElementById('stripAuth').checked   = s.stripAuth || false;

  // Method checkboxes
  const container = document.getElementById('method-checkboxes');
  METHODS.forEach(m => {
    const id = `method-${m}`;
    const label = document.createElement('label');
    label.style.cssText = 'display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;color:#94a3b8';
    const cb = document.createElement('input');
    cb.type    = 'checkbox';
    cb.id      = id;
    cb.value   = m;
    cb.checked = (s.filterMethods || METHODS).includes(m);
    cb.style.accentColor = '#6366f1';
    label.appendChild(cb);
    label.appendChild(document.createTextNode(m));
    container.appendChild(label);
  });
}

function showToast(msg, ok = true) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.borderLeftColor = ok ? '#22c55e' : '#ef4444';
  t.style.display = 'block';
  setTimeout(() => { t.style.display = 'none'; }, 2000);
}

document.addEventListener('DOMContentLoaded', async () => {
  await load();

  document.getElementById('save-btn').addEventListener('click', async () => {
    const ignorePaths = document.getElementById('ignorePaths').value
      .split(',').map(s => s.trim()).filter(Boolean);
    const filterMethods = METHODS.filter(m =>
      document.getElementById(`method-${m}`)?.checked
    );

    const settings = {
      maxHistory:    parseInt(document.getElementById('maxHistory').value) || 500,
      autoDetectEnv: document.getElementById('autoDetectEnv').checked,
      stripAuth:     document.getElementById('stripAuth').checked,
      ignorePaths,
      filterMethods,
    };

    await storageSet({ settings });
    showToast('Settings saved!');
  });

  document.getElementById('clear-btn').addEventListener('click', async () => {
    if (!confirm('Clear ALL captured requests and saved diffs? This cannot be undone.')) return;
    await chrome.storage.local.clear();
    showToast('All data cleared.', false);
  });
});
