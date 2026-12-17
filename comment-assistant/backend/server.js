import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8787;

app.use(express.json({ limit: "20kb" }));

app.use(
  cors({
    origin: true,
    methods: ["POST", "GET"],
    allowedHeaders: ["Content-Type"]
  })
);

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many requests. Please wait and try again."
  }
});

app.use("/api", limiter);

/* ----------------------------------------------------
   Allowed frontend values
---------------------------------------------------- */

const allowedTones = [
  "professional",
  "friendly",
  "insightful",
  "supportive",
  "question-based",
  "concise"
];

const allowedLengths = [
  "very short",
  "short",
  "medium"
];

const toneInstructions = {
  professional: "Write in a professional, polished LinkedIn tone.",
  friendly: "Write in a warm, friendly, natural LinkedIn tone.",
  insightful: "Add a thoughtful insight or useful perspective.",
  supportive: "Write in a supportive and encouraging tone.",
  "question-based": "Write each comment as a smart question that encourages discussion.",
  concise: "Write in a very concise and direct tone."
};

const lengthInstructions = {
  "very short": "Keep each comment under 12 words.",
  short: "Keep each comment under 25 words.",
  medium: "Keep each comment under 45 words."
};

/* ----------------------------------------------------
   Validation
---------------------------------------------------- */

function validateInput(postText, tone, length) {
  if (!postText || typeof postText !== "string") {
    return "Post text is required.";
  }

  if (postText.trim().length < 30) {
    return "Post text is too short.";
  }

  if (postText.length > 5000) {
    return "Post text is too long.";
  }

  if (!allowedTones.includes(tone)) {
    return "Invalid tone selected.";
  }

  if (!allowedLengths.includes(length)) {
    return "Invalid length selected.";
  }

  return null;
}

/* ----------------------------------------------------
   Prompt builder
---------------------------------------------------- */

function buildPrompt(postText, tone, length) {
  const toneInstruction = toneInstructions[tone] || toneInstructions.professional;
  const lengthInstruction = lengthInstructions[length] || lengthInstructions.short;

  return `
You are a professional LinkedIn writing assistant.

Generate 5 LinkedIn comment suggestions based on the LinkedIn post below.

Rules:
- Comments must sound human, natural, and specific.
- Do not use hashtags.
- Do not use emojis.
- Do not mention AI.
- Do not write generic praise such as "Great post" unless followed by a specific insight.
- Do not claim personal experience unless clearly supported by the post.
- Do not write sales-like or spammy comments.
- Do not automate LinkedIn actions.
- Each comment should be suitable for manual review, editing, copying, and posting by the user.
- Avoid repeating the same sentence structure.
- Make each comment meaningfully different from the others.
- Return only valid JSON. Do not add markdown. Do not add explanation.

Tone instruction:
${toneInstruction}

Length instruction:
${lengthInstruction}

Return this exact JSON structure:
{
  "comments": [
    "comment 1",
    "comment 2",
    "comment 3",
    "comment 4",
    "comment 5"
  ]
}

LinkedIn post:
"""
${postText}
"""
`;
}

/* ----------------------------------------------------
   JSON parser
---------------------------------------------------- */

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);

    if (!match) {
      return null;
    }

    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

/* ----------------------------------------------------
   Health check
---------------------------------------------------- */

app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "EngageWise AI Backend - Gemini",
    model: "gemini-3.1-flash-lite-preview",
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    keyPreview: process.env.GEMINI_API_KEY
      ? `${process.env.GEMINI_API_KEY.slice(0, 7)}...`
      : "missing"
  });
});

/* ----------------------------------------------------
   Generate comments endpoint
---------------------------------------------------- */

app.post("/api/generate-comments", async (req, res) => {
  try {
    const {
      postText,
      tone = "professional",
      length = "short"
    } = req.body;

    const validationError = validateInput(postText, tone, length);

    if (validationError) {
      return res.status(400).json({
        error: validationError
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is missing in backend .env file."
      });
    }

    const prompt = buildPrompt(postText.trim(), tone, length);

    console.log("Sending request to Gemini...");
    console.log("Tone:", tone);
    console.log("Length:", length);

    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-preview:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: prompt
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.7,
            responseMimeType: "application/json"
          }
        })
      }
    );

    const geminiData = await geminiResponse.json();

    if (!geminiResponse.ok) {
      console.error("Gemini Error:", geminiData);

      return res.status(500).json({
        error: "Gemini request failed.",
        details:
          geminiData?.error?.message ||
          JSON.stringify(geminiData)
      });
    }

    const outputText =
      geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    console.log("Gemini raw output:", outputText);

    const parsed = safeJsonParse(outputText);

    if (!parsed || !Array.isArray(parsed.comments)) {
      return res.status(500).json({
        error: "Gemini returned invalid JSON.",
        rawOutput: outputText
      });
    }

    const comments = parsed.comments
      .map(comment => String(comment).trim())
      .filter(comment => comment.length > 0)
      .slice(0, 5);

    if (comments.length === 0) {
      return res.status(500).json({
        error: "Gemini returned empty comments."
      });
    }

    return res.json({
      comments
    });
  } catch (error) {
    console.error("Server Error:", error);

    return res.status(500).json({
      error: "Server error while generating comments.",
      details: error.message
    });
  }
});

/* ----------------------------------------------------
   Start server
---------------------------------------------------- */

app.listen(PORT, () => {
  console.log(`EngageWise AI backend running on http://localhost:${PORT}`);
});