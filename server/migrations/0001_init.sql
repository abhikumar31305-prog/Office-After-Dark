-- One database holds every room. Each table is keyed by room code so a room can be dropped in one go.
CREATE TABLE rooms (
  code            TEXT PRIMARY KEY CHECK (length(code) = 6),
  kind            TEXT NOT NULL CHECK (kind IN ('quick', 'tournament')),
  format          TEXT NOT NULL CHECK (format IN ('crews', 'solo')),
  modes           TEXT NOT NULL,
  round_count     INTEGER NOT NULL CHECK (round_count BETWEEN 1 AND 9),
  phase           TEXT NOT NULL,
  game_no         INTEGER NOT NULL DEFAULT 1,
  started_at      INTEGER NOT NULL,
  ends_at         INTEGER,
  paused_ms       INTEGER,
  round_index     INTEGER NOT NULL DEFAULT -1,
  created_at      INTEGER NOT NULL,
  active_at       INTEGER NOT NULL,
  host_is_screen  INTEGER NOT NULL CHECK (host_is_screen IN (0, 1)),
  host_token_hash TEXT NOT NULL,
  used_scenarios  TEXT NOT NULL DEFAULT '[]'
) STRICT;
CREATE INDEX rooms_active ON rooms (active_at);

CREATE TABLE teams (
  room_code TEXT NOT NULL REFERENCES rooms (code) ON DELETE CASCADE,
  id        TEXT NOT NULL,
  crew      INTEGER NOT NULL CHECK (crew BETWEEN 0 AND 15),
  PRIMARY KEY (room_code, id),
  UNIQUE (room_code, crew)
) STRICT;

CREATE TABLE players (
  room_code   TEXT NOT NULL REFERENCES rooms (code) ON DELETE CASCADE,
  id          TEXT NOT NULL,
  name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  avatar      INTEGER NOT NULL,
  token_hash  TEXT NOT NULL,
  team_id     TEXT,
  is_host     INTEGER NOT NULL DEFAULT 0,
  joined_at   INTEGER NOT NULL,
  response_ms INTEGER NOT NULL DEFAULT 0,
  responses   INTEGER NOT NULL DEFAULT 0,
  mole_count  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_code, id)
) STRICT;
CREATE UNIQUE INDEX players_name ON players (room_code, name COLLATE NOCASE);
CREATE INDEX players_team ON players (room_code, team_id);

CREATE TABLE rounds (
  room_code     TEXT NOT NULL REFERENCES rooms (code) ON DELETE CASCADE,
  idx           INTEGER NOT NULL,
  mode          TEXT NOT NULL CHECK (mode IN ('incident', 'hotfix', 'prod')),
  scenario_id   TEXT NOT NULL,
  twist         TEXT,
  level         INTEGER NOT NULL,
  line          TEXT NOT NULL,
  first_of_mode INTEGER NOT NULL,
  options       TEXT NOT NULL,
  letters       TEXT NOT NULL,
  participants  TEXT NOT NULL,
  moles         TEXT NOT NULL,
  leaked        INTEGER,
  scored        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_code, idx)
) STRICT;

-- Private evidence: which player holds which exhibit. Only ever read to build that player's own view.
CREATE TABLE holdings (
  room_code TEXT NOT NULL,
  round     INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  exhibit   INTEGER NOT NULL CHECK (exhibit BETWEEN 0 AND 5),
  PRIMARY KEY (room_code, round, player_id, exhibit),
  FOREIGN KEY (room_code, round) REFERENCES rounds (room_code, idx) ON DELETE CASCADE
) STRICT;

-- One ballot per player per round, enforced by the key.
CREATE TABLE votes (
  room_code TEXT NOT NULL,
  round     INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  choice    INTEGER,
  flag      TEXT,
  picked_at INTEGER,
  locked_at INTEGER,
  PRIMARY KEY (room_code, round, player_id),
  FOREIGN KEY (room_code, round) REFERENCES rounds (room_code, idx) ON DELETE CASCADE
) STRICT;

CREATE TABLE boards (
  room_code  TEXT NOT NULL,
  round      INTEGER NOT NULL,
  unit_id    TEXT NOT NULL,
  step_order TEXT NOT NULL,
  moved_by   TEXT,
  moved_step INTEGER,
  PRIMARY KEY (room_code, round, unit_id),
  FOREIGN KEY (room_code, round) REFERENCES rounds (room_code, idx) ON DELETE CASCADE
) STRICT;

-- The ledger. Totals are always summed from here, and the key makes every award single-use.
CREATE TABLE scores (
  room_code TEXT NOT NULL,
  round     INTEGER NOT NULL,
  subject   TEXT NOT NULL,
  reason    TEXT NOT NULL,
  points    INTEGER NOT NULL CHECK (points BETWEEN 0 AND 400),
  PRIMARY KEY (room_code, round, subject, reason),
  FOREIGN KEY (room_code, round) REFERENCES rounds (room_code, idx) ON DELETE CASCADE
) STRICT;
CREATE INDEX scores_subject ON scores (room_code, subject);
