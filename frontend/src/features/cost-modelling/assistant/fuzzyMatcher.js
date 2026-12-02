/**
 * What it does: Normalizes typos/repeated characters, matches Annex-I CAPEX items by name, and parses What-If slider changes.
 * Who uses it: Imported by `frontend/src/features/cost-modelling/assistant/questionRouter.js`.
 * What it talks to: Pure string/pattern helper module (no backend or database calls).
 */

const CAPEX_KEYWORD_RULES = [
  { sl_no: 2, regex: /\b(land\s+dev(?:elopment)?)\b/i },
  { sl_no: 1, regex: /\b(land\s*cost|land)\b/i },
  { sl_no: 3, regex: /\b(building|shades|sheds)\b/i },
  { sl_no: 11, regex: /\b(inland\s+transport(?:ation)?|c&f\s+and\s+inland|transportation)\b/i },
  { sl_no: 4, regex: /\b(plant\s+and\s+machinery|machinery|turbines?|boilers?)\b/i },
  { sl_no: 5, regex: /\b(33\s*kv\s+substation|substation)\b/i },
  { sl_no: 6, regex: /\b(line\s+extension|33\s*kv\s+line)\b/i },
  { sl_no: 7, regex: /\b(fuel\s+handling|storage\s+facility|coal\s+yard)\b/i },
  { sl_no: 8, regex: /\b(commission|commision)\b/i },
  { sl_no: 9, regex: /\b(furniture|fixtures)\b/i },
  { sl_no: 10, regex: /\b(office\s+equipment|computer)\b/i },
  { sl_no: 12, regex: /\b(pipes|mechanical\s+fitting)\b/i },
  { sl_no: 13, regex: /\b(cables|electrical\s+fitting)\b/i },
  { sl_no: 14, regex: /\b(erection)\b/i },
  { sl_no: 15, regex: /\b(preliminary|pre[-\s]?operative)\b/i },
  { sl_no: 16, regex: /\b(consultancy|consultant)\b/i },
  { sl_no: 17, regex: /\b(idc|interest\s+during\s+construction)\b/i },
];

/**
 * Collapses repeated characters (e.g. "coggg,jan26" -> "cog jan26") and fixes common domain typos
 * without altering numbers or legitimate double letters needed elsewhere.
 */
export function normalizeQueryTypos(rawText = "") {
  let s = String(rawText).trim();
  // 1. Separate commas/semicolons/slashes into spaces while keeping apostrophes & decimals intact
  s = s.replace(/[,;_/]+/g, " ");
  // 2. Separate "cogggjan26" if cog+ is glued directly before a month stem
  s = s.replace(/\b(c+o+g+)(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/gi, "$1 $2");
  // 3. Collapse 3+ identical consecutive letters ("coggg" -> "cog", "tarifff" -> "tariff", "fuelll" -> "fuel")
  s = s.replace(/([a-z])\1{2,}/gi, "$1");
  // 4. Convert spelled-out "twenty six" -> "26" and separate "year5" -> "year 5"
  s = s.replace(/\btwenty[-\s]*six\b/gi, "26");
  s = s.replace(/\b(year)(\d+)\b/gi, "$1 $2");
  // 5. Fix common double-letter / phonetic domain & month typos safely
  const replacements = [
    [/\bc+o+g+\b/gi, "cog"],
    [/\bta+r+i+f+\b/gi, "tariff"],
    [/\bef+[ie]+c+[ie]+n+c+y+\b/gi, "efficiency"],
    [/\b(?:fule|feul|fu+e+l+)\b/gi, "fuel"],
    [/\bfi+x+e?d+\b/gi, "fixed"],
    [/\bheat\s*rate\b/gi, "heat rate"],
    [/\bplant\s*factor\b/gi, "plant factor"],
    [/\bcapex+\b/gi, "capex"],
    [/\bde+p+r+e+c+i?a+t+i?o+n+\b/gi, "depreciation"],
    [/\bvo+m+p+\b/gi, "vomp"],
    [/\bjanu[a-z]*(?=\W|\d|$)/gi, "january"],
    [/\bfeb[ru][a-z]*(?=\W|\d|$)/gi, "february"],
    [/\bmar(?:c+h+|h+c+)[a-z]*(?=\W|\d|$)/gi, "march"],
    [/\bapr[il]+[a-z]*(?=\W|\d|$)/gi, "april"],
    [/\bjul[yi]+[a-z]*(?=\W|\d|$)/gi, "july"],
    [/\baug[ust]+[a-z]*(?=\W|\d|$)/gi, "august"],
    [/\bsept[a-z]*(?=\W|\d|$)/gi, "september"],
    [/\bocto[a-z]*(?=\W|\d|$)/gi, "october"],
    [/\bnove[a-z]*(?=\W|\d|$)/gi, "november"],
    [/\bdece[a-z]*(?=\W|\d|$)/gi, "december"],
    [/\bjann+(?=\W|\d|$)/gi, "jan"],
    [/\bfebb+(?=\W|\d|$)/gi, "feb"],
    [/\bmarr+(?=\W|\d|$)/gi, "mar"],
    [/\baprr+(?=\W|\d|$)/gi, "apr"],
    [/\bmaay+(?=\W|\d|$)/gi, "may"],
    [/\bjunn+(?=\W|\d|$)/gi, "jun"],
    [/\baugg+(?=\W|\d|$)/gi, "aug"],
    [/\bsepp+(?=\W|\d|$)/gi, "sep"],
    [/\boctt+(?=\W|\d|$)/gi, "oct"],
    [/\bnovv+(?=\W|\d|$)/gi, "nov"],
    [/\bdecc+(?=\W|\d|$)/gi, "dec"],
  ];

  for (const [pattern, target] of replacements) {
    s = s.replace(pattern, target);
  }
  return s.replace(/\s+/g, " ").trim();
}

export function findCapexItemByName(queryText = "") {
  for (const rule of CAPEX_KEYWORD_RULES) {
    if (rule.regex.test(queryText)) {
      return rule.sl_no;
    }
  }
  return null;
}

export function parseWhatIfChanges(queryText = "", baseAssumptions = {}) {
  const q = String(queryText);
  const pctMatch = q.match(/(\d+(?:\.\d+)?)\s*%/);
  const isDecrease = /\b(drop|drops|fall|falls|decrease|decreases|down|lower|reduce|reduces)\b/i.test(q);
  const mult = pctMatch
    ? isDecrease
      ? 1 - Number(pctMatch[1]) / 100
      : 1 + Number(pctMatch[1]) / 100
    : 1.1;

  // Target value overrides (e.g. "what if coal price is 180", "what if exchange rate is 120")
  const explicitNumMatch = q.match(/(?:to|=|is|at|becomes)\s*\$?\s*(\d+(?:\.\d+)?)\b(?!\s*%)/i);
  const explicitVal = explicitNumMatch ? Number(explicitNumMatch[1]) : null;

  if (/\b(exchange\s*rate|usd\s*(?:to|\/)?\s*(?:tk|bdt)|dollar)\b/i.test(q)) {
    const baseFx = Number(baseAssumptions.exchange_rate_tk_usd ?? 78.68);
    return {
      field: "exchange_rate_tk_usd",
      changes: { exchange_rate_tk_usd: explicitVal !== null ? explicitVal : baseFx * mult },
    };
  }
  if (/\b(plant\s*factor|plf|load\s*factor)\b/i.test(q)) {
    const basePf = Number(baseAssumptions.plant_factor ?? 0.85);
    const targetPf = pctMatch
      ? /\b(rise|rises|drop|drops|increase|decrease)\b/i.test(q)
        ? basePf * mult
        : Number(pctMatch[1]) / 100
      : basePf * mult;
    return { field: "plant_factor", changes: { plant_factor: targetPf } };
  }
  if (/\b(heat\s*rate|kcal)\b/i.test(q)) {
    const baseHr = Number(baseAssumptions.net_heat_rate_kcal_kwh ?? 3200);
    return {
      field: "net_heat_rate_kcal_kwh",
      changes: { net_heat_rate_kcal_kwh: explicitVal !== null ? explicitVal : baseHr * mult },
    };
  }
  if (/\b(coal\s*price|fuel\s*price|coal)\b/i.test(q)) {
    const baseCoal = Number(baseAssumptions.coal_price_usd_mt ?? 131.5);
    return {
      field: "coal_price_usd_mt",
      changes: { coal_price_usd_mt: explicitVal !== null ? explicitVal : baseCoal * mult },
      fuelPriceMultiplier: mult,
    };
  }
  return null;
}
