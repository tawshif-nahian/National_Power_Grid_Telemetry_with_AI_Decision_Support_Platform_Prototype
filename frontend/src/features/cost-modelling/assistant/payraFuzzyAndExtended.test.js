/**
 * What it does: Verifies fuzzy/typo tolerance ("coggg,jan26"), named CAPEX queries, lifecycle balance columns, and extended What-Ifs.
 * Who uses it: Executed automatically by Vitest (`npx vitest run`).
 * What it talks to: Calls `routePayraQuestion` in `questionRouter.js` and `askPayraAssistant` in `services/chatbotService.js`.
 */

import { describe, it, expect } from "vitest";
import { routePayraQuestion } from "./questionRouter";
import { askPayraAssistant } from "../../../services/chatbotService";

describe("Payra Assistant — Fuzzy Typos, Named CAPEX, Full Columns & Extended What-If", () => {
  it("1. Handles repeated letters & missing spaces: 'coggg,jan26' -> 8.189064 Tk/kWh", async () => {
    const res = await askPayraAssistant("coggg,jan26");
    expect(res.numbers.unit_cog_tk_kwh).toBeCloseTo(8.189064, 4);
    expect(res.answer).toContain("8.189064");
  });

  it("2. Handles glued typo 'cogggjan26' and spaced 'cogg jan 2026' -> 8.189064 Tk/kWh", () => {
    const r1 = routePayraQuestion("cogggjan26");
    const r2 = routePayraQuestion("cogg jan 2026");
    expect(r1.numbers.unit_cog_tk_kwh).toBeCloseTo(8.189064, 4);
    expect(r2.numbers.unit_cog_tk_kwh).toBeCloseTo(8.189064, 4);
  });

  it("3. Handles 'fule cost, mar26' typo -> 5,057,968,001.42 Tk", () => {
    const res = routePayraQuestion("fule cost, mar26");
    expect(res.numbers.total_fuel_cost_tk).toBeCloseTo(5057968001.42, 2);
  });

  it("4. Handles 'effeciency jul26' typo -> 24.3511%", () => {
    const res = routePayraQuestion("effeciency jul26");
    expect(res.numbers.efficiencyPct).toBeCloseTo(24.3511, 4);
    expect(res.numbers.heatRateKcalKwh).toBeCloseTo(3533.31, 2);
  });

  it("5. Handles bare month shorthand 'jan26' -> full Jan'26 summary", () => {
    const res = routePayraQuestion("jan26");
    expect(res.numbers.unit_cog_tk_kwh).toBeCloseTo(8.189064, 4);
    expect(res.answer).toContain("Jan'26 Summary");
  });

  it("6. Handles named CAPEX queries ('IDC', 'Plant and Machinery', 'Land development')", () => {
    const idc = routePayraQuestion("How much is IDC?");
    const mach = routePayraQuestion("Plant and Machinery cost");
    const landDev = routePayraQuestion("Land development cost");
    expect(idc.numbers.total_amount_tk).toBeCloseTo(4129757238.73, 2);
    expect(mach.numbers.total_amount_tk).toBeCloseTo(142875681634.1, 2);
    expect(landDev.numbers.total_amount_tk).toBeCloseTo(5398375475.46, 2);
  });

  it("7. Handles lifecycle balances & ROE columns ('Loan ending balance in Year 10', 'ROE in Year 5')", () => {
    const loanY10 = routePayraQuestion("Loan ending balance in Year 10");
    const roeY5 = routePayraQuestion("ROE in Year 5");
    expect(loanY10.numbers.loan_ending_balance_tk).toBeCloseTo(64734349947.84, 2);
    expect(roeY5.numbers.roe_tk_kwh).toBeCloseTo(0.893898, 4);
  });

  it("8. Handles financing assumptions ('What is the debt equity split and working capital?')", () => {
    const res = routePayraQuestion("What is the debt equity split and working capital?");
    expect(res.answer).toContain("70% Debt");
    expect(res.answer).toContain("30% Equity");
    expect(res.answer).toContain("14,359,183,142.32 Tk");
  });

  it("9. Handles extended What-If ('What if exchange rate rises 10%' & 'What if exchange rate is 110')", () => {
    const fxPct = routePayraQuestion("What if exchange rate rises 10%");
    const fxExact = routePayraQuestion("What if exchange rate is 110");
    expect(fxPct.numbers.fuel_cost_tk_kwh).toBeCloseTo(5.970393, 4);
    expect(fxExact.numbers.fuel_cost_tk_kwh).toBeCloseTo(((131.5 / 1000) / 6100) * 3200 * 110, 4);
  });

  it("10. Handles follow-up 'next month?' right after 'coggg,jan26' -> Feb'26 9.173162 Tk/kWh", () => {
    const first = routePayraQuestion("coggg,jan26");
    const history = [
      { role: "user", text: "coggg,jan26" },
      { role: "assistant", answer: first.answer, numbers: first.numbers },
    ];
    const followUp = routePayraQuestion("next month?", {}, history);
    expect(followUp.numbers.unit_cog_tk_kwh).toBeCloseTo(9.173162, 4);
  });

  it("11. Handles 'just the cog' right after 'feb26' summary -> Feb'26 9.173162 Tk/kWh", () => {
    const feb = routePayraQuestion("feb26");
    const history = [
      { role: "user", text: "feb26" },
      { role: "assistant", answer: feb.answer, numbers: feb.numbers },
    ];
    const followUp = routePayraQuestion("just the cog", {}, history);
    expect(followUp.numbers.unit_cog_tk_kwh).toBeCloseTo(9.173162, 4);
  });

  it("12. Handles '10%?' right after 'what if the fuel price rises 17% in january?' -> Jan'26 8.737760 Tk/kWh", () => {
    const first = routePayraQuestion("what if the fuel price rises 17% in january?");
    const history = [
      { role: "user", text: "what if the fuel price rises 17% in january?" },
      { role: "assistant", answer: first.answer, numbers: first.numbers },
    ];
    const followUp = routePayraQuestion("10%?", {}, history);
    expect(followUp.numbers.unit_fuel_cost_tk_kwh).toBeCloseTo(6.035656, 4);
    expect(followUp.numbers.unit_cog_tk_kwh).toBeCloseTo(8.73776, 4);
  });

  it("13. Handles 'efficiency in nov twenty six?' followed by 'before?' -> Oct'26 23.1000%", () => {
    const nov = routePayraQuestion("efficiency in nov twenty six?");
    expect(nov.numbers.efficiencyPct).toBeCloseTo(22.1055, 4);
    const history = [{ role: "assistant", answer: nov.answer, numbers: nov.numbers }];
    const oct = routePayraQuestion("before?", {}, history);
    expect(oct.numbers.efficiencyPct).toBeCloseTo(23.1, 4);
    expect(oct.answer).toContain("Oct'26");
  });

  it("14. Handles 'why did cog increase in march 2026 as opposed to januaary?' -> compares Mar'26 & Jan'26", () => {
    const res = routePayraQuestion("why did cog increase in march 2026 as opposed to januaary?");
    expect(res.numbers["Mar'26"]).toBeCloseTo(9.312567, 4);
    expect(res.numbers["Jan'26"]).toBeCloseTo(8.189064, 4);
  });

  it("15. Handles 'make a comparison of cog of januaryt and december 26' -> compares Jan'26 & Dec'26", () => {
    const res = routePayraQuestion("make a comparison of cog of januaryt and december 26");
    expect(res.numbers["Jan'26"]).toBeCloseTo(8.189064, 4);
    expect(res.numbers["Dec'26"]).toBeCloseTo(11.245024, 4);
  });

  it("16. Handles 'give me a summary of 25 year lifecycle tariff' -> 3 eras + 8.429462 LCOE", () => {
    const res = routePayraQuestion("give me a summary of 25 year lifecycle tariff");
    expect(res.numbers.baseline_lcoe).toBeCloseTo(8.429462, 4);
    expect(res.numbers.y1_4).toBeCloseTo(7.982144, 4);
    expect(res.numbers.y5_15).toBeCloseTo(9.021085, 4);
    expect(res.numbers.y16_25).toBeCloseTo(7.582948, 4);
  });

  it("17. Handles 'month with the lowest and highest cog' -> returns Dec'26 & Oct'26 with Data Note", () => {
    const res = routePayraQuestion("month with the lowest and highest cog");
    expect(res.numbers.highest_month).toBe("Dec'26");
    expect(res.numbers.lowest_month).toBe("Oct'26");
    expect(res.answer).toContain("Data note:");
  });

  it("18. Handles 'before nov?' and standalone 'after?' from Mar'26", () => {
    const oct = routePayraQuestion("before nov?");
    expect(oct.numbers.unit_cog_tk_kwh).toBeCloseTo(3.696346, 4);
    const mar = routePayraQuestion("Total variable O&M cost, Mar'26");
    const apr = routePayraQuestion("after?", {}, [{ role: "assistant", answer: mar.answer, numbers: mar.numbers }]);
    expect(apr.answer).toContain("Apr'26");
  });
});
