# TradeFlow v11.13.38 — Confirmed Received Totals + Legacy Previous Payouts

## Scope
Only `tradeflow_files/payout-dashboard.js` was modified from v11.13.37.

- All monetary payout totals, goals and firm subtotals use confirmed `amount_received` from `tradeflow_payout_receipts`, never gross or a second subtraction of fees.
- New **Add Previous** asks for Gross Payout and Amount Received; after saving the existing historical payout it securely calls `tradeflow_set_payout_receipt` for the same payout ID. If saving the receipt fails, the payout is preserved, an error tells the user to confirm it, and the user must not create the payout again.
- Existing Previous payout records without confirmed receipt are preserved and now show **Confirm Amount Received**. The stored amount is suggested, but nothing is counted until the user explicitly saves the actual amount.
- Combined payouts are deduplicated by `(source, payout_id)` before counting.
- Recorded Master payouts, account balances, risk, cycles, existing screenshot storage, firm registry and all other features remain unchanged.

## Database / FULL SQL
The consolidated FULL SQL is the v11.13.37 baseline **unchanged**. The required `tradeflow_payout_receipts` table and secure list/set RPC functions already exist in v11.13.36 and are included in the consolidated file. There is **no new SQL** for v11.13.38. Do **not** re-run the FULL SQL against a production database to deploy this frontend-only fix.

## Deployment
1. Back up your current app and database.
2. Check that the v11.13.36 receipt schema/RPCs are already deployed (they must be for existing Edit Payout to work).
3. Publish the v11.13.38 ZIP contents to your existing GitHub Pages/site as usual.
4. Refresh your browser, unlock TradeFlow, open **Payouts**.
5. On historical Previous payouts marked Pending, click **Confirm Amount Received**, verify the actual net amount, then save. No re-entry of payout or screenshots is necessary.
6. Test a new Add Previous payout with gross and actual received amount, plus net-only dashboard total and goal. Do not duplicate a real payout for testing in production.

## Validation
Local Node.js JS syntax and headless source-level aggregation tests passed. Tests cover unique records, pending legacy payouts, confirmed net sums, goals, firm totals and fee subtraction. Actual Supabase RPC integration and browser/mobile use were **not** tested in this environment.
