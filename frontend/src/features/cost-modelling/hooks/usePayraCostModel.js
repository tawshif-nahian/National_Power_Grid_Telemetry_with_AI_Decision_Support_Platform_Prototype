/**
 * What it does: Manages state, live "What-If" tariff recalculations, and database saving for the Payra 1320 MW Cost Modelling module.
 * Who uses it: Imported by `frontend/src/pages/CostModellingPage.jsx`.
 * What it talks to: Calls `fetchPayraCostModel` and `savePayraAssumptions` in `services/costModellingService.js` and `computePayraLifecycleMetrics` in `utils/costCalculations.js`.
 */

import { useState, useEffect, useMemo } from "react";
import {
  fetchPayraCostModel,
  savePayraAssumptions,
} from "../../../services/costModellingService";
import {
  FALLBACK_PAYRA_ASSUMPTIONS,
  FALLBACK_PAYRA_MONTHLY_2026,
} from "../../../data/payraCostModelData";
import {
  FALLBACK_PAYRA_YEARLY_TARIFF,
  FALLBACK_PAYRA_CAPEX_BREAKDOWN,
} from "../../../data/payraLifecycleAndCapexData";
import { computePayraLifecycleMetrics } from "../../../utils/costCalculations";

export function usePayraCostModel() {
  const [assumptions, setAssumptions] = useState(FALLBACK_PAYRA_ASSUMPTIONS);
  const [monthly2026, setMonthly2026] = useState(FALLBACK_PAYRA_MONTHLY_2026);
  const [yearlyTariff, setYearlyTariff] = useState(FALLBACK_PAYRA_YEARLY_TARIFF);
  const [capexBreakdown, setCapexBreakdown] = useState(
    FALLBACK_PAYRA_CAPEX_BREAKDOWN
  );
  const [isFromDb, setIsFromDb] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  useEffect(() => {
    let isMounted = true;
    fetchPayraCostModel().then((res) => {
      if (!isMounted) return;
      setAssumptions(res.assumptions);
      setMonthly2026(res.monthly2026);
      setYearlyTariff(res.yearlyTariff);
      setCapexBreakdown(res.capexBreakdown);
      setIsFromDb(res.isFromDb);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const computedMetrics = useMemo(
    () => computePayraLifecycleMetrics(assumptions, yearlyTariff),
    [assumptions, yearlyTariff]
  );

  const updateAssumptionField = (field, value) => {
    setAssumptions((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const resetToSpreadsheetBaseline = () => {
    setAssumptions(FALLBACK_PAYRA_ASSUMPTIONS);
    setSaveMessage("Reset to official BCPCL spreadsheet baseline.");
    setTimeout(() => setSaveMessage(""), 3500);
  };

  const handleSaveAssumptions = async () => {
    setSaving(true);
    setSaveMessage("");
    try {
      const { error } = await savePayraAssumptions(assumptions);
      if (error) {
        setSaveMessage(
          "Updated in session (run 04_cost_modelling_tables.sql in Supabase to persist)."
        );
      } else {
        setIsFromDb(true);
        setSaveMessage("Saved Payra assumptions to Supabase PostgreSQL.");
      }
    } finally {
      setSaving(false);
      setTimeout(() => setSaveMessage(""), 4500);
    }
  };

  return {
    assumptions,
    monthly2026,
    rawYearlyTariff: yearlyTariff,
    yearlyTariff: computedMetrics.dynamicYearlySchedule,
    capexBreakdown,
    computedMetrics,
    isFromDb,
    saving,
    saveMessage,
    updateAssumptionField,
    resetToSpreadsheetBaseline,
    handleSaveAssumptions,
  };
}
