# Pereval integration examples

Run the same exchange in four languages using the published [Pereval SDKs](https://github.com/pereval-dating). Start with the offline webhook example. It needs no account or public HTTP endpoint.

| Directory | Install in that directory | Offline webhook | Two-platform sandbox |
| --- | --- | --- | --- |
| [Node.js 20+](node/) | `npm ci` | `node webhook.mjs` | `node sandbox.mjs` |
| [Python 3.10+](python/) | `python -m pip install -r requirements.txt` in a virtual environment | `python webhook.py` | `python sandbox.py` |
| [PHP 7.4+ with cURL](php/) | `composer install` | `php webhook.php` | `php sandbox.php` |
| [Go 1.23+](go/) | `go mod download` | `go run ./webhook` | `go run .` |

## Browse and match in a web app

The [Next.js and TypeScript app](dating-app/README.md) runs locally and uses one ordinary Pereval sandbox key. Create a fictional profile, filter nearby and worldwide cards, browse photo galleries, send and receive likes and super likes, undo swipes, and chat after a match. Follow the [setup guide](dating-app/README.md#1-get-a-sandbox-key) to get a key and run the complete flow.

## Integrate with a coding agent

Copy [the entire `pereval-integration` skill folder](skills/pereval-integration/) into your project’s `.agents/skills/` for Codex or Cursor, or `.claude/skills/` for Claude Code. Open a new agent session and ask it to integrate Pereval in the sandbox. The skill checks for a newer published copy and can compare the public OpenAPI with the contract you last tested. See the [AI Agent Integration Kit](https://pereval.dating/en/docs/agent-kit/) for the demo and task template.

## Install the Pereval Integration plugin

The plugin includes the same `pereval-integration` skill in `skills/` and the keyless public MCP demo. Ask your agent to run `dating_flow_demo` for a read-only walkthrough with fictional data. To integrate an actual project, use your own sandbox key in server-side configuration.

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

The examples sign a synthetic `match.created` event, verify the original bytes and store one event for two deliveries. Expect a count of **1**. In a real endpoint, read the signature from `X-Network-Signature`, keep the webhook secret on the server and replace the in-memory map with a durable inbox keyed by event ID. Return success only after committing the event.

## Match across two platforms

With one key, start with the [single-platform sandbox guide](https://pereval.dating/en/docs/quickstart/). For this exercise you need **two different sandbox platforms**. Supply their keys as `PARTNER_A` and `PARTNER_B` through your local environment. Keep them out of source control. Leave `PEREVAL_ORIGIN` unset to use the official API.

1. Both clients read capabilities and stop before writes unless both keys report `sandbox`.
2. A registers Alice and B registers Bob with fresh local IDs. Names, photos and consent records are fixtures only. Obtain real consent before syncing real profiles.
3. A looks for Bob on the first feed page and likes only his network ID. B likes Alice back. The second like returns a match ID.
4. Bob sends **Hello!**. Alice reads it through her own platform. The programs attempt to remove both test profiles on exit.

Use dedicated test platforms. If the two profiles cannot see each other on the first page, check partner visibility and feed filters. The demo never substitutes another member. A forced process exit or a failed API call can leave test data behind.

[API reference](https://pereval.dating/en/docs/reference/) · [Webhooks and polling](https://pereval.dating/en/docs/webhooks/) · [MIT](LICENSE)

When changing the published skill, update its `version.json` with the next stable version and describe user-facing changes in the pull request. The checker reads the manifest from `main`.

Build the ChatGPT and Codex submission ZIP with `python3 tools/package-plugin.py /path/to/pereval-integration.zip`. The archive contains only the portable manifest, MCP endpoint, logo, license and skill.

The examples target [Partner API 1.3.0](https://pereval.dating/openapi.yaml).
