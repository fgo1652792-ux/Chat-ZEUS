# ZEUS CHESS

A full open-source chess platform in active development. The product direction combines professional chess play, offline engines, online multiplayer, learning, analysis, and a provider-independent AI coach.

## Current project branch

- Repository: https://github.com/fgo1652792-ux/Chat-ZEUS
- Working branch: \`feature/zeus-chess-platform\`
- App directory: \`chess-tutor/\`
- Upstream source snapshot: \`upstream/daisychess/\`
- Design: deep-black glass UI, white typography and icons by default, with per-section theme customization.

## Implemented in this foundation pass

- Rebuilt the app shell with a dedicated home dashboard and navigation for play, online, puzzles, learning, analysis, AI, community, and settings.
- Responsive Arabic-first layout designed for touch and iPad.
- Local chessboard, legal move handling, local two-player mode, clocks, move list, undo, PGN copy, and local game persistence.
- Stockfish 19 lite-single WebAssembly worker prepared as a local browser engine, with one thread and a bounded hash configuration for lower-memory devices.
- Stockfish opponent levels and a live position-analysis screen.
- AI provider center with OpenAI-compatible endpoints, Gemini and Anthropic adapters, model discovery, streaming chat, and contextual FEN/PGN prompts.
- Theme presets and per-token color controls.
- DaisyChess source mirrored under \`upstream/daisychess/\` for selective reuse of its engine, review, puzzle, opening, endgame and friend-room implementations.

## Upstream foundations

- DaisyChess: https://github.com/refaustria/daisychess
- Lichess: https://github.com/lichess-org/lila
- Chessground: https://github.com/lichess-org/chessground
- Stockfish: https://github.com/official-stockfish/Stockfish
- chess.js: https://github.com/jhlywa/chess.js

The imported DaisyChess revision is recorded in \`upstream/UPSTREAM_REVISION.txt\`.

## Local development

\`\`\`bash
cd chess-tutor
npm install
npm run dev
\`\`\`

## Build and smoke tests

\`\`\`bash
npm run build
npm run build:worker
npm run test:worker
\`\`\`

The GitHub Actions workflow runs on \`feature/zeus-chess-platform\`, builds the Vite application, bundles the Pages Worker, runs API/MCP smoke tests, and uploads the build artifact.

## Remaining platform work

The online multiplayer service, guest rooms and matchmaking, persistent accounts and ratings, full game review, puzzle/opening/endgame training, tournaments/community, and the complete production AI gateway are being integrated from the imported upstream foundation and new Zeus modules. The navigation for these sections is already present; a visible section is not treated as proof that its backend is complete.
