# TradeFlow v11.13.37 — Screenshot + Prop Firm Fix

## Scope
Only the Payouts Dashboard javascript/css, private payout screenshot Edge Function, and new additive Prop Firm registry SQL are changed. The recorded payout ledger and trading accounting are not modified.

## Deploy safely
1. Back up the Supabase database and Storage before changing anything. Test in staging first.
2. Apply **ONLY** `TRADEFLOW v11.13.37 — PROP FIRMS REGISTRY (ADDITIVE ONLY)` BEGIN/COMMIT section from `TradeFlow-v11.13.37-FULL-SQL-EDITABLE-PIN.sql` (or use the separate safe-deploy file). Do not execute the complete consolidated SQL against production.
3. **Verify prerequisite SQL from v11.13.34:** the `tradeflow_payout_screenshots` metadata table and private `tradeflow-payout-images` bucket must exist. If missing, inspect the earlier v11.13.34 additive SQL section and deploy it safely in staging first. Do not apply unrelated tables blindly.
4. In **Supabase → Edge Functions**, deploy/update the function named exactly `tradeflow-payout-images` using `supabase/functions/tradeflow-payout-images/index.ts`. Deploying GitHub frontend does not deploy Edge Functions.
5. Configure **Verify JWT = OFF only if** the deployed Edge Function validates a PIN session server-side with `tradeflow_session_valid`, as implemented. The service role secret must be held in server-side Supabase environment variables (`SUPABASE_SERVICE_ROLE_KEY` or `TRADEFLOW_SUPABASE_SECRET_KEY`); never place it in browser code. Leave `tradeflow-crt-images` and `tradeflow-reports` unchanged.
6. Deploy the complete GitHub ZIP to the existing app host. Unlock TradeFlow again so it has a fresh PIN-session token.
7. Check Payouts → Payout History: upload a PNG/JPEG/WebP under 8 MB, ensure the thumbnail appears immediately and after refresh, View/Zoom, Replace, then Remove screenshot (confirm payout record remains).
8. Verify firm normalization: existing `Funding pip` and `Funding Pip` appear together as FundingPips; add a new firm from Edit Payout Firm or Add Previous and confirm it persists after refresh.

## Diagnosis if upload still fails
- Error `Screenshot Edge Function missing (404)`: deploy exact function name.
- Error `Private Storage bucket ... missing`: check `storage.buckets` and v11.13.34 SQL.
- Error `Screenshot metadata unavailable`: check `public.tradeflow_payout_screenshots` and grants/Edge Function service key.
- `401` session error: refresh PIN-session; check Verify JWT and function logs.
- Network/CORS: inspect browser Developer Tools Network and Edge Function logs; check site and API URL.
- Storage errors now include server message. Do not share service-role keys or session tokens when reporting errors.

## Verification limitations
Source syntax and package integrity checks are performed at build. No access to your live Supabase, Edge Function logs, deployed browser, or database mutation test is available in this environment. Do not interpret a successful build as production verification.
