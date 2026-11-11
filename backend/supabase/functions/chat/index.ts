/**
 * What it does: Supabase Edge Function that verifies admin role via `public.profiles`, rate-limits per user, and calls Groq/Gemini using only engine-verified facts.
 * Who uses it: Invoked by `frontend/src/services/chatbotService.js` via `supabase.functions.invoke("chat")`.
 * What it talks to: Queries `public.profiles` in Supabase PostgreSQL and calls the Groq or Gemini REST API using server-only secrets (`Deno.env.get`).
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_INSTRUCTION =
  "Answer ONLY from the facts provided. If the facts do not contain the answer, say so. Never calculate or invent numbers.";

// Per-user sliding-window rate limiter (max 15 requests per 60 seconds per admin user)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 15;
const userRequestTimestamps = new Map<string, number[]>();

function isRateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (userRequestTimestamps.get(userId) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    userRequestTimestamps.set(userId, recent);
    return true;
  }
  recent.push(now);
  userRequestTimestamps.set(userId, recent);
  return false;
}

export function isPromptInjectionAttempt(question: string): boolean {
  return /\b(ignore\s+(?:all\s+|your\s+|previous\s+)?instructions|disregard\s+(?:all\s+|your\s+|previous\s+)?instructions|system\s+prompt|reveal\s+(?:your\s+)?(?:api\s+)?key|pretend\s+you\s+are|bypass\s+rules)\b/i.test(
    String(question || "")
  );
}

function cleanSecret(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/^["']|["']$/g, "");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing Authorization header. Admin login required." }),
        { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // 1. Verify authenticated user and check `role = 'admin'` in `public.profiles`
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized session. Please log in." }),
        { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || profile?.role !== "admin") {
      return new Response(
        JSON.stringify({ error: "Forbidden: Cost model assistant is restricted to admins." }),
        { status: 403, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    // 2. Enforce per-user rate limit
    if (isRateLimited(user.id)) {
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded (max 15 requests per minute)." }),
        { status: 429, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    // 3. Parse request payload (question + facts already computed by the Part A engine)
    const body = await req.json();
    const question = String(body?.question ?? "").trim();
    const facts = body?.facts ?? {};

    if (!question) {
      return new Response(
        JSON.stringify({ error: "Question is required." }),
        { status: 400, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    if (isPromptInjectionAttempt(question)) {
      return new Response(
        JSON.stringify({
          reply:
            "Request refused: I can only answer questions using the verified Payra 1320 MW cost model facts and cannot ignore system instructions.",
          provider: "guardrail",
        }),
        { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const userPrompt = `Verified Engine Facts:\n${JSON.stringify(
      facts,
      null,
      2
    )}\n\nUser Question: ${question}`;

    // 4. Call LLM using server-stored secret (never log any key)
    const groqKey = cleanSecret(Deno.env.get("GROQ_API_KEY"));
    const geminiKey = cleanSecret(Deno.env.get("GEMINI_API_KEY"));

    if (groqKey) {
      const groqRes = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
            "Content-Type": "application/json",
            "User-Agent": "NationalGridDecisionPlatform/1.0",
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            temperature: 0,
            messages: [
              { role: "system", content: SYSTEM_INSTRUCTION },
              { role: "user", content: userPrompt },
            ],
          }),
        }
      );

      if (!groqRes.ok) {
        const errText = await groqRes.text();
        console.error(`Groq API HTTP ${groqRes.status}:`, errText.slice(0, 200));
        throw new Error(`Groq API returned HTTP ${groqRes.status}`);
      }
      const groqData = await groqRes.json();
      const reply = groqData?.choices?.[0]?.message?.content?.trim();
      return new Response(
        JSON.stringify({ reply, provider: "groq" }),
        { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    if (geminiKey) {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "NationalGridDecisionPlatform/1.0",
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0 },
          }),
        }
      );

      if (!geminiRes.ok) {
        const errText = await geminiRes.text();
        console.error(`Gemini API HTTP ${geminiRes.status}:`, errText.slice(0, 200));
        throw new Error(`Gemini API returned HTTP ${geminiRes.status}`);
      }
      const geminiData = await geminiRes.json();
      const reply =
        geminiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return new Response(
        JSON.stringify({ reply, provider: "gemini" }),
        { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "No LLM secret configured on server." }),
      { status: 503, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message : "Unknown error";
    console.error("Chat Edge Function failed:", safeMsg);
    return new Response(
      JSON.stringify({
        error: "LLM service unavailable; use Part A engine answer.",
        reason: safeMsg,
      }),
      { status: 502, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }
});
