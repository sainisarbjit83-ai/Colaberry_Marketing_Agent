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

- [ ] One candidate was chosen from a list of four, and the record names which of the four sources it came from.
- [ ] The choice is written down with one paragraph saying why this one before the other three.
- [ ] The candidate was run past the product front door and the answer is recorded as one of in_app, partly, api_only or not_built, with the feature it matched when it matched one.

When every box above is ticked, stop and show the demo.

## Where this stands (2026-12-09)

**No box is ticked. The pick is waiting on Ali and Sohail.**

- The 2026-12-07 pick, "stored-signal-answers", is **superseded**. It was never on the board's list, which was empty at the time. Record: [`artifacts/capability/stored-signal-answers/00-chosen.md`](../../artifacts/capability/stored-signal-answers/00-chosen.md).
- The board's `marketing` list now holds four candidates. The platform labels all four `research`:
  1. Deterministic pre-publication quality gate
  2. Outreach signal triage
  3. Platform-native reply drafting
  4. Skool community question detection
- Ali (reply to Sarbjit's 2026-12-01 email): the direction is **Sohail Syed's call**. Agree the first three single tasks with him, in order. A single task is one input, one output, one judgment, no branching.
- Sohail's proposal (2026-12-03) ranks: (1) content quality checks, which is candidate 1; (2) community lead identification and triage, which covers candidates 4 and 2; (3) social reply drafting, which is candidate 3. His #2 combines two board candidates, so it still needs narrowing to one.
- Open: Sarbjit has asked Ali whether these three can be used for L0-CHOOSE as they are. Once Ali answers and the three are agreed with Sohail, record the pick at that candidate's `artifacts/capability/<slug>/00-chosen.md`, with its front-door answer.
