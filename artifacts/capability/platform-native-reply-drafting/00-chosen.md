# 00 · Chosen: Platform-native reply drafting

**Story:** `marketing.CAP.social_signal_discovery.L0-CHOOSE` · **Stage:** 1 of 8 (`proposed`)
**Candidate:** "Platform-native reply drafting" (board id `af918a64-36b6-4c31-a985-7acae594e6ed`)
**Matrix capability:** `marketing.outreach_reply_drafting` (implementation state: `implemented`)
**Accountable human:** Sohail Syed · **Builder:** Sarbjit Kaur, with Claude Code · **Date:** 2026-12-17
**Validation state:** `draft`. This record sends nothing and authorizes nothing. No tool, permission,
agent setting or autonomy level was changed, and no draft was approved or rejected.

> **This replaces the 2026-12-15 pick.** The earlier record,
> [`deterministic-pre-publication-quality-gate/00-chosen.md`](../deterministic-pre-publication-quality-gate/00-chosen.md),
> is superseded. Ali's ruling on change request `9c19a14b-275d-4b76-8809-ec24fce1cd53`
> (12:24 PM CST on 2026-12-15): "Pick Platform-native reply drafting and switch your L0-CHOOSE
> record. This replaces the earlier order; the quality gate comes later."

---

## The list of four

These are the board's `marketing` candidates, from `.colaberry/agent-domain.json` (synced 2026-12-09).
The platform labels all four `research`.

| # | Candidate | Board source | Where it stands now |
|---|---|---|---|
| 1 | **Platform-native reply drafting** | `research` | **Chosen.** Ali's ruling, 2026-12-15 |
| 2 | Deterministic pre-publication quality gate | `research` | Comes later (Ali). Was Sohail's first pick |
| 3 | Skool community question detection | `research` | Waits its turn |
| 4 | Outreach signal triage | `research` | Held back. Ali: "that is a second job" |

## The choice

**Chosen: candidate 1, "Platform-native reply drafting".** It came from the `research` source on
the board's list. Ali (`owner`) chose it, and his ruling replaces the order he approved earlier from
Sohail Syed (`manager`).

**Why this one before the other three.** Ali ruled on it directly, and his ruling replaces the
earlier order. It's also the candidate the product already covers best. The matrix records it as
`implemented`. The product already writes drafts, and the Outreach tab shows them with Approve and
Reject buttons. So the next step is to use the existing screen on real drafts rather than to ask
for a new one. That's the fastest way to learn whether the job is really done. The quality gate
needs a screen and a ruling from the platform first (stage 3), so starting there means waiting.
Question detection waits its turn. Outreach signal triage stays held back by agreement.

## Front door: does the product already do it?

**Answer: `in_app`.** The product writes reply drafts for each signal, and the Outreach tab's Task
Queue lists them with Approve and Reject buttons.

**Matched feature:** the OpenClaw content response agent, `runOpenclawContentResponseAgent` in
`backend/src/services/agents/openclaw/openclawContentResponseAgent.ts:21` ("Creates draft responses
pending admin approval", `:18`), reviewed in the Outreach tab's Task Queue
(`frontend/src/components/admin/intelligence/tabs/openclaw/TaskQueueSubTab.tsx:301-316`).

Checked by reading the platform repo
(`ColaberryIntern/ColaberryEnterprise_AI_LeadershipAccelerator`) in a local clone. The line numbers
are from its last fetched `origin/main` (`c61acfef1`, 2026-11-15). `git diff b058da6 c61acfef1`
on these files is empty. The repo returned 404 in December, so code after 2026-11-15 is **not
checked**. Nothing was run against a database, a network or a screen.

| Reply drafting needs | What the product has | Verdict |
|---|---|---|
| Write a draft reply to a signal | Writes an `openclaw_responses` row with `post_status: 'draft'`, or `'ready_for_manual_post'` on human-execution platforms (`openclawContentResponseAgent.ts:107`) | **Exists** |
| Fit the platform's rules | Sign-off is enforced per platform (`enforceSignOff`, `:76`). The draft is checked against the strategy and link rules from `openclawPlatformStrategy.ts` (imported at `:5`) | Exists |
| A person sees the draft | Task Queue lists responses with status filters (`TaskQueueSubTab.tsx:207-210`). The detail view is `ResponseDetailModal.tsx` | **Exists (screen)** |
| A person approves or rejects | Approve and Reject buttons on each `draft` row (`TaskQueueSubTab.tsx:301-316`) and in the detail view (`ResponseDetailModal.tsx:286-287`) | **Exists (screen)** |
| Approving doesn't post by itself | **It does.** Approve sets `approved` and creates a `post_response` task (`openclawRoutes.ts:336-361`) | **Risk.** See below |
| Rejecting is harmless | Reject sets `removed` and marks the signal `skipped` (`openclawRoutes.ts:364-375`) | Not harmless: the signal is dropped |
| No posting without a person | Drafts that pass the quality gate on API-posting platforms are approved and queued for posting **with no human click** (`openclawContentResponseAgent.ts:133-161`) | **Conflicts** with a human checkpoint |

**Safety before using the screen.** Ali's instruction: review real drafts, but **don't click
Approve on any draft until Sohail confirms Auto-Post is off**. The code shows why. Approve queues a
real post. The Settings tab's "Auto-Post (Dev.to, Hashnode, Discourse)" switch turns
`OpenclawBrowserWorkerAgent` on or off (`SettingsSubTab.tsx:129-133`, `:309-313`). Whether turning
it off stops every queued `post_response` task on every platform is **not checked**. Reject drops
the signal, so it shouldn't be used as a test click either.

**What the fork means.** `in_app` sends this capability to stage 4, `L2-IN-THE-APP`
(`screen_built`): go and use the existing screen on real drafts. Record what was done, what worked
and what didn't in `30-tested-the-screen.md`. It doesn't go to the scope sheet, and it doesn't wait
on the platform for a screen. Until Sohail confirms Auto-Post is off, the work in the screen is
reading and judging drafts only.
