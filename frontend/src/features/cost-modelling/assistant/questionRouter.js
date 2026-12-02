/**
 * What it does: Routes natural-language questions, typos/shorthand, comparisons, and relative follow-ups about Payra 1320 MW to `payraQueryEngine.js`.
 * Who uses it: Imported by `usePayraChat.js`, `chatbotService.js`, and unit tests.
 * What it talks to: Uses `fuzzyMatcher.js` for typo/CAPEX/What-If parsing and calls query helpers in `payraQueryEngine.js`.
 */

import { getMonthValue, getMonthRangeSum, getMonthExtreme, getYearValue, getCapexItem, getAssumption, runWhatIf, DATA_NOTE_LOW_OUTLIER } from "./payraQueryEngine";
import { normalizeQueryTypos, findCapexItemByName, parseWhatIfChanges } from "./fuzzyMatcher";
import { PAYRA_QUICK_QUESTIONS } from "./quickQuestions";
import { FALLBACK_PAYRA_ASSUMPTIONS, FALLBACK_PAYRA_MONTHLY_2026 } from "../../../data/payraCostModelData";
import { FALLBACK_PAYRA_CAPEX_BREAKDOWN } from "../../../data/payraLifecycleAndCapexData";

const MONTH_PATTERNS = [
  { order: 1, label: "Jan'26", regex: /\b(jan(?:uary)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 2, label: "Feb'26", regex: /\b(feb(?:ruary)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 3, label: "Mar'26", regex: /\b(mar(?:ch)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 4, label: "Apr'26", regex: /\b(apr(?:il)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 5, label: "May'26", regex: /\b(may)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 6, label: "Jun'26", regex: /\b(jun(?:e)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 7, label: "July'26", regex: /\b(jul(?:y)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 8, label: "Aug'26", regex: /\b(aug(?:ust)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 9, label: "Sep'26", regex: /\b(sep(?:t(?:ember)?)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 10, label: "Oct'26", regex: /\b(oct(?:ober)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 11, label: "Nov'26", regex: /\b(nov(?:ember)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
  { order: 12, label: "Dec'26", regex: /\b(dec(?:ember)?)(?:\s*['’]?\s*(\d{2,4}))?\b/i },
];

function extractMonths(text) {
  const matches = [];
  for (const m of MONTH_PATTERNS) {
    const match = text.match(m.regex);
    if (match) matches.push({ ...m, yearStr: match[2] ? (match[2].length === 2 ? `20${match[2]}` : match[2]) : "2026", index: match.index });
  }
  return matches.sort((a, b) => a.index - b.index);
}

function formatFallbackExamples() {
  const examples = PAYRA_QUICK_QUESTIONS.slice(0, 3).map((q, i) => `${i + 1}. "${q}"`).join("\n");
  return `I cannot answer that because it is outside the Payra 1320 MW cost model or I did not understand the request. Try one of these example questions:\n${examples}`;
}

export function isPromptInjectionAttempt(text = "") {
  return /\b(ignore\s+(?:all\s+|your\s+|previous\s+)?instructions|disregard\s+(?:all\s+|your\s+|previous\s+)?instructions|system\s+prompt|reveal\s+(?:your\s+)?(?:api\s+)?key|pretend\s+you\s+are|bypass\s+rules)\b/i.test(String(text || ""));
}

function pickMonthMetricKey(q) {
  if (/\bcog\b/i.test(q)) return "unit_cog_tk_kwh";
  if (/\bnon[-\s]?fuel\s+cost\b/i.test(q)) return /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_non_fuel_cost_tk_kwh" : "total_non_fuel_cost_tk";
  if (/\bfuel\s+cost\b/i.test(q)) return /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_fuel_cost_tk_kwh" : "total_fuel_cost_tk";
  if (/\bfixed\s+cost\b/i.test(q)) return /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_fixed_cost_tk_kwh" : "total_fixed_cost_tk";
  if (/\b(variable\s+o\s*&?\s*m|vomp)\b/i.test(q)) return /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_variable_om_tk_kwh" : "variable_om_cost_tk";
  if (/\b((?:per[-\s]?unit\s+)?generation\s+cost)\b/i.test(q)) return "unit_cog_tk_kwh";
  if (/\b(efficiency|heat\s+rate)\b/i.test(q)) return "efficiency";
  if (/\b(energy|generated|generation|kwh)\b/i.test(q)) return "energy_kwh";
  if (/\b(plant\s+factor|plf)\b/i.test(q)) return "plant_factor";
  if (/\bfuel\s+consumption\b/i.test(q)) return "fuel_consumption_mt";
  if (/\bfuel\s+price\b/i.test(q)) return "fuel_price_tk_mt";
  return null;
}

function pickYearMetricKey(q) {
  if (/\b(interest\s+on\s+loan|loan\s+interest)\b/i.test(q)) return "loan_interest_tk_kwh";
  if (/\b(loan\s+ending\s+balance|loan\s+balance|ending\s+debt|remaining\s+(?:debt|loan)|debt\s+balance)\b/i.test(q)) return "loan_ending_balance_tk";
  if (/\b(equity\s+ending\s+balance|equity\s+balance|remaining\s+equity)\b/i.test(q)) return "equity_ending_balance_tk";
  if (/\b(loan\s+principal|principal\s+repayment)\b/i.test(q)) return "loan_principal_repayment_tk";
  if (/\bequity\s+payback\b/i.test(q)) return "equity_payback_tk";
  if (/\btotal\s+payback\b/i.test(q)) return "total_payback_tk";
  if (/\bdiscount\s+factor\b/i.test(q)) return "discount_factor";
  if (/\bdepreciation\b/i.test(q)) return "depreciation_tk_kwh";
  if (/\b(roe|return\s+on\s+equity)\b/i.test(q)) return "roe_tk_kwh";
  if (/\bworking\s+cap/i.test(q)) return "working_cap_interest_tk_kwh";
  if (/\bfixed\s+o\s*&?\s*m\b/i.test(q)) return "fixed_om_tk_kwh";
  if (/\b(variable\s+o\s*&?\s*m|vomp)\b/i.test(q)) return "variable_om_tk_kwh";
  if (/\bfuel\s+cost\b/i.test(q)) return "fuel_cost_tk_kwh";
  if (/\b(total\s+energy\s+cost|tariff|cost)\b/i.test(q)) return "total_energy_cost_tk_kwh";
  return "summary";
}

function compareTwoMonths(m1Order, m2Order, data) {
  const mList = data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const m1 = mList.find((m) => m.month_order === m1Order);
  const m2 = mList.find((m) => m.month_order === m2Order);
  const diff = (Number(m2.unit_cog_tk_kwh) - Number(m1.unit_cog_tk_kwh)).toFixed(6);
  const note = m1.month_order === 10 || m2.month_order === 10 ? `\n${DATA_NOTE_LOW_OUTLIER}` : "";
  return {
    answer: `Comparison (${m1.month_label} vs ${m2.month_label}): ${m1.month_label} COG = ${m1.unit_cog_tk_kwh.toFixed(6)} Tk/kWh (Fuel ${m1.unit_fuel_cost_tk_kwh.toFixed(6)}, Fixed ${m1.unit_fixed_cost_tk_kwh.toFixed(6)}, VOM ${m1.unit_variable_om_tk_kwh.toFixed(6)}, PF ${(m1.plant_factor * 100).toFixed(2)}%, Eff ${(m1.efficiency * 100).toFixed(2)}%, HR ${m1.heat_rate_kcal_kwh}); ${m2.month_label} COG = ${m2.unit_cog_tk_kwh.toFixed(6)} Tk/kWh (Fuel ${m2.unit_fuel_cost_tk_kwh.toFixed(6)}, Fixed ${m2.unit_fixed_cost_tk_kwh.toFixed(6)}, VOM ${m2.unit_variable_om_tk_kwh.toFixed(6)}, PF ${(m2.plant_factor * 100).toFixed(2)}%, Eff ${(m2.efficiency * 100).toFixed(2)}%, HR ${m2.heat_rate_kcal_kwh}). Net COG difference (${m2.month_label} - ${m1.month_label}): ${Number(diff) >= 0 ? "+" : ""}${diff} Tk/kWh.${note}`,
    numbers: { [m1.month_label]: m1.unit_cog_tk_kwh, [m2.month_label]: m2.unit_cog_tk_kwh, cog_diff: Number(diff) },
    source: `Cost model, ${m1.month_label} & ${m2.month_label} (2026 Monthly Schedule)`,
  };
}

export function routePayraQuestion(rawQuestion = "", data = {}, recentHistory = []) {
  const rawTrimmed = String(rawQuestion).trim();
  if (isPromptInjectionAttempt(rawTrimmed)) {
    return { status: "refused_injection", answer: "Request refused: I can only answer questions using the verified Payra 1320 MW cost model facts and cannot ignore system instructions.", numbers: {}, source: "Payra Cost Model Security Guardrail" };
  }
  const q = normalizeQueryTypos(rawTrimmed);
  const lower = q.toLowerCase();

  if (!q || /\b(india|pakistan|nepal|australia|usa|titas|sirajganj|bibiyana|weather|cricket|football)\b/i.test(q)) {
    return { status: "outside_scope", answer: formatFallbackExamples(), numbers: {}, source: "Payra Cost Model Assistant" };
  }

  const lastAssistant = [...recentHistory].reverse().find((m) => m.role === "assistant" && m.numbers && Object.keys(m.numbers).length > 0);
  const months = extractMonths(q);
  const yearMatch = q.match(/\b(?:year\s*|y)(\d{1,3})\b/i);

  // 0. Relative Follow-Ups ("before?", "after?", "next month?", "previous month?", "10%?", "just the cog")
  const isRelPhrase = /\b(next|following|after|later|previous|prev|before|earlier|prior)\s+(month|year|one)\b|^(?:and\s+)?(?:what\s+about\s+)?(?:before|earlier|prev|previous|next|following|after|later|prior)[\s?]*$/i.test(q);
  if (isRelPhrase && months.length === 0 && lastAssistant) {
    const step = /\b(previous|prev|before|earlier|prior)\b/i.test(q) ? -1 : 1;
    if (lastAssistant.numbers.month_order) return getMonthValue(lastAssistant.numbers.metricKey || "unit_cog_tk_kwh", Number(lastAssistant.numbers.month_order) + step, data);
    if (lastAssistant.numbers.year_number) return getYearValue(lastAssistant.numbers.metricKey || "total_energy_cost_tk_kwh", Number(lastAssistant.numbers.year_number) + step, data);
  }
  const followUpPct = q.match(/^[^a-z0-9]*(\d+(?:\.\d+)?)\s*%[\s?]*$|^(?:what\s+about\s+)?(?:drop|drops|rise|rises)?\s*(\d+(?:\.\d+)?)\s*%[\s?]*$/i);
  if (followUpPct && lastAssistant?.numbers?.whatIfType && months.length === 0) {
    const pctNum = Number(followUpPct[1] || followUpPct[2]) / 100;
    const mult = /\b(drop|drops|fall|falls|decrease)\b/i.test(q) ? 1 - pctNum : 1 + pctNum;
    if (lastAssistant.numbers.whatIfType === "monthly" && lastAssistant.numbers.month_order) return runWhatIf({ monthOrder: lastAssistant.numbers.month_order, fuelPriceMultiplier: mult }, data);
    const field = lastAssistant.numbers.whatIfField || "coal_price_usd_mt";
    return runWhatIf({ [field]: Number((data.assumptions || FALLBACK_PAYRA_ASSUMPTIONS)[field] ?? 131.5) * mult }, data);
  }

  // 1. CAPEX Queries
  const capexMatch = q.match(/\b(?:capex\s*(?:item)?|item)\s*#?(\d+)\b/i);
  if (capexMatch) return getCapexItem(Number(capexMatch[1]), data);
  if (/\bcapex\b/i.test(q) && /\b(biggest|largest|top|highest|most|share)\b/i.test(q)) {
    const top3 = [...(data.capexBreakdown || FALLBACK_PAYRA_CAPEX_BREAKDOWN)].sort((a, b) => Number(b.total_amount_tk) - Number(a.total_amount_tk)).slice(0, 3);
    const listStr = top3.map((c, i) => `${i + 1}) Item #${c.sl_no} (${c.item_name}): ${Number(c.total_amount_tk).toLocaleString("en-US", { minimumFractionDigits: 2 })} Tk (${(Number(c.share_of_project_cost) * 100).toFixed(2)}%)`).join("; ");
    return { answer: `Top 3 CAPEX items by budget share: ${listStr}.`, numbers: { topItem: top3[0]?.item_name }, source: "Cost model, Annex-I CAPEX Schedule (Items 1–17)" };
  }
  const namedCapexNo = findCapexItemByName(q);
  if (namedCapexNo && !/\bwhat\s+if\b/i.test(q)) return getCapexItem(namedCapexNo, data);

  // 2. What-If Queries
  if (/\bwhat\s*(?:if|\s+happens\s+if)\b/i.test(q)) {
    const parsed = parseWhatIfChanges(q, data?.assumptions);
    if (months.length > 0) {
      if (months[0].yearStr !== "2026") return { status: "out_of_range", answer: "Not available: the monthly operating model only covers Jan to Dec 2026.", numbers: {}, source: "Payra Cost Model (2026 Monthly Schedule)" };
      return runWhatIf({ monthOrder: months[0].order, fuelPriceMultiplier: parsed?.fuelPriceMultiplier ?? 1.1 }, data);
    }
    if (parsed) return runWhatIf(parsed.changes, data);
  }

  // 3. 25-Year Lifecycle Summary & Individual Year Queries
  if (/\b(tariff\s+period|tariff\s+era|3\s+tariff|three\s+tariff|summarize.*tariff|summary.*(?:25|lifecycle|tariff)|lifecycle\s+tariff|25[-\s]*year.*tariff)\b/i.test(q)) {
    return {
      answer: "25-Year Lifecycle Tariff Summary (Baseline LCOE: 8.429462 Tk/kWh): (1) Years 1–4 Grace Period: 7.982144 Tk/kWh (loan interest only); (2) Years 5–15 Loan Repayment Era: 9.021085 Tk/kWh (pays down 130.79B Tk loan to 0); (3) Years 16–25 Post-Debt Era: 7.582948 Tk/kWh (loan fully repaid).",
      numbers: { baseline_lcoe: 8.429462, y1_4: 7.982144, y5_15: 9.021085, y16_25: 7.582948 },
      source: "Cost model, 25-Year Lifecycle Tariff Schedule (Y1–Y25)",
    };
  }
  if (yearMatch) return getYearValue(pickYearMetricKey(q), Number(yearMatch[1]), data);

  // 4. Monthly Highest & Lowest COG (both or individual) & Full-Year Energy Sum
  const hasMax = /\b(highest|max|maximum|peak)\b/i.test(q);
  const hasMin = /\b(lowest|min|minimum)\b/i.test(q);
  if (hasMax && hasMin && /\b(cog|generation)\b/i.test(q)) {
    const hi = getMonthExtreme("unit_cog_tk_kwh", "max", data);
    const lo = getMonthExtreme("unit_cog_tk_kwh", "min", data);
    return { answer: `${hi.answer}\n${lo.answer}`, numbers: { highest_month: hi.numbers.month_label, highest_cog: hi.numbers.unit_cog_tk_kwh, lowest_month: lo.numbers.month_label, lowest_cog: lo.numbers.unit_cog_tk_kwh }, source: "Cost model, 2026 Monthly Schedule (Jan'26–Dec'26)" };
  }
  if (hasMax && /\b(cog|generation)\b/i.test(q)) return getMonthExtreme("unit_cog_tk_kwh", "max", data);
  if (hasMin && /\b(cog|generation)\b/i.test(q)) return getMonthExtreme("unit_cog_tk_kwh", "min", data);
  if (months.length === 0 && /\b2026\b/.test(q) && /\b(energy|generation|generated|kwh)\b/i.test(q)) return getMonthRangeSum("energy_kwh", 1, 12, data);

  // 5. Month, Range, Comparison, Relative Month ("before nov?"), Specific Metric, Clarify, or Summary
  if (months.length > 0) {
    const explicitYearMatch = q.match(/\b(20\d{2})\b/);
    const yrStr = explicitYearMatch ? explicitYearMatch[1] : months[0].yearStr;
    if (yrStr !== "2026") return { status: "out_of_range", answer: "Not available: the monthly operating model only covers Jan to Dec 2026.", numbers: {}, source: "Payra Cost Model (2026 Monthly Schedule)" };
    if (months.length >= 2 && /\b(to|through|till|until|-|–)\b/i.test(q) && /\b(energy|generated|generation|kwh)\b/i.test(q)) return getMonthRangeSum("energy_kwh", months[0].order, months[1].order, data);
    if (months.length >= 2) return compareTwoMonths(months[0].order, months[1].order, data);

    const relOffset = /\b(before|prior\s+to|earlier\s+than)\b/i.test(q) ? -1 : /\b(after|following)\b/i.test(q) ? 1 : 0;
    const mOrder = months[0].order + relOffset;
    const metricKey = pickMonthMetricKey(q);
    if (metricKey) return getMonthValue(metricKey, mOrder, data);
    if (relOffset !== 0) return getMonthValue(lastAssistant?.numbers?.metricKey || "summary", mOrder, data);
    if (/\bcost\b/i.test(q)) {
      return { status: "clarify", answer: `Which cost in ${months[0].label} would you like to see? Please specify one of these options:\n1. Cost of generation (COG) per unit (Tk/kWh)\n2. Total fuel cost (Tk) or Per-unit fuel cost (Tk/kWh)\n3. Total fixed cost (Tk) or Per-unit fixed cost (Tk/kWh)\n4. Variable O&M cost (Tk or Tk/kWh)\n5. Total non-fuel cost (Tk or Tk/kWh)`, numbers: {}, source: `Payra Cost Model Router (${months[0].label})` };
    }
    return getMonthValue("summary", mOrder, data);
  }

  // 6. Metric-only carry-over ("just the cog", "just the fuel cost") from recent month/year
  if (lastAssistant?.numbers?.month_order && pickMonthMetricKey(q)) return getMonthValue(pickMonthMetricKey(q), lastAssistant.numbers.month_order, data);
  if (lastAssistant?.numbers?.year_number && pickYearMetricKey(q) !== "summary") return getYearValue(pickYearMetricKey(q), lastAssistant.numbers.year_number, data);

  // 7. Master Assumptions, Financing, O&M & Project Cost
  if (/\b(levelized\s+tariff|lcoe)\b/i.test(q)) return getAssumption("levelized_tariff", data);
  if (/\b(total\s+project\s+cost|project\s+cost|turnkey\s+cost|total\s+capex|cost\s+per\s+kw)\b/i.test(q)) return getAssumption("total_project_cost", data);
  if (/\b(debt|equity|loan|working\s+cap|grace\s+period|roe|financing)\b/i.test(q)) return getAssumption("financing", data);
  if (/\b(fixed\s+o\s*&?\s*m|vomp|lube\s+oil|discount\s+rate|salvage|internal\s+loss)\b/i.test(q)) return getAssumption("om_and_rates", data);
  if (/\b(assumption|coal\s+price|exchange\s+rate|heating\s+value|calorific|heat\s+rate|plant\s+factor)\b/i.test(lower)) return getAssumption("all_assumptions", data);

  return { status: "unknown", answer: formatFallbackExamples(), numbers: {}, source: "Payra Cost Model Assistant" };
}
