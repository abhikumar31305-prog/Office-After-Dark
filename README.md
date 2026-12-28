# Office After Dark

A realtime multiplayer party game for offices. It runs in the browser on everyone's own phone, with nothing to install.

It is 11 PM, and MORALE, the AI that manages the building, has locked the doors. Your crew has until sunrise to solve the emergencies it keeps causing. **Every phone holds different evidence, and one piece is a lie**, so the only way to win is to talk to each other.

![The big screen at the end of a 64-player tournament](docs/podium.jpg)

| Clocking in | Evidence on one phone | The truth |
| --- | --- | --- |
| ![Landing page](docs/phone-landing.jpg) | ![Private evidence](docs/phone-evidence.jpg) | ![The reveal](docs/phone-reveal.jpg) |

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. No accounts, keys or database setup.

```bash
npm install
npm start
```

Open the address marked "This computer" that the terminal prints. Phones on the same wifi join by scanning the QR code in the room, or by opening the "Phones" address.

To try it alone, open the room in several private windows. Two tabs of the same browser share one seat on purpose.

If phones cannot connect, the computer's firewall is probably blocking port 3000, or the wifi keeps devices apart, as many guest networks do. A phone hotspot works.

## How to play

1. **Start a game** for 2 to 12 people, or **host an office tournament** for 8 to 64 on a big screen.
2. Everyone joins with the code or QR, picks a nickname and an avatar, and taps ready.
3. The game deals crews. Crews of about four each play the same case at the same time.
4. Each round has a short briefing, time to talk, a vote, the reveal and the scores.
5. The last round is overtime and is worth half as much again. Then the sun comes up and someone wins.

A five-round game takes 10 to 12 minutes. The host can pause, add 30 seconds, skip ahead, shuffle crews, remove a player and play again. Any other screen can watch from the room's TV link without seeing private evidence.

## Game modes

| Mode | What happens | Scenarios |
| --- | --- | --- |
| **Incident Room** | Six exhibits are spread across the crew. Work out what caused the incident, and which exhibit is forged. | 20 |
| **The Hotfix** | Put the steps of a fix in the right order on a board the crew shares live. Each player knows only some of the rules. | 15 |
| **Who Broke Prod?** | Find the culprit. In crews of three or more, one player is secretly the mole and holds a false cover story. | 15 |

Some rounds have a twist: double speed points, evidence that changes hands, evidence that goes dark, a budget bonus, or a leaked exhibit. "Every intern for themselves" is a quick-play variant where the whole room trades evidence and each person answers alone.

## Technology

| Part | Choice | Why |
| --- | --- | --- |
| Client | React 19, TypeScript, Vite, Tailwind CSS 4, Motion, Lucide | Fast on mid-range phones. Characters and artwork are hand-written SVG and sounds are synthesised, so there is little to download. |
| Server | Node.js, `node:http`, `ws` | One process can own the clock, the rules and the connections. |
| Database | SQLite through the built-in `node:sqlite` | Transactions and constraints with nothing to install. |
| Tests | Vitest, Playwright | Unit, integration, real-browser and load tests. |

The brief suggested Supabase and Vercel. A game with private clues, hidden roles and strict deadlines needs a server that owns the rules, and Vercel functions are a poor fit for a room that has to stay in memory with a running timer. A single Node process gives the same guarantees, answers faster, and starts with one command.

## Architecture

```text
phones, host, TV  ──WebSocket──►  server/   connections, validation, rate limits, timers
       ▲                             │
       │                             ▼
       │                          engine/   pure rules: no network, no clock, no randomness of its own
       │                             │
       └── engine/view.ts ◄──────────┴────►  SQLite
           builds what each person may see
```

| Folder | Contents |
| --- | --- |
| `content/` | The 50 scenarios. Used only by the server. |
| `engine/` | Dealing, phases, scoring and per-person views. Time and randomness are passed in, so it is fully testable. |
| `server/` | HTTP, WebSockets, database, validation and limits |
| `shared/` | The message types both sides use |
| `src/` | The client: `screens/` before a game, `stage/` during one |

## Realtime synchronisation

- Each action runs inside one database transaction. The server first applies any deadline that has passed, then the action.
- After a change, each connected screen gets its own view, sent as only the sections that changed. Changes within 40 ms are sent together.
- Phones estimate the server's clock and only display the countdown. The server decides when time is up.
- A dropped phone reconnects by itself, proves who it is with its token, and gets its full current view, including its evidence and vote. The round carries on without waiting for it, and its evidence passes to a crewmate until it returns.
- If the server restarts, rooms continue from the database.

## Database design

The schema is in [`server/migrations/0001_init.sql`](server/migrations/0001_init.sql) and is applied on first start.

| Table | Purpose |
| --- | --- |
| `rooms` | Settings, phase, deadline |
| `teams`, `players` | Crews and seats. Only a hash of each player's token is stored. |
| `rounds` | Chosen scenario, option order, twist, moles |
| `holdings` | Who holds which exhibit |
| `votes` | One ballot per player per round, enforced by the primary key |
| `boards` | The shared Hotfix order |
| `scores` | Every award. The key is room, round, subject and reason, so nothing can be awarded twice. |

Lobbies are deleted after 2 idle hours and other rooms after 24.

## Scoring

Per round, for a crew:

| Award | Points |
| --- | --- |
| Right answer. In The Hotfix, a share for each step in the right place. | 100 |
| Speed, if right. Falls to 0 at the deadline, measured when more than half the crew has locked in. | up to 50 |
| Spotting the forgery or the mole, or a perfect Hotfix | 25 |
| Individual votes, averaged over the crew so that size gives no advantage | up to 20 |
| Budget twist, if right | 25 |
| Overtime, last round | half of the round again |

The crew's answer is its most common vote, and a tie goes to the option picked first. The mole earns personal points only: 25 if the crew is wrong and 15 for staying hidden. The code is in [`engine/scoring.ts`](engine/scoring.ts).

## Security

- **Private stays private.** The server is the only reader of the database, and [`engine/view.ts`](engine/view.ts) is the only place that decides what a person sees. Answers, other people's evidence and the mole's identity never reach a phone before the reveal. This does the job row-level security would do in Supabase.
- **The server decides everything.** Phones send choices, never scores or times. Late, repeated and out-of-phase actions are refused.
- **Tokens** are random, stored only as SHA-256 hashes, and separate for host and player.
- **Input** is checked against known message shapes and size limits. Nicknames are cleaned and filtered.
- **Abuse limits** apply per address and per connection. WebSocket origins are checked, and strict security headers are set.
- The browser's storage holds only the seat token and preferences. The repository contains no secrets, because the game has none.

## Development

```bash
npm run dev            # client with hot reload on http://localhost:5173, server on port 3000
npm run check          # types, lint, unit and integration tests, build
```

After editing `server/`, `engine/` or `content/`, restart `npm run dev`.

## Environment variables

All are optional. See [`.env.example`](.env.example).

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port |
| `HOST` | `0.0.0.0` | Network interface |
| `DATABASE_PATH` | `data/office.db` | SQLite file |
| `PUBLIC_URL` | worked out | Address used in invites and QR codes |
| `TRUST_PROXY` | off | `1` behind a reverse proxy |
| `CLIENT_DIR` | `dist/client` | Built client |
| `TIME_SCALE` | `1` | Multiplies every timer |

## Supabase configuration

None is needed. The game does not use Supabase. The tables, constraints and access rules that would live there are in `server/migrations/` and `engine/view.ts`.

## Deployment

The game is not deployed anywhere. To host it, use any service that runs one long-lived Node process with WebSockets and a persistent disk.

1. Build with `npm install --include=dev && npm run build`.
2. Start with `npm run serve`.
3. Set `PUBLIC_URL` to the https address, `TRUST_PROXY=1` if there is a proxy, and `DATABASE_PATH` to a file on the persistent disk.
4. Use `/api/health` as the health check, and run exactly one instance.

Static or serverless hosting, including Vercel functions, will not work.

## Testing

| Command | What it covers |
| --- | --- |
| `npm run test:unit` | Scoring, dealing, phases and privacy. Also checks that every Hotfix has exactly one right order. |
| `npm run test:integration` | A real server with real sockets: joining, secrecy, reconnecting, restarts, bad input and limits |
| `npm run test:browser` | One TV and four phones play all three modes by tapping the screen. Saves screenshots to `test-results/`. |
| `npm run test:load` | 64 players, a host and 4 TVs play a full tournament, with 10 players dropping out mid-round |

The browser test needs Chrome. Run `npx playwright-core install chromium` once, or set `CHROME_PATH` to an existing Chrome.

## Known limitations

- One server process holds all rooms. Running several would need a shared message layer.
- Without hosting, players have to be on the same network.
- Phones were tested with emulated Android screens in Chromium, not on physical devices or in Safari.
- There are no accounts, so clearing the browser's data gives up your seat.
- Scenarios are in English only. A crew that plays every night will start to see repeats.
- The nickname filter covers common English words only.
