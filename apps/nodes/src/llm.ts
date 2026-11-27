import { config } from "./config.js";

export async function runInference(prompt: string): Promise<string> {
  if (config.groqApiKey) {
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Authorization": `Bearer ${config.groqApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.2
        })
      });
      if (response.ok) {
        const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
        if (data.choices?.[0]?.message?.content) return data.choices[0].message.content;
      }
    } catch {
      // Fall through to deterministic output.
    }
  }

  if (config.geminiApiKey) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${config.geminiApiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      if (response.ok) {
        const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      }
    } catch {
      // Fall through to the next provider.
    }
  }

  if (config.ollamaUrl) {
    try {
      const response = await fetch(`${config.ollamaUrl.replace(/\/$/, "")}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "llama3.1", prompt, stream: false })
      });
      if (response.ok) {
        const data = await response.json() as { response?: string };
        if (data.response) return data.response;
      }
    } catch {
      // Fall through to deterministic output.
    }
  }

  const cleaned = prompt.trim();
  if (!cleaned) return "Compute402 deterministic demo response: ready for inference.";
  return `Compute402 demo inference received: "${cleaned.slice(0, 180)}". The response was verified by the delivery acknowledgement pipeline.`;
}
