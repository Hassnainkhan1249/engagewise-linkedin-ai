const BACKEND_URL = "http://localhost:8787";

console.log("✅ EngageWise loaded - final improved version");

let lastFocusedLinkedInEditor = null;

/* ----------------------------------------------------
   Track LinkedIn comment editor
---------------------------------------------------- */

document.addEventListener("focusin", event => {
  const target = event.target;

  if (
    target &&
    target.matches &&
    target.matches(
      "div[contenteditable='true'], .ql-editor[contenteditable='true'], div[role='textbox']"
    )
  ) {
    lastFocusedLinkedInEditor = target;
  }
});

/* ----------------------------------------------------
   Basic helpers
---------------------------------------------------- */

function cleanText(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/See more/gi, "")
    .replace(/…see more/gi, "")
    .replace("…more", "")
    .trim();
}

function isVisible(el) {
  if (!el) return false;

  const rect = el.getBoundingClientRect();

  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.top < window.innerHeight + 900 &&
    rect.bottom > -400
  );
}

function isGoodPostText(text) {
  const t = cleanText(text);

  if (t.length < 20) return false;
  if (t.length > 5000) return false;

  const lower = t.toLowerCase();

  const blockedFragments = [
    "like comment repost send",
    "add a comment",
    "suggested comments",
    "engagewise",
    "messaging",
    "profile viewers",
    "post impressions",
    "try campaign manager",
    "saved items",
    "groups",
    "newsletters",
    "events",
    "most relevant",
    "see visitor analytics"
  ];

  return !blockedFragments.some(fragment => lower.includes(fragment));
}

/* ----------------------------------------------------
   Detect whether element is inside comment section
---------------------------------------------------- */

function isInsideCommentSection(el) {
  let current = el;

  for (let i = 0; i < 10; i++) {
    if (!current || current === document.body) break;

    const className = String(current.className || "").toLowerCase();
    const text = cleanText(current.innerText || current.textContent || "").toLowerCase();

    if (
      className.includes("comments-comment-item") ||
      className.includes("comments-comment-entity") ||
      className.includes("comments-reply") ||
      className.includes("comments-comment-box") ||
      text.includes("most relevant")
    ) {
      return true;
    }

    current = current.parentElement;
  }

  return false;
}

/* ----------------------------------------------------
   Find LinkedIn action bars
---------------------------------------------------- */

function findActionBars() {
  const buttons = Array.from(document.querySelectorAll("button"));

  const commentButtons = buttons.filter(btn => {
    if (!isVisible(btn)) return false;
    if (isInsideCommentSection(btn)) return false;

    const label = cleanText(
      btn.getAttribute("aria-label") ||
      btn.innerText ||
      btn.textContent ||
      ""
    ).toLowerCase();

    return label.includes("comment");
  });

  const actionBars = [];

  commentButtons.forEach(commentBtn => {
    let current = commentBtn.parentElement;

    for (let i = 0; i < 10; i++) {
      if (!current || current === document.body) break;

      const text = cleanText(current.innerText || current.textContent || "").toLowerCase();
      const rect = current.getBoundingClientRect();

      const looksLikeActionBar =
        rect.width > 250 &&
        rect.height >= 25 &&
        rect.height <= 180;

      const hasActions =
        text.includes("comment") &&
        (
          text.includes("like") ||
          text.includes("repost") ||
          text.includes("send")
        );

      const notCommentSection =
        !text.includes("most relevant") &&
        !text.includes("add a comment");

      if (looksLikeActionBar && hasActions && notCommentSection) {
        if (!actionBars.includes(current)) {
          actionBars.push(current);
        }
        break;
      }

      current = current.parentElement;
    }
  });

  return actionBars;
}

/* ----------------------------------------------------
   Find parent post card
---------------------------------------------------- */

function findPostCardFromActionBar(actionBar) {
  let current = actionBar;

  for (let i = 0; i < 18; i++) {
    if (!current || current === document.body) break;

    const rect = current.getBoundingClientRect();
    const text = cleanText(current.innerText || current.textContent || "");
    const lower = text.toLowerCase();
    const className = String(current.className || "").toLowerCase();
    const dataUrn = current.getAttribute("data-urn") || "";
    const role = current.getAttribute("role") || "";

    const hasEnoughSize =
      rect.width > 350 &&
      rect.height > 150;

    const hasPostContent =
      text.length > 70;

    const hasLinkedInActions =
      lower.includes("comment") ||
      lower.includes("repost") ||
      lower.includes("send") ||
      lower.includes("like");

    const looksLikePost =
      className.includes("feed-shared-update") ||
      className.includes("occludable-update") ||
      dataUrn.includes("activity") ||
      role === "article" ||
      hasLinkedInActions;

    const notSidebar =
      !lower.includes("profile viewers") &&
      !lower.includes("post impressions") &&
      !lower.includes("try campaign manager") &&
      !lower.includes("saved items") &&
      !lower.includes("groups") &&
      !lower.includes("newsletters") &&
      !lower.includes("events") &&
      !lower.includes("see visitor analytics");

    if (hasEnoughSize && hasPostContent && looksLikePost && notSidebar) {
      return current;
    }

    current = current.parentElement;
  }

  return null;
}

/* ----------------------------------------------------
   Extract post text
---------------------------------------------------- */
function extractPostText(postCard) {
  if (!postCard) return "";

  const clone = postCard.cloneNode(true);

  // Remove EngageWise UI from cloned text
  clone.querySelectorAll(".ew-panel, #engagewise-debug-button").forEach(el => el.remove());

  // Remove known LinkedIn non-post areas
  clone.querySelectorAll(
    [
      ".comments-comment-item",
      ".comments-comment-entity",
      ".comments-comment-box",
      ".comments-comments-list",
      ".social-details-social-counts",
      ".feed-shared-social-action-bar",
      ".feed-shared-social-actions",
      "button",
      "svg"
    ].join(",")
  ).forEach(el => el.remove());

  // First try LinkedIn's common post text containers
  const selectors = [
    ".update-components-text",
    ".feed-shared-inline-show-more-text",
    ".feed-shared-update-v2__description",
    ".feed-shared-text",
    ".break-words",
    "div[dir='ltr']",
    "span[dir='ltr']"
  ];

  let candidates = [];

  selectors.forEach(selector => {
    clone.querySelectorAll(selector).forEach(el => {
      const text = cleanText(el.innerText || el.textContent || "");

      if (text && isGoodPostText(text)) {
        candidates.push(text);
      }
    });
  });

  // Strong fallback for LinkedIn modal/full-post view
  let raw = cleanText(clone.innerText || clone.textContent || "");

  raw = raw
    // Remove profile/action/header noise
    .replace(/^\s*.*?\s*•\s*1st\s*/i, "")
    .replace(/\b1w\s*•\s*/gi, "")
    .replace(/\b2w\s*•\s*/gi, "")
    .replace(/\b3w\s*•\s*/gi, "")
    .replace(/\b\d+[hdwmo]\s*•\s*/gi, "")
    .replace(/HR Manager.*?Assistant\.\.\./gi, "")

    // Remove LinkedIn action/count text
    .replace(/\bLike\b/gi, "")
    .replace(/\bComment\b/gi, "")
    .replace(/\bRepost\b/gi, "")
    .replace(/\bSend\b/gi, "")
    .replace(/\bShare\b/gi, "")
    .replace(/\bAdd a comment\b.*/gi, "")
    .replace(/\bMost relevant\b.*/gi, "")
    .replace(/\d+\s+comments?/gi, "")
    .replace(/\d+\s+reposts?/gi, "")
    .replace(/\d+\s+likes?/gi, "")
    .replace(/and\s+\d+\s+others/gi, "")

    // Remove EngageWise text if present
    .replace(/EngageWise/gi, "")
    .replace(/Professional/gi, "")
    .replace(/Friendly/gi, "")
    .replace(/Insightful/gi, "")
    .replace(/Supportive/gi, "")
    .replace(/Question/gi, "")
    .replace(/Concise/gi, "")
    .replace(/Short/gi, "")
    .replace(/Medium/gi, "")
    .replace(/Very Short/gi, "")
    .replace(/Generate/gi, "")
    .replace(/Regenerate/gi, "")
    .replace(/Suggested comments/gi, "")
    .replace(/Review before posting/gi, "")

    // Remove common sidebar/profile noise
    .replace(/Profile viewers.*$/gi, "")
    .replace(/Post impressions.*$/gi, "")
    .replace(/Try Campaign Manager.*$/gi, "")
    .replace(/Saved items.*$/gi, "")
    .replace(/Groups.*$/gi, "")
    .replace(/Newsletters.*$/gi, "")
    .replace(/Events.*$/gi, "")

    .replace(/\s+/g, " ")
    .trim();

  // Try to isolate actual post body from full LinkedIn card text
  const usefulStartPatterns = [
    /Are you/i,
    /Do you/i,
    /We need/i,
    /Your job/i,
    /If you/i,
    /Looking for/i,
    /Hiring/i,
    /I am/i,
    /We're/i,
    /This is/i
  ];

  for (const pattern of usefulStartPatterns) {
    const match = raw.match(pattern);
    if (match && match.index > 0) {
      raw = raw.slice(match.index).trim();
      break;
    }
  }

  // Remove hashtags from the end, but keep the actual post content
  raw = raw.replace(/(?:#[a-zA-Z0-9_]+\s*)+$/g, "").trim();

  if (raw && isGoodPostText(raw)) {
    candidates.push(raw);
  }

  candidates = [...new Set(candidates)]
    .map(text => cleanText(text))
    .filter(text => {
      if (!isGoodPostText(text)) return false;

      const lower = text.toLowerCase();

      if (lower.includes("could not read this post")) return false;
      if (lower.includes("review before posting")) return false;
      if (lower.includes("engagewise")) return false;
      if (lower.includes("profile viewers")) return false;

      return true;
    })
    .sort((a, b) => b.length - a.length);

  return candidates[0] || "";
}

/* ----------------------------------------------------
   Comment editor handling
---------------------------------------------------- */

function findCommentEditor(postCard) {
  if (!postCard) return null;

  const editors = Array.from(
    postCard.querySelectorAll(
      "div[contenteditable='true'], .ql-editor[contenteditable='true'], div[role='textbox']"
    )
  );

  const visibleEditors = editors.filter(editor => {
    const rect = editor.getBoundingClientRect();

    return (
      rect.width > 100 &&
      rect.height > 10 &&
      rect.top < window.innerHeight &&
      rect.bottom > 0
    );
  });

  if (visibleEditors.length > 0) {
    return visibleEditors[visibleEditors.length - 1];
  }

  if (
    lastFocusedLinkedInEditor &&
    postCard.contains(lastFocusedLinkedInEditor)
  ) {
    return lastFocusedLinkedInEditor;
  }

  const active = document.activeElement;

  if (
    active &&
    postCard.contains(active) &&
    active.getAttribute("contenteditable") === "true"
  ) {
    return active;
  }

  return null;
}

function openCommentBox(postCard) {
  const existingEditor = findCommentEditor(postCard);

  if (existingEditor) return existingEditor;

  const buttons = Array.from(postCard.querySelectorAll("button"));

  const commentButton = buttons.find(btn => {
    if (isInsideCommentSection(btn)) return false;

    const label = cleanText(
      btn.getAttribute("aria-label") ||
      btn.innerText ||
      btn.textContent ||
      ""
    ).toLowerCase();

    return label.includes("comment");
  });

  if (commentButton) {
    commentButton.click();
  }

  return null;
}

function setEditorText(editor, text) {
  editor.focus();

  const selection = window.getSelection();
  const range = document.createRange();

  editor.innerHTML = "";

  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  editor.appendChild(paragraph);

  range.selectNodeContents(paragraph);
  range.collapse(false);

  selection.removeAllRanges();
  selection.addRange(range);

  editor.dispatchEvent(
    new InputEvent("beforeinput", {
      bubbles: true,
      cancelable: true,
      inputType: "insertText",
      data: text
    })
  );

  editor.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      cancelable: true,
      inputType: "insertText",
      data: text
    })
  );

  editor.dispatchEvent(
    new Event("change", {
      bubbles: true
    })
  );
}

function insertIntoCommentBox(postCard, comment, panel = null) {
  openCommentBox(postCard);

  setTimeout(() => {
    let editor = findCommentEditor(postCard);

    if (!editor && lastFocusedLinkedInEditor) {
      editor = lastFocusedLinkedInEditor;
    }

    if (!editor) {
      alert("LinkedIn editor was not detected. Click inside the comment box once, then click Insert again.");
      return;
    }

    setEditorText(editor, comment);

    // Close EngageWise panel after successful insert
    if (panel) {
      panel.remove();
      postCard.dataset.engagewiseAdded = "false";
    }
  }, 900);
}

/* ----------------------------------------------------
   UI helpers
---------------------------------------------------- */

function createStatus(message, type = "info") {
  const div = document.createElement("div");
  div.className = `ew-status ew-${type}`;
  div.textContent = message;
  return div;
}

function createCommentCard(comment, postCard) {
  const card = document.createElement("div");
  card.className = "ew-card";

  const p = document.createElement("p");
  p.textContent = comment;

  const actions = document.createElement("div");
  actions.className = "ew-actions";

  const insertBtn = document.createElement("button");
  insertBtn.className = "ew-insert-btn";
  insertBtn.textContent = "Insert";

  insertBtn.addEventListener("click", () => {
    const panel = insertBtn.closest(".ew-panel");

    insertIntoCommentBox(postCard, comment, panel);

    insertBtn.textContent = "Inserted";

    setTimeout(() => {
      insertBtn.textContent = "Insert";
    }, 1300);
  });

  const copyBtn = document.createElement("button");
  copyBtn.className = "ew-copy-btn";
  copyBtn.textContent = "Copy";

  copyBtn.addEventListener("click", async () => {
    await navigator.clipboard.writeText(comment);
    copyBtn.textContent = "Copied";

    setTimeout(() => {
      copyBtn.textContent = "Copy";
    }, 1300);
  });

  actions.appendChild(insertBtn);
  actions.appendChild(copyBtn);

  card.appendChild(p);
  card.appendChild(actions);

  return card;
}

/* ----------------------------------------------------
   Generate comments
---------------------------------------------------- */

async function generateComments(postCard, outputBox, button, options = {}) {
  const postText = extractPostText(postCard);

  const tone = options.tone || "professional";
  const length = options.length || "short";

  if (!postText) {
    outputBox.innerHTML = "";
    outputBox.appendChild(
      createStatus("Could not read this post. Open the full post and try again.", "error")
    );
    return;
  }

  outputBox.innerHTML = "";
  outputBox.appendChild(createStatus("Generating smart comments...", "info"));

  button.disabled = true;
  button.textContent = "Generating...";

  try {
    const response = await fetch(`${BACKEND_URL}/api/generate-comments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        postText,
        tone,
        length
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.details || data.error || "AI request failed.");
    }

    if (!data.comments || !Array.isArray(data.comments)) {
      throw new Error("Invalid AI response format.");
    }

    outputBox.innerHTML = "";

    const titleRow = document.createElement("div");
    titleRow.className = "ew-title-row";

    const title = document.createElement("div");
    title.className = "ew-title";
    title.textContent = "Suggested comments";

    const reviewNote = document.createElement("div");
    reviewNote.className = "ew-review-note";
    reviewNote.textContent = "Review before posting";

    titleRow.appendChild(title);
    titleRow.appendChild(reviewNote);
    outputBox.appendChild(titleRow);

    data.comments.slice(0, 3).forEach(comment => {
      outputBox.appendChild(createCommentCard(comment, postCard));
    });

    const regenerateBtn = document.createElement("button");
    regenerateBtn.className = "ew-regenerate-btn";
    regenerateBtn.textContent = "Regenerate";

    regenerateBtn.addEventListener("click", () => {
      generateComments(postCard, outputBox, button, { tone, length });
    });

    outputBox.appendChild(regenerateBtn);
  } catch (error) {
    outputBox.innerHTML = "";
    outputBox.appendChild(
      createStatus(error.message || "Could not generate comments.", "error")
    );
  } finally {
    button.disabled = false;
    button.textContent = "Generate";
  }
}

/* ----------------------------------------------------
   Panel creation
---------------------------------------------------- */

function createPanel(postCard) {
  const panel = document.createElement("div");
  panel.className = "ew-panel";

  const header = document.createElement("div");
  header.className = "ew-header";

  const brand = document.createElement("div");
  brand.className = "ew-brand";
  brand.textContent = "EngageWise";

  const closeBtn = document.createElement("button");
  closeBtn.className = "ew-close-btn";
  closeBtn.textContent = "×";

  closeBtn.addEventListener("click", () => {
    panel.remove();
    postCard.dataset.engagewiseAdded = "false";
  });

  header.appendChild(brand);
  header.appendChild(closeBtn);

  const controls = document.createElement("div");
  controls.className = "ew-controls";

  const toneSelect = document.createElement("select");
  toneSelect.className = "ew-select";

  const tones = [
    { value: "professional", label: "Professional" },
    { value: "friendly", label: "Friendly" },
    { value: "insightful", label: "Insightful" },
    { value: "supportive", label: "Supportive" },
    { value: "question-based", label: "Question" },
    { value: "concise", label: "Concise" }
  ];

  tones.forEach(tone => {
    const option = document.createElement("option");
    option.value = tone.value;
    option.textContent = tone.label;
    toneSelect.appendChild(option);
  });

  const lengthSelect = document.createElement("select");
  lengthSelect.className = "ew-select";

  const lengths = [
    { value: "short", label: "Short" },
    { value: "medium", label: "Medium" },
    { value: "very short", label: "Very Short" }
  ];

  lengths.forEach(length => {
    const option = document.createElement("option");
    option.value = length.value;
    option.textContent = length.label;
    lengthSelect.appendChild(option);
  });

  const button = document.createElement("button");
  button.className = "ew-main-btn";
  button.textContent = "Generate";

  controls.appendChild(toneSelect);
  controls.appendChild(lengthSelect);
  controls.appendChild(button);

  const outputBox = document.createElement("div");
  outputBox.className = "ew-output";

  button.addEventListener("click", () => {
    generateComments(postCard, outputBox, button, {
      tone: toneSelect.value,
      length: lengthSelect.value
    });
  });

  panel.appendChild(header);
  panel.appendChild(controls);
  panel.appendChild(outputBox);

  return panel;
}

/* ----------------------------------------------------
   Prevent duplicate panels
---------------------------------------------------- */

function removeDuplicatePanels(postCard) {
  const panels = Array.from(postCard.querySelectorAll(".ew-panel"));

  if (panels.length <= 1) return;

  panels.forEach((panel, index) => {
    if (index > 0) {
      panel.remove();
    }
  });
}

function addPanelToActionBar(actionBar) {
  if (!actionBar) return;

  const postCard = findPostCardFromActionBar(actionBar);
  if (!postCard) return;

  removeDuplicatePanels(postCard);

  if (postCard.dataset.engagewiseAdded === "true") return;

  const existingPanel = postCard.querySelector(".ew-panel");

  if (existingPanel) {
    postCard.dataset.engagewiseAdded = "true";
    return;
  }

  postCard.dataset.engagewiseAdded = "true";

  const panel = createPanel(postCard);
  actionBar.insertAdjacentElement("afterend", panel);
}

function scanActionBars() {
  const actionBars = findActionBars();

  console.log("EngageWise action bars detected:", actionBars.length);

  actionBars.forEach(bar => {
    addPanelToActionBar(bar);
  });
}

/* ----------------------------------------------------
   Debug button
---------------------------------------------------- */

function createDebugButton() {
  if (document.getElementById("engagewise-debug-button")) return;

  const btn = document.createElement("button");
  btn.id = "engagewise-debug-button";
  btn.textContent = "EngageWise Active";

  btn.addEventListener("click", () => {
    const bars = findActionBars();
    scanActionBars();
    alert("EngageWise is active. Action bars detected: " + bars.length);
  });

  document.body.appendChild(btn);
}

/* ----------------------------------------------------
   Styles
---------------------------------------------------- */

function injectStyles() {
  if (document.getElementById("engagewise-styles")) return;

  const style = document.createElement("style");
  style.id = "engagewise-styles";

  style.textContent = `
    #engagewise-debug-button {
      position: fixed;
      left: 18px;
      bottom: 18px;
      z-index: 9999999;
      background: #0a66c2;
      color: white;
      border: none;
      border-radius: 999px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 8px 22px rgba(0,0,0,0.25);
    }

    .ew-panel {
      margin: 8px 16px 12px 16px;
      padding: 10px;
      background: #f8fbff;
      border: 1px solid #dbe7f3;
      border-radius: 14px;
      font-family: Arial, sans-serif;
    }

    .ew-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }

    .ew-brand {
      font-size: 13px;
      font-weight: 800;
      color: #0a66c2;
    }

    .ew-controls {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 8px;
      align-items: center;
    }

    .ew-select {
      border: 1px solid #dbe7f3;
      border-radius: 999px;
      background: #ffffff;
      color: #172033;
      padding: 8px 10px;
      font-size: 12px;
      font-weight: 700;
      outline: none;
      cursor: pointer;
    }

    .ew-main-btn {
      border: none;
      border-radius: 999px;
      background: linear-gradient(135deg, #0a66c2, #064d96);
      color: #ffffff;
      padding: 9px 16px;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      min-width: 92px;
    }

    .ew-main-btn:hover {
      background: linear-gradient(135deg, #064d96, #04386e);
    }

    .ew-main-btn:disabled {
      opacity: 0.7;
      cursor: not-allowed;
    }

    .ew-close-btn {
      width: 30px;
      height: 30px;
      border: 1px solid #dbe7f3;
      border-radius: 50%;
      background: #ffffff;
      color: #172033;
      font-size: 17px;
      font-weight: 800;
      cursor: pointer;
    }

    .ew-output {
      margin-top: 10px;
    }

    .ew-title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }

    .ew-title {
      font-size: 13px;
      font-weight: 800;
      color: #172033;
    }

    .ew-review-note {
      font-size: 11px;
      color: #667085;
      font-weight: 600;
    }

    .ew-card {
      background: #ffffff;
      border: 1px solid #dbe5ef;
      border-left: 4px solid #0a66c2;
      border-radius: 12px;
      padding: 10px;
      margin-bottom: 8px;
      box-shadow: 0 4px 12px rgba(23, 32, 51, 0.06);
    }

    .ew-card p {
      margin: 0 0 9px 0;
      font-size: 13px;
      line-height: 1.45;
      color: #172033;
    }

    .ew-actions {
      display: flex;
      gap: 8px;
    }

    .ew-insert-btn,
    .ew-copy-btn,
    .ew-regenerate-btn {
      border: none;
      border-radius: 8px;
      padding: 7px 11px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }

    .ew-insert-btn {
      background: #0a66c2;
      color: #ffffff;
    }

    .ew-copy-btn {
      background: #172033;
      color: #ffffff;
    }

    .ew-regenerate-btn {
      width: 100%;
      margin-top: 2px;
      background: #edf4ff;
      color: #0a66c2;
      border: 1px solid #c9dfff;
    }

    .ew-regenerate-btn:hover {
      background: #dcecff;
    }

    .ew-status {
      border-radius: 10px;
      padding: 9px 10px;
      font-size: 12px;
      line-height: 1.4;
    }

    .ew-info {
      background: #e8f2ff;
      color: #074d96;
      border: 1px solid #c9dfff;
    }

    .ew-error {
      background: #fff1f1;
      color: #9b1c1c;
      border: 1px solid #ffd1d1;
    }
  `;

  document.head.appendChild(style);
}

/* ----------------------------------------------------
   Start EngageWise
---------------------------------------------------- */

function startEngageWise() {
  injectStyles();
  createDebugButton();

  setTimeout(scanActionBars, 1000);
  setInterval(scanActionBars, 2500);

  const observer = new MutationObserver(() => {
    scanActionBars();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startEngageWise);
} else {
  startEngageWise();
}