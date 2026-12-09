# 00 · Chosen: answer "where are buyers talking about this?" from stored signals

> **SUPERSEDED on 2026-12-09. This is not the stage-1 pick.** This candidate was never on the
> board's list. When it was written, the `marketing` candidate list was empty. It has since been
> filled with four candidates: Deterministic pre-publication quality gate, Outreach signal triage,
> Platform-native reply drafting, and Skool community question detection. Ali has said the choice is
> Sohail Syed's call. Sohail's proposal (December 3, 2026) ranks the quality gate first, community
> triage second and reply drafting third. The pick is waiting on Ali's answer and on agreement with
> Sohail. The front-door finding below (`api_only` for stored-signal reads) is still accurate as
> research, but it doesn't count toward L0-CHOOSE.


**Capability:** `marketing.social_signal_discovery` (Public-platform buying-signal discovery)
**Story:** `marketing.CAP.social_signal_discovery.L0-CHOOSE` · **Stage:** 1 of 8 (`proposed`)
**Accountable human:** Sohail Syed · **Builder:** Sarbjit Kaur, with Claude Code · **Date:** 2026-12-07
**Validation state:** `draft`. This record validates nothing, sends nothing and authorizes nothing.
No tool, permission, agent setting or autonomy level was changed.

> **Context.** Ali's brief ("First Build Challenge", recorded in
> [`docs/marketing-campaign-challenge/01-project-overview.md`](../../../docs/marketing-campaign-challenge/01-project-overview.md))
> replaced Social Signal Discovery as the *first build*. This capability's path is still on the
> board, so this stage is done in its place. It doesn't claim the capability is the priority.

---

## The four candidates

The platform's `marketing` candidate list was **empty** when this was written
(`.colaberry/agent-domain.json` → `candidates.summary.candidates: 0`: "No candidates have been put
on the list yet for marketing"). Two slots are filled from sources recorded in this repo. The other
two are left empty rather than guessed.

| # | Source | Candidate | Where it is recorded |
|---|---|---|---|
| 1 | **Your own research** (`research`) | Answer "where are buyers talking about *X*?" from rows already stored in `openclaw_signals`. Every answer cites real row ids, and nothing is scanned | [`docs/discovery/social-signal-discovery-audit.md`](../../../docs/discovery/social-signal-discovery-audit.md), "Proposed R2 architecture". This is also the matrix's own R2 release behavior |
| 2 | **The person who holds the job** (`manager`, Sohail Syed) | **None recorded.** The interview hasn't been held, so Sohail hasn't proposed anything | [`docs/discovery/04-manager-interview.md`](../../../docs/discovery/04-manager-interview.md), "After the interview": *(not yet held)* |
| 3 | **Ali** (`owner`) | Manual, read-only buying-signal research at human pace on Reddit, Hacker News, Dev.to, Hashnode, Discourse, Bluesky, YouTube and Product Hunt. "Do the job by hand before automating it" | [`docs/architecture/social-signal-discovery/04-l1-l2-validation-plan.md:23`](../../../docs/architecture/social-signal-discovery/04-l1-l2-validation-plan.md), plus Ali's brief |
| 4 | **Scored against this rung** (`suggested`) | **None supplied.** The platform's candidate list is empty | `.colaberry/agent-domain.json` → `candidates` |

## The choice

**Chosen: candidate 1, from the `research` source.** Slug: `stored-signal-answers`.

**Why this one before the other three.** It's the only candidate that is both a product capability
and safe to check at the front door today. It's read-only by definition: no scan, no outbound call,
no write. So it fits the capability's real constraints: `autonomy:R0`, zero tools granted, the agent
record disabled, and no build authorization for the domain. It's also the release the matrix itself
names first (R2), with a criterion someone else can check: every answer cites a stored
`openclaw_signals` row id, and the trace shows zero outbound calls. The evidence audit has already
mapped the code it would rest on. Ali's candidate (3) is the right instinct, but it's the
"do it by hand" work that belongs to stage 5 (`L1-BY-HAND`). Choosing it here would open a later
step before this one is finished, and the path exists to prevent that. It's a way of doing the
work, not a product feature, so it couldn't be run past the front door anyway. Candidates 2 and 4
don't exist yet. Sohail's view, once he gives it, should outrank everything here, so this choice
stays open to revision when his candidate arrives.

## Front door: does the product already do it?

**Answer: `api_only`.** The machinery exists, but no screen uses it, and it doesn't answer by topic.

Checked by reading the platform repo
(`ColaberryIntern/ColaberryEnterprise_AI_LeadershipAccelerator`, commit `b058da6`, local clone) on
2026-12-07. Nothing was run against a database or the network.

| Part of the candidate | What exists | Verdict |
|---|---|---|
| Stored signals to answer from | `openclaw_signals` table, UUID primary key (`backend/src/models/OpenclawSignal.ts:51-55`) | Exists |
| A read path over stored signals, no scanning | `GET /api/admin/openclaw/signals` (paged list, `platform` and `status` filters) and `GET /api/admin/openclaw/signals/:id`, behind `requireAdmin` (`backend/src/routes/admin/openclawRoutes.ts:253-287`) | **Matched feature** (API only) |
| A frontend client for that path | `getOpenclawSignals` and `getOpenclawSignal` (`frontend/src/services/openclawApi.ts:167-171`) | Exists, **but no screen calls either one** (a grep across `frontend/src` finds no caller outside the service files) |
| A screen | The Outreach tab (`OpenclawTab`, also mounted on `/admin/marketing/performance`) shows only a "Signals (24h)" count and signal titles beside responses (`DashboardSubTab.tsx:112`, `:188-189`) | No screen answers "where" |
| Matching on a topic or question | The list route filters by platform and status only. No keyword or topic filter | Missing |
| Citing row ids in an answer | Rows carry `id`, but nothing builds an answer, so nothing enforces a citation | Missing |
| Zero outbound calls | The read routes make no HTTP calls (by reading the code, not by a trace) | Not demonstrated |

**Matched feature:** `GET /api/admin/openclaw/signals` (with `/:id`), the stored-signal read API.

**What the fork means.** `api_only` sends this capability to stage 3, `L0-ASK-FOR-A-SCREEN`: a
change request that names the screen (or ruling) needed and the route it would live at. It does
not go to the scope sheet (`L0-SCOPE-SHEET`), which is only for `not_built`. That request is the
owner's move to decide, and this record doesn't file it.

## Open items

- Get candidates from Sohail and from the platform's `suggested` list, so this stage can rest on a
  real list of four. Ask via the Tab Board (Enterprise tab), not by email.
- If Sohail's candidate differs, revisit the choice before stage 3 is filed.
