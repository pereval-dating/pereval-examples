---
name: pereval-integration
description: Integrate, test, or update the Pereval dating-network Partner API in an existing dating app, website, or Telegram bot. Use for partner profile sync, consent, feeds, reactions, matches, messages, webhooks, polling, MCP setup, sandbox diagnostics, or checking for API changes.
license: MIT
---

# Integrate the Pereval Partner API

## Select the integration path

Inspect the project’s backend, member model, settings, and event handling. Preserve its local account and profile flows. Choose the [official SDK](https://pereval.dating/en/docs/sdk/) for the stack when it fits. Use the [OpenAPI contract](https://pereval.dating/openapi.yaml) for exact requests, response fields, and errors.

Read the guide for the scope of the task:

| Project | Start here |
| --- | --- |
| Swipe-based app | [Swipe app](https://pereval.dating/en/docs/guide-app/) |
| Search-based site | [Search site](https://pereval.dating/en/docs/guide-site/) |
| Telegram or another messaging bot | [Bot with polling](https://pereval.dating/en/docs/guide-bot/) |
| Existing integration or upgrade | [Changelog](https://pereval.dating/en/docs/changelog/) and the contract check below |

## Use MCP for a specific task

Use only the server and permissions required for the request. The bundled plugin connects to the two public read-only servers. A standalone skill needs [separate client configuration](https://github.com/pereval-dating/pereval-mcp).

- **Find documentation.** At `https://pereval.dating/mcp/docs`, call `search_docs` with a public question or code, e.g. `{"query":"action_unavailable","language":"en","limit":1}`. Use `en`, `ru`, `de` or `fr`. Omit keys, personal information and profile data. Cite the returned section URL. If `found` is false, refine the query or consult the reference.
- **Explore the flow.** At `https://api.pereval.dating/mcp/demo`, `dating_flow_demo` returns a fictional transcript. For an interactive exercise use the [playground](https://pereval.dating/en/docs/agent-kit/#mcp-playground) at `https://api.pereval.dating/mcp/playground` separately. Use preset phrases. Keep the token from `playground_start` out of chat and logs, passing it only in subsequent tool arguments. `playground_reset` rotates it without extending the ten-minute deadline. Use the latest token for `playground_close`. Neither exercise records integration progress.
- **Check access.** Only the partner server at `https://api.pereval.dating/mcp` needs a key. Use a separate MCP credential for each environment in the client’s secret store (`PEREVAL_MCP_KEY`). Never request a REST key or substitute one for a missing MCP credential. LIVE defaults to `capabilities` and `list_languages`, with at most seven tools including optional diagnostics, settings and aggregate analytics. Only TEST allows member reads and writes, events or commerce through MCP. Call `tools/list` there and check `capabilities` for the expected environment and protocol. A successful capabilities call can record the sandbox authentication step. The [full catalog](https://pereval.dating/en/docs/mcp/) combines environments and permissions. If a tool is missing, stop and explain the required access. Never switch keys or use REST to evade a restriction. Stop on HTTP errors, JSON-RPC errors or `isError: true`, including on HTTP 200.
- **Diagnose a connection.** With `read` and `diagnostics`, use [`get_diagnostics`](https://pereval.dating/en/docs/agent-kit/#mcp-diagnostics) with `{}`. Report the delivery method and recent errors. Avoid `list_events`, `get_feed`, `list_likes` and `get_incoming_like` as probes. These require both `read` and `write` and can affect delivery, activity or statistics.
- **Report readiness.** On a test connection with the same two permissions, call `get_readiness` in the user's language. Separate `checks` from `partner_checks`, quote outstanding `next_step` values and link to the relevant [checks](https://pereval.dating/en/docs/testing/#mcp-readiness). A past success can coexist with a delivery error. This report does not grant live access.
- **Test network behavior.** Only on the owner's explicit request, in confirmed sandbox mode with `read`, `write` and `delete`, call [`run_sandbox_checks`](https://pereval.dating/en/docs/testing/#sandbox-checks) once with `{"confirm":true}`. Check all nine statuses, `passed` and `rolled_back`. Report an unknown result if rollback cannot be confirmed. Never retry automatically. This uses a separate temporary pair. Validate the partner's code and event processing independently.
- **Review settings.** Even on test, [`get_settings` and `preview_settings`](https://pereval.dating/en/docs/agent-kit/#mcp-settings) require explicit `read` and `settings`. Show the owner the environment, section, `before`, `after`, `effects` and `requires`. A successful writer preview replaces the previous ID for that section, even during key rotation. Stop without a `preview_id`. Only after the owner approves this exact change and its consequences, use `apply_settings` with additional `write` and `settings_write` permissions. Use the same key, latest single-use ID within five minutes, `confirm: true` and only the required, approved flags (`confirm_close` or `confirm_photo_proof`). Check `applied` and `current`. On conflict or expiry, start again with a fresh preview and approval. On a lost response, read back before deciding what to do.
- **Explain live statistics.** Only for an authorized live request with explicit `read` and `analytics`, use [`get_audience_summary`](https://pereval.dating/en/docs/agent-kit/#mcp-analytics) with `{}`. Report the 30 UTC days including the partial current day. Preserve suppressed values as unknown. Do not infer human views from returned cards. Cite each recommendation's `basis` and seek separate approval for any action.

## Develop against the sandbox

1. Start with the [sandbox quickstart](https://pereval.dating/en/docs/quickstart/). Have the application use its own REST key in a separate process. The agent receives only a TEST MCP key. Keep keys out of prompts, logs, source control, and client-side code. Have the application verify `GET /v2/capabilities`. For this integration require `mode: sandbox` and `protocol_version: 2.0.0`. Stop before writing test data if the request fails, a field is missing, the mode is `live` or either value is unexpected.
   - Before test writes through MCP, check the same fields with `capabilities` on the partner server. Ignore the demo’s sample capabilities. Never give the agent a spending key. If an agent previously had REST access, advise the owner to rotate the REST key and retire the old one after cutover.
2. Use a stable local member ID. Sync after explicit consent, send changes to the same ID, and propagate withdrawal and deletion. Follow the [member and consent contract](https://pereval.dating/en/docs/members/) for required fields and consent evidence. For a new profile, send `birth_date` and an accessible HTTPS photo. Wait for the application to confirm `visible: true` over REST at `GET /v2/members/{local_id}/status` before discovery and `404 not_found` after removal. A successful upsert alone confirms receipt. An optional `cover_advice` is a private suggestion, independent of moderation.
3. Implement discovery and reactions in the app’s existing flow. Treat `intents` on a card as display labels. For goal filters use the REST attribute feed with supported search conditions. Check the card's `actions` before sending a reaction. If the API reports `action_unavailable`, refresh and let the user choose again. In swipe mode, record explicit skips as dislikes. In search mode, paginate with the returned cursor and only send a dislike for an explicit rejection. Preserve the network’s match rules and keep messages within the relevant match. See [feed and matches](https://pereval.dating/en/docs/feed-matches/) and [messages](https://pereval.dating/en/docs/messages/).
4. Use signed [webhooks or event polling](https://pereval.dating/en/docs/webhooks/). Verify webhook signatures against the original request bytes, deduplicate deliveries by event ID in durable storage, and acknowledge only after durable acceptance. Polling marks returned events as delivered. For polling, persist a cursor only after the covered events have been durably processed or queued. With a database inbox, commit the events and `next_after` in the same transaction. Replayed events must be safe.
5. Verify the requested path with synthetic data. For a full integration, exercise consent and profile sync, feed, like, match, messaging, and event delivery. Verify repeat delivery produces one effect. The [examples](https://github.com/pereval-dating/pereval-examples) include offline signature and replay checks and a two-platform example that needs two sandbox keys. With a single key use the [sandbox companion](https://pereval.dating/en/docs/testing/#sandbox-companion). State which steps ran, any failures, and which live checks still need partner credentials or setup.

## Check for updates

Track the [Partner API](https://pereval.dating/openapi.yaml) version (2.5.0) separately from the installed SDK release. REST examples use SDKs 2.5.0. The Python MCP report pins a dedicated-key revision separately. The network protocol (`2.0.0`), negotiated MCP version, public demo registry manifest and [skill version](version.json) have separate release cycles.

When this skill is activated for an existing integration or an update request, check the installed skill version and the API contract independently. The skill check works even when the project has no OpenAPI snapshot:

```sh
python3 /path/to/pereval-integration/scripts/check-contract.py --check-skill
```

Exit `0` means the installed skill is current or ahead of the published version, `1` means a newer version is available, and `2` means the check failed. Report the installed and published versions when they differ and link to the published changes. Keep working with the installed version unless the developer authorizes an update.

### Partner API

If a checked-in snapshot exists for the last tested contract, use the bundled [contract checker](scripts/check-contract.py), which takes a local path and retrieves the current public OpenAPI without credentials. Use Python 3.8 or later:

```sh
python3 /path/to/pereval-integration/scripts/check-contract.py path/to/pereval-openapi.yaml
```

Exit `0` means the contract matches, `1` means it changed, and `2` means it could not be checked. On a change, review the diff and the official changelog. Separate text-only changes from changed operations, schemas, or behavior. Compare the SDK version already installed with its upstream release notes and validate affected flows in the sandbox before proposing changes. Use live capabilities to verify optional features independently of the schema version.

If no tested snapshot exists, compare the integration’s current SDK and used endpoints with the current documentation, and report that no historical contract comparison is available. If retaining a baseline fits the project, use `--record` with a separate candidate path, test against that exact snapshot, then move the tested file into the baseline path. Keep the prior baseline if the integration is still being verified. A failed download is an unknown result. The commands perform read-only checks by default and can also run independently on a schedule in CI.
