# National Power Grid Telemetry & AI Decision-Support Platform

**Project Title:** Web-Based Remote Monitoring, Electricity Cost Modeling, and Decision Support System Powered by Artificial Intelligence  
**Design Benchmarks:** India's National Power Portal (`npp.gov.in`) & Australia's Open Electricity (`openelectricity.org.au`)  
**Stack:** React 19 + Vite + Tailwind CSS v4 + Recharts · Supabase (PostgreSQL, Auth, Realtime CDC, Deno Edge Functions) · Python SCADA Simulator · Groq LLM

---

## Overview

This prototype is a full-stack supervisory telemetry and financial decision-support portal for national power generation monitoring. It combines **real-time 5-second SCADA telemetry** (streaming over Supabase Realtime WebSockets), an **official 4-part financial Cost Modelling console** for the **Payra 1320 MW Thermal Power Plant (BCPCL)**, and a **hybrid AI Cost Model Assistant** that pairs a deterministic financial calculation engine (verified by 46 automated unit tests) with a server-side Groq LLM via Supabase Edge Functions.

---

## Key Features

1. **National Fleet Overview (`/`):**
   - Four alternating summary cards (*Installed Capacity*, *Live Generation*, *Transmission Busbar & Frequency*, *Fuel Inventory*) with smooth scroll-linked reveal animations (`prefers-reduced-motion` compliant).
2. **Monitored Power Plants Directory & Detail Views (`/dashboard` & `/dashboard/:plantId`):**
   - Tracks 4 stations: **Payra 1320 MW Ultra-Supercritical Coal**, **Titas 450 MW Combined Cycle Gas**, **Sirajganj 68 MW Solar Park**, and **Bibiyana-III 400 MW Combined Cycle (BPDB)**.
   - Displays 8 live telemetry metrics, AI Supervisory Advisories, CSV data export, 4 interactive Recharts visualizations, and a dedicated **Gas Turbine (`GT-1`, 285 MW) + HRSG + Steam Turbine (`ST-1`, 115 MW)** technical breakdown for Bibiyana-III.
3. **Payra 1320 MW Cost & Tariff Modelling Console (`/admin/cost-modelling`, Admin-Protected):**
   - **Part 1 — Interactive "What-If" Tariff Simulator:** Live sliders for Coal Price (`$/MT`), Exchange Rate (`Tk/USD`), Annual Plant Factor (`%`), and Net Heat Rate (`kcal/kWh`) recalculating the `8.429462 Tk/kWh` baseline levelized tariff in real time, with reset and Supabase persistence.
   - **Part 2 — 2026 Monthly Cost of Generation (`Jan'26–Dec'26`):** Stacked fuel/fixed/variable O&M chart overlaid with Plant Factor (`%`), highlighting winter efficiency degradation.
   - **Part 3 — 25-Year Lifecycle Tariff & Debt/Equity Amortization (`Y1–Y25`):** Visualizes the 3 PPA tariff eras (`Y1–4` Grace Period `7.98 Tk/kWh`, `Y5–15` Loan Repayment `9.02 Tk/kWh`, `Y16–25` Debt-Free `7.58 Tk/kWh`) alongside declining debt (`130.79B Tk`) and equity (`56.05B Tk`) balances.
   - **Part 4 — Annex-I CAPEX (`186.84B Tk`) & Schedule Inspector:** Progress breakdown of top EPC items plus tabbed tables for all 17 CAPEX rows, 12 monthly rows, and 25 yearly rows.
4. **Global Floating Hybrid AI Assistant (`ChatbotWidget`):**
   - Accessible from every page while preserving chat history across navigation; gated to logged-in admins in the UI (`useAuth`).
   - **Zero-Hallucination Grounding:** A local deterministic router (`fuzzyMatcher.js` → `questionRouter.js` → `payraQueryEngine.js`) computes exact 6-decimal spreadsheet facts, tolerates typos/shorthand (`"coggg,jan26"`, `"before?"`, `"10%?"`), and automatically flags statistical outliers (`Oct'26`). Compact pipe-delimited Payra tables (~800 tokens) + verified facts are passed to a server-side Supabase Edge Function (`backend/supabase/functions/chat/index.ts`) calling Groq at `temperature: 0` with automatic model discovery and fallback.

---

## System Architecture

All frontend modules follow a strict 4-layer separation of concerns (**`Page → Hook → Service → Supabase`**). No UI component imports Supabase directly, and all color/typography tokens live in a single stylesheet (`frontend/src/index.css`).

```text
[Python SCADA Simulator] ──(5s INSERT)──▶ [Supabase PostgreSQL + RLS]
                                                │
                      ┌─────────────────────────┴──────────────────────────┐
                      ▼ (REST + Realtime WebSocket)                        ▼ (Deno Edge Function)
         [React SPA (frontend/src/)]                             [chat/index.ts + GROQ_API_KEY]
          Pages ─▶ Hooks ─▶ Services ────(POST /functions/v1/chat)─────────┘
```

---

## Repository Structure

```text
National_Power_Grid_Telemetry_with_AI_Decision_Support_Platform_Prototype/
├── backend/
│   ├── database/
│   │   ├── schema_and_seed.sql              # Core telemetry, fleet, inventory, outage & history tables
│   │   ├── 03_auth_profiles_and_roles.sql   # Admin profiles table, RLS policies & public.is_admin()
│   │   └── 04_cost_modelling_tables.sql     # 4 Payra Cost Modelling tables + official BCPCL seed data
│   ├── simulator/
│   │   ├── generator.py                     # 5-second physics-grounded SCADA telemetry simulator
│   │   ├── requirements.txt                 # Python dependencies (supabase)
│   │   └── .env.example                     # Simulator environment variable template
│   └── supabase/functions/chat/
│       └── index.ts                         # Server-side Groq/Gemini Edge Function (dynamic model discovery)
├── frontend/
│   ├── .env.example                         # Frontend environment template (URL + public anon key only)
│   └── src/
│       ├── index.css                        # Single Master Design System (CSS variables + Tailwind @theme)
│       ├── config/                          # Environment loader (`env.js`) and nav config
│       ├── data/                            # Offline fallback datasets (fleet + Payra spreadsheets)
│       ├── services/                        # Sole API layer (supabaseClient, telemetry, auth, costModelling, chatbot)
│       ├── hooks/                           # Shared React hooks (useGridTelemetry, useFleetSummary, useAuth)
│       ├── utils/                           # Shared pure formulas (`costCalculations.js`, `gridMetrics.js`, `csvExport.js`)
│       ├── components/                      # Reusable layout (`Header`, `Footer`, `ProtectedRoute`), UI & `ChatbotWidget`
│       ├── features/
│       │   ├── dashboard/                   # Plant cards, detail telemetry hooks, Recharts & Bibiyana GT/ST breakdown
│       │   └── cost-modelling/              # 4-part console components, hooks, assistant engine & 46 Vitest tests
│       ├── pages/                           # Route screens (Home, Dashboard, PlantDetail, CostModelling, Login)
│       └── _parked/                         # Archived legacy screens kept for reference
└── docs/
    ├── PROJECT_RULES.md                     # Engineering, modularity & teaching conventions
    ├── GLOSSARY.md                          # Plain-English dictionary of power engineering & software terms
    └── IMPROVEMENT_NOTES.md                 # Documented prototype trade-offs, data anomalies & future roadmap
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js 20+** and **npm**
- **Python 3.10+** (optional, for the 5-second telemetry simulator)
- A **Supabase** project (optional — the frontend runs immediately with built-in fallback data)

### 1. Configure Frontend Environment
```powershell
cd frontend
copy .env.example .env
```
Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env`. *(Never add LLM keys to `frontend/.env`.)*

### 2. Install & Run Frontend
```powershell
cd frontend
npm install
npm run dev
```

### 3. Initialize Supabase Database (One-Time)
Run the SQL scripts in order inside the **Supabase Dashboard → SQL Editor**:
1. `backend/database/schema_and_seed.sql`
2. `backend/database/03_auth_profiles_and_roles.sql`
3. `backend/database/04_cost_modelling_tables.sql`

### 4. Run the 5-Second Telemetry Simulator (Optional)
```powershell
copy backend\simulator\.env.example backend\simulator\.env
# Fill in SUPABASE_URL and SUPABASE_KEY inside backend/simulator/.env
pip install -r backend/simulator/requirements.txt
python backend/simulator/generator.py
```

### 5. Deploy the Server-Side AI Edge Function (Optional)
Store your free **Groq** or **Gemini** key exclusively in Supabase's encrypted server vault and deploy `chat`:
```powershell
npx supabase login
npx supabase secrets set GROQ_API_KEY=your_groq_key_here --project-ref <your-project-ref>
npx supabase functions deploy chat --workdir backend --project-ref <your-project-ref> --no-verify-jwt
```

---

## Testing & Quality Verification

Run ESLint, the **46-test Vitest verification suite** (covering all 22 Excel benchmark formulas, fuzzy typos, named CAPEX lookups, follow-ups, and prompt-injection refusal), and the production Vite build:

```powershell
cd frontend
npm run lint
npx vitest run
npm run build
```

---

## Security & Architecture Practices

- **Zero Client-Side Secret Keys:** Only `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` exist in `frontend/.env`. `GROQ_API_KEY` lives strictly in Supabase Edge Function secrets (`Deno.env.get`), and all `.env` / `.temp` files are ignored via `.gitignore`.
- **Single Formula Source of Truth:** Both the Cost Modelling UI sliders and the AI Assistant import the same pure functions in `frontend/src/utils/costCalculations.js`.
- **Documented Prototype Trade-Offs:** See [`docs/IMPROVEMENT_NOTES.md`](docs/IMPROVEMENT_NOTES.md) for known prototype items (such as moving fallback cost-model data strictly behind admin-only Postgres RLS and re-enabling strict `401/403` Edge Function auth before production launch).
