# Pereval integration examples

Run the same exchange in four languages using the published [Pereval SDKs](https://github.com/pereval-dating). Start with the offline webhook example. It needs no account or public HTTP endpoint.

| Directory | Install in that directory | Offline webhook | Two-platform sandbox |
| --- | --- | --- | --- |
| [Node.js 20+](node/) | `npm ci` | `node webhook.mjs` | `node sandbox.mjs` |
| [Python 3.10+](python/) | `python -m pip install -r requirements.txt` in a virtual environment | `python webhook.py` | `python sandbox.py` |
| [PHP 7.4+ with cURL](php/) | `composer install` | `php webhook.php` | `php sandbox.php` |
| [Go 1.23+](go/) | `go mod download` | `go run ./webhook` | `go run .` |

## Explore MCP

| Goal | Start here | Access |
| --- | --- | --- |
| Replay a match or look up an API error | [Public demo and documentation search](https://github.com/pereval-dating/pereval-mcp) | No key |
| Try a conversation with a fictional match | [Interactive playground](https://pereval.dating/en/docs/agent-kit/#mcp-playground) | No key, separate temporary session |
| Check delivery and readiness | [Python SDK example](python/mcp_report.py) below | One TEST MCP key with `read` and `diagnostics` |
| Run nine isolated network scenarios | [Scenario script and instructions](https://pereval.dating/en/docs/agent-kit/#mcp-scenarios) | One TEST MCP key with `read`, `write` and `delete`, explicit approval |
| Review platform settings or read live audience metrics | [Permissions and approval](skills/pereval-integration/SKILL.md#use-mcp-for-a-specific-task) | Separately granted tools on the partner server |

### Check a test connection with Python

This example requires a server that accepts dedicated MCP credentials.
In [python/](python/) use a separate virtual environment and run
`python -m pip install -r requirements-mcp.txt` to install the pinned SDK revision.
Issue a TEST MCP key in the dashboard. Set only `PEREVAL_MCP_KEY` in the
process environment from a secret manager. Run `python mcp_report.py` to see the
delivery method, recent delivery error count, network checks and partner checks.
This uses the official API. It never polls for events or changes platform settings.
A successful `capabilities` call can record the first sandbox step. If a tool is
missing, check the permissions on the test connection. An empty error list alone
cannot show that your app processed the events.

For a dedicated test connection with polling, see the
[profile-to-message walkthrough](https://pereval.dating/en/docs/agent-kit/#mcp-sandbox).
Use a separate test queue with no other readers. The application verifies publication
and removal with its REST key in a separate process. Keep that key out of the agent.
LIVE MCP permits only platform tools, with `capabilities` and `list_languages` by
default. Member operations, event delivery and commerce use REST in LIVE.

## Browse and match in a web app

The [Next.js and TypeScript app](dating-app/README.md) runs locally and uses one ordinary Pereval sandbox key. Create a fictional profile, filter nearby and worldwide cards, browse photo galleries, send and receive likes and super likes, undo swipes, and chat after a match. Follow the [setup guide](dating-app/README.md#1-get-a-sandbox-key) to get a key and run the complete flow.

## Integrate with a coding agent

Copy [the entire `pereval-integration` skill folder](skills/pereval-integration/) into your project’s `.agents/skills/` for Codex or Cursor, or `.claude/skills/` for Claude Code. Open a new agent session and ask it to integrate Pereval in the sandbox. The skill checks for a newer published copy and can compare the public OpenAPI with the contract you last tested. See the [AI Agent Integration Kit](https://pereval.dating/en/docs/agent-kit/) for the demo and task template.

## Install the Pereval Integration plugin

The plugin includes the same skill and two keyless, read-only MCP servers. Ask the agent
to run `dating_flow_demo` for a fictional walkthrough or use `search_docs` to find
`action_unavailable` and link to the answer. Keep personal data and keys out of
searches. The playground and partner server require separate setup.

The documentation server receives your search query and language. See the
[Privacy Policy](https://pereval.dating/en/privacy/) before sending a question.

For Claude Code, add the repository as a marketplace and install the plugin:

```text
/plugin marketplace add pereval-dating/pereval-examples
/plugin install pereval-integration@pereval
```

To install just the skill in a coding agent, run:

```sh
npx skills add pereval-dating/pereval-examples --skill pereval-integration
```

## Receive the same event twice

Run the webhook command from its language directory. All four examples read the same [fictional match](fixtures/match-created.json). They sign the event, verify the original bytes and store one event for two deliveries. Expect a count of **1**. In a real endpoint, read the signature from `X-Network-Signature`, keep the webhook secret on the server and replace the in-memory map with a durable inbox keyed by event ID. Return success only after committing the event.

## Match across two platforms

With one key, start with the [single-platform sandbox guide](https://pereval.dating/en/docs/quickstart/). For this exercise you need **two different sandbox platforms**. Supply their keys as `PARTNER_A` and `PARTNER_B` through your local environment. Keep them out of source control. Leave `PEREVAL_ORIGIN` unset to use the official API.

1. Both clients read `GET /v2/capabilities` and stop before writes unless both keys report `mode: sandbox` and `protocol_version: 2.0.0`.
2. A registers Alice and B registers Bob with fresh local IDs. Both wait for `visible: true` from `GET /v2/members/{local_id}/status`. Names, the sandbox illustration and consent records are fixtures only. Obtain real consent before syncing real profiles.
3. A looks for Bob on the first feed page and likes only his network ID. B likes Alice back. The second like returns a match ID.
4. Bob sends **Hello!**. Alice reads it through her own platform. The programs attempt to remove both test profiles on exit.

Use dedicated test platforms that can exchange profiles with each other. When testing your own HTTPS deployment, set `PEREVAL_ORIGIN` to its API origin and optionally `PEREVAL_SANDBOX_PHOTO` to an HTTPS illustration reachable by that server. If the two profiles cannot see each other on the first page, check partner visibility and feed filters. The demo never substitutes another member. A forced process exit or a failed API call can leave test data behind.

[API reference](https://pereval.dating/en/docs/reference/) · [Webhooks and polling](https://pereval.dating/en/docs/webhooks/) · [MIT](LICENSE)

When changing the published skill, update its `version.json` with the next stable version and describe user-facing changes in the pull request. The checker reads the manifest from `main`.

Build the ChatGPT and Codex submission ZIP with `python3 tools/package-plugin.py /path/to/pereval-integration.zip`. The archive contains only the portable manifest, MCP endpoints, logo, license and skill.

## Versions

| Component | Version used here |
| --- | --- |
| [Partner API](https://pereval.dating/openapi.yaml) | 2.5.0, REST paths under `/v2` |
| [Go, JavaScript/TypeScript, PHP and Python SDKs](https://pereval.dating/en/docs/sdk/) | 2.5.0 |
| Network protocol | `2.0.0` in `GET /v2/capabilities` |
| MCP protocol | Negotiated independently, including `2026-07-28`. The [HTTP examples](https://pereval.dating/en/docs/agent-kit/#mcp-requests) use `2025-11-25`. |
| [Public demo manifest](https://github.com/pereval-dating/pereval-mcp/blob/main/server.json) | 1.0.1 |
| [Integration skill](skills/pereval-integration/version.json) | 1.0.1 |

SDK 2.5.0 covers 92 of 93 HTTP operations. For the interactive playground,
use a separate MCP client or the [public Python walkthrough](https://pereval.dating/examples/mcp-playground.py).

Both Node projects pin the [JavaScript SDK archive](https://pereval.dating/sdk/pereval-dating-2.5.0.tgz)
in their npm lockfiles. Use `npm ci` in each directory. The package name alone may resolve to an older release.
