# 30 · Tested the screen: Platform-native reply drafting

**Story:** `marketing.CAP.social_signal_discovery.L2-IN-THE-APP` · **Stage:** do it in the app (`screen_built`)
**Capability picked at L0-CHOOSE:** Platform-native reply drafting ([`00-chosen.md`](00-chosen.md))
**Step 1 run log:** [`40-doing-it-by-hand.md`](40-doing-it-by-hand.md)
**Accountable human:** Sohail Syed · **Builder:** Sarbjit Kaur
**Status:** `RECORDED AS A GAP`. Ali declined the fix on 2026-12-21 (see "Ali's ruling" below), so
step 2 ends here as a named gap. Nothing was submitted, approved, rejected or posted in the product.

> **The task.** Produce the step-1 outcome a second time using only the product: no agent, no script,
> no direct database edit. If that can't be done, write down the exact step that made it impossible,
> as a named gap.

---

## The route through the product

| # | Step | Where | What happened |
|---|---|---|---|
| 1 | Find the outreach screen | `/admin/intelligence` (as documented) | Redirected my login to `/admin/dashboard`. No sidebar link |
| 2 | Find it another way | Marketing → Performance → **AI outreach** (`/admin/marketing/performance?tab=outreach`) | Opened |
| 3 | Look for drafts to work from | AI outreach → Task Queue | **0 drafts** (Automated 0, Manual Action 0): "signals will appear once the Market Signal agent runs". Conversation Replies: none |
| 4 | Look for any activity | AI outreach → Dashboard | "No engagement events yet" |
| 5 | Check the settings | AI outreach → Settings | Require Manual Approval **ON**. Auto-Post (Dev.to, Hashnode, Discourse) **OFF**. Platform Readiness: **"Failed to load platform status"** |
| 6 | Check Reddit and Facebook posting | Settings → Reddit, Facebook Groups ("Browser Auto-Post") | Cookie-paste forms with no "connected" indicator. **Can't tell from the screen whether a session is saved** |
| 7 | Put the step-1 signal into the product | AI outreach → **LinkedIn Tools → submit a URL** | **Stopped here. Not submitted.** See the named gap |

Steps 1 to 6 were read-only: only tabs and section expanders were clicked.

## The named gap

**Gap: putting a Reddit signal into the product can't be done safely, because a Reddit draft can be
approved and queued to post with nobody clicking Approve.**

- **Trying to do:** re-run signal 1 (the r/AiAutomations post) in the product, so the product drafts
  a reply I can compare with mine.
- **Which page:** AI outreach → LinkedIn Tools → submit a URL. It's the only in-product way to hand
  the product a post. It creates a signal and a "generate reply" task
  (`LinkedInToolsSubTab.tsx:87` → `POST /api/admin/openclaw/signals/submit`, `openclawRoutes.ts:969-1014`).
- **What would happen instead** (from reading the platform code at `c61acfef1`, 2026-11-15; not run):
  1. A reddit.com URL is classed as `reddit` (`openclawRoutes.ts:875`), an auto-posted platform
     (`API_POSTING` by browser, `openclawPlatformStrategy.ts:65`), not a hand-posted one like Hacker
     News or Quora.
  2. For auto-posted platforms, the drafting step approves a draft that passes the quality check and
     creates a posting task itself (`openclawContentResponseAgent.ts:133-161`).
  3. The Settings switch "Require Manual Approval" saves `require_approval`
     (`SettingsSubTab.tsx:123`), but the drafting step never reads it: its config reads are tone and
     length only (`openclawContentResponseAgent.ts:28-29`). The per-platform approval rule,
     `shouldAutoApprove`, is imported (`:5`) and never called.
  4. Whether the post would actually go out depends on a saved Reddit session and on the task
     runners, which the screen can't show (step 6) and Platform Readiness fails to load (step 5).
- **Why I stopped:** Ali's instruction was not to approve anything until Auto-Post was confirmed off.
  This path could post under Ali's name without an approval at all. Sohail referred the question to
  Kes, and Kes referred it to Ali.

**Can the capability be completed in the product today? Not safely.** The product has the parts
(a submit box, a drafting step, a queue with Approve and Reject), but it had no drafts of its own,
and the one way to give it a signal could skip the human approval for Reddit.

### Ali's ruling (2026-12-21, 11:22 AM CST)

The change request ("Require Manual Approval isn't checked; Reddit drafts may auto-post", id
`6dbbdb52-9e69-446e-9392-4f260d3d273d`, [Basecamp ticket](https://app.basecamp.com/3945211/buckets/24865175/todos/10626887887))
was **declined**. Ali's words: *"Start with something basic. This is more advanced. There is so much
functionality built into the Marketing app. You guys should focus on replacing the app he's using to
send out all his updates."*

What that means for this step:
- **Recorded as a named gap, not run.** No signal was submitted on Reddit or on a hand-posted
  platform. The Hacker News alternative was not approved, so it was not tried.
- **The approval gap stays open.** No fix to the drafting step is planned, and nobody has confirmed
  whether Reddit posting is off in production. Anyone picking this story up again must not submit a
  Reddit (or Facebook Groups) URL through LinkedIn Tools until that is settled.
- **Work moves elsewhere.** Per Ali, effort goes to replacing the app used to send out updates,
  not to deeper work on this capability.

## Step 1 (by hand) compared with the app route

| | By hand (step 1) | In the app (step 2) |
|---|---|---|
| Finding a signal | Searched Reddit, Hacker News and Dev.to myself. 1 real signal in about 50+ min | Depends on the Market Signal agent, which hadn't run: 0 signals |
| Reading the thread | Read all comments; found the real need in the poster's follow-up | Drafting reads the signal's title and excerpt (not verified that it reads comments) |
| Writing the reply | 5 sentences, no pitch, nothing claimed that can't be backed up | Not reached: no draft produced |
| Platform rules | Applied by me from the cheat sheet; I got the sign-off wrong | Applied automatically (`enforceSignOff`) |
| Human approval | I was the approval. Nothing posted | Approve button exists, but for Reddit the drafting step can approve by itself. The Require Manual Approval switch isn't checked |
| Posting | Never, by design | Possible by browser with a saved session; state unknown |
| Getting to the screen | n/a | Documented route redirected; reachable another way |

**Every difference, in one line each:**
1. The product had no signals or drafts; by hand I found one myself.
2. The documented screen redirected; the working route is Marketing → Performance → AI outreach.
3. The product applies the sign-off and link rules reliably; by hand I made a mistake.
4. By hand, a person approved everything (nothing posted). In the product, Reddit drafts can skip
   approval, and the approval switch on screen doesn't control that.
5. The product can't show whether Reddit or Facebook posting sessions are set up; Platform Readiness
   fails to load.
6. Not tested: whether the product's draft would catch the real need hidden in the comments, as I did.
