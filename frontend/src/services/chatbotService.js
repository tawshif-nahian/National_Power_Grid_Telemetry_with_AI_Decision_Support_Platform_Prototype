/**
 * What it does: Calls the `chat` Supabase Edge Function with verified Payra facts and recent chat history, falling back to the Part A engine if offline.
 * Who uses it: Imported by `frontend/src/features/cost-modelling/hooks/usePayraChat.js`.
 * What it talks to: Invokes `backend/supabase/functions/chat/index.ts` via `supabase.functions.invoke("chat")` and calls `routePayraQuestion` in `questionRouter.js`.
 */

import { supabase } from "./supabaseClient";
import { routePayraQuestion } from "../features/cost-modelling/assistant/questionRouter";
import { DATA_NOTE_LOW_OUTLIER } from "../features/cost-modelling/assistant/payraQueryEngine";
import {
  FALLBACK_PAYRA_ASSUMPTIONS,
  FALLBACK_PAYRA_MONTHLY_2026,
} from "../data/payraCostModelData";
import {
  FALLBACK_PAYRA_YEARLY_TARIFF,
  FALLBACK_PAYRA_CAPEX_BREAKDOWN,
} from "../data/payraLifecycleAndCapexData";

function buildPayraContextFacts(engineResult, modelData = {}, recentHistory = []) {
  const assumptions = modelData.assumptions || FALLBACK_PAYRA_ASSUMPTIONS;
  const monthly2026 = modelData.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const yearlyTariff =
    modelData.rawYearlyTariff ||
    modelData.yearlyTariff ||
    FALLBACK_PAYRA_YEARLY_TARIFF;
  const capexBreakdown =
    modelData.capexBreakdown || FALLBACK_PAYRA_CAPEX_BREAKDOWN;

  return {
    matchedEngineFact:
      engineResult.status === "unknown" ? null : engineResult.answer,
    matchedNumbers: engineResult.numbers || {},
    recentConversation: recentHistory.slice(-4).map((m) => ({
      role: m.role,
      content: m.role === "user" ? m.text : m.answer,
    })),
    payraBaselineAssumptions: assumptions,
    monthly2026Schedule: monthly2026.map((m) => ({
      month: m.month_label,
      plantFactor: m.plant_factor,
      heatRateKcalKwh: m.heat_rate_kcal_kwh,
      efficiency: m.efficiency,
      energyKwh: m.energy_kwh,
      fuelConsumptionMt: m.fuel_consumption_mt,
      totalFuelCostTk: m.total_fuel_cost_tk,
      unitFuelCostTkKwh: m.unit_fuel_cost_tk_kwh,
      totalFixedCostTk: m.total_fixed_cost_tk,
      unitFixedCostTkKwh: m.unit_fixed_cost_tk_kwh,
      unitVariableOmTkKwh: m.unit_variable_om_tk_kwh,
      unitCogTkKwh: m.unit_cog_tk_kwh,
      dataNote: m.month_label === "Oct'26" ? DATA_NOTE_LOW_OUTLIER : undefined,
    })),
    lifecycleTariffEras: {
      gracePeriodYears1To4: yearlyTariff[0],
      loanRepaymentYear5: yearlyTariff[4],
      loanRepaymentFinalYear15: yearlyTariff[14],
      postDebtYear16: yearlyTariff[15],
      finalYear25: yearlyTariff[24],
    },
    capexAnnexIItems: capexBreakdown.map((c) => ({
      sl_no: c.sl_no,
      item_name: c.item_name,
      total_amount_tk: c.total_amount_tk,
      share_pct: Number((Number(c.share_of_project_cost) * 100).toFixed(2)),
    })),
  };
}

export async function askPayraAssistant(
  questionText,
  modelData = {},
  recentHistory = []
) {
  // 1. Always compute the deterministic Part A engine result first (including follow-up history)
  const engineResult = routePayraQuestion(
    questionText,
    modelData,
    recentHistory
  );

  // Immediately return deterministic refusals (prompt injection, out-of-scope countries/plants,
  // out-of-range dates/items) and ambiguity clarifications without calling the LLM.
  if (
    engineResult.status === "refused_injection" ||
    engineResult.status === "outside_scope" ||
    engineResult.status === "out_of_range" ||
    engineResult.status === "clarify"
  ) {
    return engineResult;
  }

  // 2. Call the server-side Supabase Edge Function (`chat`) for both matched facts
  //    AND conversational follow-ups (`status === "unknown"`).
  try {
    const factsPayload = buildPayraContextFacts(
      engineResult,
      modelData,
      recentHistory
    );

    const { data, error } = await supabase.functions.invoke("chat", {
      body: {
        question: questionText,
        facts: factsPayload,
      },
    });

    if (error || !data?.reply) {
      return engineResult;
    }

    let finalReply = String(data.reply).trim();
    if (
      engineResult.answer.includes(DATA_NOTE_LOW_OUTLIER) &&
      !finalReply.includes(DATA_NOTE_LOW_OUTLIER)
    ) {
      finalReply = `${finalReply}\n${DATA_NOTE_LOW_OUTLIER}`;
    }

    return {
      ...engineResult,
      status: "answered_by_llm",
      answer: finalReply,
      source: `${engineResult.source} (${data.provider || "LLM"})`,
    };
  } catch {
    // 3. Fallback: If the Edge Function or LLM is unavailable, show the Part A engine's answer
    return engineResult;
  }
}
