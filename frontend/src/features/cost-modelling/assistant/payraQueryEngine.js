/**
 * What it does: Queries the Payra 1320 MW cost model data (monthly 2026, 25-year lifecycle, Annex-I CAPEX, assumptions, and What-Ifs).
 * Who uses it: Imported by `questionRouter.js` and unit tests.
 * What it talks to: Uses `computePayraLifecycleMetrics` and `computePayraMonthlyFuelWhatIf` from `utils/costCalculations.js` and fallback/live data arrays.
 */

import {
  FALLBACK_PAYRA_ASSUMPTIONS,
  FALLBACK_PAYRA_MONTHLY_2026,
} from "../../../data/payraCostModelData";
import {
  FALLBACK_PAYRA_YEARLY_TARIFF,
  FALLBACK_PAYRA_CAPEX_BREAKDOWN,
} from "../../../data/payraLifecycleAndCapexData";
import {
  computePayraLifecycleMetrics,
  computePayraMonthlyFuelWhatIf,
} from "../../../utils/costCalculations";

export const DATA_NOTE_LOW_OUTLIER =
  "Data note: this value looks unusually low compared with other months";

function computeMedian(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function hasLowMonthlyOutlier(row, metricKey, allMonths = FALLBACK_PAYRA_MONTHLY_2026) {
  const checkKeys = [metricKey];
  if (
    metricKey === "unit_cog_tk_kwh" ||
    metricKey === "unit_fuel_cost_tk_kwh" ||
    metricKey === "total_fuel_cost_tk"
  ) {
    checkKeys.push("fuel_consumption_mt", "unit_fuel_cost_tk_kwh");
  }
  return checkKeys.some((key) => {
    const val = Number(row[key]);
    const others = allMonths
      .filter((m) => m.month_order !== row.month_order)
      .map((m) => Number(m[key]));
    const medianOther = computeMedian(others);
    return medianOther > 0 && val < 0.25 * medianOther;
  });
}

export function getMonthValue(metricKey, monthOrder, data = {}) {
  const monthly = data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const row = monthly.find((m) => Number(m.month_order) === Number(monthOrder));
  if (!row) {
    return {
      answer: "Not available: the monthly operating model only covers Jan'26 to Dec'26.",
      numbers: {},
      source: "Payra Cost Model (2026 Monthly Schedule)",
    };
  }

  const rawVal = Number(row[metricKey]);
  const isOutlier = hasLowMonthlyOutlier(row, metricKey, monthly);
  const noteSuffix = isOutlier ? `\n${DATA_NOTE_LOW_OUTLIER}` : "";
  const fullMonthYear = row.month_label.replace("'26", " 2026");

  if (metricKey === "efficiency") {
    const effPct = Number((rawVal * 100).toFixed(4));
    const hr = Number(row.heat_rate_kcal_kwh);
    return {
      answer: `In ${row.month_label}, plant thermal efficiency is ${effPct.toFixed(4)}% (heat rate ${hr.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kcal/kWh).${noteSuffix}`,
      numbers: { month_order: row.month_order, metricKey, efficiencyPct: effPct, efficiency: rawVal, heatRateKcalKwh: hr },
      source: `Cost model, ${fullMonthYear}`,
    };
  }

  const labels = {
    unit_cog_tk_kwh: ["Cost of generation (COG) per unit", "Tk/kWh", 6],
    total_fuel_cost_tk: ["Total fuel cost", "Tk", 2],
    unit_fuel_cost_tk_kwh: ["Per-unit fuel cost", "Tk/kWh", 6],
    total_fixed_cost_tk: ["Total fixed cost", "Tk", 2],
    unit_fixed_cost_tk_kwh: ["Per-unit fixed cost", "Tk/kWh", 6],
    variable_om_cost_tk: ["Total variable O&M cost", "Tk", 2],
    unit_variable_om_tk_kwh: ["Per-unit variable O&M cost", "Tk/kWh", 6],
    total_non_fuel_cost_tk: ["Total non-fuel cost", "Tk", 2],
    unit_non_fuel_cost_tk_kwh: ["Per-unit non-fuel cost", "Tk/kWh", 6],
    energy_kwh: ["Net energy generated", "kWh", 0],
    plant_factor: ["Plant factor", "%", 4],
    heat_rate_kcal_kwh: ["Heat rate", "kcal/kWh", 2],
    fuel_consumption_mt: ["Fuel consumption", "MT", 2],
    fuel_price_tk_mt: ["Fuel price", "Tk/MT", 2],
  };

  const [label, unit, decimals] = labels[metricKey] || [metricKey, "", 4];
  const displayNum =
    metricKey === "plant_factor"
      ? (rawVal * 100).toFixed(decimals)
      : rawVal.toLocaleString("en-US", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        });

  return {
    answer: `${label} in ${row.month_label}: ${displayNum} ${unit}.${noteSuffix}`,
    numbers: { month_order: row.month_order, metricKey, [metricKey]: rawVal },
    source: `Cost model, ${fullMonthYear}`,
  };
}

export function getMonthRangeSum(metricKey, startMonthOrder, endMonthOrder, data = {}) {
  const monthly = data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const slice = monthly.filter(
    (m) => m.month_order >= startMonthOrder && m.month_order <= endMonthOrder
  );
  const total = slice.reduce((acc, row) => acc + Number(row[metricKey] || 0), 0);
  const rangeLabel =
    startMonthOrder === 1 && endMonthOrder === 12
      ? "all of 2026 (Jan'26–Dec'26)"
      : `${slice[0]?.month_label} to ${slice[slice.length - 1]?.month_label}`;

  return {
    answer: `Total energy generated for ${rangeLabel}: ${total.toLocaleString("en-US")} kWh.`,
    numbers: { [metricKey]: total, startMonthOrder, endMonthOrder },
    source: `Cost model, ${rangeLabel}`,
  };
}

export function getMonthExtreme(metricKey, mode = "max", data = {}) {
  const monthly = data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const best = monthly.reduce((acc, row) => {
    if (!acc) return row;
    return mode === "max"
      ? Number(row[metricKey]) > Number(acc[metricKey])
        ? row
        : acc
      : Number(row[metricKey]) < Number(acc[metricKey])
      ? row
      : acc;
  }, null);

  const val = Number(best[metricKey]);
  const isOutlier = hasLowMonthlyOutlier(best, metricKey, monthly);
  const noteSuffix = isOutlier ? `\n${DATA_NOTE_LOW_OUTLIER}` : "";
  const adj = mode === "max" ? "highest" : "lowest";

  return {
    answer: `Month with the ${adj} COG: ${best.month_label} at ${val.toFixed(6)} Tk/kWh.${noteSuffix}`,
    numbers: { month_label: best.month_label, [metricKey]: val, dataNote: isOutlier ? DATA_NOTE_LOW_OUTLIER : null },
    source: `Cost model, ${best.month_label.replace("'26", " 2026")} (2026 Monthly Schedule)`,
  };
}

export function getYearValue(metricKey, yearNumber, data = {}) {
  const yearly = data.rawYearlyTariff || data.yearlyTariff || FALLBACK_PAYRA_YEARLY_TARIFF;
  const row = yearly.find((y) => Number(y.year_number) === Number(yearNumber));
  if (!row) {
    return {
      answer: "Not available: the lifecycle tariff model covers Years 1 to 25.",
      numbers: {},
      source: "Payra Lifecycle Tariff Model (Years 1–25)",
    };
  }
  const val = Number(row[metricKey]);
  const extraLoanNote =
    metricKey === "loan_interest_tk_kwh" && val === 0
      ? " (loan fully repaid at the end of Year 15)"
      : "";
  return {
    answer: `Year ${row.year_number} ${metricKey.replace(/_/g, " ")}: ${val === 0 ? "0" : val.toFixed(6)} Tk/kWh${extraLoanNote}.`,
    numbers: { year_number: row.year_number, metricKey, [metricKey]: val },
    source: `Cost model, Year ${row.year_number} (25-Year Lifecycle Schedule)`,
  };
}

export function getCapexItem(slNo, data = {}) {
  const capex = data.capexBreakdown || FALLBACK_PAYRA_CAPEX_BREAKDOWN;
  const item = capex.find((c) => Number(c.sl_no) === Number(slNo));
  if (!item) {
    return {
      answer: "Not available: the Annex-I CAPEX breakdown only has items 1 to 17.",
      numbers: {},
      source: "Payra Annex-I CAPEX Schedule (Items 1–17)",
    };
  }
  const amountTk = Number(item.total_amount_tk);
  const sharePct = Number((Number(item.share_of_project_cost) * 100).toFixed(2));
  return {
    answer: `CAPEX Item ${item.sl_no} (${item.item_name}): ${amountTk.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Tk (${sharePct.toFixed(2)}% of total project cost).`,
    numbers: { sl_no: item.sl_no, item_name: item.item_name, total_amount_tk: amountTk, sharePct },
    source: `Cost model, Annex-I CAPEX Item ${item.sl_no}`,
  };
}

export function getAssumption(queryKey, data = {}) {
  const a = data.assumptions || FALLBACK_PAYRA_ASSUMPTIONS;
  const m = computePayraLifecycleMetrics(a, data.yearlyTariff || FALLBACK_PAYRA_YEARLY_TARIFF);
  if (queryKey === "levelized_tariff") {
    const val = Number(a.baseline_levelized_tariff_tk_kwh ?? 8.429462);
    return {
      answer: `Baseline 25-year levelized tariff: ${val.toFixed(6)} Tk/kWh.`,
      numbers: { levelized_tariff_tk_kwh: val },
      source: "Cost model, Master Assumptions (Levelized Tariff Workbook)",
    };
  }
  if (queryKey === "total_project_cost") {
    const totalTk = Number(a.total_project_cost_tk);
    const tkKw = Number(m.costPerKwTk.toFixed(2));
    const usdKw = Number(m.costPerKwUsd.toFixed(2));
    return {
      answer: `Total project cost: ${totalTk.toLocaleString("en-US")} Tk (${tkKw.toLocaleString("en-US", { minimumFractionDigits: 2 })} Tk/kW; ${usdKw.toLocaleString("en-US", { minimumFractionDigits: 2 })} USD/kW).`,
      numbers: { total_project_cost_tk: totalTk, cost_per_kw_tk: tkKw, cost_per_kw_usd: usdKw },
      source: "Cost model, Master Assumptions & Annex-I CAPEX",
    };
  }
  return {
    answer: `Baseline assumptions: Coal price = ${a.coal_price_usd_mt} USD/MT; Exchange rate = ${a.exchange_rate_tk_usd} Tk/USD; Coal heating value = ${Number(a.coal_calorific_value_kcal_kg).toLocaleString("en-US")} kcal/kg; Net heat rate = ${a.net_heat_rate_kcal_kwh} kcal/kWh; Plant factor = ${(Number(a.plant_factor) * 100).toFixed(0)}%.`,
    numbers: {
      coal_price_usd_mt: Number(a.coal_price_usd_mt),
      exchange_rate_tk_usd: Number(a.exchange_rate_tk_usd),
      coal_calorific_value_kcal_kg: Number(a.coal_calorific_value_kcal_kg),
    },
    source: "Cost model, Master Assumptions",
  };
}

export function runWhatIf(changes = {}, data = {}) {
  if (changes.monthOrder) {
    const monthly = data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
    const row = monthly.find((m) => m.month_order === Number(changes.monthOrder));
    const res = computePayraMonthlyFuelWhatIf(row, {
      fuelPriceMultiplier: changes.fuelPriceMultiplier,
      newFuelPriceTkMt: changes.newFuelPriceTkMt,
    });
    return {
      answer: `If fuel price in ${row.month_label} changes to ${res.updatedFuelPriceTkMt.toFixed(2)} Tk/MT: per-unit fuel cost becomes ${res.updatedUnitFuelCostTkKwh.toFixed(6)} Tk/kWh and total COG becomes ${res.updatedUnitCogTkKwh.toFixed(6)} Tk/kWh (only the fuel price changes).`,
      numbers: {
        unit_fuel_cost_tk_kwh: Number(res.updatedUnitFuelCostTkKwh.toFixed(6)),
        unit_cog_tk_kwh: Number(res.updatedUnitCogTkKwh.toFixed(6)),
      },
      source: `Cost model What-If, ${row.month_label.replace("'26", " 2026")}`,
    };
  }

  const baseAssumptions = { ...FALLBACK_PAYRA_ASSUMPTIONS, ...(data.assumptions || {}) };
  const updatedAssumptions = { ...baseAssumptions, ...changes };
  const res = computePayraLifecycleMetrics(updatedAssumptions, FALLBACK_PAYRA_YEARLY_TARIFF);
  const delta = res.levelizedTariffTkKwh - res.baselineLevelizedTkKwh;
  return {
    answer: `Lifecycle What-If result: per-unit fuel cost is ${res.fuelCostTkKwh.toFixed(6)} Tk/kWh and 25-year levelized tariff is ${res.levelizedTariffTkKwh.toFixed(6)} Tk/kWh (${delta >= 0 ? "up" : "down"} ${Math.abs(delta).toFixed(6)} Tk/kWh from 8.429462 Tk/kWh).`,
    numbers: {
      fuel_cost_tk_kwh: Number(res.fuelCostTkKwh.toFixed(6)),
      levelized_tariff_tk_kwh: Number(res.levelizedTariffTkKwh.toFixed(6)),
      delta_tk_kwh: Number(delta.toFixed(6)),
    },
    source: "Cost model What-If, 25-Year Lifecycle Formula",
  };
}

