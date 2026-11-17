/**
 * What it does: Explains and visualizes the Gas Turbine (GT), Heat Recovery Steam Generator (HRSG), and Steam Turbine (ST) train for combined-cycle stations like Bibiyana-III.
 * Who uses it: Imported by `frontend/src/pages/PlantDetailPage.jsx` when viewing a plant with `combined_cycle_specs`.
 * What it talks to: Pure UI component reading static OEM design specs and current `activeTelemetry.power_output_mw` (no database calls).
 */

import { Flame, ArrowRight, Gauge, Wind } from "lucide-react";

export default function CombinedCycleTurbineSection({ plant, activeTelemetry }) {
  const specs = plant?.combined_cycle_specs;
  if (!specs) return null;

  const { gasTurbine, hrsg, steamTurbine } = specs;
  const totalLiveMw = Number(
    activeTelemetry?.power_output_mw ?? plant.capacity_mw * 0.946
  );
  const liveGtMw = (totalLiveMw * gasTurbine.sharePct).toFixed(1);
  const liveStMw = (totalLiveMw * steamTurbine.sharePct).toFixed(1);

  const stages = [
    {
      step: "STAGE 1 • TOPPING CYCLE",
      title: `${gasTurbine.unitCode}: Gas Turbine (${gasTurbine.ratedMw} MW)`,
      badge: "71.25% of Output",
      accentClass: "border-l-4 border-l-series-gas",
      icon: Flame,
      body: gasTurbine.summary,
      metrics: `Firing: ${gasTurbine.firingTempC}°C • Exhaust: ${gasTurbine.exhaustTempC}°C • Base Eff: ${gasTurbine.simpleCycleEfficiencyPct}%`,
    },
    {
      step: "STAGE 2 • HEAT RECOVERY",
      title: `${hrsg.unitCode}: Waste-Heat Boiler`,
      badge: "0 MMSCFD Extra Fuel",
      accentClass: "border-l-4 border-l-accent",
      icon: Wind,
      body: hrsg.summary,
      metrics: `Flue Gas In/Out: ${hrsg.exhaustInTempC}°C → ${hrsg.stackOutTempC}°C • HP Steam: ${hrsg.hpSteamTempC}°C @ ${hrsg.hpSteamPressureBar} bar`,
    },
    {
      step: "STAGE 3 • BOTTOMING CYCLE",
      title: `${steamTurbine.unitCode}: Steam Turbine (${steamTurbine.ratedMw} MW)`,
      badge: "28.75% Bonus Power",
      accentClass: "border-l-4 border-l-status-info",
      icon: Gauge,
      body: steamTurbine.summary,
      metrics: `Steam In: ${steamTurbine.inletSteamTempC}°C @ ${steamTurbine.inletPressureBar} bar • Combined Eff: ${steamTurbine.combinedEfficiencyPct}%`,
    },
  ];

  const unitCards = [
    {
      badge: "PRIMARY UNIT • BRAYTON CYCLE",
      title: `Gas Turbine (${gasTurbine.unitCode})`,
      oem: gasTurbine.oemModel,
      accentBorder: "border-series-gas",
      accentText: "text-series-gas",
      rows: [
        { label: "Live Output Share", value: `${liveGtMw} MW`, highlight: true },
        { label: "Rated Capacity", value: `${gasTurbine.ratedMw} MW (71.25%)` },
        { label: "Combustion / Exhaust", value: `${gasTurbine.firingTempC}°C / ${gasTurbine.exhaustTempC}°C` },
        { label: "Compression & Speed", value: `${gasTurbine.pressureRatio} • ${gasTurbine.rotorRpm} RPM` },
        { label: "Standalone Efficiency", value: `${gasTurbine.simpleCycleEfficiencyPct}%` },
      ],
    },
    {
      badge: "RECOVERY UNIT • RANKINE CYCLE",
      title: `Steam Turbine (${steamTurbine.unitCode})`,
      oem: steamTurbine.oemModel,
      accentBorder: "border-status-info",
      accentText: "text-status-info",
      rows: [
        { label: "Live Output Share", value: `${liveStMw} MW`, highlight: true },
        { label: "Rated Capacity", value: `${steamTurbine.ratedMw} MW (28.75%)` },
        { label: "HP Steam Inlet", value: `${steamTurbine.inletSteamTempC}°C @ ${steamTurbine.inletPressureBar} bar` },
        { label: "Extra Gas Burned", value: `0 MMSCFD • ${steamTurbine.rotorRpm} RPM` },
        { label: "Efficiency Boost", value: `+${steamTurbine.efficiencyGainPct}% (→ ${steamTurbine.combinedEfficiencyPct}%)` },
      ],
    },
  ];

  return (
    <section className="bg-surface border border-border rounded-2xl p-6 space-y-6">
      <div className="border-b border-border pb-4 space-y-1">
        <span className="text-[11px] font-mono uppercase tracking-widest text-accent block">
          COMBINED CYCLE ARCHITECTURE • {specs.configuration}
        </span>
        <h2 className="text-lg sm:text-xl font-heading font-bold text-text-primary">
          How Gas Turbine (GT) &amp; Steam Turbine (ST) Work Together
        </h2>
        <p className="text-xs text-text-secondary max-w-3xl">
          Bibiyana-III generates electricity twice from the same natural gas: first by spinning a jet-like Gas Turbine, then by using its {hrsg.exhaustInTempC}°C exhaust to boil steam for a Steam Turbine.
        </p>
      </div>

      {/* Part A: 3-Stage Combined Cycle Flow Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {stages.map((st, idx) => {
          const Icon = st.icon;
          return (
            <div
              key={st.step}
              className={`bg-bg border border-border ${st.accentClass} rounded-xl p-4 flex flex-col justify-between space-y-3 relative`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5 text-accent" />
                    {st.step}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-surface border border-border text-text-primary">
                    {st.badge}
                  </span>
                </div>
                <h3 className="text-sm font-heading font-bold text-text-primary flex items-center justify-between">
                  <span>{st.title}</span>
                  {idx < 2 && <ArrowRight className="h-3.5 w-3.5 text-text-secondary hidden lg:inline" />}
                </h3>
                <p className="text-xs text-text-secondary leading-relaxed">{st.body}</p>
              </div>
              <p className="text-[11px] font-mono text-text-primary border-t border-border pt-2">
                {st.metrics}
              </p>
            </div>
          );
        })}
      </div>

      {/* Part B: Side-by-Side Gas Turbine vs. Steam Turbine Telemetry Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {unitCards.map((unit) => (
          <div
            key={unit.title}
            className={`bg-bg border ${unit.accentBorder} rounded-xl p-5 space-y-3.5`}
          >
            <div>
              <span className={`text-[10px] font-mono font-bold uppercase tracking-wider ${unit.accentText} block`}>
                {unit.badge}
              </span>
              <h3 className="text-base font-heading font-bold text-text-primary mt-0.5">
                {unit.title}
              </h3>
              <p className="text-xs font-mono text-text-secondary">{unit.oem}</p>
            </div>

            <div className="divide-y divide-border border-t border-border">
              {unit.rows.map((r) => (
                <div key={r.label} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-text-secondary">{r.label}</span>
                  <span className={`font-mono font-bold ${r.highlight ? unit.accentText : "text-text-primary"}`}>
                    {r.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
