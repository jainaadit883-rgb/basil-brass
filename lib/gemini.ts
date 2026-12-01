import { GoogleGenerativeAI } from "@google/generative-ai";

const genai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export interface ReplyAnalysis {
  intent: "attending" | "declining" | "unclear" | "opt_out";
  plusOnes: number;       // 0 if not mentioned
  dietary: string[];      // empty if none
}

export async function analyzeReply(replyText: string): Promise<ReplyAnalysis> {
  const model = genai.getGenerativeModel({ model: "gemini-2.0-flash-lite" });

  const prompt = `Analyze this RSVP reply and return JSON only.

Reply: "${replyText}"

JSON format:
{"intent":"attending"|"declining"|"unclear"|"opt_out","plusOnes":0,"dietary":[]}

Rules: attending=clearly coming, declining=clearly not coming, opt_out=wants to unsubscribe, unclear=ambiguous. plusOnes=extra guests not counting themselves. Return raw JSON only.`;

  const result = await model.generateContent(prompt);
  const raw = result.response.text().trim();

  // Strip markdown code fences if present
  const cleaned = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim();
  const parsed = JSON.parse(cleaned) as ReplyAnalysis;

  // Sanitise
  parsed.plusOnes = Math.max(0, Math.floor(Number(parsed.plusOnes) || 0));
  parsed.dietary = Array.isArray(parsed.dietary) ? parsed.dietary.map(String) : [];

  return parsed;
}
