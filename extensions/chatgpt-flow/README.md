# Pallattu Flow in ChatGPT

The optional MCP Apps component renders a diagram in a chat. It uses the same Flow canvas and parser as the library. The bundle includes the renderer and needs no external scripts.

## Try it locally

From the repository root on Node.js 22 or newer:

```sh
npm ci
npm ci --prefix extensions/mcp-flow
npm run build:flow-plugin
npm run start:flow-plugin
```

Open `extensions/chatgpt-flow/dist/flow.html` directly to preview the editor with example data. Running the server with `--widget` registers the same HTML as a UI resource for create, render and update calls. Plain clients still receive the source.

After [Worker deployment](../mcp-worker/README.md), use `https://mcp.pallattu.dev/flow`. For a private ChatGPT test, connect a supported MCP tunnel to the local endpoint, or deploy the [server](../mcp-flow/README.md) behind HTTPS with PUBLIC_ORIGIN set. Add the custom MCP server in Plugins, install it in a test workspace, and select Pallattu Flow in a new chat.

1. Ask for a diagram with a client, a service and a database.
2. Drag a node or use **Edit source** and **Apply changes**. Invalid drafts stay editable. Use **Cancel** to return to the previous diagram.
3. Choose **Use edits in chat** to send the current source as model context. Ask to insert a queue. Verify the original edits survive. A later incoming version needs explicit replacement when the canvas has local edits.
4. Try **Download** with SVG, PNG and Flow JSON. The .pflow file contains schema version 1 JSON. Hosts may restrict downloads. Copy the source when necessary.

The server stores no documents. Local changes live in this view until it closes. Save Flow JSON before leaving. The host may retain tool input, results and edits shared in the conversation. Only use diagrams suitable for your deployment.

## Verify and package

Run `npm run test:flow-plugin`, `npm test` and `npx playwright test tests/e2e/chatgpt-flow.spec.ts` after the root build and browser setup. The browser test uses a simulated host. Check actual chat rendering, model context updates, downloads, keyboard and screen reader behavior on the deployed integration before release.

Run `npm run package:flow-plugin` from the repository root. This creates `dist-extensions/pallattu-flow-plugin.zip` with the listing, Flow icon, review cases and anonymous MCP configuration. Packaging uses the production origin by default. For staging, `PUBLIC_ORIGIN` changes both the server and listing origin. Override individual links with `PRIVACY_URL`, `TERMS_URL`, `SUPPORT_URL` and `DEMO_URL`.

The [review cases](review.json) cover all six tools. The [walkthrough](../mcp-worker/public/pallattu-flow/review.mp4) shows the local server and editor in a simulated host. Repeat the prompts in the installed plugin before submitting. Verify the publisher identity, public URLs and domain challenge in the submission dashboard. Never include secrets in the ZIP.
