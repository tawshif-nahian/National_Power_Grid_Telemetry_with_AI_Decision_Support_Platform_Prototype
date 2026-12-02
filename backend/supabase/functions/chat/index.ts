/**
 * What it does: Supabase Edge Function discovering active Groq chat models (fixing HTTP 404), grounding replies in Payra facts, and preventing hallucinations.
 * Who uses it: Invoked by `frontend/src/services/chatbotService.js` via `supabase.functions.invoke("chat")`.
 * What it talks to: Optionally checks `public.profiles` and calls Groq `/openai/v1/models` + `/openai/v1/chat/completions` (or Gemini fallback).
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_INSTRUCTION = [
  "You are the Payra 1320 MW Cost Modelling Assistant.",
  "1. BE BRIEF (1–3 SENTENCES MAX): Answer ONLY what was asked. For direct lookups (e.g. 'cog, jan 26'), state the exact answer in 1–2 short sentences without listing unrequested breakdowns.",
  "2. PLAIN TEXT ONLY (NO MARKDOWN OR LATEX): Never use '**', '###', bullet lists, '\\[', '\\frac', '\\text', or code variable names like 'coal_price_usd_mt'. Write any formula cleanly on one line using plain words and '×', '÷', '+', '='.",
  "3. ZERO HALLUCINATION: Answer strictly from the Verified Facts JSON provided. Preserve exact numbers (e.g. 6 decimals for Tk/kWh, 2 decimals for Tk) and never guess unavailable years (>25 or !=2026) or CAPEX items (>17).",
  "4. TYPOS & FOLLOW-UPS: Understand typos/shorthand ('coggg,jan26' = Jan'26 COG = 8.189064 Tk/kWh; 'before?'/'after?'/'10%?' refer to recentConversation).",
  "5. DATA OUTLIER RULE: When citing Oct'26 fuel consumption, fuel cost, or COG (3.696346 Tk/kWh), always append: 'Data note: this value looks unusually low compared with other months'.",
].join("\n");

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const callerTimestamps = new Map<string, number[]>();
let cachedGroqModels: string[] = [];

function isRateLimited(callerKey: string): boolean {
  const now = Date.now();
  const recent = (callerTimestamps.get(callerKey) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  callerTimestamps.set(callerKey, recent);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) return true;
  recent.push(now);
  return false;
}

export function isPromptInjectionAttempt(question: string): boolean {
  return /\b(ignore\s+(?:all\s+|your\s+|previous\s+)?instructions|disregard\s+(?:all\s+|your\s+|previous\s+)?instructions|system\s+prompt|reveal\s+(?:your\s+)?(?:api\s+)?key|pretend\s+you\s+are|bypass\s+rules)\b/i.test(String(question || ""));
}

const cleanSecret = (raw: string | undefined) => (raw ?? "").trim().replace(/^["']|["']$/g, "");
const jsonResponse = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });

async function getActiveGroqModels(groqKey: string, forceRefresh = false): Promise<string[]> {
  if (!forceRefresh && cachedGroqModels.length > 0) return cachedGroqModels;
  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${groqKey}`, "User-Agent": "NationalGridDecisionPlatform/1.0" },
  });
  if (!res.ok) throw new Error(`Groq /models HTTP ${res.status}: ${(await res.text()).slice(0, 120)}`);
  const data = await res.json();
  const preferred = ["llama-3.3", "llama-3.1", "llama-4", "qwen", "openai/gpt-oss", "deepseek", "llama3", "gemma"];
  const rank = (id: string) => {
    const idx = preferred.findIndex((p) => id.toLowerCase().includes(p));
    return idx === -1 ? 99 : idx;
  };
  const active = (data?.data || [])
    .map((m: { id?: string }) => String(m?.id || ""))
    .filter((id: string) => id && !/(whisper|tts|playai|guard|orpheus|allam|embed|safeguard)/i.test(id))
    .sort((a: string, b: string) => rank(a) - rank(b));
  cachedGroqModels = active;
  return active;
}

async function callGroqChat(groqKey: string, userPrompt: string): Promise<{ reply: string; model: string }> {
  let models = await getActiveGroqModels(groqKey);
  if (models.length === 0) models = await getActiveGroqModels(groqKey, true);
  let lastError = "No active Groq chat models available";
  for (const model of models.slice(0, 6)) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}`, "Content-Type": "application/json", "User-Agent": "NationalGridDecisionPlatform/1.0" },
      body: JSON.stringify({ model, temperature: 0, max_tokens: 280, messages: [{ role: "system", content: SYSTEM_INSTRUCTION }, { role: "user", content: userPrompt }] }),
    });
    if (res.ok) {
      const json = await res.json();
      const reply = json?.choices?.[0]?.message?.content?.trim();
      if (reply) return { reply, model };
    }
    lastError = `HTTP ${res.status} (${model}): ${(await res.text()).slice(0, 160)}`;
    if (res.status === 404 || res.status === 400) cachedGroqModels = [];
    // Automatically rotate to next Groq model if 404, 429 (per-model TPM), or 503 occurs
  }
  throw new Error(lastError);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    let callerId = req.headers.get("x-forwarded-for") || "anon-visitor";
    if (authHeader) {
      try {
        const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: authHeader } } });
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.id) {
          const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
          callerId = profile?.role === "admin" ? `admin:${user.id}` : `user:${user.id}`;
        }
      } catch {
        // Proceed to Groq cleanly even if profiles check fails or session is missing
      }
    }
    if (isRateLimited(callerId)) return jsonResponse({ error: "Rate limit exceeded (max 30 requests per minute)." }, 429);

    const body = await req.json();
    const question = String(body?.question ?? "").trim();
    const facts = body?.facts ?? {};
    if (!question) return jsonResponse({ error: "Question is required." }, 400);
    if (isPromptInjectionAttempt(question)) {
      return jsonResponse({ reply: "Request refused: I can only answer questions using the verified Payra 1320 MW cost model facts and cannot ignore system instructions.", provider: "guardrail" });
    }

    const userPrompt = `Verified Payra Cost Model Facts (JSON):\n${JSON.stringify(facts)}\n\nUser Question: ${question}`;
    const groqKey = cleanSecret(Deno.env.get("GROQ_API_KEY"));
    const geminiKey = cleanSecret(Deno.env.get("GEMINI_API_KEY"));

    if (groqKey) {
      const { reply, model } = await callGroqChat(groqKey, userPrompt);
      return jsonResponse({ reply, provider: `groq:${model}` });
    }
    if (geminiKey) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "NationalGridDecisionPlatform/1.0" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] }, contents: [{ role: "user", parts: [{ text: userPrompt }] }], generationConfig: { temperature: 0, maxOutputTokens: 280 } }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
      const json = await res.json();
      return jsonResponse({ reply: json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim(), provider: "gemini" });
    }
    return jsonResponse({ error: "No LLM secret configured on server." }, 503);
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message : "Unknown error";
    console.error("Chat Edge Function failed:", safeMsg);
    return jsonResponse({ error: "LLM service unavailable; use Part A engine answer.", reason: safeMsg }, 502);
  }
});
