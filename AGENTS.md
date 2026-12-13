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

- Brand colors live as tokens in src/styles.css (primary = green accent, review/review-soft = amber "needs review"); components never hard-code colors. Why: one place to change the palette.
- Supabase browser client lives in src/lib/supabase.ts; signed-in pages sit under src/routes/_authenticated/ (ssr:false gate). Why: session is in localStorage.
- Student/freelancer accounts are created with account_type 'personal' (set_plan expects 'personal'/'business'). Why: matches DB functions.
- Records export rules (who can export, which rows count) live in src/lib/records.ts with tests in src/test/records.test.ts; SheetJS (xlsx) is dynamic-imported in the click handler. Why: keeps the rules testable and the library out of the first load.
