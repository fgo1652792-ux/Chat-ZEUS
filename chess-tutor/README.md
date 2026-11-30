# ZEUS CHESS

A full open-source chess platform built on top of real open-source chess software. Zeus adds its own black-glass visual identity, Arabic-first experience, AI provider center, and online room/matchmaking services.

## Project

- Repository: https://github.com/fgo1652792-ux/Chat-ZEUS
- Active branch: \`feature/zeus-chess-platform\`
- Product source: \`chess-tutor/upstream/daisychess/\`
- Cloudflare Worker and Durable Objects: \`chess-tutor/worker/\`
- Default appearance: deep black glass, white text/icons, adjustable transparency and blur.
- Arabic-first layout, touch-oriented and responsive.

## Open-source foundations

- DaisyChess — full web chess platform with browser Stockfish, analysis, review, puzzles, openings, endgames, live games, and friend rooms: https://github.com/refaustria/daisychess
- Lichess — architecture and chess UX reference: https://github.com/lichess-org/lila
- Chessground — advanced chessboard interaction reference: https://github.com/lichess-org/chessground
- Stockfish — chess engine: https://github.com/official-stockfish/Stockfish
- chess.js — rules and move validation: https://github.com/jhlywa/chess.js

The exact upstream revision is recorded in \`upstream/UPSTREAM_REVISION.txt\`. Upstream code remains available in the repository; Zeus-specific UI and service additions are maintained alongside it.

## Zeus additions in this branch

- Arabic-first home dashboard and navigation.
- Deep-black glass theme, white typography/icons, adjustable glass opacity/blur, and independent background, card, header, sidebar, border, icon, button and board colors.
- Provider-independent AI chess coach with OpenAI, Gemini, Anthropic, OpenRouter, DeepSeek, Groq, Mistral, Together, Fireworks, Cerebras, Cloudflare Workers AI, NVIDIA NIM, Ollama, vLLM and custom OpenAI-compatible endpoints.
- Model discovery where supported, streaming responses, FEN/PGN context, and opt-in local key persistence.
- Cloudflare Durable Object rooms: authoritative legal move validation, time controls, reconnectable player seats, spectators, draw offers, resignation, abort, and in-room chat.
- D1 player profiles with portable recovery keys, Elo ratings, game history, leaderboard, friends, public clubs, tournament registration, Swiss-style rounds and playable tournament pairings.
- Random matchmaking by time control using a separate Durable Object queue.
- MCP endpoint and MCP App resource for ChatGPT integration.

## Local development

Install the upstream workspace:

\`\`\`bash
cd chess-tutor/upstream/daisychess
corepack enable
corepack prepare pnpm@12.11.2 --activate
pnpm install --filter @daisychess/web...
pnpm --filter @daisychess/web dev
\`\`\`

The browser app can use a locally running Worker API by setting the realtime server URL in the Online panel.

## Production build and tests

From \`chess-tutor/\`:

\`\`\`bash
npm install
cd upstream/daisychess
pnpm install --frozen-lockfile --filter @daisychess/web...
pnpm --filter @daisychess/web build
cd ../..
rm -rf dist && mkdir dist
cp -a upstream/daisychess/apps/web/dist/. dist/
npm run build:worker
npx wrangler dev --local --port 8787
\`\`\`

In another terminal:

\`\`\`bash
npm run test:worker
\`\`\`

Deploy with:

\`\`\`bash
npx wrangler deploy --config wrangler.jsonc
\`\`\`

GitHub Actions builds the full web app, bundles the Worker, tests the Worker and local Durable Object runtime, validates the Wrangler production bundle, and uploads the static build artifact.

## Remaining expansion

The current foundation includes local chess, browser engine tools, analysis/training, AI coaching, friend rooms, time-control matchmaking, portable player profiles, Elo records, leaderboard, friend requests, public clubs and tournament rounds. Further expansion can add email/OAuth sign-in, club moderation and chat, richer tournament formats, scheduled events, and advanced spectator tools. Navigation or a placeholder screen is not treated as a completed backend feature.
