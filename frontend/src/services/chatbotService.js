/**
 * What it does: Sends questions and ultra-compact Payra workbook tables (~75% fewer tokens) to the `chat` Edge Function, cleaning any Markdown/LaTeX on return.
 * Who uses it: Imported by `frontend/src/features/cost-modelling/hooks/usePayraChat.js` and Vitest verification tests.
 * What it talks to: Invokes `backend/supabase/functions/chat/index.ts` via `supabase.functions.invoke("chat")` and `questionRouter.js`.
 */

import { supabase } from "./supabaseClient";
import { routePayraQuestion } from "../features/cost-modelling/assistant/questionRouter";
import { DATA_NOTE_LOW_OUTLIER } from "../features/cost-modelling/assistant/payraQueryEngine";
import { FALLBACK_PAYRA_ASSUMPTIONS, FALLBACK_PAYRA_MONTHLY_2026 } from "../data/payraCostModelData";
import { FALLBACK_PAYRA_YEARLY_TARIFF, FALLBACK_PAYRA_CAPEX_BREAKDOWN } from "../data/payraLifecycleAndCapexData";

function formatCleanPlainText(raw = "") {
  return String(raw)
    .replace(/\\\[|\\\]|\\\(|\\\)/g, "")
    .replace(/\\left|\\right/g, "")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1 ÷ $2)")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\_/g, "_")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/^\*\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildPayraContextFacts(engineResult, modelData = {}, recentHistory = []) {
  const assumptions = modelData.assumptions || FALLBACK_PAYRA_ASSUMPTIONS;
  const monthly2026 = modelData.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const yearlyTariff = modelData.rawYearlyTariff || modelData.yearlyTariff || FALLBACK_PAYRA_YEARLY_TARIFF;
  const capexBreakdown = modelData.capexBreakdown || FALLBACK_PAYRA_CAPEX_BREAKDOWN;

  const totalEnergy2026Kwh = monthly2026.reduce((sum, m) => sum + Number(m.energy_kwh || 0), 0);
  const monthly2026Table = [
    "Month|PF|HR|Eff|kWh|FuelMT|FuelTk/MT|FuelTk|UnitFuel|FixedTk|UnitFixed|VOMTk|UnitVOM|UnitNonFuel|COG",
    ...monthly2026.map((m) =>
      [m.month_label, m.plant_factor, m.heat_rate_kcal_kwh, m.efficiency, m.energy_kwh, m.fuel_consumption_mt, m.fuel_price_tk_mt, m.total_fuel_cost_tk, m.unit_fuel_cost_tk_kwh, m.total_fixed_cost_tk, m.unit_fixed_cost_tk_kwh, m.variable_om_cost_tk, m.unit_variable_om_tk_kwh, m.unit_non_fuel_cost_tk_kwh, m.unit_cog_tk_kwh].join("|")
    ),
  ].join("\n");

  const yearly25Table = [
    "Yr|LoanInt|ROE|WCInt|Depr|FixedOM|VOMP|Fuel|TotalTariff|DF|LoanPrincipalTk|EqPaybackTk|TotalPaybackTk|LoanBalTk|EqBalTk",
    ...yearlyTariff.map((y) =>
      [y.year_number, y.loan_interest_tk_kwh, y.roe_tk_kwh, y.working_cap_interest_tk_kwh, y.depreciation_tk_kwh, y.fixed_om_tk_kwh, y.variable_om_tk_kwh, y.fuel_cost_tk_kwh, y.total_energy_cost_tk_kwh, y.discount_factor, y.loan_principal_repayment_tk, y.equity_payback_tk, y.total_payback_tk, y.loan_ending_balance_tk, y.equity_ending_balance_tk].join("|")
    ),
  ].join("\n");

  const capex17Table = [
    "SL|Item|TotalTk|Share%",
    ...capexBreakdown.map((c) =>
      [c.sl_no, c.item_name, c.total_amount_tk, (Number(c.share_of_project_cost) * 100).toFixed(2)].join("|")
    ),
  ].join("\n");

  return {
    matchedEngineFact: engineResult.status === "unknown" ? null : engineResult.answer,
    matchedNumbers: engineResult.numbers || {},
    recentConversation: recentHistory.slice(-4).map((m) => ({
      role: m.role,
      content: m.role === "user" ? m.text : m.answer,
    })),
    plainEnglishFormulas: {
      lifecycleFuelCostTkKwh: "(Coal Price USD/MT ÷ 1000 ÷ Heating Value kcal/kg) × Net Heat Rate kcal/kWh × Exchange Rate Tk/USD",
      monthlyUnitFuelCostTkKwh: "(Coal Consumed MT × Fuel Price Tk/MT) ÷ Net Generation kWh",
      monthlyUnitCogTkKwh: "Unit Fuel Cost + Unit Fixed Cost + Unit Variable O&M",
      levelizedTariffTkKwh: "Fuel Cost (Tk/kWh) + Variable O&M (0.30 Tk/kWh) + Non-Fuel Fixed Component scaled by (85% ÷ Plant Factor)",
    },
    assumptions,
    monthly2026Summary: { totalEnergy2026Kwh, highestCog: "Dec'26 (11.245024)", lowestCog: `Oct'26 (3.696346 — ${DATA_NOTE_LOW_OUTLIER})` },
    monthly2026Table,
    yearly25Table,
    capex17Table,
  };
}

export async function askPayraAssistant(questionText, modelData = {}, recentHistory = []) {
  const engineResult = routePayraQuestion(questionText, modelData, recentHistory);

  if (
    engineResult.status === "refused_injection" ||
    engineResult.status === "outside_scope" ||
    engineResult.status === "out_of_range" ||
    engineResult.status === "clarify"
  ) {
    return engineResult;
  }

  try {
    const factsPayload = buildPayraContextFacts(engineResult, modelData, recentHistory);
    const timeoutMs = import.meta.env.MODE === "test" ? 3500 : 12000;
    const timeoutFallback = new Promise((resolve) =>
      setTimeout(() => resolve({ data: null, error: new Error("Edge Function timeout") }), timeoutMs)
    );
    const { data, error } = await Promise.race([
      supabase.functions.invoke("chat", { body: { question: questionText, facts: factsPayload } }),
      timeoutFallback,
    ]);

    if (error || !data?.reply) {
      return engineResult;
    }

    let finalReply = formatCleanPlainText(data.reply);
    if (engineResult.answer.includes(DATA_NOTE_LOW_OUTLIER) && !finalReply.includes(DATA_NOTE_LOW_OUTLIER)) {
      finalReply = `${finalReply}\n${DATA_NOTE_LOW_OUTLIER}`;
    }

    return {
      ...engineResult,
      status: "answered_by_llm",
      answer: finalReply,
      source: `${engineResult.source} (${data.provider || "LLM"})`,
    };
  } catch {
    return engineResult;
  }
}
