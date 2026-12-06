---
name: pereval-integration
description: Integrate, test, or update the Pereval dating-network Partner API in an existing dating app, website, or Telegram bot. Use for partner profile sync, consent, feeds, reactions, matches, messages, webhooks, polling, or checking for API changes.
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

## Develop against the sandbox

1. Start with the [sandbox quickstart](https://pereval.dating/en/docs/quickstart/). Obtain the partner’s test key through their existing local secret configuration or tell them where to configure it. Keep keys out of prompts, logs, source control, and client-side code. Call `/v1/capabilities` with the test key and require `mode: sandbox` before test writes. The public [MCP demo](https://pereval.dating/en/docs/agent-kit/) is a synthetic replay and takes no key. The sandbox API works over REST without an MCP client.
2. Use a stable local member ID. Sync after explicit consent, send changes to the same ID, and propagate withdrawal and deletion. Follow the [member and consent contract](https://pereval.dating/en/docs/members/) for required fields and consent evidence.
3. Implement discovery and reactions in the app’s existing flow. In swipe mode, record explicit skips as dislikes. In search mode, paginate with the returned cursor and only send a dislike for an explicit rejection. Preserve the network’s match rules and keep messages within the relevant match. See [feed and matches](https://pereval.dating/en/docs/feed-matches/) and [messages](https://pereval.dating/en/docs/messages/).
4. Use signed [webhooks or event polling](https://pereval.dating/en/docs/webhooks/). Verify webhook signatures against the original request bytes, deduplicate deliveries by event ID in durable storage, and acknowledge only after durable acceptance. For polling, persist a cursor only after the covered events have been durably processed or queued. With a database inbox, commit the events and `next_after` in the same transaction. Replayed events must be safe.
5. Verify the requested path with synthetic data. For a full integration, exercise consent and profile sync, feed, like, match, messaging, and event delivery. Verify repeat delivery produces one effect. The [examples](https://github.com/pereval-dating/pereval-examples) include offline signature and replay checks and a two-platform example that needs two sandbox keys. With a single key use the [sandbox companion](https://pereval.dating/en/docs/testing/#sandbox). State which steps ran, any failures, and which live checks still need partner credentials or setup.

## Check for updates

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
