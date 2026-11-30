# ZEUS Chess Tutor

A standalone, Arabic-first, touch-friendly chess learning site. It opens at the exact position reached in the conversation:

`1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6`

## Run locally

```bash
cd chess-tutor
npm install
npm run dev
```

## Current scope

- Real chessboard with drag/drop and touch interaction.
- Local legality checks through chess.js.
- Current lesson position, move history, undo, board rotation, and FEN display.
- Arabic beginner-friendly interface.
- Host message bridge for a future ChatGPT MCP App integration.
- `POST /api/coach` contract documented in `worker/README.md`.

## Integration status

The standalone frontend is scaffolded. The ChatGPT host/MCP server and hosted API are not yet connected. The browser bridge is an integration contract, not a live ChatGPT connection. Do not place model-provider keys in frontend code.
