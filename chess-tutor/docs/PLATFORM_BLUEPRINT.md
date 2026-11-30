# Zeus Chess — Product & Engineering Blueprint

## Product direction
Zeus Chess is a complete, open-source chess platform, not a chessboard demo. The default visual identity is deep black glass: black surfaces, white typography and icons, subtle glass borders, and restrained transitions. Users can customize each UI region independently and save/import themes.

## Upstream projects used as engineering foundations
- DaisyChess (https://github.com/refaustria/daisychess): browser Stockfish, analysis/review, friend games, puzzles, openings and endgames. Use as the primary feature and architecture reference; selectively port and adapt modules.
- Lichess Lila (https://github.com/lichess-org/lila): online game lifecycle, pairing, clocks, tournaments, studies, moderation and production architecture reference.
- Chessground (https://github.com/lichess-org/chessground): high-performance mobile/touch board reference and candidate board implementation.
- Stockfish (https://github.com/official-stockfish/Stockfish): UCI engine for offline play and analysis.
- chess.js (https://github.com/jhlywa/chess.js): legal move validation, FEN, PGN and game-state rules.
- React Chessboard (https://github.com/Clariity/react-chessboard): current UI board adapter during the initial redesign; replace or retain after touch/performance benchmarking.

## Product modules
1. Public home, guest play, account/profile, onboarding and responsive navigation.
2. Local chess: human-vs-human, human-vs-engine, configurable clocks, takeback, resignation, draw, PGN/FEN import/export, autosave and resume.
3. Engine: Stockfish WASM in a Web Worker, skill/depth/thread/memory controls, MultiPV, evaluation bar, best-move arrows and offline operation.
4. Online: guest rooms, invite links, matchmaking, rated/unrated queues, authoritative server-side legality, server clocks, reconnect/resume, spectators, chat, draw/resign/abort/claim.
5. Learning: beginner curriculum, interactive lessons, tactics, daily puzzle, puzzle rush, opening trainer, endgame trainer and progress.
6. Analysis: move classification, evaluation graph, accuracy, critical moments, annotated PGN, opening explorer and optional tablebases.
7. AI Coach: conversation aware of FEN/PGN/move history/engine lines; explanations, hints, post-game review and beginner-friendly Arabic. Provider/model selection is independent of the chess engine.
8. AI Control Center: OpenAI, Gemini, Anthropic, OpenRouter, DeepSeek, Groq, Mistral, Together, Fireworks, Cerebras, Cloudflare Workers AI, NVIDIA NIM, Ollama, vLLM and custom OpenAI-compatible endpoints. Capability-aware streaming, model discovery, manual model entry, fallback, connection tests and usage display where available.
9. Community: profiles, friends, clubs, tournaments, leaderboards, live games and reports.
10. Theme studio: per-token color controls for app background, navigation, cards, glass opacity/blur, borders, typography, icons, buttons, board squares, pieces, last-move highlights and evaluation colors; presets, export/import and reset.
11. Admin and operations: health, abuse prevention, rate limits, telemetry opt-in, moderation and backups.

## Architecture target
- Frontend: React + TypeScript + Vite, accessible component system, PWA, responsive iPad-first layout.
- Board: Chessground or a tested React adapter; touch-first and themeable.
- Rules: chess.js initially; evaluate chessops/scalachess compatibility for variants.
- Engine: Stockfish WASM worker offline; optional remote UCI workers for heavy analysis.
- Online backend: Cloudflare Workers + Durable Objects for authoritative rooms, WebSockets, clocks and pairing; persistent database for accounts/games/ratings.
- AI gateway: provider adapters with normalized chat/stream/model-list contracts; server-side secret handling where proxying is required; direct browser calls only when provider CORS and key model are appropriate.
- Storage: IndexedDB for guest games/settings/offline puzzle cache; database/object storage for signed-in data and PGNs.
- Delivery: GitHub Actions build/test; Cloudflare Pages for static UI; Worker/DO services for online APIs.

## Delivery plan (continuous execution)
M0 upstream audit and architecture baseline.
M1 app shell, black-glass design system, route/navigation and responsive theme studio.
M2 robust board/game state, local play, clocks, PGN/FEN and persistence.
M3 Stockfish WASM worker, offline engine play and analysis.
M4 learning, puzzles, openings, endgames and review.
M5 AI gateway and provider/model settings.
M6 contextual AI coach and streaming chat.
M7 online rooms, pairing, reconnect, clocks and spectators.
M8 profiles, ratings, friends, clubs, tournaments and community.
M9 security, accessibility, performance and iPad compatibility.
M10 deployment, docs, CI and operational verification.

## Current implementation status
- Initial app-shell redesign and navigation: in progress.
- Real Stockfish integration: pending.
- Real online multiplayer backend: pending.
- Provider API execution/model discovery: pending.
- AI contextual coach execution: pending.
- Learning and community modules: staged for subsequent implementation.
