# TradeFlow v11.13.35 — Accounts Overview, Manual Payout Goal, Sidebar Position

## Scope / exact change log
- `index.html`: added one five-metric summary grid above pre-existing account cards; added scoped CSS and moved Payouts immediately below Accounts in the sidebar.
- `tradeflow_files/app.js`: calculates and renders the five summary values from existing account records, using original account_size and the actual account stage. Existing individual account cards and their calculations remain unchanged.
- `tradeflow_files/payout-dashboard.js`: replaces auto-incrementing $5,000 milestone goal with server-backed Edit Goal / Save / Cancel, real-time progress from existing payout sums, achieved state and error handling; clears sensitive state when locked.
- `tradeflow_files/payout-dashboard.css`: scoped manual goal edit-form styling.
- `TradeFlow-v11.13.35-FULL-SQL-EDITABLE-PIN.sql` is delivered alongside this ZIP. Original v11.13.34 SQL is preserved verbatim as its prefix; v11.13.35 appends a single additive goal table and two PIN-session-validated RPCs.

## Safest deployment sequence
1. Back up your existing Supabase database and working repository; verify v11.13.34 is the version deployed.
2. Review the new `TRADEFLOW v11.13.35 — MANUAL PAYOUT GOAL (ADDITIVE ONLY)` section at the end of the consolidated FULL SQL. On an existing v11.13.34 database, apply **only that new BEGIN...COMMIT block**, on staging first. Do not rerun the FULL SQL in production.
3. Deploy the updated full application ZIP (same hosting/repository workflow as before).
4. Unlock TradeFlow, view Accounts, verify original cards are unchanged and the five summary metrics agree with Accounts data.
5. Visit Payouts directly below Accounts, click Edit Goal, save a new target, reload, and confirm it persists. Test completion with a goal below/equal to actual payout total.
6. Check Accounts account creation, deletion, stage changes, PIN login/logout, payout history and screenshot gallery in staging before deploying production.

## Security / state
- Existing PIN-session token is required for both new SQL functions; source storage table has no browser direct access.
- Singleton custom goal is per existing PIN-secured TradeFlow workspace (not separately per individual identity). The existing app has a shared PIN session; the new table follows the established workspace model.
- Historical payout records, Master ledger, balance calculations and Growth Cycles are unchanged.
- If SQL is not yet applied or an RPC fails, the UI shows a load error and disables editing rather than falsely claiming a save.

## Validation coverage
- `node --check` on both changed JavaScript files: passed locally.
- Automated source inspections: five summary labels, sidebar ordering, no auto milestone formula and persisted get/set RPC calls: passed locally.
- ZIP integrity check and full SQL source-prefix comparison: passed locally.
- Real browser UI, PostgreSQL staging execution, live PIN-session RPC, Supabase persistence, and production regression testing: **not performed** in this environment.
