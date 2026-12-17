# 00 · Chosen: Deterministic pre-publication quality gate

> **SUPERSEDED on 2026-12-17. This is no longer the stage-1 pick.** Ali ruled on change request
> `9c19a14b-275d-4b76-8809-ec24fce1cd53` (12:24 PM CST on 2026-12-15): pick Platform-native reply
> drafting instead. "This replaces the earlier order; the quality gate comes later." The current
> pick is [`platform-native-reply-drafting/00-chosen.md`](../platform-native-reply-drafting/00-chosen.md).
> The front-door finding below (`partly`) is still accurate as research, for when the gate's turn comes.

**Story:** `marketing.CAP.social_signal_discovery.L0-CHOOSE` · **Stage:** 1 of 8 (`proposed`)
**Candidate:** "Deterministic pre-publication quality gate" (board id `b7cac1b6-0e58-4b8e-9a98-37d5de6fa2fc`)
**Matrix capability:** `marketing.outreach_quality_gate` (implementation state: `partial`)
**Accountable human:** Sohail Syed · **Builder:** Sarbjit Kaur, with Claude Code · **Date:** 2026-12-15
**Validation state:** `draft`. This record sends nothing and authorizes nothing. No tool, permission,
agent setting or autonomy level was changed.

---

## The list of four

These are the board's `marketing` candidates, from `.colaberry/agent-domain.json` (synced 2026-12-09).
The platform labels all four `research`.

| # | Candidate | Board source | Sohail's ranking (2026-12-03 proposal, as approved by Ali) |
|---|---|---|---|
| 1 | **Deterministic pre-publication quality gate** | `research` | **1st: content quality checks** |
| 2 | Skool community question detection | `research` | 2nd: community question identification |
| 3 | Platform-native reply drafting | `research` | 3rd: reply drafting |
| 4 | Outreach signal triage | `research` | Held back for later. Ali: "that is a second job" |

## The choice

**Chosen: candidate 1, "Deterministic pre-publication quality gate".** It came from the `research`
source on the board's list. The person who holds the job (Sohail Syed, `manager`) ranked it first,
and Ali (`owner`) approved that order.

**Why this one before the other three.** Sohail holds the marketing job and ranked it first, and
Ali approved that order in writing. Ali said "the direction is Sohail's call", and this record follows
that. It's also the only one of the three agreed tasks with real build left. The capability matrix
records question detection and reply drafting as `implemented`, and this gate as `partial`.
Starting where the product falls short means the ladder has real work to do at every rung. It's
also the lowest-risk of the four. A gate only reads a draft and returns a verdict. It doesn't
publish, reply or contact anyone, and a human still approves every asset. Outreach signal triage
stays on the list, held back by agreement because it's a second judgment on top of detection.
Question detection and reply drafting wait their turn in Sohail's order, as Ali set out.

## Front door: does the product already do it?

**Answer: `partly`.** The product has a rule-based gate, but only for outreach replies. It can't
check the marketing assets Sohail described, and no screen shows its verdicts.

**Matched feature:** the OpenClaw quality gate, `evaluateResponseQuality` in
`backend/src/services/agents/openclaw/openclawQualityGateAgent.ts:65`. A Skool counterpart,
`runSkoolQualityGate` in `backend/src/services/agents/skool/skoolQualityGateAgent.ts:22`, is
documented "No LLM calls" (`:19`).

Checked by reading the platform repo
(`ColaberryIntern/ColaberryEnterprise_AI_LeadershipAccelerator`) in a local clone at `b058da6`. All
of the files below are unchanged in that clone's last fetched `origin/main` (`c61acfef1`, 2026-11-15),
except the scheduler, where only the line moved. The repo returned 404 when re-fetched in December,
so code after 2026-11-15 is **not checked**. Nothing was run against a database, a network or a
screen.

| Sohail's quality check needs | What the product has | Verdict |
|---|---|---|
| Rule checks before publishing | Length limits, prohibited patterns (including "free trial", "discount" and dollar amounts), link count, em dash, strategy and sign-off rules (`openclawQualityGateAgent.ts:19`, `:65-130`) | **Exists, for outreach replies** |
| Runs reliably, on schedule | `OpenclawQualityGate` every 30 minutes (`12,42 * * * *`) and `SkoolQualityGate` (`11,31,51 * * * *`); `aiOpsScheduler.ts:274` and `:285` at `c61acfef1` | Exists |
| Checks marketing assets: captions, quote cards, reel text, CTA and link | Input is stored outreach responses only. No path accepts an arbitrary asset | **Missing** |
| PASS / NEEDS EDIT / ESCALATE, with the offending phrase and a fix | Approve or reject only (`approved: score >= 70 && reasons.length === 0`, `:130`). Reasons are listed but no fix is suggested | **Partly** |
| Campaign-specific rules (e.g. Weekly Live's no zero-price wording) | One fixed rule set in code (`QUALITY_CRITERIA`), not per campaign | **Missing** |
| A person sees the verdict and its reasons | The Outreach screen only says the gate "reviews, approves, and posts automatically" (`TaskQueueSubTab.tsx:224`). No screen shows rejection reasons | **Missing (no screen)** |
| A human approves; the gate never publishes | For Medium, Dev.to and Hashnode the gate approves **and** queues for posting with no human (same line) | **Conflicts** with Sohail's checkpoint |

**What the fork means.** `partly` sends this capability to stage 3, `L0-ASK-FOR-A-SCREEN`
(`platform_owed`). The product does part of the job, and whether that part is enough isn't the
builder's to settle. Ali owes a screen or a ruling. The next record
(`20-what-is-missing.md`) should name the screen and its route: somewhere to submit an asset and see
its PASS / NEEDS EDIT / ESCALATE verdict with reasons. It should also ask for a ruling on whether
the gate may keep auto-approving posts on those three platforms. It should not be a scope sheet:
most of this already exists. While that waits, the next candidate in Sohail's order (Skool
community question detection) can start, as the stage instructions say.
