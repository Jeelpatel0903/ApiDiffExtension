# 🔍 API Response Diff Tracker

> A Chrome DevTools extension that lets you **compare API responses** across environments (staging vs production) in real-time — with visual JSON diffing, request replay, schema drift detection, and multi-format export.

![Manifest Version](https://img.shields.io/badge/Manifest-v3-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-yellow?logo=googlechrome)

---

## ✨ Features

### 🔄 Real-Time Network Capture
- Intercepts API requests automatically via a Service Worker
- Stores up to **500 requests** in a FIFO ring buffer using `chrome.storage.local`
- Filter by HTTP methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`

### 🧪 Visual JSON Diff
- Side-by-side JSON comparison powered by **jsondiffpatch**
- Highlights added ✅, removed ❌, and changed ✏️ fields
- Supports **array move detection**
- **JSONPath scoping** — diff only a specific nested key (e.g. `$.data.users`)
- **Ignore Paths** — strip noisy fields like `updatedAt`, `timestamp`, `requestId`

### 🌍 Environment Detection
- Automatically tags requests with their environment:
  | Environment | Pattern |
  |-------------|---------|
  | Local | `localhost`, `127.0.0.1` |
  | Staging | `*.staging.*`, `*-staging.*` |
  | Preview | `*.vercel.app`, `*.netlify.app` |
  | Dev | `*.dev.*` |
- Add **custom environments** with your own URL patterns and color labels

### 📤 Export Diff Reports
Export your diff results in 3 formats:
- **JSON** — full delta + metadata
- **Markdown** — structured report with summary table and schema drift
- **PDF** — print-friendly visual diff (via html2pdf.js)
- **Clipboard** — copy raw JSON diff instantly

### 🔁 Request Replay
- Replay any captured request directly from the DevTools panel
- Optionally **swap the hostname** to target a different environment
- Merge extra headers before sending
- See response status, timing, and body in real-time

### 📊 Schema Drift Detection
- Detects **structural differences** between two JSON responses
- Reports: added keys, removed keys, type changes (e.g. `string → number`)

### 💾 Saved Diffs
- Save named diff snapshots for later comparison
- Persist across browser sessions via `chrome.storage.local`

---

## 📁 Project Structure

```
api-response-diff-tracker/
├── manifest.json              # Chrome Extension Manifest v3
├── package.json
├── generate-icons.js          # Icon generation utility
│
├── assets/
│   ├── icons/                 # Extension icons (16, 32, 48, 128px)
│   └── libs/                  # Vendored libraries
│       ├── jsondiffpatch.umd.slim.min.js
│       ├── jsondiffpatch.formatters.css
│       ├── html2pdf.bundle.min.js
│       └── chart.min.js
│
└── src/
    ├── background/
    │   └── service-worker.js  # Network request interception
    │
    ├── core/
    │   ├── diff-engine.js     # JSON diff + schema drift logic
    │   ├── env-detector.js    # URL → environment mapping
    │   ├── export-engine.js   # JSON / Markdown / PDF export
    │   ├── request-replayer.js# Replay captured requests
    │   └── storage-manager.js # chrome.storage.local CRUD
    │
    ├── devtools/
    │   ├── devtools.html      # DevTools entry point
    │   └── devtools.js        # DevTools panel registration
    │
    ├── panel/
    │   ├── panel.html         # Main DevTools panel UI
    │   ├── panel.js           # Panel logic & event handling
    │   └── panel.css          # Panel styles
    │
    ├── popup/
    │   ├── popup.html         # Browser action popup
    │   └── popup.js           # Popup logic (quick controls)
    │
    └── options/
        ├── options.html       # Extension options page
        └── options.js         # Settings & environment config
```

---

## 🚀 Installation (Developer Mode)

1. **Clone the repository**
   ```bash
   git clone https://github.com/Jeelpatel0903/ApiDiffExtension.git
   cd ApiDiffExtension
   ```

2. **Install dev dependencies** (optional — for icon generation)
   ```bash
   npm install
   ```

3. **Load in Chrome**
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable **Developer mode** (top-right toggle)
   - Click **Load unpacked**
   - Select the project root folder (`ApiDiffExtension/`)

4. **Open DevTools** (`F12`) on any page → go to the **"API Diff"** panel tab

---

## ⚙️ Configuration

Open the **Options page** from the extension icon or `chrome://extensions` → Details → Extension options.

| Setting | Default | Description |
|---------|---------|-------------|
| Max History | `500` | Max captured requests stored |
| Ignore Paths | `updatedAt, createdAt, requestId, timestamp, date` | Fields stripped before diff |
| Auto-Detect Env | `true` | Automatically tag environments |
| Filter Methods | `GET, POST, PUT, PATCH, DELETE` | Which HTTP methods to capture |
| Capture Enabled | `true` | Toggle request interception on/off |

---

## 📦 Packaging

To create a distributable `.zip` for the Chrome Web Store:

```bash
npm run zip
```

This runs:
```powershell
Compress-Archive -Path src,assets,manifest.json -DestinationPath api-diff-tracker.zip -Force
```

---

## 🛠 Tech Stack

| Library | Version | Purpose |
|---------|---------|---------|
| [jsondiffpatch](https://github.com/benjamine/jsondiffpatch) | ^0.4.1 | JSON diff engine |
| [html2pdf.js](https://github.com/eKoopmans/html2pdf.js) | ^0.10.2 | PDF export |
| [Chart.js](https://www.chartjs.org/) | ^4.4.0 | Visual charts |

Built on **Manifest v3** with no external runtime dependencies — everything is vendored locally.

---

## 📄 License

MIT © [Jeelpatel0903](https://github.com/Jeelpatel0903)
