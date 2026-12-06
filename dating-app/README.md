# Pereval sandbox dating app

A small Next.js and TypeScript app that uses one Pereval sandbox key. In the browser, create a fictional profile, swipe or use **Like** and **Skip**, then open the conversation and send a message. The sandbox profile likes back and replies through Pereval’s API.

## Run locally

Use Node.js 22 or later. [Get a sandbox key](https://pereval.dating/en/docs/quickstart/) and run these commands from this directory:

```sh
npm ci
cp .env.example .env.local
# Set PEREVAL_API_KEY in .env.local
npm run dev
```

Open [localhost:3000](http://127.0.0.1:3000). Create the Alex Demo profile, skip a card if you like, and like another card. The sandbox may match immediately or after a short delay. Send a message and wait for the automated reply. Use **Remove test profile** when finished to remove the fixture from the network and clear this browser’s demo session.

Use a dedicated sandbox key. The server checks `GET /v1/capabilities` and requires `mode: sandbox` before using the profile API. Cards and conversations are limited to the built-in Pereval sandbox partner. The SDK and key stay on the Next.js server. The starter profile and its portrait are fictional.

## Adapt the example

- [pereval.ts](app/pereval.ts) configures the SDK, the fixture and the local cookie.
- [actions.ts](app/actions.ts) connects the UI to members, feed, reactions, matches and messages.
- [dating-demo.tsx](app/dating-demo.tsx) renders the flow and briefly polls for the match and reply.

This sample binds to loopback. Before adapting it for real users, add your application’s own authentication, store consent and member IDs in your database, and handle asynchronous [events](https://pereval.dating/en/docs/webhooks/) through a durable polling cursor or webhook inbox.

[API reference](https://pereval.dating/en/docs/reference/) · [TypeScript SDK](https://github.com/pereval-dating/pereval-js)
