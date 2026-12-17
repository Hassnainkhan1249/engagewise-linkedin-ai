const apiKeyInput = document.getElementById("apiKey");
const saveKeyButton = document.getElementById("saveKey");
const topicInput = document.getElementById("topic");
const toneSelect = document.getElementById("tone");
const lengthSelect = document.getElementById("length");
const generateButton = document.getElementById("generate");
const loadingBox = document.getElementById("loading");
const resultsBox = document.getElementById("results");
const postList = document.getElementById("postList");
const statusText = document.getElementById("status");

document.addEventListener("DOMContentLoaded", async () => {
  const data = await chrome.storage.local.get("geminiApiKey");

  if (data.geminiApiKey) {
    apiKeyInput.value = data.geminiApiKey;
  }
});

saveKeyButton.addEventListener("click", async () => {
  const apiKey = apiKeyInput.value.trim();

  if (!apiKey) {
    showStatus("Please paste your Gemini API key first.", true);
    return;
  }

  await chrome.storage.local.set({ geminiApiKey: apiKey });
  showStatus("API key saved successfully.");
});

generateButton.addEventListener("click", async () => {
  const topic = topicInput.value.trim();
  const tone = toneSelect.value;
  const length = lengthSelect.value;

  if (!topic) {
    showStatus("Please enter a topic first.", true);
    return;
  }

  const data = await chrome.storage.local.get("geminiApiKey");

  if (!data.geminiApiKey) {
    showStatus("Please save your Gemini API key first.", true);
    return;
  }

  setLoading(true);
  showStatus("");
  postList.innerHTML = "";
  resultsBox.classList.add("hidden");

  try {
    const posts = await generateLinkedInPosts(data.geminiApiKey, topic, tone, length);
    renderPosts(posts);
    showStatus("Posts generated successfully.");
  } catch (error) {
    console.error(error);
    showStatus(error.message || "Something went wrong while generating posts.", true);
  } finally {
    setLoading(false);
  }
});

async function generateLinkedInPosts(apiKey, topic, tone, length) {
  const lengthGuide = {
    short: "60 to 90 words",
    medium: "120 to 170 words",
    long: "220 to 280 words"
  };

  const prompt = `
You are a professional LinkedIn content strategist.

Generate exactly 3 LinkedIn post options.

Topic:
${topic}

Tone:
${tone}

Length:
${lengthGuide[length]}

Rules:
- Use a strong first-line hook.
- Make each post different in angle.
- Use short paragraphs.
- Avoid fake statistics.
- Avoid overused phrases like "in today's fast-paced world".
- Include 3 to 5 relevant hashtags at the end.
- Return only valid JSON.
- Do not use markdown.
- Do not wrap the JSON in code fences.

Required JSON format:
{
  "posts": [
    {
      "title": "Short title",
      "content": "Full LinkedIn post"
    },
    {
      "title": "Short title",
      "content": "Full LinkedIn post"
    },
    {
      "title": "Short title",
      "content": "Full LinkedIn post"
    }
  ]
}
`;

 const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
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
        maxOutputTokens: 2048,
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    const message = errorData?.error?.message || `Gemini API error: ${response.status}`;
    throw new Error(message);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error("No response received from Gemini.");
  }

  let parsed;

  try {
    parsed = JSON.parse(rawText);
  } catch {
    const cleaned = rawText.replace(/```json|```/g, "").trim();
    parsed = JSON.parse(cleaned);
  }

  if (!parsed.posts || !Array.isArray(parsed.posts)) {
    throw new Error("Gemini returned an invalid format.");
  }

  return parsed.posts.slice(0, 3);
}

function renderPosts(posts) {
  postList.innerHTML = "";

  posts.forEach((post, index) => {
    const card = document.createElement("div");
    card.className = "post-card";

    const title = document.createElement("h3");
    title.textContent = post.title || `Option ${index + 1}`;

    const content = document.createElement("p");
    content.textContent = post.content || "";

    const actions = document.createElement("div");
    actions.className = "post-actions";

    const copyButton = document.createElement("button");
    copyButton.className = "copy-btn";
    copyButton.textContent = "Copy";

    const useButton = document.createElement("button");
    useButton.className = "use-btn";
    useButton.textContent = "Use on LinkedIn";

    copyButton.addEventListener("click", async () => {
      await navigator.clipboard.writeText(post.content);
      showStatus("Copied to clipboard.");
    });

    useButton.addEventListener("click", async () => {
      await sendPostToLinkedIn(post.content);
    });

    actions.appendChild(copyButton);
    actions.appendChild(useButton);

    card.appendChild(title);
    card.appendChild(content);
    card.appendChild(actions);

    postList.appendChild(card);
  });

  resultsBox.classList.remove("hidden");
}

async function sendPostToLinkedIn(content) {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  if (!tab || !tab.url || !tab.url.includes("linkedin.com")) {
    showStatus("Please open LinkedIn first, then click Use on LinkedIn.", true);
    return;
  }

  chrome.tabs.sendMessage(
    tab.id,
    {
      action: "INSERT_LINKEDIN_POST",
      content
    },
    (response) => {
      if (chrome.runtime.lastError) {
        showStatus("Refresh LinkedIn and try again.", true);
        return;
      }

      if (response?.success) {
        showStatus("Post inserted into LinkedIn composer.");
        window.close();
      } else {
        showStatus(response?.message || "Could not insert post.", true);
      }
    }
  );
}

function setLoading(isLoading) {
  loadingBox.classList.toggle("hidden", !isLoading);
  generateButton.disabled = isLoading;
  generateButton.textContent = isLoading ? "Generating..." : "Generate Posts";
}

function showStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.className = isError ? "status error" : "status";
}