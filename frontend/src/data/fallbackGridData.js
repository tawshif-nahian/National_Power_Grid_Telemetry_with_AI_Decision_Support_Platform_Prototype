/**
 * What it does: Provides backup power plant (including Bibiyana-III GT/ST specs), fuel inventory, outage, and record numbers when offline.
 * Who uses it: Imported by `frontend/src/services/telemetryService.js`, `useGridTelemetry.js`, and `useFleetSummary.js`.
 * What it talks to: Pure static data file (does not talk to any backend or database).
 */

export const FALLBACK_PLANTS = [
  {
    id: 1, plant_code: "PYR-COAL", name: "Payra 1320 MW Thermal Power Plant", table_name: "telemetry_payra",
    fuel_type: "Ultra-Supercritical Coal", fuel_category: "Coal", region: "South-West (Barishal)", location: "Kalapara, Patuakhali",
    capacity_mw: 1320.0, dispatchable_mw: 1280.0, substation_kv: 400.0, units_count: 2, commissioning_year: 2020,
    operator: "BCPCL (NWPGCL & CMC)", heat_rate_btu_kwh: 8650.0, fuel_unit_price: 5.4, vom_cost_per_mwh: 3.8,
    fixed_cost_per_kw_yr: 48.0, design_efficiency_pct: 43.5, carbon_factor_kg_mwh: 820.0, operational_status: "ONLINE",
  },
  {
    id: 2, plant_code: "TTS-GAS", name: "Titas 450 MW Combined Cycle Station", table_name: "telemetry_titas",
    fuel_type: "Combined Cycle Gas (CCGT)", fuel_category: "Gas", region: "Central-East (Cumilla)", location: "Titas, Brahmanbaria",
    capacity_mw: 450.0, dispatchable_mw: 435.0, substation_kv: 230.0, units_count: 2, commissioning_year: 2018,
    operator: "Ashuganj Power / BPDB", heat_rate_btu_kwh: 6850.0, fuel_unit_price: 6.2, vom_cost_per_mwh: 2.5,
    fixed_cost_per_kw_yr: 28.0, design_efficiency_pct: 56.0, carbon_factor_kg_mwh: 440.0, operational_status: "ONLINE",
  },
  {
    id: 3, plant_code: "SRJ-SOLAR", name: "Sirajganj 68 MW Solar Park", table_name: "telemetry_sirajganj",
    fuel_type: "Utility-Scale Solar PV", fuel_category: "Solar", region: "North-West (Rajshahi)", location: "Soydabad, Sirajganj",
    capacity_mw: 68.0, dispatchable_mw: 65.0, substation_kv: 132.0, units_count: 1, commissioning_year: 2021,
    operator: "NWPGCL / CREC", heat_rate_btu_kwh: 0.0, fuel_unit_price: 0.0, vom_cost_per_mwh: 0.8,
    fixed_cost_per_kw_yr: 18.0, design_efficiency_pct: 91.5, carbon_factor_kg_mwh: 20.0, operational_status: "ONLINE",
  },
  {
    id: 4, plant_code: "BBY-GAS", name: "Bibiyana-III 400 MW Combined Cycle Power Plant", table_name: "telemetry_bibiyana",
    fuel_type: "Combined Cycle Gas (GT + HRSG + ST)", fuel_category: "Gas", region: "North-East (Sylhet)", location: "Nabiganj, Habiganj",
    capacity_mw: 400.0, dispatchable_mw: 392.0, substation_kv: 400.0, units_count: 2, commissioning_year: 2019,
    operator: "BPDB (Sylhet Generation Zone)", heat_rate_btu_kwh: 6120.0, fuel_unit_price: 5.8, vom_cost_per_mwh: 2.2,
    fixed_cost_per_kw_yr: 26.5, design_efficiency_pct: 55.8, carbon_factor_kg_mwh: 385.0, operational_status: "ONLINE",
    combined_cycle_specs: {
      configuration: "1:1:1 Multi-Shaft Combined Cycle (GT + Triple-Pressure HRSG + ST)",
      gasTurbine: {
        unitCode: "GT-1", oemModel: "Mitsubishi M701F4 Heavy-Duty Gas Turbine", ratedMw: 285.0, sharePct: 0.7125,
        cycle: "Brayton Topping Cycle (Air Compression + Natural Gas Combustion)", firingTempC: 1400, exhaustTempC: 588,
        pressureRatio: "18:1", rotorRpm: 3000, simpleCycleEfficiencyPct: 38.2,
        summary: "Burns Bibiyana natural gas to spin the primary generator directly and pushes 588°C hot exhaust into the HRSG.",
      },
      hrsg: {
        unitCode: "HRSG-1", type: "Triple-Pressure Reheat Horizontal Natural-Circulation Boiler",
        exhaustInTempC: 588, stackOutTempC: 112, hpSteamTempC: 566, hpSteamPressureBar: 125, extraFuelMmscfd: 0,
        summary: "Acts as a waste-heat boiler with zero extra gas—capturing 588°C GT exhaust to boil high-pressure steam.",
      },
      steamTurbine: {
        unitCode: "ST-1", oemModel: "Fuji Electric Dual-Casing Condensing Steam Turbine", ratedMw: 115.0, sharePct: 0.2875,
        cycle: "Rankine Bottoming Cycle (Superheated Steam Expansion)", inletSteamTempC: 566, inletPressureBar: 125,
        rotorRpm: 3000, efficiencyGainPct: 17.6, combinedEfficiencyPct: 55.8,
        summary: "Uses HRSG steam to generate 115 MW of bonus electricity for free, boosting plant efficiency from 38.2% to 55.8%.",
      },
    },
  },
];

export const FALLBACK_INVENTORY = [
  {
    id: 1, plant_code: "PYR-COAL", plant_name: "Payra 1320 MW Thermal Power Plant", fuel_type: "Sub-Bituminous Coal",
    stock_unit: "Metric Tons (MT)", current_stock: 74500, max_capacity: 180000, daily_burn_rate: 11520, days_of_burn: 6.5,
    gas_pressure_psi: null, supply_source: "Kalimantan Index (Indonesia) via Payra Port",
    next_shipment_eta: "48 Hours (MV Bulk Star)", reserve_status: "CRITICAL",
  },
  {
    id: 2, plant_code: "TTS-GAS", plant_name: "Titas 450 MW Combined Cycle Station", fuel_type: "Pipeline Natural Gas",
    stock_unit: "MMSCFD", current_stock: 68.4, max_capacity: 85.0, daily_burn_rate: 64.0, days_of_burn: 3.8,
    gas_pressure_psi: 412.5, supply_source: "Bakhrabad / GTCL National Gas Grid",
    next_shipment_eta: "Continuous Pipeline (Pressure Sag)", reserve_status: "SUPER-CRITICAL",
  },
  {
    id: 3, plant_code: "SRJ-SOLAR", plant_name: "Sirajganj 68 MW Solar Park", fuel_type: "Solar Irradiance (GHI)",
    stock_unit: "kWh/m²/day", current_stock: 5.45, max_capacity: 6.5, daily_burn_rate: 0.0, days_of_burn: 999.0,
    gas_pressure_psi: null, supply_source: "Diurnal Solar Irradiance (Padma Basin)",
    next_shipment_eta: "Continuous Daylight", reserve_status: "NORMAL",
  },
  {
    id: 4, plant_code: "BBY-GAS", plant_name: "Bibiyana-III 400 MW Combined Cycle Power Plant", fuel_type: "Sweet Natural Gas (Bibiyana Field)",
    stock_unit: "MMSCFD", current_stock: 58.2, max_capacity: 65.0, daily_burn_rate: 54.5, days_of_burn: 14.0,
    gas_pressure_psi: 485.0, supply_source: "Chevron Bibiyana Gas Field (Direct Pipeline)",
    next_shipment_eta: "Continuous High-Pressure Feed", reserve_status: "NORMAL",
  },
];

export function createBibiyanaTelemetrySnapshot() {
  return {
    timestamp: new Date().toISOString(),
    power_output_mw: 378.4, voltage_kv: 400.2, frequency_hz: 50.01,
    temperature_c: 588.0, fuel_consumption_rate: 54.5, efficiency_pct: 55.8,
    grid_load_pct: 94.6, carbon_intensity_kg: 385.0, status: "ONLINE",
  };
}

export const FALLBACK_BIBIYANA_HISTORY = Array.from({ length: 20 }, (_, idx) => {
  const ts = new Date(Date.now() - (19 - idx) * 5000);
  const wave = Math.sin(idx / 3);
  return {
    time: ts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    power: Number((378.4 + wave * 3.8).toFixed(1)),
    freq: Number((50.0 + Math.cos(idx / 4) * 0.02).toFixed(2)),
    voltage: Number((400.2 + wave * 0.4).toFixed(1)),
  };
});

export const FALLBACK_OUTAGES = [
  {
    id: 1, plant_code: "PYR-COAL", plant_name: "Payra 1320 MW Thermal Power Plant", unit_identifier: "Unit-2 Auxiliary Mill B",
    outage_category: "PLANNED", capacity_offline_mw: 40.0, cause_code: "BLR-MILL-PM04",
    description: "Scheduled coal pulverizer roller inspection and soot-blower calibration.",
    started_at: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
    estimated_restoration: new Date(Date.now() + 6 * 3600 * 1000).toISOString(), status: "ACTIVE",
  },
  {
    id: 2, plant_code: "TTS-GAS", plant_name: "Titas 450 MW Combined Cycle Station", unit_identifier: "HRSG Bypass Valve #1",
    outage_category: "FORCED", capacity_offline_mw: 15.0, cause_code: "GT-EXH-TRIP09",
    description: "Partial derating due to GTCL pipeline supply pressure sag below 420 PSI.",
    started_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    estimated_restoration: new Date(Date.now() + 4 * 3600 * 1000).toISOString(), status: "ACTIVE",
  },
  {
    id: 3, plant_code: "SRJ-SOLAR", plant_name: "Sirajganj 68 MW Solar Park", unit_identifier: "Inverter Block C-04",
    outage_category: "RESERVE_SHUTDOWN", capacity_offline_mw: 3.0, cause_code: "INV-VAR-SYNC",
    description: "Reactive power (kVAR) harmonic filter maintenance completed.",
    started_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    estimated_restoration: new Date(Date.now() - 24 * 3600 * 1000).toISOString(), status: "RESOLVED",
  },
];

export const FALLBACK_RECORDS = [
  { id: 1, record_date: "2026-10-18", peak_demand_mw: 1642.5, total_generation_mwh: 36840.0, coal_share_pct: 71.2, gas_share_pct: 25.1, solar_share_pct: 3.7, avg_frequency_hz: 50.01, avg_generation_cost_usd_kwh: 0.0482, carbon_intensity_kg_mwh: 692.4, milestone_note: "Nominal Autumn Grid Dispatch" },
  { id: 2, record_date: "2026-10-19", peak_demand_mw: 1688.0, total_generation_mwh: 37910.0, coal_share_pct: 70.8, gas_share_pct: 25.4, solar_share_pct: 3.8, avg_frequency_hz: 49.98, avg_generation_cost_usd_kwh: 0.0486, carbon_intensity_kg_mwh: 688.1, milestone_note: "High Industrial Afternoon Peak" },
  { id: 3, record_date: "2026-10-20", peak_demand_mw: 1715.4, total_generation_mwh: 38620.0, coal_share_pct: 72.0, gas_share_pct: 24.1, solar_share_pct: 3.9, avg_frequency_hz: 49.96, avg_generation_cost_usd_kwh: 0.0479, carbon_intensity_kg_mwh: 695.0, milestone_note: "Weekly Peak Generation Milestone" },
  { id: 4, record_date: "2026-10-21", peak_demand_mw: 1605.2, total_generation_mwh: 35400.0, coal_share_pct: 69.5, gas_share_pct: 26.5, solar_share_pct: 4.0, avg_frequency_hz: 50.02, avg_generation_cost_usd_kwh: 0.0491, carbon_intensity_kg_mwh: 679.3, milestone_note: "Cloud Cover Solar Dip" },
  { id: 5, record_date: "2026-10-22", peak_demand_mw: 1660.8, total_generation_mwh: 37120.0, coal_share_pct: 71.0, gas_share_pct: 25.0, solar_share_pct: 4.0, avg_frequency_hz: 50.0, avg_generation_cost_usd_kwh: 0.0484, carbon_intensity_kg_mwh: 686.5, milestone_note: "Zero Frequency Excursion Day" },
  { id: 6, record_date: "2026-10-23", peak_demand_mw: 1742.0, total_generation_mwh: 39150.0, coal_share_pct: 71.8, gas_share_pct: 24.3, solar_share_pct: 3.9, avg_frequency_hz: 49.99, avg_generation_cost_usd_kwh: 0.0481, carbon_intensity_kg_mwh: 691.2, milestone_note: "Monthly Peak Demand Record" },
];
