# Coach API contract

The chessboard validates moves locally with chess.js and emits `chess.move` messages to its host window. A hosted backend may implement `POST /api/coach` and return:

```json
{
  "explanation": "شرح عربي واضح يناسب مبتدئاً تماماً.",
  "blackMove": { "from": "g8", "to": "f6" }
}
```

The endpoint receives the current FEN, PGN, last move, move history, and learner preferences. It must validate any returned black move against the supplied FEN before returning it. Never expose provider API keys in browser code.

The ChatGPT MCP App host bridge listens for `source: zeus-chess-tutor` messages and responds with `source: zeus-chess-tutor-host`, plus `explanation` and an optional legal `blackMove`.
