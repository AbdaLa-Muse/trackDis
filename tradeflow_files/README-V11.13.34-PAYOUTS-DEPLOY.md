# TradeFlow v11.13.34 — Payouts Dashboard deployment

## Important

The new Payouts dashboard is a reporting feature. Existing `tradeflow_master_payouts` is the authoritative ledger for **Recorded** payouts. The separate `tradeflow_previous_payouts` table holds **Previous** payouts only. Do not enter an existing payout again. The historic Previous records do not modify account balances, growth cycles or trading scores.

## Safe installation on an existing v11.13.33 database

1. Back up the complete Supabase database and all storage buckets. Preserve the GitHub deployment ZIP and config.
2. Test on a staging clone with the same existing schema and PIN-session setup.
3. From the supplied consolidated `TradeFlow-v11.13.34-FULL-SQL-EDITABLE-PIN.sql`, apply **ONLY** the final section labelled `TRADEFLOW v11.13.34 — PAYOUTS DASHBOARD (ADDITIVE ONLY)`, from `BEGIN;` through its matching `COMMIT;`. **Never rerun the full consolidated SQL against a live production database.**
4. Verify the new tables `tradeflow_previous_payouts`, `tradeflow_payout_firm_assignments`, `tradeflow_payout_screenshots` and private storage bucket `tradeflow-payout-images` exist. Confirm private buckets cannot be listed by unauthenticated clients.
5. Deploy the new Edge Function from `tradeflow_files/supabase/functions/tradeflow-payout-images/index.ts` (function name **`tradeflow-payout-images`**). Its config uses `verify_jwt = false`, as the endpoint authenticates each request with the existing TradeFlow PIN-session via `tradeflow_session_valid` and requires a server-side service role key. Confirm environment variables `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are correctly configured at the Edge Function (or the existing compatible secret). **Never put the service role key in frontend config.**
6. Deploy the entire GitHub-ready ZIP with existing `config.js` deployment values intact. Test the new sidebar and mobile nav entry.
7. In staging: verify existing Recorded payouts load automatically; assign prop firm metadata using the `Firm` button where unknown; test Previous create/edit/delete, duplicate warning, 5/3/2 responsive gallery, screenshot upload/view/zoom/replace/remove, goal rollover at $5,000 and $10,000, and screenshots remain private.
8. Confirm `Weekly Reports` still uploads/zooms images but no longer shows its `Weekly Payouts` panel. Confirm Record Payout still works and original account balance/cycle/risk rules are intact.
9. Deploy to production **only after** staging and backup checks succeed.

## Deliberate scope limitations

- `Total Accounts` counts distinct recorded account IDs plus distinctly identified historical account labels per firm. When historical account identity is missing, the dashboard displays a qualified `+` count and explanatory note; it does not substitute firm count.
- A Recorded payout's prop firm is **not guessed** from its account name. Assign the firm in the Payout History gallery if it shows `Unassigned Prop Firm`.
- History screenshots are optional, stored privately and represented in a separate metadata table. Remove image only never deletes the financial payout record. Deleting a Previous payout with a screenshot is blocked until the image is removed.
- This update provides no production/browser integration guarantee until deployed and tested against a real staging Supabase project.
