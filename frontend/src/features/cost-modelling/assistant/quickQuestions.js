/**
 * What it does: Exports 8 clickable example questions for the Payra 1320 MW Cost Model Assistant panel.
 * Who uses it: Imported by `PayraChatPanel.jsx` and `questionRouter.js`.
 * What it talks to: Pure static list of strings (does not talk to any backend or database).
 */

export const PAYRA_QUICK_QUESTIONS = [
  "Cost of generation (COG) per unit, Jan'26",
  "Total fuel cost, Mar'26",
  "Efficiency, July'26",
  "Month with the lowest COG",
  "What if the fuel price (Tk/MT) rises 10% in Jan'26",
  "Levelized tariff",
  "CAPEX item 4",
  "What if coal price rises 10%",
];

