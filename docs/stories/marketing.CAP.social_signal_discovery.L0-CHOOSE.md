# marketing.CAP.social_signal_discovery.L0-CHOOSE — Public-platform buying-signal discovery · 0.1 · pick one from the list

**Pick one from the list.** Four candidates are on the table. Nobody has checked yet whether the product already does any of them.

You are NOT being asked what you do by hand. You do not hold this job, and a list built from guesses about somebody else's week is how the first attempt at this went wrong.

Four candidates arrive from four places, and each one says where it came from: your own research, the person who actually holds the job, Ali, and suggestions scored against this rung's criteria. Read all four against `marketing.social_signal_discovery` and pick ONE.

Then run your pick past the front door before anything else, because the answer decides which way the path forks. The app may already do it, may half do it, may have the machinery with no screen, or may not do it at all. Those are four different next steps and only one of them is yours to start.

The four candidates are per domain, in parallel, so nobody waits on Ali to begin. Yours are on the `marketing` candidate list.

This step belongs to one capability and runs in its place in the path. A later step opened before its predecessor is finished is the thing the path exists to prevent -- say so and go back rather than working ahead.

**Release:** autonomy:R0 · Legacy migration plan (weeks 0–0)
**Owner:** 
**Blocked by:** nothing — you can start this now

## The requirement this satisfies

_No requirement linked._

## How to build it

This story is human work, not a Claude Code build, and it carries no prompt on purpose.

It is research or a conversation with the accountable manager. Record what you find in the story body. Nothing here authorizes an outbound message: do not send an invitation, and do not record a meeting as booked. A capability stays `draft` until the manager has actually reviewed it, and that review is the output of this story.

## Failure paths you must handle


## Acceptance — your stop condition

Tick each box as it genuinely passes. This file is yours — the platform reads
the same criteria out of `.colaberry/progress.json`, which Claude Code keeps in
step (see the managed block in CLAUDE.md). Ticking something you have not
actually met only misleads you.

- [x] One candidate was chosen from a list of four, and the record names which of the four sources it came from.
- [x] The choice is written down with one paragraph saying why this one before the other three.
- [x] The candidate was run past the product front door and the answer is recorded as one of in_app, partly, api_only or not_built, with the feature it matched when it matched one.

When every box above is ticked, stop and show the demo.

## Result (2026-12-17)

Full record: [`artifacts/capability/platform-native-reply-drafting/00-chosen.md`](../../artifacts/capability/platform-native-reply-drafting/00-chosen.md).

- **Chosen:** Platform-native reply drafting, from the board's list of four (the board's source label is `research`). Ali ruled on change request `9c19a14b-275d-4b76-8809-ec24fce1cd53` (12:24 PM CST on 2026-12-15): pick reply drafting, and the quality gate comes later. This replaces the earlier order (quality checks, question detection, reply drafting).
- **Front door:** `in_app`. **Matched feature:** the OpenClaw content response agent (`runOpenclawContentResponseAgent`, `openclawContentResponseAgent.ts:21`), which writes drafts, reviewed in the Outreach tab's Task Queue with Approve and Reject buttons (`TaskQueueSubTab.tsx:301-316`).
- **Safety:** Approve queues a real post (`openclawRoutes.ts:336-361`). Don't click Approve on any draft until Sohail confirms Auto-Post is off (Ali). Reject drops the signal, so it isn't a test click either.
- **Next:** stage 4, `L2-IN-THE-APP`: use the existing screen on real drafts and record it in `30-tested-the-screen.md`.

## Earlier result (2026-12-15, superseded)

Full record: [`artifacts/capability/deterministic-pre-publication-quality-gate/00-chosen.md`](../../artifacts/capability/deterministic-pre-publication-quality-gate/00-chosen.md).

- **Chosen:** Deterministic pre-publication quality gate, from the board's list of four (the board's source label is `research`). Sohail Syed (manager) ranked it first, and Ali approved the order: quality checks, then Skool community question detection, then reply drafting. Outreach signal triage is held back for later.
- **Front door:** `partly`. **Matched feature:** the OpenClaw quality gate (`evaluateResponseQuality`, `openclawQualityGateAgent.ts:65`), which checks outreach replies only, returns approve or reject only, and has no screen showing its verdicts.
- **Next:** stage 3, `L0-ASK-FOR-A-SCREEN` (Ali owes a screen or a ruling). Not the scope sheet.
- The 2026-12-07 pick, "stored-signal-answers", stays superseded. It was never on the list.
