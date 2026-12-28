import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import type { Snapshot, Store } from "../engine/types";
import init from "./migrations/0001_init.sql?raw";

/** Add new files to the end. Each one runs once, in order. */
const MIGRATIONS: [string, string][] = [["0001_init", init]];

type Row = Record<string, SQLInputValue>;
const J = JSON.stringify;
const parse = (v: unknown) => JSON.parse(String(v));
const bool = (v: unknown) => Number(v) === 1;
const maybe = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export class Database {
  private readonly db: DatabaseSync;
  private readonly cache = new Map<string, StatementSync>();

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
    this.migrate();
  }

  private migrate() {
    this.db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL) STRICT");
    const done = new Set(this.all("SELECT name FROM schema_migrations").map((r) => r.name));
    for (const [name, sql] of MIGRATIONS) {
      if (done.has(name)) continue;
      this.transaction(() => {
        this.db.exec(sql);
        this.run("INSERT INTO schema_migrations VALUES (?, ?)", name, Date.now());
      });
    }
  }

  private prepare(sql: string) {
    let st = this.cache.get(sql);
    if (!st) this.cache.set(sql, (st = this.db.prepare(sql)));
    return st;
  }
  private run(sql: string, ...args: SQLInputValue[]) { this.prepare(sql).run(...args); }
  private all(sql: string, ...args: SQLInputValue[]) { return this.prepare(sql).all(...args) as Row[]; }

  private depth = 0;
  /** Groups every write made by one player action, so a crash cannot leave half of it behind. */
  transaction<T>(work: () => T): T {
    if (this.depth) return work();
    this.depth++;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const out = work();
      this.db.exec("COMMIT");
      return out;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    } finally {
      this.depth--;
    }
  }

  private upsert(table: string, keys: string[], row: Row) {
    const cols = Object.keys(row);
    const rest = cols.filter((c) => !keys.includes(c));
    this.run(
      `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
       ON CONFLICT (${keys.join(", ")}) DO UPDATE SET ${rest.map((c) => `${c} = excluded.${c}`).join(", ")}`,
      ...Object.values(row),
    );
  }

  storeFor(code: string): Store {
    return {
      room: (r) => this.upsert("rooms", ["code"], {
        code, kind: r.config.kind, format: r.config.format, modes: J(r.config.modes), round_count: r.config.rounds,
        phase: r.phase, game_no: r.gameNo, started_at: r.startedAt, ends_at: r.endsAt, paused_ms: r.paused,
        round_index: r.roundIndex, created_at: r.createdAt, active_at: r.activeAt,
        host_is_screen: Number(r.hostIsScreen), host_token_hash: r.hostTokenHash, used_scenarios: J(r.usedScenarios),
      }),
      player: (p) => this.upsert("players", ["room_code", "id"], {
        room_code: code, id: p.id, name: p.name, avatar: p.avatar, token_hash: p.tokenHash, team_id: p.teamId,
        is_host: Number(p.isHost), joined_at: p.joinedAt, response_ms: Math.round(p.responseMs), responses: p.responses,
        mole_count: p.moleCount,
      }),
      dropPlayer: (id) => this.run("DELETE FROM players WHERE room_code = ? AND id = ?", code, id),
      teams: (rows) => {
        this.run("DELETE FROM teams WHERE room_code = ?", code);
        for (const t of rows) this.run("INSERT INTO teams VALUES (?, ?, ?)", code, t.id, t.crew);
      },
      round: (r) => {
        this.upsert("rounds", ["room_code", "idx"], {
          room_code: code, idx: r.index, mode: r.mode, scenario_id: r.scenarioId, twist: r.twist, level: r.level,
          line: r.line, first_of_mode: Number(r.firstOfMode), options: J(r.options), letters: J(r.letters),
          participants: J(r.participants), moles: J(r.moles), leaked: r.leaked, scored: Number(r.scored),
        });
        this.run("DELETE FROM holdings WHERE room_code = ? AND round = ?", code, r.index);
        for (const [pid, items] of Object.entries(r.holdings)) {
          for (const x of new Set(items)) this.run("INSERT INTO holdings VALUES (?, ?, ?, ?)", code, r.index, pid, x);
        }
      },
      vote: (v) => this.upsert("votes", ["room_code", "round", "player_id"], {
        room_code: code, round: v.round, player_id: v.playerId, choice: v.choice, flag: v.flag,
        picked_at: v.pickedAt, locked_at: v.lockedAt,
      }),
      board: (b) => this.upsert("boards", ["room_code", "round", "unit_id"], {
        room_code: code, round: b.round, unit_id: b.unitId, step_order: J(b.order), moved_by: b.by, moved_step: b.step,
      }),
      score: (x) => this.run("INSERT OR IGNORE INTO scores VALUES (?, ?, ?, ?, ?)", code, x.round, x.subject, x.reason, x.points),
      resetGame: () => this.run("DELETE FROM rounds WHERE room_code = ?", code),
    };
  }

  exists(code: string) { return this.all("SELECT 1 FROM rooms WHERE code = ?", code).length > 0; }
  remove(code: string) { this.run("DELETE FROM rooms WHERE code = ?", code); }
  staleRooms(before: number) {
    return this.all("SELECT code FROM rooms WHERE active_at < ?", before).map((r) => String(r.code));
  }

  load(code: string, now: number): Snapshot | null {
    const [r] = this.all("SELECT * FROM rooms WHERE code = ?", code);
    if (!r) return null;
    const holdings = this.all("SELECT * FROM holdings WHERE room_code = ? ORDER BY round, player_id, exhibit", code);
    return {
      room: {
        code, phase: String(r.phase) as Snapshot["room"]["phase"], gameNo: Number(r.game_no),
        config: {
          kind: String(r.kind) as "quick", format: String(r.format) as "crews",
          modes: parse(r.modes), rounds: Number(r.round_count),
        },
        startedAt: Number(r.started_at), endsAt: maybe(r.ends_at), paused: maybe(r.paused_ms),
        roundIndex: Number(r.round_index), createdAt: Number(r.created_at), activeAt: Number(r.active_at),
        hostIsScreen: bool(r.host_is_screen), hostTokenHash: String(r.host_token_hash),
        hostOnline: false, hostOfflineSince: now, usedScenarios: parse(r.used_scenarios),
      },
      teams: this.all("SELECT * FROM teams WHERE room_code = ? ORDER BY rowid", code)
        .map((t) => ({ id: String(t.id), crew: Number(t.crew) })),
      players: this.all("SELECT * FROM players WHERE room_code = ? ORDER BY joined_at, rowid", code).map((p) => ({
        id: String(p.id), name: String(p.name), avatar: Number(p.avatar), tokenHash: String(p.token_hash),
        teamId: p.team_id === null ? null : String(p.team_id), isHost: bool(p.is_host), ready: false,
        online: false, offlineSince: now, joinedAt: Number(p.joined_at), responseMs: Number(p.response_ms),
        responses: Number(p.responses), moleCount: Number(p.mole_count),
      })),
      rounds: this.all("SELECT * FROM rounds WHERE room_code = ? ORDER BY idx", code).map((x) => {
        const held: Record<string, number[]> = {};
        for (const h of holdings) if (h.round === x.idx) (held[String(h.player_id)] ??= []).push(Number(h.exhibit));
        return {
          index: Number(x.idx), mode: String(x.mode) as "incident", scenarioId: String(x.scenario_id),
          twist: x.twist as null, level: Number(x.level), line: String(x.line), firstOfMode: bool(x.first_of_mode),
          options: parse(x.options), letters: parse(x.letters), participants: parse(x.participants),
          moles: parse(x.moles), leaked: maybe(x.leaked), scored: bool(x.scored), holdings: held,
        };
      }),
      votes: this.all("SELECT * FROM votes WHERE room_code = ?", code).map((v) => ({
        round: Number(v.round), playerId: String(v.player_id), choice: maybe(v.choice),
        flag: v.flag === null ? null : String(v.flag), pickedAt: maybe(v.picked_at), lockedAt: maybe(v.locked_at),
      })),
      boards: this.all("SELECT * FROM boards WHERE room_code = ?", code).map((b) => ({
        round: Number(b.round), unitId: String(b.unit_id), order: parse(b.step_order),
        by: b.moved_by === null ? null : String(b.moved_by), step: maybe(b.moved_step),
      })),
      scores: this.all("SELECT * FROM scores WHERE room_code = ?", code).map((s) => ({
        round: Number(s.round), subject: String(s.subject), reason: String(s.reason) as "solve", points: Number(s.points),
      })),
    };
  }

  close() { this.cache.clear(); this.db.close(); }
}
