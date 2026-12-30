# Daily Dungeon — CLAUDE.md

## Vision

A **personal** solo Dungeons & Dragons game played over email, one turn a day, for one
player: the owner of this fork. Each morning an email arrives with what happened, where the
hero stands and what's in the room. The player replies in plain words and the next morning's
email plays that reply.

This repo is a fork of [Daily Scribe](https://github.com/RonanOD/dailyscribe), a
multi-tenant SaaS that emails Kindle Scribe owners daily PDFs and reads back their
handwriting. The owner has no Kindle Scribe, so the fork keeps Daily Scribe's DnD engine and
replaces everything else with a plain email loop. The SaaS parts (Next.js apps, Auth.js,
MongoDB, Resend, Vercel, marketing site, PDF and handwriting code, the other services) were
deliberately removed; they live in git history if ever needed.

## Decisions (from the owner's interview, Oct 2026)

| Topic          | Decision                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content        | DnD solo campaigns, hand-written. _The Sunken Vault_ (six rooms) is finished; new heroes start _The Roots Below_ (three chapters, 37 rooms, ~4 months at a turn a day).         |
| Replies        | Free text, parsed by **Gemini** into a structured move; keyword fallback.                                                                                                       |
| Gemini outages | Retry once, then the fallback model. If still down, **defer** the turn to a later run (up to 12h past delivery) rather than play it on a keyword guess; forced runs never wait. |
| Email          | HTML body plus a plain-text part. No PDF, no attachments, no images or SVG.                                                                                                     |
| Mail transport | A **dedicated bot Gmail** account: SMTP to send, IMAP to read replies, app password. No domain needed.                                                                          |
| Hosting        | **GitHub Actions** (hourly cron; the script decides if it's due). Proof of concept; a home Docker box comes later.                                                              |
| Pacing         | **One turn per day** at `DELIVERY_TIME` in `TIMEZONE`. The latest reply wins. A forced run plays immediately.                                                                   |
| Dice           | **Mix.** Player-typed totals are used as given; missing rolls are engine-rolled; monsters always roll.                                                                          |
| Narration      | Gemini writes the outcome as a short paragraph; the engine stays authoritative. Fallback is the engine's own text.                                                              |
| State          | One JSON doc, **AES-256-GCM encrypted** (the repo is a public fork), committed to the `game-state` branch.                                                                      |
| Quiet days     | Nothing sent while waiting; one reminder after 3 quiet days.                                                                                                                    |
| Hero           | A **new level-1 hero** per adventure (Dec 2026). The last hero to clear the Vault appears in the sequel's story (`withLegend`).                                                 |
| Depth          | Levels, gear and class moves; people to talk to, with consequences; fights of up to 3 rounds an email. Puzzles were offered and **not** picked (Dec 2026).                      |
| Defeat         | A **setback**, not death: wake at the last camp, healed, with half the gold (or a potion) gone and the enemy a quarter recovered (Dec 2026).                                    |

## Architecture

```
GitHub Actions (hourly) → pnpm tick → due today? → IMAP: replies from PLAYER_EMAIL since last email
  → strip quoted text → Gemini parse (→ keyword fallback) → engine (seeded dice)
  → Gemini narrate (→ plain fallback) → render HTML+text → SMTP send → save encrypted state
  → workflow commits state/state.json.enc to the game-state branch
```

- `src/engine/` — pure and deterministic. **Never** call `Math.random` here: all randomness
  goes through `Dice` (`seededDice(seed)` in production, `scriptedDice` in tests). The seed
  is `campaignId|turnCount|replyMessageId`, so a retried run replays identically.
- Campaign data rules (enforced by `src/engine/campaign.test.ts`): the map is drawn north-up,
  so a compass exit must move the destination `x`/`y` the matching way (north = −y, south = +y,
  east = +x, west = −x; `down`/`up`/`back` aren't compass moves). A room's `description` is
  permanent and must never name monsters or loot; those go in `encounter` (while all monsters
  live), `cleared` (once all are dead) and `lootHint` (until searched), composed by `roomScene`.
- `src/engine/adventures.ts` — the registry of adventures. A save's `adventure` id says which
  one it's in (missing = the Vault); `CURRENT_ADVENTURE` is where new heroes start. A finished
  game in an older adventure gets one "new adventure" email. Changing `CURRENT_ADVENTURE` is
  all it takes to launch the next one.
- `campaign.rules` picks the rule set. Without it (the Vault) you get the original rules: one
  round a turn, final death, one search. `CLASSIC_RULES` must keep behaving as it does.
- `src/engine/roots-campaign.ts` — story is data: people (`npcs`) have `topics`, whose effects
  set `flags`; `when`/`unless`/`locks`/`allies`/`epilogues` react to flags. Written passages
  (`effect.text`) come back as `scenes` and are emailed word for word; Gemini only leads up to
  them. Any flag that's waited on must be set somewhere (tested).
- After changing rooms, monsters or rules, run `pnpm balance` (`autoplay.ts` plays the
  adventure hundreds of times; `pnpm balance 200 casual` plays one style). Judge difficulty by
  the **casual** style, which looks around but fights carelessly, as people do: every run
  finishes, 1–3 setbacks, most fights 2–3 days. `thorough` plays near-perfectly, so it reads easy.
- With enemies in the room, "go back to camp" (or to any explored room) counts as fleeing;
  only pushing on into an unexplored room is blocked until the player says sneak or flee.
- `src/ai/` — `TextModel` interface over `@google/genai`. `reconcileParsed` treats model
  output as untrusted: everything is type/range-checked, and the intent is forced to fit the
  game state. Topics, people, rooms, class moves and gear are only accepted from the lists the
  parser was given, and an ending is never chosen when two were named. `restart` needs the literal word (restart, new character or start over) in the reply.
- `src/mail/` — the `Mailbox` interface (Gmail impl + in-memory impl). Only replies from the
  exact `PLAYER_EMAIL` with Gmail's own topmost `Authentication-Results` saying `dmarc=pass`
  count (`REQUIRE_DMARC=false` disables the DMARC part). Outgoing Message-IDs are
  deterministic (`messageIdFor`), so Gmail collapses a duplicate send from a retry.
- `src/email/` — hand-built tables plus inline CSS (Gmail-safe). Every email starts with
  `REPLY_MARKER`, which `extractReplyText` uses to cut quoted history.
- `src/store/` — `GameFile` (schemaVersion 1): `campaignId`, `adventure`, `play`, `mail` bookkeeping,
  `history`. **No email addresses or secrets in state**: they come from env only.
- `src/tick.ts` — the daily run. It **sends before saving**: a failure leaves the saved game
  untouched and the next hourly run retries.
- `src/cli.ts` — `pnpm tick | preview | state`. Loads `./.env` if present.

Config (env): `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `PLAYER_EMAIL`, `STATE_ENCRYPTION_KEY`
(required for `tick`); `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `TIMEZONE`,
`DELIVERY_TIME`, `REQUIRE_DMARC`, `STATE_DIR` (optional). See `SETUP.md` and `.env.example`.

## Working on it

- `pnpm test`, `pnpm typecheck` and `pnpm format:check` must pass. The engine, parser
  reconciliation, reply stripping, rendering (text snapshots), state and `tick` (with fakes)
  are all unit-tested.
- Look at email changes with `pnpm preview --offline --reply "..."` (writes `out/*.html`).
- Dependencies are pinned to releases at least two weeks old.
- Keep the AGPL `LICENSE` and the Daily Scribe attribution.

## Roadmap

- [x] **Proof of concept on GitHub Actions** — strip the SaaS, text-reply engine with
      seeded dice, Gmail IMAP/SMTP, Gemini parse + narrate, HTML emails, encrypted state
      on `game-state`, hourly workflow. _(Oct 2026; awaiting the owner's live setup.)_
- [x] **Live verification** — set up and played (Oct–Nov 2026). Findings, fixed Nov 2026:
      every sampled turn hit Gemini 503 "high demand" or 30s timeouts, so replies were read
      by the keyword fallback (dropped dice totals, "check the glint" → no move); the move
      example "I rolled 15 to hit and 6 damage" read like a result, not something to write;
      the map's cream rooms vanished in dark-mode mail clients.
- [ ] **Faster schedule** — GitHub runs the "hourly" cron only every 4–8 hours, so turns
      arrive hours after `DELIVERY_TIME`. An external trigger (or the home box) would fix it.
- [ ] **Home Docker box** — run `pnpm tick` from cron in a container with `STATE_DIR` on
      a volume (no git commit step).
- [x] **Balance pass** — done for _The Roots Below_ with setbacks, class moves, camps and
      `pnpm balance` (Dec 2026). The Vault keeps its original, lethal rules. Eased a little
      before its first live turn, at the owner's request: softer hits in chapter one and
      from the bosses, about 40% fewer setbacks (casual style), same length.
- [x] **More adventures** — _The Roots Below_, the Vault's sequel, with levels, gear, people
      and multi-round fights (Dec 2026). The owner finished the Vault on their third hero, in
      27 turns, and found it short. _Awaiting live play: watch how Gemini maps free text to
      topics._
- [ ] **Next chapters** — continue _The Roots Below_ or start another adventure once it's
      been played for a while.

## Working agreements

- Decisions and current focus that aren't obvious from the code live in this file. Keep the
  roadmap checkboxes current as work lands.
