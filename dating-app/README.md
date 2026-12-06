# Pereval sandbox dating app

A small Next.js and TypeScript app that uses one Pereval sandbox key. Create a fictional profile, browse people in different cities, send and receive likes and super likes, and chat with matches. All reactions go through the Pereval API.

## Run locally

Use Node.js 22 or later. [Get a sandbox key](https://pereval.dating/en/docs/quickstart/) and run these commands from this directory:

```sh
npm ci
cp .env.example .env.local
# Set PEREVAL_API_KEY in .env.local
npm run dev
```

Open [localhost:3000](http://127.0.0.1:3000). Create the Alex Demo profile and follow the tabs:

1. **Feed** starts in Moscow. Use **Filters** to pick another city, adjust the radius, age range, goal or language, or switch to **Worldwide**. Cards with more than one photo have gallery controls.
2. **Pass**, **Like** or **Super like** from the feed. A super like can include an optional note. **Undo last swipe** restores a pass or withdraws an outgoing like before it becomes a match. To try withdrawing a pending like, look for Johanna near Berlin.
3. **Likes** shows incoming likes and super likes. The sandbox sends one of each when the demo profile is created. **Like back** turns an incoming like into a match.
4. **Matches** opens your chats. A note sent with a super like appears in the conversation after a match. Send a message to get an automatic reply.
5. **My profile** shows the two fictional portraits attached to your demo profile.

Use **Remove test profile** when finished to remove the fixture from the network and clear this browser’s demo session.

Use a dedicated sandbox key. A standard key covers fixture reactions, including super likes and undo. If the partner has a provisioned TEST commerce account, the commerce entitlement rules apply. The server checks `GET /v1/capabilities` and requires `mode: sandbox` before using the profile API. Cards and conversations are limited to the built-in Pereval sandbox partner. The SDK and key stay on the Next.js server. The starter profile and both portraits are fictional.

## Adapt the example

- [pereval.ts](app/pereval.ts) configures the SDK, the fixture and the local cookie.
- [actions.ts](app/actions.ts) connects the UI to members, feed, reactions, matches and messages.
- [dating-demo.tsx](app/dating-demo.tsx) renders the flow, refreshes likes and matches while the demo is visible, and briefly polls for replies.

This sample binds to loopback. Before adapting it for real users, add your application’s own authentication, store consent and member IDs in your database, and handle asynchronous [events](https://pereval.dating/en/docs/webhooks/) through a durable polling cursor or webhook inbox.

[API reference](https://pereval.dating/en/docs/reference/) · [TypeScript SDK](https://github.com/pereval-dating/pereval-js)
