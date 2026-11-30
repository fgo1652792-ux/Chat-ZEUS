# ZEUS Chess Tutor

Arabic-first interactive chess tutor, designed for touch screens and beginner lessons.

## Live deployment

- Website: https://zeus-chess-tutor.pages.dev
- MCP endpoint: https://zeus-chess-tutor.pages.dev/mcp
- Hosting: Cloudflare Pages Direct Upload (Pages Worker)
- Source: `fgo1652792-ux/Chat-ZEUS`, branch `feature/chess-tutor`, folder `chess-tutor/`

The current lesson resumes at the exact position reached in the conversation:

`1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6`

You play White from the fourth move.

## Features

- Touch-to-select and touch-to-move, plus drag and drop.
- Legal destination squares are highlighted.
- Rules and move legality are enforced by `chess.js`.
- A lightweight two-ply minimax opponent chooses legal Black replies.
- Arabic beginner-friendly move feedback.
- Undo, board rotation, SAN move list, FEN and PGN state.
- Local game persistence on the current device.
- MCP Apps resource and Streamable HTTP MCP endpoint for ChatGPT embedding.
- MCP app can send the current move and position into the ChatGPT conversation for explanation.

## Local development

```bash
cd chess-tutor
npm install
npm run dev
```

## Build and verify

```bash
npm run build
npm run build:worker
npm run test:worker
```

The GitHub Actions workflow runs all three commands, commits the deployable Worker bundle under `dist/_worker.js`, and uploads the build artifact.

## ChatGPT connection

The MCP server is hosted at `https://zeus-chess-tutor.pages.dev/mcp` using Streamable HTTP. The server exposes:
- `open_chess_tutor` — opens the interactive MCP App board.
- `submit_chess_move` — validates a white move and calculates a legal black reply.

The MCP App UI is served as `ui://zeus-chess/board-v1` with MIME type `text/html;profile=mcp-app`.
