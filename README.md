# EngageWise — AI Tools for LinkedIn

Two Chrome extensions (Manifest V3) that use **Google Gemini** to help write better LinkedIn content.
Both keep a human in the loop: the AI suggests and **you** review, edit and post. Nothing is posted automatically.

| Tool | What it does | Architecture |
|---|---|---|
| **Comment Assistant** | Reads the post you are viewing and suggests comments in a chosen tone and length | Extension → your own Express backend → Gemini |
| **Post Generator** | Generates post ideas and full drafts from a topic, tone and length | Extension → Gemini directly (bring your own key) |

## 1. Comment Assistant (`comment-assistant/`)

- Adds an **AI comment** button to LinkedIn posts
- Tones: professional, friendly, insightful, supportive, question-based, concise
- Lengths: very short, short, medium
- Backend validates every input against allow-lists, caps request size (20 KB) and is **rate-limited**
  (20 requests/min) with `express-rate-limit`
- The Gemini API key lives only on the server (`.env`), never in the extension

### Run the backend

```bash
cd comment-assistant/backend
npm install
cp env.example .env     # then add your GEMINI_API_KEY
npm start               # http://localhost:8787
```

### Load the extension

`chrome://extensions` → **Developer mode** → **Load unpacked** → select `comment-assistant/extension`.

## 2. Post Generator (`post-generator/`)

- Popup to save your **own Gemini API key** (stored in `chrome.storage`)
- Generates several LinkedIn post drafts for a topic with tone and length controls
- In-page panel on linkedin.com to copy a draft straight into the post composer

Load it the same way: **Load unpacked** → select `post-generator`.

## Project structure

```
comment-assistant/
├── extension/   manifest.json, content.js (injects UI on LinkedIn), popup.*, style.css
└── backend/     server.js (Express + rate limiting + Gemini call), package.json, env.example
post-generator/  manifest.json, content.js/.css, popup.*
```

## Responsible use

These tools only draft text. Review everything before posting, and follow LinkedIn's User Agreement.
