# TradeFlow v11.13.36 — Actual Payout Received & Fee Reporting

## Scope
Only `tradeflow_files/payout-dashboard.js` and `tradeflow_files/payout-dashboard.css` change; v11.13.35 full original application is retained. The original `tradeflow_master_payouts` ledger and `Record Payout` flow remain untouched.

- Each payout now has `Edit Payout` to set **Amount Received**.
- **Original Payout** is read-only. The fee amount and rate are derived and displayed subtly.
- Total Payouts Received, Payout Goals, latest payout, and Prop Firm totals use saved confirmed net receipts; unsaved amounts remain pending.
- Payout Count still counts all original records.
- No trading balance, Growth Cycle, risk, or historical records are modified.

## Database — Deploy minimal SQL only
1. Back up the production database and verify restore capability.
2. Apply and test on staging FIRST.
3. From the separately provided `TradeFlow-v11.13.36-FULL-SQL-EDITABLE-PIN.sql`, locate:
   `TRADEFLOW v11.13.36 — ACTUAL RECEIVED PAYOUT (ADDITIVE ONLY)`.
4. Execute **only** that `BEGIN;` … `COMMIT;` segment on staging, then on production after validation. **DO NOT run the whole consolidated FULL SQL.**
5. The addition creates private `tradeflow_payout_receipts` and PIN-session-validated RPCs `tradeflow_list_payout_receipts` / `tradeflow_set_payout_receipt`. It does not alter any legacy tables.
6. Deploy the supplied complete GitHub ZIP. Existing Supabase configuration and screenshot Edge Function must remain operational.

## Verification
Test one previously recorded payout ($1,558) by saving actual $1,500 and checking $58.00 / 3.72%. Confirm totals use $1,500, saved values survive reload, and the original payout and account balance remain unchanged. Test a pending payout, historical payout, zero fee, invalid amount, and screenshot gallery. Check that SQL deployment has completed before testing, or actual receipts will show unavailable.

## Security
RPCs require a valid TradeFlow PIN-session token. The table has RLS and no direct anon/authenticated table rights. This follows existing TradeFlow single-PIN session architecture; it does not introduce per-user multi-tenancy.

## Limitations
No live Supabase, staging PostgreSQL, or real-browser integration tests were performed in the artifact-building environment. A source-level syntax check alone does not establish production readiness.
