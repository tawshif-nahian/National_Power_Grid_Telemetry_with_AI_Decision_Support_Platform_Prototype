# Improvement Notes (Missing Data Fields & Future Database Additions)

When building the 4-card fleet summary on the Home page (`useFleetSummary.js`) and the Dashboard views without inventing numbers, we noted which telemetry metrics exist in the database today and which real-world transmission/inventory numbers are not yet stored in `backend/database/schema_and_seed.sql`:

1. **Transmission Line Circuit Length (Circuit-km / ckm) & Transformer MVA Capacity:**
   - **What we have today:** Substation bus voltage (`substation_kv` / `voltage_kv`: `400 kV` at Payra, `230 kV` at Titas, `132 kV` at Sirajganj) and synchronous grid frequency (`frequency_hz`).
   - **What is missing for later:** Transmission line length (`line_length_ckm`), line loading percentage, and inter-regional tie-line flow (MW/MVAR).
2. **Live Simulator Telemetry Before First Pulse:**
   - When the database has no rows in `telemetry_payra`, `telemetry_titas`, or `telemetry_sirajganj` yet, live generation on the Home page displays `"—"` until the Python simulator (`backend/simulator/generator.py`) sends its first 5-second reading.
3. **Dynamic Fuel Inventory Updates:**
   - **What we have today:** Static seeded rows in `public.fuel_inventory` (Payra coal stock in `MT` and days of burn; Titas natural gas pressure in `PSI` and daily supply in `MMSCFD`).
   - **What is missing for later:** Having `generator.py` gradually decrement `current_stock` or fluctuate `gas_pressure_psi` in `fuel_inventory` in real time.
4. **Source Workbook Data Issue — October 2026 (`Oct'26`) Coal Fuel Consumption (`Actual_Cost_bangladesh-_china_1320MW_coal_pp.xls`):**
   - **What is in the official Excel sheet:** In `Oct'26`, net generation is `720,060,000 kWh` (`74.73%` Plant Factor), which is comparable to other months (`619M–849M kWh`), but the recorded coal consumption is `39,670.82 MT`—roughly **10× lower** than the other 11 months (`375,670.82–487,670.82 MT`, likely a missing leading digit such as `399,670.82 MT` in the original spreadsheet).
   - **Impact & How the Assistant Handles It:** Because of that low fuel tonnage, `Oct'26` shows a total fuel cost of `418,385,126.01 Tk` (`0.581042 Tk/kWh`) and an artificially low Cost of Generation (COG) of `3.696346 Tk/kWh`. Per project rules, we preserved the exact source spreadsheet number without altering it, and `payraQueryEngine.js` automatically appends `"Data note: this value looks unusually low compared with other months"` whenever a monthly metric is less than a quarter of the median of the other months.
5. **Lifecycle What-If Working Capital Note (`bangladesh-_china_1320MW_coal_pp.xls`):**
   - In the official Levelized Tariff workbook, Working Capital (`14,359,183,142.32 Tk`, cell `B16`) is stored as a static number rather than a formula linked to coal price. Therefore, when coal price rises 10% (`131.5 -> 144.65 USD/MT`), both the Excel sheet and our app (`usePayraCostModel.js` / `payraQueryEngine.js`) increase fuel cost by `+0.542763 Tk/kWh` (`5.427630 -> 5.970393 Tk/kWh`) and levelized tariff from `8.429462` to `8.972225 Tk/kWh` while keeping working capital interest constant at `0.116875 Tk/kWh`.
6. **Bundled Cost Model Data Files vs. Admin-Only Supabase RLS:**
   - Currently, the fallback cost model data files (`frontend/src/data/payraCostModelData.js` and `frontend/src/data/payraLifecycleAndCapexData.js`) are bundled into the frontend website code, so although `ChatbotWidget.jsx` blocks visitors from asking cost model questions in the UI, the raw numbers in the JavaScript bundle are still downloadable by a determined visitor inspecting browser network files.
   - **Proper future fix:** Move the cost model data exclusively into the Supabase tables (`cost_model_assumptions`, `cost_model_monthly_2026`, `cost_model_yearly_tariff`, `cost_model_capex_breakdown`) with strict `public.is_admin()` Row-Level Security (`SELECT` restricted to admins only) and remove the static fallback numbers from the client bundle.

