/**
 * PARKED FILE: Replaced during Phase 4B (Server-Side LLM Edge Function integration).
 * Why parked: Per PROJECT_RULES.md ("Never delete code"), the Phase 1 version of `chatbotService.js`
 * is preserved here (with the old browser key call removed so zero LLM keys exist anywhere in `frontend/`).
 */

import { computePlantCosts } from "../utils/costCalculations";

export function generateDomainFallbackReply(
  q,
  {
    plants,
    weightedCostMwh,
    currentFreq,
    deltaF,
    totalPower,
    totalCapacity,
    nationalPlf,
    cleanEnergyShare,
  }
) {
  const lower = String(q || "").toLowerCase();
  const coalCost = computePlantCosts(plants[0]).variableCostKwh.toFixed(4);
  const gasCost = computePlantCosts(plants[1]).variableCostKwh.toFixed(4);
  const solarCost = computePlantCosts(plants[2]).variableCostKwh.toFixed(4);

  if (
    lower.includes("cost") ||
    lower.includes("merit") ||
    lower.includes("price") ||
    lower.includes("kwh")
  ) {
    return `Merit-Order Dispatch Cost Ranking: 1) Sirajganj Solar PV ($${solarCost}/kWh), 2) Titas 450 MW CCGT Gas ($${gasCost}/kWh), 3) Payra 1320 MW Ultra-Supercritical Coal ($${coalCost}/kWh). Weighted national generation cost is currently $${weightedCostMwh}/MWh.`;
  }
  if (
    lower.includes("fuel") ||
    lower.includes("inventory") ||
    lower.includes("coal") ||
    lower.includes("gas")
  ) {
    return `Fuel Logistics Status: Titas Gas Station is in SUPER-CRITICAL reserve state (3.8 days, 412.5 PSI). Payra Thermal Coal is in CRITICAL state (74,500 MT, 6.5 days of burn; resupply vessel ETA 48 hours).`;
  }
  if (
    lower.includes("freq") ||
    lower.includes("voltage") ||
    lower.includes("hz")
  ) {
    return `Grid Stability: System frequency is synchronized at ${currentFreq.toFixed(2)} Hz (Δf = ${deltaF} Hz). Substation voltages are nominal at 400 kV (Payra), 230 kV (Titas), and 132 kV (Sirajganj).`;
  }
  return `National Grid Summary: Total active generation is ${totalPower.toFixed(1)} MW across ${totalCapacity} MW installed capacity (${nationalPlf}% utilization). Renewable share is ${cleanEnergyShare}% and system frequency is ${currentFreq.toFixed(2)} Hz.`;
}

