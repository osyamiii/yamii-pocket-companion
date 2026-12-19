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

## Project rules

- **Origin.** This app is a port of a local Flask tool (YAMII V4). Behaviour rules for links (parsing, status classification, Discord checks) live in `src/lib/referral.ts` and are covered by `src/test/referral.test.ts`. Why: one tested place for the rules the owner cares about.
- **Data access.** All reads and writes go through authenticated server functions in `src/lib/yamii.functions.ts`; the browser never queries tables directly. Why: one audited path, and link checks need server-side fetches.
- **Per-account data.** Every table row carries `user_id` and is limited to its owner by row-level rules. Why: the original was single-user and had no access control.
- **Discord webhook.** Stored in the server-only `discord_webhooks` table and read only in `src/lib/yamii.server.ts`; never return it to the browser. Why: it is a secret.
- **Link checks.** The fetched address is always rebuilt from the stored code (`referralUrl`), never taken from the `url` column. Why: prevents the server from fetching arbitrary addresses.
- **Batch checks.** The browser drives batches one link at a time with a pause; no long-running server request. Why: server requests must stay short.
- **Styling.** Component classes ported from the original stylesheet live in `src/styles.css` under `@layer components` and use the tokens in `:root`; no rounded corners. Why: keeps the original Swiss Brutalist design in one place.
- **Sections.** Authenticated tools share one mounted console at `/overview`; internal anchors preserve the active terminal. Legacy section URLs redirect to console anchors; filters and sort live in the console URL. Why: moving between tools must not interrupt a run.
