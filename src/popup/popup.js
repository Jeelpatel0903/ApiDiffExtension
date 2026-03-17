// popup.js
async function storageGet(keys) {
  return new Promise((r) => chrome.storage.local.get(keys, r));
}
async function storageSet(data) {
  return new Promise((r) => chrome.storage.local.set(data, r));
}

async function init() {
  const data = await storageGet(['capturedRequests', 'savedDiffs', 'settings']);
  const requests  = data.capturedRequests || [];
  const diffs     = data.savedDiffs       || [];
  const settings  = data.settings         || {};
  const capturing = settings.captureEnabled !== false;

  document.getElementById('req-count').textContent  = requests.length;
  document.getElementById('diff-count').textContent = diffs.length;

  const btn   = document.getElementById('toggle-btn');
  const label = document.getElementById('toggle-label');

  function setCapture(on) {
    if (on) {
      btn.classList.remove('paused');
      label.textContent = 'Capturing';
    } else {
      btn.classList.add('paused');
      label.textContent = 'Paused';
    }
  }

  setCapture(capturing);

  let current = capturing;
  btn.addEventListener('click', async () => {
    current = !current;
    setCapture(current);
    const s = await storageGet(['settings']);
    await storageSet({ settings: { ...(s.settings || {}), captureEnabled: current } });
  });
}

document.addEventListener('DOMContentLoaded', init);
