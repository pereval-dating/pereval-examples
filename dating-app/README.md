# Pereval sandbox dating app

A small Next.js and TypeScript app that uses one Pereval sandbox key. In the browser, create a fictional profile, browse nearby and worldwide cards, check incoming likes, and open a match to chat. The sandbox profile likes back and replies through Pereval’s API.

## Run locally

Use Node.js 22 or later. [Get a sandbox key](https://pereval.dating/en/docs/quickstart/) and run these commands from this directory:

```sh
npm ci
cp .env.example .env.local
# Set PEREVAL_API_KEY in .env.local
npm run dev
```

Open [localhost:3000](http://127.0.0.1:3000). Create the Alex Demo profile and follow the tabs:

1. **Feed** combines nearby and worldwide sandbox cards. Swipe left or right, or use **Skip** and **Like**.
2. **Likes** shows incoming likes from the API. Use **Like back** to match. The sandbox may take a few seconds to send a like.
3. **Matches** lists mutual likes. Open a chat, send a message and wait for the reply.
4. **My profile** shows the two fictional portraits sent with your test profile. The same gallery renders every image from a feed card that supplies multiple photos.

Use **Remove test profile** when finished to remove the fixture from the network and clear this browser’s demo session.

Use a dedicated sandbox key. The server checks `GET /v1/capabilities` and requires `mode: sandbox` before using the profile API. Cards and conversations are limited to the built-in Pereval sandbox partner. The SDK and key stay on the Next.js server. The starter profile and both portraits are fictional.

## Adapt the example

- [pereval.ts](app/pereval.ts) configures the SDK, the fixture and the local cookie.
- [actions.ts](app/actions.ts) connects the UI to members, feed, reactions, matches and messages.
- [dating-demo.tsx](app/dating-demo.tsx) renders the flow, refreshes likes and matches while the demo is visible, and briefly polls for replies.

This sample binds to loopback. Before adapting it for real users, add your application’s own authentication, store consent and member IDs in your database, and handle asynchronous [events](https://pereval.dating/en/docs/webhooks/) through a durable polling cursor or webhook inbox.

[API reference](https://pereval.dating/en/docs/reference/) · [TypeScript SDK](https://github.com/pereval-dating/pereval-js)
