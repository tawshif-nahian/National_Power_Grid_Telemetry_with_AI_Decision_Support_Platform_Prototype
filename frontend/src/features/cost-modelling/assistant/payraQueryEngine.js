/**
 * What it does: Queries Payra 1320 MW cost model data (2026 monthly schedule, Y1-Y25 lifecycle, Annex-I CAPEX, assumptions, and What-Ifs).
 * Who uses it: Imported by `questionRouter.js` and unit tests.
 * What it talks to: Uses `computePayraLifecycleMetrics` & `computePayraMonthlyFuelWhatIf` in `utils/costCalculations.js`.
 */

import { FALLBACK_PAYRA_ASSUMPTIONS, FALLBACK_PAYRA_MONTHLY_2026 } from "../../../data/payraCostModelData";
import { FALLBACK_PAYRA_YEARLY_TARIFF, FALLBACK_PAYRA_CAPEX_BREAKDOWN } from "../../../data/payraLifecycleAndCapexData";
import { computePayraLifecycleMetrics, computePayraMonthlyFuelWhatIf } from "../../../utils/costCalculations";

export const DATA_NOTE_LOW_OUTLIER = "Data note: this value looks unusually low compared with other months";

const MONTHLY_LABELS = {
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

function computeMedian(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function hasLowMonthlyOutlier(row, metricKey, allMonths = FALLBACK_PAYRA_MONTHLY_2026) {
  const checkKeys = [metricKey];
  if (["unit_cog_tk_kwh", "unit_fuel_cost_tk_kwh", "total_fuel_cost_tk", "summary"].includes(metricKey)) {
    checkKeys.push("fuel_consumption_mt", "unit_fuel_cost_tk_kwh");
  }
  return checkKeys.some((key) => {
    if (key === "summary") return false;
    const val = Number(row[key]);
    const medianOther = computeMedian(allMonths.filter((m) => m.month_order !== row.month_order).map((m) => Number(m[key])));
    return medianOther > 0 && val < 0.25 * medianOther;
  });
}

export function getMonthValue(metricKey, monthOrder, data = {}) {
  const monthly = data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const row = monthly.find((m) => Number(m.month_order) === Number(monthOrder));
  if (!row) return { answer: "Not available: the monthly operating model only covers Jan'26 to Dec'26.", numbers: {}, source: "Payra Cost Model (2026 Monthly Schedule)" };

  const noteSuffix = hasLowMonthlyOutlier(row, metricKey, monthly) ? `\n${DATA_NOTE_LOW_OUTLIER}` : "";
  const fullMonthYear = row.month_label.replace("'26", " 2026");

  if (metricKey === "summary") {
    return {
      answer: `${row.month_label} Summary: COG = ${row.unit_cog_tk_kwh.toFixed(6)} Tk/kWh (Fuel ${row.unit_fuel_cost_tk_kwh.toFixed(6)} + Fixed ${row.unit_fixed_cost_tk_kwh.toFixed(6)} + VOM ${row.unit_variable_om_tk_kwh.toFixed(6)}), Net Gen = ${row.energy_kwh.toLocaleString("en-US")} kWh, Plant Factor = ${(row.plant_factor * 100).toFixed(2)}%, Efficiency = ${(row.efficiency * 100).toFixed(4)}%, Heat Rate = ${row.heat_rate_kcal_kwh.toFixed(2)} kcal/kWh.${noteSuffix}`,
      numbers: { month_order: row.month_order, unit_cog_tk_kwh: row.unit_cog_tk_kwh, energy_kwh: row.energy_kwh },
      source: `Cost model, ${fullMonthYear}`,
    };
  }
  if (metricKey === "efficiency") {
    const effPct = Number((Number(row.efficiency) * 100).toFixed(4));
    const hr = Number(row.heat_rate_kcal_kwh);
    return {
      answer: `In ${row.month_label}, plant thermal efficiency is ${effPct.toFixed(4)}% (heat rate ${hr.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kcal/kWh).${noteSuffix}`,
      numbers: { month_order: row.month_order, metricKey, efficiencyPct: effPct, efficiency: Number(row.efficiency), heatRateKcalKwh: hr },
      source: `Cost model, ${fullMonthYear}`,
    };
  }

  const rawVal = Number(row[metricKey]);
  const [label, unit, decimals] = MONTHLY_LABELS[metricKey] || [metricKey, "", 4];
  const displayNum = metricKey === "plant_factor"
    ? (rawVal * 100).toFixed(decimals)
    : rawVal.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return {
    answer: `${label} in ${row.month_label}: ${displayNum} ${unit}.${noteSuffix}`,
    numbers: { month_order: row.month_order, metricKey, [metricKey]: rawVal },
    source: `Cost model, ${fullMonthYear}`,
  };
}

export function getMonthRangeSum(metricKey, startMonthOrder, endMonthOrder, data = {}) {
  const slice = (data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026).filter((m) => m.month_order >= startMonthOrder && m.month_order <= endMonthOrder);
  const total = slice.reduce((acc, row) => acc + Number(row[metricKey] || 0), 0);
  const rangeLabel = startMonthOrder === 1 && endMonthOrder === 12 ? "all of 2026 (Jan'26–Dec'26)" : `${slice[0]?.month_label} to ${slice[slice.length - 1]?.month_label}`;
  const isEnergy = metricKey === "energy_kwh";
  const unit = isEnergy ? "kWh" : metricKey.includes("_mt") ? "MT" : "Tk";
  return {
    answer: `${isEnergy ? "Total energy generated" : `Total ${metricKey.replace(/_/g, " ")}`} for ${rangeLabel}: ${total.toLocaleString("en-US", { maximumFractionDigits: isEnergy ? 0 : 2 })} ${unit}.`,
    numbers: { [metricKey]: total, startMonthOrder, endMonthOrder },
    source: `Cost model, ${rangeLabel}`,
  };
}

export function getMonthExtreme(metricKey, mode = "max", data = {}) {
  const monthly = data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026;
  const best = monthly.reduce((acc, row) => (!acc ? row : (mode === "max" ? Number(row[metricKey]) > Number(acc[metricKey]) : Number(row[metricKey]) < Number(acc[metricKey])) ? row : acc), null);
  const val = Number(best[metricKey]);
  const isOutlier = hasLowMonthlyOutlier(best, metricKey, monthly);
  return {
    answer: `Month with the ${mode === "max" ? "highest" : "lowest"} COG: ${best.month_label} at ${val.toFixed(6)} Tk/kWh.${isOutlier ? `\n${DATA_NOTE_LOW_OUTLIER}` : ""}`,
    numbers: { month_label: best.month_label, [metricKey]: val, dataNote: isOutlier ? DATA_NOTE_LOW_OUTLIER : null },
    source: `Cost model, ${best.month_label.replace("'26", " 2026")} (2026 Monthly Schedule)`,
  };
}

export function getYearValue(metricKey, yearNumber, data = {}) {
  const yearly = data.rawYearlyTariff || data.yearlyTariff || FALLBACK_PAYRA_YEARLY_TARIFF;
  const row = yearly.find((y) => Number(y.year_number) === Number(yearNumber));
  if (!row) return { answer: "Not available: the lifecycle tariff model covers Years 1 to 25.", numbers: {}, source: "Payra Lifecycle Tariff Model (Years 1–25)" };

  if (metricKey === "summary") {
    return {
      answer: `Year ${row.year_number} Breakdown: Total Energy Cost = ${row.total_energy_cost_tk_kwh.toFixed(6)} Tk/kWh (Fuel ${row.fuel_cost_tk_kwh.toFixed(6)}, Fixed O&M ${row.fixed_om_tk_kwh.toFixed(6)}, VOM ${row.variable_om_tk_kwh.toFixed(2)}, ROE ${row.roe_tk_kwh.toFixed(6)}, Loan Int ${row.loan_interest_tk_kwh.toFixed(6)}, Working Cap Int ${row.working_cap_interest_tk_kwh.toFixed(6)}, Depreciation ${row.depreciation_tk_kwh.toFixed(6)}). Ending Loan Balance: ${Number(row.loan_ending_balance_tk).toLocaleString("en-US", { minimumFractionDigits: 2 })} Tk; Ending Equity Balance: ${Number(row.equity_ending_balance_tk).toLocaleString("en-US", { minimumFractionDigits: 2 })} Tk.`,
      numbers: { year_number: row.year_number, total_energy_cost_tk_kwh: row.total_energy_cost_tk_kwh, loan_ending_balance_tk: row.loan_ending_balance_tk },
      source: `Cost model, Year ${row.year_number} (25-Year Lifecycle Schedule)`,
    };
  }

  const val = Number(row[metricKey]);
  if (metricKey.endsWith("_tk")) {
    const bln = (val / 1_000_000_000).toFixed(2);
    return {
      answer: `Year ${row.year_number} ${metricKey.replace(/_tk$/, "").replace(/_/g, " ")}: ${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Tk (${bln} Billion Tk).`,
      numbers: { year_number: row.year_number, metricKey, [metricKey]: val },
      source: `Cost model, Year ${row.year_number} (25-Year Lifecycle Schedule)`,
    };
  }
  const isFactor = metricKey === "discount_factor";
  const loanNote = metricKey === "loan_interest_tk_kwh" && val === 0 ? " (loan fully repaid at the end of Year 15)" : "";
  return {
    answer: `Year ${row.year_number} ${metricKey.replace(/_/g, " ")}: ${val === 0 ? "0" : val.toFixed(6)}${isFactor ? "" : " Tk/kWh"}${loanNote}.`,
    numbers: { year_number: row.year_number, metricKey, [metricKey]: val },
    source: `Cost model, Year ${row.year_number} (25-Year Lifecycle Schedule)`,
  };
}

export function getCapexItem(slNo, data = {}) {
  const item = (data.capexBreakdown || FALLBACK_PAYRA_CAPEX_BREAKDOWN).find((c) => Number(c.sl_no) === Number(slNo));
  if (!item) return { answer: "Not available: the Annex-I CAPEX breakdown only has items 1 to 17.", numbers: {}, source: "Payra Annex-I CAPEX Schedule (Items 1–17)" };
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
  if (queryKey === "levelized_tariff") return { answer: `Baseline 25-year levelized tariff: ${Number(a.baseline_levelized_tariff_tk_kwh ?? 8.429462).toFixed(6)} Tk/kWh.`, numbers: { levelized_tariff_tk_kwh: Number(a.baseline_levelized_tariff_tk_kwh ?? 8.429462) }, source: "Cost model, Master Assumptions (Levelized Tariff Workbook)" };
  if (queryKey === "total_project_cost") {
    const totalTk = Number(a.total_project_cost_tk);
    const tkKw = Number(m.costPerKwTk.toFixed(2));
    const usdKw = Number(m.costPerKwUsd.toFixed(2));
    return { answer: `Total project cost: ${totalTk.toLocaleString("en-US")} Tk (${tkKw.toLocaleString("en-US", { minimumFractionDigits: 2 })} Tk/kW; ${usdKw.toLocaleString("en-US", { minimumFractionDigits: 2 })} USD/kW).`, numbers: { total_project_cost_tk: totalTk, cost_per_kw_tk: tkKw, cost_per_kw_usd: usdKw }, source: "Cost model, Master Assumptions & Annex-I CAPEX" };
  }
  if (queryKey === "financing") return { answer: `Financing & Loan Structure: ${(Number(a.debt_share) * 100).toFixed(0)}% Debt (${Number(a.loan_interest_rate) * 100}% interest, ${a.grace_period_years}-year grace period Years 1–4, ${a.loan_repayment_years}-year payback Years 5–15) and ${(Number(a.equity_share) * 100).toFixed(0)}% Equity (${Number(a.return_on_equity) * 100}% ROE). Working Capital: ${Number(a.working_capital_tk).toLocaleString("en-US", { minimumFractionDigits: 2 })} Tk at ${Number(a.working_capital_interest_rate) * 100}% interest.`, numbers: { debt_share: a.debt_share, equity_share: a.equity_share, working_capital_tk: a.working_capital_tk }, source: "Cost model, Master Assumptions" };
  if (queryKey === "om_and_rates") return { answer: `O&M & Technical Rates: Fixed O&M = ${a.fixed_om_tk_kw_month} Tk/kW-month; Variable O&M (VOMP) = ${a.vomp_tk_kwh} Tk/kWh (includes Lube oil ${a.lube_oil_tk_kwh} Tk/kWh); Internal Auxiliary Loss = ${(Number(a.internal_loss_pct) * 100).toFixed(0)}%; Discount Rate = ${(Number(a.discount_rate) * 100).toFixed(0)}%; Salvage Value = ${(Number(a.salvage_value_pct) * 100).toFixed(0)}%.`, numbers: { fixed_om_tk_kw_month: a.fixed_om_tk_kw_month, vomp_tk_kwh: a.vomp_tk_kwh, discount_rate: a.discount_rate }, source: "Cost model, Master Assumptions" };
  return {
    answer: `Baseline assumptions: Coal price = ${a.coal_price_usd_mt} USD/MT; Exchange rate = ${a.exchange_rate_tk_usd} Tk/USD; Coal heating value = ${Number(a.coal_calorific_value_kcal_kg).toLocaleString("en-US")} kcal/kg; Net heat rate = ${a.net_heat_rate_kcal_kwh} kcal/kWh; Plant factor = ${(Number(a.plant_factor) * 100).toFixed(0)}%.`,
    numbers: { coal_price_usd_mt: Number(a.coal_price_usd_mt), exchange_rate_tk_usd: Number(a.exchange_rate_tk_usd), coal_calorific_value_kcal_kg: Number(a.coal_calorific_value_kcal_kg) },
    source: "Cost model, Master Assumptions",
  };
}

export function runWhatIf(changes = {}, data = {}) {
  if (changes.monthOrder) {
    const row = (data.monthly2026 || FALLBACK_PAYRA_MONTHLY_2026).find((m) => m.month_order === Number(changes.monthOrder));
    const res = computePayraMonthlyFuelWhatIf(row, { fuelPriceMultiplier: changes.fuelPriceMultiplier, newFuelPriceTkMt: changes.newFuelPriceTkMt });
    return {
      answer: `If fuel price in ${row.month_label} changes to ${res.updatedFuelPriceTkMt.toFixed(2)} Tk/MT: per-unit fuel cost becomes ${res.updatedUnitFuelCostTkKwh.toFixed(6)} Tk/kWh and total COG becomes ${res.updatedUnitCogTkKwh.toFixed(6)} Tk/kWh (only the fuel price changes).`,
      numbers: { whatIfType: "monthly", month_order: row.month_order, unit_fuel_cost_tk_kwh: Number(res.updatedUnitFuelCostTkKwh.toFixed(6)), unit_cog_tk_kwh: Number(res.updatedUnitCogTkKwh.toFixed(6)) },
      source: `Cost model What-If, ${row.month_label.replace("'26", " 2026")}`,
    };
  }
  const baseAssumptions = { ...FALLBACK_PAYRA_ASSUMPTIONS, ...(data.assumptions || {}) };
  const whatIfField = Object.keys(changes)[0] || "coal_price_usd_mt";
  const res = computePayraLifecycleMetrics({ ...baseAssumptions, ...changes }, FALLBACK_PAYRA_YEARLY_TARIFF);
  const delta = res.levelizedTariffTkKwh - res.baselineLevelizedTkKwh;
  return {
    answer: `Lifecycle What-If result: per-unit fuel cost is ${res.fuelCostTkKwh.toFixed(6)} Tk/kWh and 25-year levelized tariff is ${res.levelizedTariffTkKwh.toFixed(6)} Tk/kWh (${delta >= 0 ? "up" : "down"} ${Math.abs(delta).toFixed(6)} Tk/kWh from 8.429462 Tk/kWh).`,
    numbers: { whatIfType: "lifecycle", whatIfField, fuel_cost_tk_kwh: Number(res.fuelCostTkKwh.toFixed(6)), levelized_tariff_tk_kwh: Number(res.levelizedTariffTkKwh.toFixed(6)), delta_tk_kwh: Number(delta.toFixed(6)) },
    source: "Cost model What-If, 25-Year Lifecycle Formula",
  };
}
