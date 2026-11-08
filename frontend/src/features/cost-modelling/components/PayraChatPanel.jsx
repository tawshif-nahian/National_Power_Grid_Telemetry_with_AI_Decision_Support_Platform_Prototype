/**
 * What it does: Renders the self-contained Payra 1320 MW Cost Model Assistant panel with quick-question chips, chat log, and source citations.
 * Who uses it: Imported by `CostModellingPage.jsx` and/or `ChatbotWidget.jsx`.
 * What it talks to: Calls `usePayraChat` hook (`Panel -> Hook -> Router -> Engine`). Contains zero calculation logic.
 */

import { MessageSquare, Send, RotateCcw } from "lucide-react";
import { usePayraChat } from "../hooks/usePayraChat";

export default function PayraChatPanel({ modelData = {} }) {
  const {
    messages,
    input,
    setInput,
    quickQuestions,
    sendQuestion,
    clearChat,
  } = usePayraChat(modelData);

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <section className="bg-surface border border-border rounded-2xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-accent" />
            <h3 className="text-base sm:text-lg font-heading font-bold text-text-primary">
              Payra 1320 MW Cost Model Assistant
            </h3>
          </div>
          <p className="text-xs text-text-secondary">
            Deterministic financial &amp; thermodynamic query engine (2026 Monthly
            COG, 25-Year Tariff, Annex-I CAPEX, and What-If checks).
          </p>
        </div>

        <button
          type="button"
          onClick={clearChat}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-bg hover:border-accent text-xs font-heading font-semibold text-text-primary transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5 text-text-secondary" />
          Clear History
        </button>
      </div>

      {/* 8 Clickable Quick-Question Chips */}
      <div className="space-y-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary block">
          Quick Example Questions (Click to Ask)
        </span>
        <div className="flex flex-wrap gap-2">
          {quickQuestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendQuestion(q)}
              className="text-xs font-mono px-3 py-1.5 rounded-lg border border-border bg-bg hover:border-accent hover:text-accent text-text-primary transition-colors cursor-pointer text-left"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Message List */}
      <div className="bg-bg border border-border rounded-xl p-4 max-h-80 overflow-y-auto space-y-3">
        {messages.map((msg) =>
          msg.role === "user" ? (
            <div key={msg.id} className="flex justify-end">
              <div className="bg-accent text-white rounded-xl px-4 py-2.5 max-w-xl text-xs font-sans">
                {msg.text}
              </div>
            </div>
          ) : (
            <div key={msg.id} className="flex justify-start">
              <div className="bg-surface border border-border rounded-xl px-4 py-3 max-w-2xl space-y-2">
                <p className="text-xs text-text-primary whitespace-pre-line font-mono leading-relaxed">
                  {msg.answer}
                </p>
                <div className="border-t border-border pt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">
                    Source: <strong className="text-accent">{msg.source}</strong>
                  </span>
                </div>
              </div>
            </div>
          )
        )}
      </div>

      {/* Text Input Box */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask e.g. 'Total fuel cost, Mar'26', 'Total energy cost, Year 5', or 'CAPEX item 4'..."
          className="flex-1 bg-bg border border-border focus:border-accent rounded-xl px-4 py-2.5 text-xs font-mono text-text-primary placeholder:text-text-secondary outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-heading font-bold uppercase tracking-wider transition-colors cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Ask</span>
        </button>
      </form>
    </section>
  );
}

