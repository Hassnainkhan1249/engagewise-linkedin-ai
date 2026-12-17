const BACKEND_URL = "http://localhost:8787";

const getPostBtn = document.getElementById("getPostBtn");
const generateBtn = document.getElementById("generateBtn");
const clearBtn = document.getElementById("clearBtn");
const postTextEl = document.getElementById("postText");
const commentsBox = document.getElementById("commentsBox");
const statusBox = document.getElementById("statusBox");
const toneSelect = document.getElementById("toneSelect");
const lengthSelect = document.getElementById("lengthSelect");

function showStatus(message, type = "info") {
  statusBox.className = `status ${type}`;
  statusBox.textContent = message;
  statusBox.classList.remove("hidden");
}

function hideStatus() {
  statusBox.classList.add("hidden");
  statusBox.textContent = "";
}

function setLoading(isLoading) {
  generateBtn.disabled = isLoading;
  getPostBtn.disabled = isLoading;
  generateBtn.textContent = isLoading ? "Generating..." : "Generate AI Comments";
}

function renderEmptyState() {
  commentsBox.innerHTML = `<p class="empty-state">Generated comments will appear here.</p>`;
}

function normalizeText(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/See more/gi, "")
    .replace(/…see more/gi, "")
    .trim();
}

function normalizeComments(comments) {
  if (!Array.isArray(comments)) return [];

  return comments
    .map(comment => String(comment).trim())
    .filter(comment => comment.length > 0)
    .slice(0, 5);
}

function renderComments(comments) {
  const cleanComments = normalizeComments(comments);

  if (cleanComments.length === 0) {
    renderEmptyState();
    showStatus("No usable comments were generated. Try again.", "error");
    return;
  }

  commentsBox.innerHTML = "";

  cleanComments.forEach((comment, index) => {
    const card = document.createElement("div");
    card.className = "comment-card";

    const text = document.createElement("p");
    text.textContent = comment;

    const actions = document.createElement("div");
    actions.className = "comment-actions";

    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy";

    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(comment);
        copyBtn.textContent = "Copied";
        showStatus(`Comment ${index + 1} copied. Paste it manually on LinkedIn.`, "success");

        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1300);
      } catch (error) {
        showStatus("Copy failed. Select and copy the text manually.", "error");
      }
    });

    const editBtn = document.createElement("button");
    editBtn.className = "insert-btn";
    editBtn.textContent = "Edit";

    editBtn.addEventListener("click", () => {
      postTextEl.value = comment;
      showStatus("Comment moved into the text box for editing.", "info");
    });

    actions.appendChild(copyBtn);
    actions.appendChild(editBtn);

    card.appendChild(text);
    card.appendChild(actions);
    commentsBox.appendChild(card);
  });
}

async function getActiveLinkedInTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || !tab.url || !tab.url.includes("linkedin.com")) {
    throw new Error("Open LinkedIn first.");
  }

  return tab;
}

async function extractTextFromLinkedInPage(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      function clean(text) {
        return String(text || "")
          .replace(/\s+/g, " ")
          .replace(/See more/gi, "")
          .replace(/…see more/gi, "")
          .trim();
      }

      function isUseful(text) {
        const cleaned = clean(text);
        if (cleaned.length < 30) return false;
        if (cleaned.length > 5000) return false;
        return true;
      }

      const selectedText = clean(window.getSelection().toString());

      if (isUseful(selectedText)) {
        return selectedText;
      }

      const selectors = [
        ".feed-shared-update-v2",
        "div[data-urn]",
        "article",
        ".update-components-text",
        ".feed-shared-inline-show-more-text",
        ".break-words",
        "div[dir='ltr']",
        "span[dir='ltr']"
      ];

      let candidates = [];

      selectors.forEach(selector => {
        document.querySelectorAll(selector).forEach(el => {
          const rect = el.getBoundingClientRect();

          const visible =
            rect.top < window.innerHeight &&
            rect.bottom > 0 &&
            rect.width > 100 &&
            rect.height > 30;

          if (visible) {
            const text = clean(el.innerText || el.textContent || "");

            if (isUseful(text)) {
              candidates.push(text);
            }
          }
        });
      });

      candidates = [...new Set(candidates)];

      candidates.sort((a, b) => {
        const aDistance = Math.abs(a.length - 600);
        const bDistance = Math.abs(b.length - 600);
        return aDistance - bDistance;
      });

      return candidates[0] || "";
    }
  });

  return normalizeText(results?.[0]?.result || "");
}

getPostBtn.addEventListener("click", async () => {
  hideStatus();

  try {
    const tab = await getActiveLinkedInTab();
    const extractedText = await extractTextFromLinkedInPage(tab.id);

    if (!extractedText) {
      showStatus(
        "No post text found. Select the post text with your mouse, keep it highlighted, then click Get LinkedIn Post Text again.",
        "error"
      );
      return;
    }

    postTextEl.value = extractedText;
    showStatus("Post text captured. Now generate comments.", "success");
  } catch (error) {
    showStatus(error.message || "Could not read LinkedIn page.", "error");
  }
});

generateBtn.addEventListener("click", async () => {
  hideStatus();

  const postText = postTextEl.value.trim();
  const tone = toneSelect.value;
  const length = lengthSelect.value;

  if (!postText || postText.length < 30) {
    showStatus("Please paste or capture a proper LinkedIn post first.", "error");
    return;
  }

  if (postText.length > 5000) {
    showStatus("Post text is too long. Please shorten it.", "error");
    return;
  }

  setLoading(true);
  commentsBox.innerHTML = `<p class="empty-state">Generating high-quality comments...</p>`;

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
      throw new Error(data.error || "AI request failed.");
    }

    renderComments(data.comments);
    showStatus("AI comments generated. Review before posting.", "success");
  } catch (error) {
    renderEmptyState();
    showStatus(
      error.message || "Could not connect to the AI backend. Make sure your backend is running.",
      "error"
    );
  } finally {
    setLoading(false);
  }
});

clearBtn.addEventListener("click", () => {
  postTextEl.value = "";
  renderEmptyState();
  hideStatus();
});

renderEmptyState();