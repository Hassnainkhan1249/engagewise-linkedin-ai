// EngageWise AI Post Generator for LinkedIn
// Stable version: opens panel even if LinkedIn editor is not detected immediately.

const ENGAGEWISE_PRIMARY_MODEL = "gemini-2.5-flash";
const ENGAGEWISE_FALLBACK_MODEL = "gemini-2.5-flash-lite";

startEngageWise();

function startEngageWise() {
  if (document.querySelector(".engagewise-floating-btn")) return;

  const button = document.createElement("button");
  button.className = "engagewise-floating-btn";
  button.type = "button";
  button.textContent = "✨ AI Post";

  button.addEventListener("click", async () => {
    await openLinkedInComposerIfPossible();
    showEngageWisePanel();
  });

  document.body.appendChild(button);
  positionAiPostButton();

  window.addEventListener("scroll", positionAiPostButton);
  window.addEventListener("resize", positionAiPostButton);

  const observer = new MutationObserver(() => {
    positionAiPostButton();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

function positionAiPostButton() {
  const button = document.querySelector(".engagewise-floating-btn");
  if (!button) return;

  const startPostElement = findStartPostButton();

  if (!startPostElement) {
    setFallbackButtonPosition(button);
    return;
  }

  const postCard =
    startPostElement.closest(".share-box-feed-entry") ||
    startPostElement.closest(".artdeco-card") ||
    startPostElement.closest("[class*='share-box']");

  if (!postCard) {
    setFallbackButtonPosition(button);
    return;
  }

  const rect = postCard.getBoundingClientRect();

  if (rect.width <= 0 || rect.height <= 0 || rect.bottom < 80) {
    setFallbackButtonPosition(button);
    return;
  }

  button.style.position = "fixed";
  button.style.left = `${Math.max(rect.right - 130, 20)}px`;
  button.style.top = `${Math.max(rect.bottom - 52, 85)}px`;
  button.style.right = "auto";
  button.style.bottom = "auto";
}

function setFallbackButtonPosition(button) {
  button.style.position = "fixed";
  button.style.right = "24px";
  button.style.bottom = "90px";
  button.style.left = "auto";
  button.style.top = "auto";
}

async function openLinkedInComposerIfPossible() {
  const existingEditor = findLinkedInEditor();

  if (existingEditor) {
    return existingEditor;
  }

  const startPostButton = findStartPostButton();

  if (!startPostButton) {
    return null;
  }

  simulateRealClick(startPostButton);

  const editor = await waitForEditor(5000);
  return editor;
}

function showEngageWisePanel() {
  const existingPanel = document.querySelector(".engagewise-panel");
  if (existingPanel) existingPanel.remove();

  const panel = document.createElement("div");
  panel.className = "engagewise-panel";

  panel.innerHTML = `
    <div class="engagewise-panel-header">
      <div>
        <strong>EngageWise</strong>
        <span>AI LinkedIn Post Generator</span>
      </div>
      <button class="engagewise-close" type="button">×</button>
    </div>

    <label class="engagewise-label">Post topic</label>
    <textarea class="engagewise-topic" rows="4" placeholder="Example: I built a Chrome extension that helps LinkedIn users write better posts"></textarea>

    <div class="engagewise-row">
      <div>
        <label class="engagewise-label">Tone</label>
        <select class="engagewise-tone">
          <option value="professional">Professional</option>
          <option value="simple">Simple</option>
          <option value="confident">Confident</option>
          <option value="inspirational">Inspirational</option>
          <option value="storytelling">Storytelling</option>
          <option value="thought leadership">Thought Leadership</option>
        </select>
      </div>

      <div>
        <label class="engagewise-label">Length</label>
        <select class="engagewise-length">
          <option value="short">Short</option>
          <option value="medium" selected>Medium</option>
          <option value="long">Long</option>
        </select>
      </div>
    </div>

    <button class="engagewise-generate" type="button">Generate Post</button>

    <div class="engagewise-loading hidden">Generating...</div>

    <div class="engagewise-result hidden">
      <label class="engagewise-label">Generated post</label>
      <textarea class="engagewise-output" rows="8"></textarea>

      <div class="engagewise-actions">
        <button class="engagewise-copy" type="button">Copy</button>
        <button class="engagewise-insert" type="button">Insert into Post</button>
      </div>
    </div>

    <p class="engagewise-status"></p>
  `;

  document.body.appendChild(panel);

  const closeButton = panel.querySelector(".engagewise-close");
  const topicInput = panel.querySelector(".engagewise-topic");
  const toneSelect = panel.querySelector(".engagewise-tone");
  const lengthSelect = panel.querySelector(".engagewise-length");
  const generateButton = panel.querySelector(".engagewise-generate");
  const loadingBox = panel.querySelector(".engagewise-loading");
  const resultBox = panel.querySelector(".engagewise-result");
  const outputBox = panel.querySelector(".engagewise-output");
  const copyButton = panel.querySelector(".engagewise-copy");
  const insertButton = panel.querySelector(".engagewise-insert");
  const statusText = panel.querySelector(".engagewise-status");

  closeButton.addEventListener("click", () => {
    panel.remove();
  });

  generateButton.addEventListener("click", async () => {
    const topic = topicInput.value.trim();
    const tone = toneSelect.value;
    const length = lengthSelect.value;

    if (!topic) {
      setPanelStatus(statusText, "Please write a post topic first.", true);
      return;
    }

    const data = await chrome.storage.local.get("geminiApiKey");

    if (!data.geminiApiKey) {
      setPanelStatus(
        statusText,
        "Save your Gemini API key from the extension popup first.",
        true
      );
      return;
    }

    generateButton.disabled = true;
    generateButton.textContent = "Generating...";
    loadingBox.classList.remove("hidden");
    resultBox.classList.add("hidden");
    setPanelStatus(statusText, "");

    try {
      let post;

      try {
        post = await generateSingleLinkedInPost(
          data.geminiApiKey,
          topic,
          tone,
          length,
          ENGAGEWISE_PRIMARY_MODEL
        );
      } catch (primaryError) {
        console.warn("Primary model failed. Trying fallback model.", primaryError);

        post = await generateSingleLinkedInPost(
          data.geminiApiKey,
          topic,
          tone,
          length,
          ENGAGEWISE_FALLBACK_MODEL
        );
      }

      outputBox.value = post;
      resultBox.classList.remove("hidden");
      setPanelStatus(statusText, "Post generated. Review before inserting.");
    } catch (error) {
      console.error(error);
      setPanelStatus(statusText, cleanApiError(error.message), true);
    } finally {
      generateButton.disabled = false;
      generateButton.textContent = "Generate Post";
      loadingBox.classList.add("hidden");
    }
  });

  copyButton.addEventListener("click", async () => {
    const text = outputBox.value.trim();

    if (!text) {
      setPanelStatus(statusText, "No post to copy.", true);
      return;
    }

    await navigator.clipboard.writeText(text);
    setPanelStatus(statusText, "Copied to clipboard.");
  });

  insertButton.addEventListener("click", async () => {
    const text = outputBox.value.trim();

    if (!text) {
      setPanelStatus(statusText, "No post to insert.", true);
      return;
    }

    let editor = findLinkedInEditor();

    if (!editor) {
      await openLinkedInComposerIfPossible();
      editor = await waitForEditor(5000);
    }

    if (!editor) {
      await navigator.clipboard.writeText(text);
      setPanelStatus(
        statusText,
        "Could not find the LinkedIn editor. Post copied to clipboard.",
        true
      );
      showToast("Post copied. Paste it manually in the composer.");
      return;
    }

    const inserted = insertTextIntoEditor(editor, text);

    if (!inserted) {
      await navigator.clipboard.writeText(text);
      setPanelStatus(
        statusText,
        "Auto-insert failed. Post copied to clipboard.",
        true
      );
      showToast("Post copied. Paste it manually in the composer.");
      return;
    }

    setPanelStatus(statusText, "Inserted into LinkedIn post.");
    showToast("Post inserted. Review before publishing.");

    setTimeout(() => {
      panel.remove();
    }, 700);
  });
}

async function generateSingleLinkedInPost(apiKey, topic, tone, length, modelName) {
  const lengthGuide = {
    short: "70 to 100 words",
    medium: "120 to 170 words",
    long: "220 to 280 words"
  };

  const prompt = `
You are a professional LinkedIn content strategist.

Write ONE high-quality LinkedIn post.

Topic:
${topic}

Tone:
${tone}

Length:
${lengthGuide[length] || "120 to 170 words"}

Rules:
- Start with a strong hook.
- Use short paragraphs.
- Make it human, clear, and practical.
- Avoid fake statistics.
- Avoid generic AI phrases.
- Avoid "in today's fast-paced world".
- Add 3 to 5 relevant hashtags at the end.
- Return only the final post text.
- Do not include title.
- Do not include explanation.
`;

  const url = buildGeminiUrl(apiKey, modelName);

  const response = await fetchWithRetry(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature: 0.8,
        maxOutputTokens: 1200
      }
    })
  });

  if (!response.ok) {
    const message = await extractErrorMessage(response);
    throw new Error(message);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  return text.trim();
}

function findStartPostButton() {
  const selectors = [
    "button.share-box-feed-entry__trigger",
    "button[aria-label*='Start a post']",
    "div[role='button'][aria-label*='Start a post']",
    "button[aria-label*='Create a post']",
    "div[role='button'][aria-label*='Create a post']",
    ".share-box-feed-entry button",
    ".share-box-feed-entry div[role='button']"
  ];

  for (const selector of selectors) {
    const element = document.querySelector(selector);

    if (element && isVisible(element)) {
      return element;
    }
  }

  const allElements = Array.from(
    document.querySelectorAll("button, div[role='button'], span, div")
  );

  const match = allElements.find((element) => {
    const text = (element.innerText || element.textContent || "")
      .trim()
      .toLowerCase();

    const label = (element.getAttribute("aria-label") || "").toLowerCase();

    return (
      isVisible(element) &&
      (
        text === "start a post" ||
        text.includes("start a post") ||
        label.includes("start a post") ||
        text.includes("create a post") ||
        label.includes("create a post")
      )
    );
  });

  if (!match) return null;

  return (
    match.closest("button") ||
    match.closest("div[role='button']") ||
    match
  );
}

function findLinkedInEditor() {
  const modal =
    document.querySelector("div[role='dialog']") ||
    document.querySelector(".artdeco-modal") ||
    document.body;

  const selectors = [
    "div.ql-editor[contenteditable='true']",
    "div[role='textbox'][contenteditable='true']",
    "div[data-placeholder='What do you want to talk about?']",
    "div[data-placeholder*='What do you want']",
    "div[data-placeholder*='talk about']",
    ".share-creation-state__text-editor div[contenteditable='true']",
    ".ql-editor",
    "[contenteditable='true']"
  ];

  for (const selector of selectors) {
    const candidates = Array.from(modal.querySelectorAll(selector));

    for (const candidate of candidates) {
      if (
        isVisible(candidate) &&
        !candidate.closest(".engagewise-panel") &&
        !candidate.closest(".engagewise-floating-btn")
      ) {
        return candidate;
      }
    }
  }

  const allEditableElements = Array.from(
    document.querySelectorAll("[contenteditable='true'], div[role='textbox']")
  );

  for (const element of allEditableElements) {
    if (
      isVisible(element) &&
      !element.closest(".engagewise-panel") &&
      !element.closest(".engagewise-floating-btn")
    ) {
      return element;
    }
  }

  return null;
}

function waitForEditor(timeout = 5000) {
  return new Promise((resolve) => {
    const startedAt = Date.now();

    const timer = setInterval(() => {
      const editor = findLinkedInEditor();

      if (editor) {
        clearInterval(timer);
        resolve(editor);
        return;
      }

      if (Date.now() - startedAt >= timeout) {
        clearInterval(timer);
        resolve(null);
      }
    }, 150);
  });
}

function simulateRealClick(element) {
  element.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });

  element.focus();

  ["pointerdown", "mousedown", "mouseup", "click"].forEach((eventType) => {
    element.dispatchEvent(
      new MouseEvent(eventType, {
        bubbles: true,
        cancelable: true,
        view: window
      })
    );
  });
}

function insertTextIntoEditor(editor, content) {
  try {
    editor.focus();

    // First method: native text insertion.
    const success = document.execCommand("insertText", false, content);

    if (success) {
      triggerEditorEvents(editor, content);
      return true;
    }

    // Second method: direct paragraph insertion.
    editor.innerHTML = "";

    const lines = content.split("\n");

    lines.forEach((line) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = line.trim() === "" ? "\u00A0" : line;
      editor.appendChild(paragraph);
    });

    triggerEditorEvents(editor, content);
    return true;
  } catch (error) {
    console.error("Insert failed:", error);
    return false;
  }
}

function triggerEditorEvents(editor, content) {
  editor.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      cancelable: true,
      inputType: "insertText",
      data: content
    })
  );

  editor.dispatchEvent(
    new Event("change", {
      bubbles: true
    })
  );

  editor.dispatchEvent(
    new KeyboardEvent("keyup", {
      bubbles: true,
      cancelable: true,
      key: " "
    })
  );
}

function isVisible(element) {
  if (!element) return false;

  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);

  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 0 &&
    rect.right > 0 &&
    style.visibility !== "hidden" &&
    style.display !== "none" &&
    style.opacity !== "0"
  );
}

function buildGeminiUrl(apiKey, modelName) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

async function fetchWithRetry(url, options, maxRetries = 3) {
  let lastResponse;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, options);
    lastResponse = response;

    if (response.ok) return response;

    const clonedResponse = response.clone();
    const message = await extractErrorMessage(clonedResponse);

    const temporaryError =
      response.status === 429 ||
      response.status === 500 ||
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504 ||
      message.toLowerCase().includes("high demand") ||
      message.toLowerCase().includes("unavailable") ||
      message.toLowerCase().includes("overloaded");

    if (!temporaryError || attempt === maxRetries) {
      return response;
    }

    await delay(1200 * attempt);
  }

  return lastResponse;
}

async function extractErrorMessage(response) {
  const errorData = await response.json().catch(() => null);
  return errorData?.error?.message || `API error: ${response.status}`;
}

function cleanApiError(message) {
  const lower = message.toLowerCase();

  if (lower.includes("api key not valid")) {
    return "Invalid API key. Please create a new Gemini API key.";
  }

  if (lower.includes("quota")) {
    return "Gemini quota is finished or not active. Try another API key or enable billing.";
  }

  if (
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("unavailable")
  ) {
    return "Gemini is busy right now. Try again after a few minutes.";
  }

  if (lower.includes("billing")) {
    return "Billing or project access issue. Check your Google AI Studio project.";
  }

  if (lower.includes("permission")) {
    return "This API key does not have permission to use Gemini.";
  }

  return message;
}

function setPanelStatus(element, message, isError = false) {
  element.textContent = message;
  element.className = isError
    ? "engagewise-status error"
    : "engagewise-status";
}

function showToast(message) {
  const oldToast = document.querySelector(".engagewise-toast");
  if (oldToast) oldToast.remove();

  const toast = document.createElement("div");
  toast.className = "engagewise-toast";
  toast.textContent = message;

  document.body.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("show");
  }, 20);

  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}