# Pereval sandbox dating app

Run a dating app in your browser with **one Pereval sandbox API key**. The app creates a fictional profile, loads the real sandbox feed, sends and receives likes and super likes, and opens a chat after a match. It uses Next.js, TypeScript, and the published [Pereval JavaScript SDK](https://github.com/pereval-dating/pereval-js).

Want to try a conversation without an account? Use the separate
[public playground](https://pereval.dating/en/docs/agent-kit/#mcp-playground).
Its temporary session token cannot sign this app in.

## 1. Get a sandbox key

1. [Add your platform](https://pereval.dating/en/cabinet/?section=platforms#new), confirm your email and verify ownership. A moderator reviews the service and your authority to manage it.
2. After approval, open [the dashboard](https://pereval.dating/en/cabinet/) and select **Start integration** if your sandbox is not open yet.
3. Issue a sandbox API key and save it when it appears. The dashboard shows the key once. The app checks `GET /v2/capabilities` and requires `mode: sandbox` and `protocol_version: 2.0.0` before it writes anything.

Use an ordinary sandbox key. The demo needs no second platform, webhook URL, spending credential, public server, or local database.

## 2. Install and start

You need Git and **Node.js 22 or later** with npm. Run these commands in a terminal.

```sh
git clone https://github.com/pereval-dating/pereval-examples.git
cd pereval-examples/dating-app
npm ci
```

Set `PEREVAL_API_KEY` in the server process environment, for example from a secret manager. To enter it privately in Bash, run these commands in the same terminal before starting Next.js.

```bash
set +x
read -rsp 'Sandbox key: ' PEREVAL_API_KEY
echo
export PEREVAL_API_KEY
```

Leave `PEREVAL_ORIGIN` unset to use `https://api.pereval.dating`. The key selects the sandbox on that API. Set `PEREVAL_ORIGIN` only if you have a separate HTTPS test deployment and a key issued there. To use one public test illustration instead of the two supplied portraits, set `PEREVAL_SANDBOX_PHOTO` to an HTTPS image URL. It must be readable by the API and your browser. Keep the key out of prompts, client code, logs and version control. Never prefix it with `NEXT_PUBLIC_`.

```sh
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and click **Create test profile**. Keep the terminal running while you try the app. If port 3000 is in use, run `npm run dev -- --port 3001` and open [http://127.0.0.1:3001](http://127.0.0.1:3001).

To try a local build, stop the development server. The build needs no key. Provide the key only to the server when it starts.

```sh
env -u PEREVAL_API_KEY npm run build
npm start
```

## 3. Try the full flow

| What to try | What you should see |
| --- | --- |
| Open **Likes** after creating the profile. | The sandbox sends an ordinary like and a super like with a message. Allow a few seconds for the list to refresh. |
| In **Feed → Filters**, choose **Nearby** and try Moscow, London, Cape Town, or Sydney. | The cards come from the selected area. Profiles with several images show a counter and next/previous controls. |
| Set an age range or filter by language or verified photos. Relationship goals are labels on cards. Apply the filters and reload. | The feed uses the selected filters and the browser restores them after a reload. **Worldwide** ignores the city and radius and includes eligible profiles from different countries. |
| Tap **Pass** or swipe left, then choose **Undo last swipe**. | The profile returns to the feed if it still matches your filters. Swipe right or tap **Like** to send a regular like. |
| Find **Johanna** near Berlin, tap **Like**, then undo it. | Johanna leaves the like pending so you can test withdrawing it at your own pace. Once a like becomes a match, it can no longer be withdrawn. |
| Send a **Super like** to **Amelia** near London and add a short note. | After the sandbox likes back, **Matches** shows the new chat with your note already in the conversation. |
| Return to **Likes** and click **Like back** on the incoming super like. Open the match, send a message, and wait. | The incoming note appears in the chat and the fictional profile sends an automatic reply. |
| Open **My profile**. | You can see the fictional profile and the images submitted with it. |

When finished, click **Remove test profile**. This sends a delete request to the sandbox and clears the local demo session. Closing the tab alone leaves the test profile in the sandbox.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| **Create test profile** reports a missing or rejected key. | Set `PEREVAL_API_KEY` in the server environment, check that the key belongs to the API configured by `PEREVAL_ORIGIN`, then restart Next.js. The server requires `mode: sandbox`. |
| **Likes** is empty or the feed is still loading. | Give the sandbox a few seconds to seed the incoming reactions and the app time to poll. If the feed is filtered, reset the filters or choose **Worldwide**. |
| Super like or undo reports that an entitlement is required. | Use an ordinary sandbox platform without a provisioned TEST commerce account. Once a TEST account is provisioned for a platform, its entitlement rules also apply to these reactions. |
| **Undo last swipe** is unavailable after a like. | Check **Matches**. Most sandbox profiles like back automatically. Try Johanna in Berlin to test a like that remains pending. |

## Adapt the code

| File | What it shows |
| --- | --- |
| [app/pereval.ts](app/pereval.ts) | Server-only SDK setup, capability check, fictional profile, and local session cookie. |
| [app/actions.ts](app/actions.ts) | Profile creation and removal, feed filters, likes and super likes, undo, matches, and message history. |
| [app/feed-filters.ts](app/feed-filters.ts) and [app/filter-panel.tsx](app/filter-panel.tsx) | Filter values, validation, and UI controls. |
| [app/dating-demo.tsx](app/dating-demo.tsx) and [app/profile-card.tsx](app/profile-card.tsx) | The browser flow, photo gallery, swipe handling, and polling for incoming activity. |

The browser talks to Next.js server actions. The SDK and API key stay on the server, and the app limits cards and conversations to Pereval’s built-in fictional profiles. The sample listens on loopback. Before using these patterns with real users, add your own authentication, store consent and member IDs in your database, and handle asynchronous events with a durable polling cursor or webhook inbox.

[API reference](https://pereval.dating/en/docs/reference/) · [Sandbox guide](https://pereval.dating/en/docs/quickstart/) · [Events and webhooks](https://pereval.dating/en/docs/webhooks/)

The app uses [Partner API 2.5.0](https://pereval.dating/openapi.yaml) and [JavaScript SDK 2.5.0](https://pereval.dating/en/docs/sdk/). It waits for the profile status to report `visible: true`. If moderation is still pending, reload the page to check again. After stopping the app, run `unset PEREVAL_API_KEY` in Bash.

Photos from the network feed, incoming likes and matches are loaded through the
demo’s server route as the signed-in sandbox profile. The route verifies the
viewer-bound reference, calls the authenticated photo endpoint and responds with
a private, non-cacheable image.
