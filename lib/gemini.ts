import { GoogleGenerativeAI } from "@google/generative-ai";

const genai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export interface ReplyAnalysis {
  intent: "attending" | "declining" | "unclear" | "opt_out";
  plusOnes: number;       // 0 if not mentioned
  dietary: string[];      // empty if none
}

export async function analyzeReply(replyText: string): Promise<ReplyAnalysis> {
  const model = genai.getGenerativeModel({ model: "gemini-1.5-flash" });

  const prompt = `You are an RSVP assistant. Analyze the guest's reply to an event invitation and return a JSON object.

REPLY TEXT:
"""
${replyText}
"""

Return ONLY valid JSON with these fields:
{
  "intent": one of "attending" | "declining" | "unclear" | "opt_out",
  "plusOnes": integer >= 0 (number of ADDITIONAL guests they are bringing, NOT counting themselves),
  "dietary": array of dietary requirement strings (e.g. ["vegetarian", "nut allergy"])
}

Rules:
- "opt_out": guest asks to be removed, unsubscribed, or stop receiving emails
- "declining": guest clearly cannot attend or says no
- "attending": guest clearly confirms they are coming (may include plus-ones and dietary info)
- "unclear": reply is ambiguous, off-topic, or does not clearly answer whether they are attending
- plusOnes: 0 if they mention only themselves; count extra people (e.g. "my wife and I" = 1 plus one)
- dietary: extract any food restrictions, allergies, or preferences mentioned
- Return raw JSON only, no markdown, no explanation.`;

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
