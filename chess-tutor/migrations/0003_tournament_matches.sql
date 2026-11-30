CREATE TABLE IF NOT EXISTS tournament_matches (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  round_no INTEGER NOT NULL,
  white_user_id TEXT,
  black_user_id TEXT,
  room_id TEXT NOT NULL UNIQUE,
  result TEXT CHECK (result IN ('white','black','draw')),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','playing','finished','cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  finished_at TEXT,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (white_user_id) REFERENCES profiles(id),
  FOREIGN KEY (black_user_id) REFERENCES profiles(id)
);
CREATE INDEX IF NOT EXISTS idx_tournament_matches_round ON tournament_matches(tournament_id,round_no);
