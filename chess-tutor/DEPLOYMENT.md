# Deployment

This is a Vite static app and can be deployed on Cloudflare Pages.

- Root directory: `chess-tutor`
- Build command: `npm run build`
- Build output directory: `dist`
- Node.js: 20

The UI is independent of a server for legal chess moves. The `/api/coach` endpoint is intentionally not implemented yet; until the coaching API and ChatGPT MCP App are connected, the site remains a local chessboard with local move validation and status messages.

For a ChatGPT embedded app, implement and publish the MCP server plus MCP App UI separately, then connect the host bridge documented in `worker/README.md`. A static website URL alone does not make it an embedded ChatGPT component.
