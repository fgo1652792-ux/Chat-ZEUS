# Deployment

The project is deployed as a Cloudflare Pages Direct Upload project using a Pages Worker. The Worker bundles:
- The built React/Vite chessboard UI.
- The `/api/coach` move-validation and opponent API.
- The Streamable HTTP MCP endpoint at `/mcp`.
- The MCP Apps resource `ui://zeus-chess/board-v1`.

## Live endpoints

- Site: https://zeus-chess-tutor.pages.dev
- MCP: https://zeus-chess-tutor.pages.dev/mcp
- Health: https://zeus-chess-tutor.pages.dev/health

## Rebuild

GitHub Actions builds the app and Worker bundle from `feature/chess-tutor`:
- Root directory: `chess-tutor`
- Node.js: 20
- Commands: `npm install`, `npm run build`, `npm run build:worker`, `npm run test:worker`
- Deployable entry point: `dist/_worker.js`

The current GitHub Actions workflow commits the build output to the same feature branch and stores an artifact named `chess-tutor-dist`.

Cloudflare Pages Git integration returned an internal Git-installation error, so production publishing uses the Pages Direct Upload API. The project was created as a Direct Upload project and cannot later be converted to Git integration; future deployments must continue using Direct Upload.
