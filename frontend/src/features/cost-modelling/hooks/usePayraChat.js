/**
 * What it does: Manages the conversation history and calls `chatbotService.js` (with automatic Part A engine fallback) for the Payra Assistant.
 * Who uses it: Imported by `frontend/src/features/cost-modelling/components/PayraChatPanel.jsx`.
 * What it talks to: Calls `askPayraAssistant` in `frontend/src/services/chatbotService.js` and `routePayraQuestion` in `assistant/questionRouter.js`.
 */

import { useState } from "react";
import { routePayraQuestion } from "../assistant/questionRouter";
import { PAYRA_QUICK_QUESTIONS } from "../assistant/quickQuestions";
import { askPayraAssistant } from "../../../services/chatbotService";

const INITIAL_MESSAGE = {
  id: "welcome-msg",
  role: "assistant",
  answer:
    "Ask me any question about the Payra 1320 MW cost model (2026 monthly schedule, 25-year lifecycle tariff, Annex-I CAPEX items 1–17, or What-If scenarios), or click one of the example questions below.",
  numbers: {},
  source: "Payra 1320 MW Cost Model Engine",
};

export function usePayraChat(modelData = {}) {
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");

  const sendQuestion = async (questionText) => {
    const trimmed = String(questionText ?? input).trim();
    if (!trimmed) return;

    const userMsg = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      text: trimmed,
    };

    const historySnapshot = [...messages];
    const partAResult = routePayraQuestion(trimmed, modelData, historySnapshot);
    const assistantMsgId = `assistant-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

    const isConversationalFollowUp =
      partAResult.status === "unknown" ||
      /\b(why|how|explain|summarize|compare)\b/i.test(trimmed);

    const initialAssistantMsg = {
      id: assistantMsgId,
      role: "assistant",
      answer: isConversationalFollowUp
        ? "Consulting Payra 1320 MW cost model facts..."
        : partAResult.answer,
      numbers: partAResult.numbers || {},
      source: partAResult.source || "Payra Cost Model",
    };

    setMessages((prev) => [...prev, userMsg, initialAssistantMsg]);
    setInput("");

    // Call `services/chatbotService.js` (Edge Function -> Groq/Gemini with Part A fallback)
    const finalResult = await askPayraAssistant(
      trimmed,
      modelData,
      historySnapshot
    );

    if (finalResult) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                answer: finalResult.answer,
                numbers: finalResult.numbers || m.numbers,
                source: finalResult.source || m.source,
              }
            : m
        )
      );
    }
  };

  const clearChat = () => {
    setMessages([INITIAL_MESSAGE]);
    setInput("");
  };

  return {
    messages,
    input,
    setInput,
    quickQuestions: PAYRA_QUICK_QUESTIONS,
    sendQuestion,
    clearChat,
  };
}
