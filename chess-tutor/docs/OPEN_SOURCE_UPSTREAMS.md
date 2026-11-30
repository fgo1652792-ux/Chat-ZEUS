# Open-source upstream references

This project intentionally reuses and adapts open-source chess software rather than rebuilding established chess infrastructure.

| Project | Role in Zeus Chess |
|---|---|
| https://github.com/refaustria/daisychess | Primary feature reference: Stockfish browser engine, reviews, puzzles, opening and endgame training, friend play |
| https://github.com/lichess-org/lila | Online game lifecycle, matchmaking, clocks, tournaments, studies and scalable server design |
| https://github.com/lichess-org/chessground | Touch-first board behavior, move indicators, drawing arrows, FEN positioning |
| https://github.com/official-stockfish/Stockfish | Offline and analysis engine |
| https://github.com/jhlywa/chess.js | Move validation, game state, FEN and PGN |
| https://github.com/Clariity/react-chessboard | Current React board adapter for the first UI pass |

Upstream source versions and notices will be recorded alongside imported code. Prefer porting coherent modules over copying isolated snippets. Keep the upstream project attribution and license notices in the source tree.


## Source snapshot

The `import-chess-upstream.yml` workflow mirrors the DaisyChess repository into `chess-tutor/upstream/daisychess/` and records the exact upstream commit in `UPSTREAM_REVISION.txt`. This gives the project a reproducible, inspectable source base for porting the tested browser engine, game review, friend-room protocol, puzzles, opening/endgame training, and theme controls into Zeus Chess. The live Zeus app remains independently branded and will consume selected modules rather than display an unmodified upstream product.
