<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## PlanetPulse rules
- Workflow rules (who may edit, submit, approve, reopen; closed periods) are enforced in DB triggers `dp_guard` / `gl_guard`, not only in UI — why: RLS alone can't express status transitions.
- Roles live in `user_roles`, checked with `has_role`/`is_lead` (is_lead = ESG Head; only roles in use: esg_head, data_owner, checker); segment access via `is_assigned()`, mirrored client-side by `assignmentCovers()` in `src/lib/pp.ts` — keep both in sync.
- Bank-level KPIs are stored against entity `HO01`; a department assignment grants a segment's bank-level KPIs.
- Reports read approved data points only; Green loans feature is retired (E08/E09 inactive; `green_loans` deprecated); ref data loads active KPIs only.
- Demo accounts are created by the idempotent `bootstrapDemo` server fn (fixed fictitious list only); sign-up is disabled.
- Excel via SheetJS loaded dynamically in `src/lib/xlsx.ts` (browser only).
- All-data exports use shared expected-slot rows with every workflow status; prepare the Excel Blob before enabling the ESG Head download to preserve mobile click activation.
- Data overview uses expected KPI/entity slots and period-specific records; attribute bank-level slots to assigned owner departments, falling back to the segment owner, without duplicating Head Office values.
- Report downloads prepare a workbook before enabling the control, keyed by report, period and content; include report details and wait for carbon inputs so exports cannot reuse another selection or incomplete calculations.
