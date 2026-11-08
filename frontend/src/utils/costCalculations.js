/**
 * What it does: Provides pure thermodynamic and financial cost calculation functions for both fleet dispatch and the Payra 1320 MW cost model.
 * Who uses it: Imported by `gridMetrics.js`, `HomePage.jsx`, `chatbotService.js`, `usePayraCostModel.js`, and `payraQueryEngine.js`.
 * What it talks to: Pure math helper module (does not talk to any backend or database).
 */

export function computePlantCosts(plant) {
  const heatRate = Number(plant?.heat_rate_btu_kwh ?? 8650);
  const fuelPrice = Number(plant?.fuel_unit_price ?? 5.4);
  const vomMwh = Number(plant?.vom_cost_per_mwh ?? 3.8);
  const fixedKwYr = Number(plant?.fixed_cost_per_kw_yr ?? 48.0);

  // Fuel Cost ($/kWh) = (Heat Rate [BTU/kWh] * Fuel Price [$/MMBTU]) / 1,000,000
  const fuelCostKwh = (heatRate * fuelPrice) / 1_000_000;
  const vomCostKwh = vomMwh / 1000;
  const variableCostKwh = fuelCostKwh + vomCostKwh;
  const variableCostMwh = variableCostKwh * 1000;
  const fixedCostKwh = fixedKwYr / 7008;
  const totalLcoeKwh = variableCostKwh + fixedCostKwh;

  return {
    heatRate,
    fuelPrice,
    vomMwh,
    fuelCostKwh,
    vomCostKwh,
    variableCostKwh,
    variableCostMwh,
    fixedCostKwh,
    totalLcoeKwh,
  };
}

/**
 * Computes Payra 1320 MW lifecycle fuel cost, levelized tariff, per-kW capital cost,
 * and dynamic 25-year schedule from the official BCPCL spreadsheet formulas.
 */
export function computePayraLifecycleMetrics(assumptions = {}, yearlyTariff = []) {
  const coalPriceUsdMt = Number(assumptions.coal_price_usd_mt ?? 131.5);
  const exchangeRate = Number(assumptions.exchange_rate_tk_usd ?? 78.68);
  const heatValueKcalKg = Number(assumptions.coal_calorific_value_kcal_kg ?? 6100);
  const heatRateKcalKwh = Number(assumptions.net_heat_rate_kcal_kwh ?? 3200);
  const plantFactor = Number(assumptions.plant_factor ?? 0.85);
  const vompTkKwh = Number(assumptions.vomp_tk_kwh ?? 0.3);
  const totalProjectCostTk = Number(
    assumptions.total_project_cost_tk ?? 186837462000
  );
  const capacityMw = Number(assumptions.capacity_mw ?? 1320);

  const coalPriceUsdKg = coalPriceUsdMt / 1000;
  const fuelCostUsdKwh = (coalPriceUsdKg / heatValueKcalKg) * heatRateKcalKwh;
  const fuelCostTkKwh = fuelCostUsdKwh * exchangeRate;

  // Baseline non-fuel levelized component at 85% Plant Factor:
  // 8.429462 - 5.427630163934426 - 0.300000 = 2.701831836065574 Tk/kWh
  const baselineFuelCostTkKwh = ((131.5 / 1000) / 6100) * 3200 * 78.68;
  const baselineLevelizedTkKwh = Number(
    assumptions.baseline_levelized_tariff_tk_kwh ?? 8.429462
  );
  const baselineFixedComponent =
    baselineLevelizedTkKwh - baselineFuelCostTkKwh - 0.3;

  const fixedScale = 0.85 / Math.max(0.4, plantFactor);
  const baseFixedLevelizedTkKwh = baselineFixedComponent * fixedScale;
  const levelizedTariffTkKwh =
    fuelCostTkKwh + vompTkKwh + baseFixedLevelizedTkKwh;

  const capacityKw = capacityMw * 1000;
  const costPerKwTk = totalProjectCostTk / capacityKw;
  const costPerKwUsd = costPerKwTk / exchangeRate;

  const dynamicYearlySchedule = yearlyTariff.map((row) => {
    const capitalAndFixed =
      (Number(row.loan_interest_tk_kwh) +
        Number(row.roe_tk_kwh) +
        Number(row.working_cap_interest_tk_kwh) +
        Number(row.depreciation_tk_kwh) +
        Number(row.fixed_om_tk_kwh)) *
      fixedScale;

    const totalTariff = capitalAndFixed + vompTkKwh + fuelCostTkKwh;

    return {
      ...row,
      yearLabel: `Y${row.year_number}`,
      capitalChargeTkKwh: Number(
        (
          (Number(row.loan_interest_tk_kwh) +
            Number(row.roe_tk_kwh) +
            Number(row.working_cap_interest_tk_kwh) +
            Number(row.depreciation_tk_kwh)) *
          fixedScale
        ).toFixed(3)
      ),
      fixedOmAdjustedTkKwh: Number(
        (Number(row.fixed_om_tk_kwh) * fixedScale).toFixed(3)
      ),
      fuelCostAdjustedTkKwh: Number(fuelCostTkKwh.toFixed(3)),
      totalTariffTkKwh: Number(totalTariff.toFixed(3)),
      loanBalanceBillionTk: Number(
        (Number(row.loan_ending_balance_tk) / 1_000_000_000).toFixed(2)
      ),
      equityBalanceBillionTk: Number(
        (Number(row.equity_ending_balance_tk) / 1_000_000_000).toFixed(2)
      ),
    };
  });

  return {
    coalPriceUsdKg,
    fuelCostUsdKwh,
    fuelCostTkKwh,
    baselineFuelCostTkKwh,
    baselineLevelizedTkKwh,
    baseFixedLevelizedTkKwh,
    levelizedTariffTkKwh,
    costPerKwTk,
    costPerKwUsd,
    dynamicYearlySchedule,
  };
}

/**
 * Computes a monthly 2026 What-If scenario when fuel price (Tk/MT) changes by a multiplier or explicit value.
 */
export function computePayraMonthlyFuelWhatIf(monthRow, { fuelPriceMultiplier = 1, newFuelPriceTkMt } = {}) {
  const baseFuelPrice = Number(monthRow.fuel_price_tk_mt);
  const ratio =
    newFuelPriceTkMt !== undefined
      ? Number(newFuelPriceTkMt) / baseFuelPrice
      : Number(fuelPriceMultiplier);

  const updatedFuelPriceTkMt = baseFuelPrice * ratio;
  const updatedTotalFuelCostTk = Number(monthRow.total_fuel_cost_tk) * ratio;
  const updatedUnitFuelCostTkKwh = Number(monthRow.unit_fuel_cost_tk_kwh) * ratio;
  const unitNonFuelCostTkKwh = Number(monthRow.unit_non_fuel_cost_tk_kwh);
  const updatedUnitCogTkKwh = updatedUnitFuelCostTkKwh + unitNonFuelCostTkKwh;

  return {
    month_label: monthRow.month_label,
    baseFuelPriceTkMt: baseFuelPrice,
    updatedFuelPriceTkMt,
    updatedTotalFuelCostTk,
    baseUnitFuelCostTkKwh: Number(monthRow.unit_fuel_cost_tk_kwh),
    updatedUnitFuelCostTkKwh,
    unitNonFuelCostTkKwh,
    baseUnitCogTkKwh: Number(monthRow.unit_cog_tk_kwh),
    updatedUnitCogTkKwh,
  };
}
