/**
 * What it does: Routes natural-language questions about the Payra 1320 MW cost model to `payraQueryEngine.js` without guessing.
 * Who uses it: Imported by `usePayraChat.js` and unit tests.
 * What it talks to: Calls `getMonthValue`, `getMonthRangeSum`, `getMonthExtreme`, `getYearValue`, `getCapexItem`, `getAssumption`, and `runWhatIf` in `payraQueryEngine.js`.
 */

import {
  getMonthValue,
  getMonthRangeSum,
  getMonthExtreme,
  getYearValue,
  getCapexItem,
  getAssumption,
  runWhatIf,
} from "./payraQueryEngine";
import { PAYRA_QUICK_QUESTIONS } from "./quickQuestions";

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
    if (match) {
      const yr = match[2] ? (match[2].length === 2 ? `20${match[2]}` : match[2]) : "2026";
      matches.push({ ...m, yearStr: yr, index: match.index });
    }
  }
  return matches.sort((a, b) => a.index - b.index);
}

function formatFallbackExamples() {
  const examples = PAYRA_QUICK_QUESTIONS.slice(0, 3)
    .map((q, i) => `${i + 1}. "${q}"`)
    .join("\n");
  return `I cannot answer that because it is outside the Payra 1320 MW cost model or I did not understand the request. Try one of these example questions:\n${examples}`;
}

export function routePayraQuestion(questionText = "", data = {}) {
  const q = String(questionText).trim();
  const lower = q.toLowerCase();

  if (!q || /\b(india|pakistan|nepal|australia|usa|china|titas|sirajganj|weather|solar)\b/i.test(q)) {
    return {
      status: "outside_scope",
      answer: formatFallbackExamples(),
      numbers: {},
      source: "Payra Cost Model Assistant",
    };
  }

  // 1. Check CAPEX item queries ("item 4", "CAPEX 4", "CAPEX item 18")
  const capexMatch = q.match(/\b(?:capex\s*(?:item)?|item)\s*#?(\d+)\b/i);
  if (capexMatch) {
    return getCapexItem(Number(capexMatch[1]), data);
  }

  // 2. Check What-If queries ("what if ...")
  if (/\bwhat\s+if\b/i.test(q)) {
    const pctMatch = q.match(/(\d+(?:\.\d+)?)\s*%/);
    const pct = pctMatch ? Number(pctMatch[1]) / 100 : 0.1;
    const isDecrease = /\b(drop|drops|fall|falls|decrease|decreases|down|lower)\b/i.test(q);
    const mult = isDecrease ? 1 - pct : 1 + pct;

    const months = extractMonths(q);
    if (months.length > 0) {
      if (months[0].yearStr !== "2026") {
        return {
          status: "out_of_range",
          answer: "Not available: the monthly operating model only covers Jan to Dec 2026.",
          numbers: {},
          source: "Payra Cost Model (2026 Monthly Schedule)",
        };
      }
      return runWhatIf({ monthOrder: months[0].order, fuelPriceMultiplier: mult }, data);
    }

    if (/\b(coal\s*price|fuel\s*price)\b/i.test(q)) {
      const baseCoal = Number(data?.assumptions?.coal_price_usd_mt ?? 131.5);
      return runWhatIf({ coal_price_usd_mt: baseCoal * mult }, data);
    }
  }

  // 3. Check Lifecycle Year queries ("Year 5", "Y5", "Year 16", "Year 30")
  const yearMatch = q.match(/\b(?:year\s*|y)(\d{1,3})\b/i);
  if (yearMatch) {
    const yr = Number(yearMatch[1]);
    let metricKey = "total_energy_cost_tk_kwh";
    if (/\b(interest\s+on\s+loan|loan\s+interest)\b/i.test(q)) {
      metricKey = "loan_interest_tk_kwh";
    } else if (/\bdepreciation\b/i.test(q)) {
      metricKey = "depreciation_tk_kwh";
    } else if (/\b(roe|return\s+on\s+equity)\b/i.test(q)) {
      metricKey = "roe_tk_kwh";
    } else if (/\bworking\s+cap/i.test(q)) {
      metricKey = "working_cap_interest_tk_kwh";
    } else if (/\bfixed\s+o\s*&?\s*m\b/i.test(q)) {
      metricKey = "fixed_om_tk_kwh";
    } else if (/\bvariable\s+o\s*&?\s*m\b/i.test(q)) {
      metricKey = "variable_om_tk_kwh";
    } else if (/\bfuel\s+cost\b/i.test(q)) {
      metricKey = "fuel_cost_tk_kwh";
    }
    return getYearValue(metricKey, yr, data);
  }

  // 4. Check Monthly Highest / Lowest COG
  if (/\b(highest|max|maximum|peak)\b/i.test(q) && /\b(cog|cost\s+of\s+generation)\b/i.test(q)) {
    return getMonthExtreme("unit_cog_tk_kwh", "max", data);
  }
  if (/\b(lowest|min|minimum)\b/i.test(q) && /\b(cog|cost\s+of\s+generation)\b/i.test(q)) {
    return getMonthExtreme("unit_cog_tk_kwh", "min", data);
  }

  // 5. Check Full-Year 2026 Energy Sum ("all of 2026")
  const months = extractMonths(q);
  if (months.length === 0 && /\b2026\b/.test(q) && /\b(energy|generation|generated|kwh)\b/i.test(q)) {
    return getMonthRangeSum("energy_kwh", 1, 12, data);
  }

  // 6. Check Month or Month-Range queries
  if (months.length > 0) {
    const explicitYearMatch = q.match(/\b(20\d{2})\b/);
    const yrStr = explicitYearMatch ? explicitYearMatch[1] : months[0].yearStr;
    if (yrStr !== "2026") {
      return {
        status: "out_of_range",
        answer: "Not available: the monthly operating model covers Jan to Dec 2026.",
        numbers: {},
        source: "Payra Cost Model (2026 Monthly Schedule)",
      };
    }

    if (months.length >= 2 && /\b(to|through|till|until|-|–)\b/i.test(q) && /\b(energy|generated|generation|kwh)\b/i.test(q)) {
      return getMonthRangeSum("energy_kwh", months[0].order, months[1].order, data);
    }

    const mOrder = months[0].order;
    const mLabel = months[0].label;

    if (/\b(cog|cost\s+of\s+generation)\b/i.test(q)) {
      return getMonthValue("unit_cog_tk_kwh", mOrder, data);
    }
    if (/\bfuel\s+cost\b/i.test(q)) {
      const key = /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_fuel_cost_tk_kwh" : "total_fuel_cost_tk";
      return getMonthValue(key, mOrder, data);
    }
    if (/\bfixed\s+cost\b/i.test(q)) {
      const key = /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_fixed_cost_tk_kwh" : "total_fixed_cost_tk";
      return getMonthValue(key, mOrder, data);
    }
    if (/\b(variable\s+o\s*&?\s*m|vomp)\b/i.test(q)) {
      const key = /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_variable_om_tk_kwh" : "variable_om_cost_tk";
      return getMonthValue(key, mOrder, data);
    }
    if (/\bnon[-\s]?fuel\s+cost\b/i.test(q)) {
      const key = /\b(unit|per\s+unit|kwh)\b/i.test(q) ? "unit_non_fuel_cost_tk_kwh" : "total_non_fuel_cost_tk";
      return getMonthValue(key, mOrder, data);
    }
    if (/\b(efficiency|heat\s+rate)\b/i.test(q)) {
      return getMonthValue("efficiency", mOrder, data);
    }
    if (/\b(energy|generated|generation|kwh)\b/i.test(q)) {
      return getMonthValue("energy_kwh", mOrder, data);
    }
    if (/\bplant\s+factor\b/i.test(q)) {
      return getMonthValue("plant_factor", mOrder, data);
    }
    if (/\bfuel\s+consumption\b/i.test(q)) {
      return getMonthValue("fuel_consumption_mt", mOrder, data);
    }
    if (/\bfuel\s+price\b/i.test(q)) {
      return getMonthValue("fuel_price_tk_mt", mOrder, data);
    }

    // Ambiguous cost in a month (e.g. "What is the cost in March?")
    if (/\bcost\b/i.test(q)) {
      return {
        status: "clarify",
        answer: `Which cost in ${mLabel} would you like to see? Please specify one of these options:\n1. Cost of generation (COG) per unit (Tk/kWh)\n2. Total fuel cost (Tk) or Per-unit fuel cost (Tk/kWh)\n3. Total fixed cost (Tk) or Per-unit fixed cost (Tk/kWh)\n4. Variable O&M cost (Tk or Tk/kWh)\n5. Total non-fuel cost (Tk or Tk/kWh)`,
        numbers: {},
        source: `Payra Cost Model Router (${mLabel})`,
      };
    }
  }

  // 7. Check Master Assumptions & Project Cost
  if (/\blevelized\s+tariff\b/i.test(q)) {
    return getAssumption("levelized_tariff", data);
  }
  if (/\b(total\s+project\s+cost|project\s+cost|turnkey\s+cost)\b/i.test(q)) {
    return getAssumption("total_project_cost", data);
  }
  if (/\b(assumption|coal\s+price|exchange\s+rate|heating\s+value|calorific)\b/i.test(lower)) {
    return getAssumption("all_assumptions", data);
  }

  return {
    status: "unknown",
    answer: formatFallbackExamples(),
    numbers: {},
    source: "Payra Cost Model Assistant",
  };
}

