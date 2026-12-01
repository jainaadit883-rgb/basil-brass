import { GoogleGenerativeAI } from "@google/generative-ai";

const genai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export interface ReplyAnalysis {
  intent: "attending" | "declining" | "unclear" | "opt_out";
  plusOnes: number;       // 0 if not mentioned
  dietary: string[];      // empty if none
}

function keywordFallback(replyText: string): ReplyAnalysis {
  const t = replyText.toLowerCase();
  const dietary: string[] = [];
  if (/vegan/i.test(t)) dietary.push("vegan");
  if (/vegetarian/i.test(t)) dietary.push("vegetarian");
  if (/gluten/i.test(t)) dietary.push("gluten-free");
  if (/nut/i.test(t)) dietary.push("nut allergy");
  if (/halal/i.test(t)) dietary.push("halal");
  if (/kosher/i.test(t)) dietary.push("kosher");

  const plusMatch = t.match(/\b(\d+)\s*(plus[\s-]one|extra|guest|people|person|friend)/);
  const plusOnes = plusMatch ? Math.min(parseInt(plusMatch[1]), 10) : 0;

  if (/\b(unsubscribe|opt.?out|remove me|stop)\b/.test(t)) return { intent: "opt_out", plusOnes: 0, dietary: [] };
  if (/\b(yes|yep|yup|sure|absolutely|definitely|coming|attend|be there|count me in|i.?ll be|i will|joining|see you)\b/.test(t)) return { intent: "attending", plusOnes, dietary };
  if (/\b(no\b|nope|can.?t|cannot|won.?t|unable|decline|not coming|not attend|won.?t be|sorry)\b/.test(t)) return { intent: "declining", plusOnes: 0, dietary: [] };
  return { intent: "unclear", plusOnes: 0, dietary: [] };
}

export async function analyzeReply(replyText: string): Promise<ReplyAnalysis> {
  const model = genai.getGenerativeModel({ model: "gemini-1.5-flash-8b" });

  const prompt = `Analyze this RSVP reply and return JSON only.

Reply: "${replyText}"

JSON format:
{"intent":"attending"|"declining"|"unclear"|"opt_out","plusOnes":0,"dietary":[]}

Rules: attending=clearly coming, declining=clearly not coming, opt_out=wants to unsubscribe, unclear=ambiguous. plusOnes=extra guests not counting themselves. Return raw JSON only.`;

  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), 5000)
  );

  try {
    const result = await Promise.race([model.generateContent(prompt), timeout]);
    const raw = (result as Awaited<ReturnType<typeof model.generateContent>>).response.text().trim();
    const cleaned = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim();
    const parsed = JSON.parse(cleaned) as ReplyAnalysis;
    parsed.plusOnes = Math.max(0, Math.floor(Number(parsed.plusOnes) || 0));
    parsed.dietary = Array.isArray(parsed.dietary) ? parsed.dietary.map(String) : [];
    return parsed;
  } catch {
    // Gemini timed out or failed — fall back to keyword matching instantly
    return keywordFallback(replyText);
  }
}
