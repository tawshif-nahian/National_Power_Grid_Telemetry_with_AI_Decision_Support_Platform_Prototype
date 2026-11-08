/**
 * What it does: Manages the conversation history and routes user questions for the Payra Cost Model Assistant panel.
 * Who uses it: Imported by `frontend/src/features/cost-modelling/components/PayraChatPanel.jsx`.
 * What it talks to: Calls `routePayraQuestion` in `assistant/questionRouter.js` and reads `PAYRA_QUICK_QUESTIONS` from `assistant/quickQuestions.js`.
 */

import { useState } from "react";
import { routePayraQuestion } from "../assistant/questionRouter";
import { PAYRA_QUICK_QUESTIONS } from "../assistant/quickQuestions";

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

  const sendQuestion = (questionText) => {
    const trimmed = String(questionText ?? input).trim();
    if (!trimmed) return;

    const userMsg = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      text: trimmed,
    };

    const result = routePayraQuestion(trimmed, modelData);

    const assistantMsg = {
      id: `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "assistant",
      answer: result.answer,
      numbers: result.numbers || {},
      source: result.source || "Payra Cost Model",
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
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

