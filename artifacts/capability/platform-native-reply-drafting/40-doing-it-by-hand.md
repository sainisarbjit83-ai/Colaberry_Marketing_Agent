# 40 · Doing it by hand: Platform-native reply drafting

**Story:** `marketing.CAP.social_signal_discovery.L1-BY-HAND` · **Stage:** do it by hand (`by_hand_pending`)
**Capability picked at L0-CHOOSE:** Platform-native reply drafting ([`00-chosen.md`](00-chosen.md))
**Accountable human:** Sohail Syed · **Builder:** Sarbjit Kaur · **Status:** done by hand once, end to end (1 reply written, 0 posted)

> **Ground rules for this run (Ali, 2026-12-15).** Review real drafts in the Outreach tab. **Do not
> click Approve** on any draft until Sohail confirms Auto-Post is off: Approve queues a real post.
> **Do not click Reject** either: it marks the signal `skipped` and drops it. Nothing written here is
> posted anywhere. Every reply below stays in this file.

> **Why reply drafting runs on this story.** The board's L1 to L4 steps are written for buying-signal
> discovery, but Ali's ruling made reply drafting the pick. This run does step 1 by hand for reply
> drafting, as Ali directed: real signals in, a reply written by hand out.

---

## The run at a glance

| | |
|---|---|
| Date(s) | 2026-12-17 to 2026-12-21 |
| Total elapsed time | About 50 min logged (Reddit 30, Hacker News 20), plus the Dev.to search (time not recorded) |
| Platforms searched | 3: Reddit, Hacker News, Dev.to |
| Real signals found | **1** (Reddit, 1 in 8 posts looked at). Hacker News: 0. Dev.to: 0 |
| Replies written by hand | 1 |
| Posted | **0** (by design) |
| Product drafts compared | 0 (the product's queue was empty) |
| Auto-Post confirmed off by Sohail? | Not recorded yet. The Settings screen showed it OFF on 2026-12-17 |

## What the recorded workflow says, as a claim to test

From the product (`openclawContentResponseAgent.ts`, `openclawPlatformStrategy.ts`, read at
`c61acfef1`):

1. A signal arrives (a public post where a buyer is asking something Colaberry answers).
2. Choose the tone and the platform strategy.
3. Write a reply that fits the platform's rules (cheat sheet below).
4. Add the sign-off if the platform needs one.
5. Check it against the quality rules (length, banned phrases, no em dash, link rules).
6. It lands as a `draft` (or `ready_for_manual_post` on Quora, Hacker News, LinkedIn comments and
   Skool) for a person to approve.

## What the product had to work from (screen check, 2026-12-17)

Before writing anything by hand, I opened the product's outreach screen to find real drafts, as Ali
directed. Read-only: nothing was clicked except tabs and the section expander.

**Getting there was the first obstacle.** `/admin/intelligence`, where the Outreach tab is
documented, redirected my login to `/admin/dashboard`. The sidebar has no Intelligence link. The
same screen is reachable at **Marketing → Performance → AI outreach**
(`/admin/marketing/performance?tab=outreach`).

| Where | What it showed |
|---|---|
| Task Queue (All Statuses) | Automated **0**, Manual Action **0**: "No automated responses yet - signals will appear once the Market Signal agent runs" |
| Task Queue → Conversation Replies | "No conversation replies in queue" |
| Dashboard → Engagement Monitor | "No engagement events yet" |
| Settings → Platform Readiness | "Failed to load platform status" |
| Settings → Require Manual Approval | ON |
| Settings → Auto-Post (Dev.to, Hashnode, Discourse) | OFF (as displayed. Sohail has not confirmed it yet) |
| Settings → Facebook Groups, Reddit | Each labelled "Browser Auto-Post", a separate setting from the switch above |
| Admin Dashboard | Scheduler "Unknown", Agent Fleet "Unavailable" |

**So there were no real drafts to review.** The product has produced zero drafts, replies or
engagement events, which is consistent with the signal agent not running. The replies below are
written by hand from public posts I found myself, and "The product's draft" is "none, queue empty".

## Platform rules cheat sheet

| Strategy | Platforms | Links? | Sign-off |
|---|---|---|---|
| `PASSIVE_SIGNAL` | reddit, quora, hackernews, facebook_groups, linkedin_comments, skool | **None**, not even helpful resource links | `- Ali Muwwakkil (ali-muwwakkil on LinkedIn)` |
| `HYBRID_ENGAGEMENT` | twitter, bluesky, devto, hashnode, discourse, producthunt | Not to lead with. A link is only for later stages, once interest is confirmed | `- Ali Muwwakkil (ali-muwwakkil on LinkedIn)` |
| `AUTHORITY_BROADCAST` | linkedin, youtube | Allowed (our own posts) | **None** (the product strips it) |

Also: no pitch for a cohort, training or class; no prices, "free trial" or "discount"; no em dashes.
Skool moderators flag any pitch language.

---

## Signal 1

- **Platform / strategy:** reddit, r/AiAutomations / `PASSIVE_SIGNAL` (no links, no pitch, sign-off required)
- **Link to the original post:** https://www.reddit.com/r/AiAutomations/comments/1ynptbt/who_offers_end_to_end_support_for_becoming_an_ai/
- **What the person is actually asking (one line):** On the surface, "who offers end-to-end support for becoming an AI-native enterprise?" What they really need, from their own follow-up comment: "figuring out how to add that into my workflow so that it gives me ROI."
- **Time taken:** about 30 min (searching, reading the thread, writing the reply)
- **Posts skipped before this one:** 7, so this was 1 real signal out of 8 posts looked at

**Worth replying to?** Yes, because it's a real question, two days old and active (13 upvotes,
27 comments), on the problem Colaberry works on. Fit is **medium**: "my workflow" suggests a smaller
business owner rather than an enterprise AI leader.

**The product's draft:** none, the queue was empty.

**My reply, written by hand:**

```
Moving toward an AI-native business is about more than adopting AI tools; it requires understanding where they can actually improve existing workflows. I'd start by identifying a few repetitive or time-consuming business processes and evaluating which ones could benefit from AI automation. Then test one use case, measure the time saved or improvement in results, and use those findings to decide what to expand next. It's also important to involve the people who will use these solutions so that AI becomes part of their daily work rather than another tool sitting unused.

- Ali Muwwakkil (ali-muwwakkil on LinkedIn)
```

*Sign-off corrected on review: my draft ended "-Ali Muwwakkil", missing the space and the
"(ali-muwwakkil on LinkedIn)" part the rule requires. The product adds it automatically
(`enforceSignOff`).*

**Judgment calls I made, and what I based each one on:**
- **No company names and no offer of services.** The thread is asking for practical guidance, and
  `PASSIVE_SIGNAL` allows no pitch.
- **I focused on workflow integration and measurable ROI**, because those are the poster's main
  concerns in their follow-up comment.
- **I kept it practical and conversational**, so it wouldn't read like an advertisement.
- **I didn't claim personal enterprise implementation experience or invent customer success
  stories.** Other commenters cited case studies, but the reply goes out under Ali's name, so I
  wrote nothing I can't stand behind.
- **I answered the real need, not the literal question.** They asked for vendor names, but
  `PASSIVE_SIGNAL` forbids naming companies (Colaberry included) or linking. So the reply gives
  neutral advice on getting ROI from one workflow instead. A keyword rule would only see "who
  offers…" and would either pitch or skip.
- **I read the thread before writing.** Vendors were already pitching ("carry forward our
  conversation in DM", "book a free audit"), so the useful gap was advice with no pitch. The
  product's draft step reads the signal (title, body), not the comments, so it would miss this.
  This isn't verified against the code. It's an observation to check in step 2.
- **The fit is medium, and I replied anyway.** The buyer may be a small business, not an enterprise.
  I kept it because the question is the one Colaberry answers, and I noted the doubt rather than
  guessing.

**What was harder than expected:** Telling apart someone looking for AI tools from someone looking
for help changing how their business actually runs. This post is the second kind, so the reply had
to be about business processes and measurable results, not tools. And getting the sign-off exactly
right by hand: I got it wrong on the first try.

**Mine compared with the product's:** No product draft existed to compare against (queue empty).
Step 2 should compare this reply with what the product generates for the same post.

---

## Search that found nothing: Hacker News

- **Platform / strategy:** hackernews / `PASSIVE_SIGNAL` (and `HUMAN_EXECUTION`: never auto-posted)
- **Searched:** `https://hn.algolia.com/?q=Ask%20HN%20AI%20team&type=story&sort=byDate`
- **Result:** **no real signal found.** Nothing where a leader or team was asking how to bring AI
  into their organization.
- **Time spent:** about 20 min, for no usable signal (posts looked at: not counted)
- **Judgment call:** I stopped rather than force a weak post into a signal. A reply to something
  that isn't a buying question would be noise under Ali's name.

## Search that found nothing: Dev.to

- **Platform / strategy:** devto / `HYBRID_ENGAGEMENT` (no leading with a link, sign-off required)
- **Searched:** `#discuss AI team`, `AI adoption team`, `engineering manager AI` and `AI leadership`,
  newest first (`https://dev.to/search?q=...&sort_by=published_at&sort_direction=desc`)
- **Result:** **no real signal found.** No post where someone asked for help bringing AI into their
  team or company. Results were tutorials, tool lists, launches and opinion pieces.
- **Time spent:** not recorded (time-boxed at 30 min)
- **Judgment call:** same as Hacker News. I didn't force a tutorial or essay into a signal.

---

## Where the real work differed from the recorded workflow

**At least one is required.** Something harder, slower, more ambiguous or simply missing from the
six steps above. For example, a post that was not really a buying signal, a rule that didn't fit,
or an answer that needed knowledge the product doesn't have.

1. **There were no drafts to review.** The recorded workflow starts with "a signal arrives" and
   ends with a draft for a person to approve. On 2026-12-17 the product had 0 signals turned into
   drafts, 0 conversation replies and 0 engagement events, and its platform status failed to load.
   Step 1 of the workflow never happens on its own today.
2. **The documented screen wasn't where the docs say, for my login.** `/admin/intelligence`
   redirected to the Dashboard. The screen is reachable from Marketing → Performance → AI outreach.
3. **The literal question and the real need differ.** Signal 1 asked "who offers this?", but the
   poster's follow-up showed the real need was ROI from workflow integration. Only reading the
   comments revealed it. The workflow's "a signal arrives" treats the post as the whole input.
4. **The sign-off is easy to get wrong by hand.** I wrote "-Ali Muwwakkil" instead of the required
   "- Ali Muwwakkil (ali-muwwakkil on LinkedIn)". That's a mechanical step a rule does better than a
   person.
5. **Real buying signals are rare, and finding them is most of the work.** Across three platforms,
   one real signal: Reddit 1 in 8, Hacker News 0 in about 20 minutes, Dev.to 0. The workflow starts
   at "a signal arrives" and spends its effort on writing. By hand, writing the reply was the quick
   part; finding a post worth answering took most of the time, and two of three platforms gave
   nothing for this question.

## Mechanical or judgment?

Step 3 (the tool request) argues from this split.

| Step | Mechanical (a rule could do it) | Needs judgment (a person decided) |
|---|---|---|
| Deciding the post is worth a reply | Filtering out ads, news, tutorials, job posts | **Yes.** Is it a real question, from a real buyer, that Colaberry can help with? 1 in 8 on Reddit |
| Finding the real need | | **Yes.** Signal 1's real need was only in the poster's follow-up comment, not the post |
| Picking tone and strategy | **Yes.** The strategy follows from the platform (cheat sheet) | Tone: a little (thread full of vendors, so plain and non-salesy) |
| Writing the reply | | **Yes.** What to say, what not to claim under Ali's name |
| Applying link and sign-off rules | **Yes.** I got the sign-off wrong by hand; the product's `enforceSignOff` does it every time | |
| Checking quality | Length, banned words, links, em dashes | Whether it reads like an ad |

## What was annoying

- Most search results are noise: vendors, tutorials and news. Searching is slow and mostly comes up
  empty.
- The documented screen redirected my login, and there was no sidebar link to the real one.
- The product had nothing to show (0 drafts, platform status failed to load), so there was no
  product draft to learn from or compare against.
- Getting an exact sign-off right by hand.

## Verdict

**Yes, the job can be done end to end by hand, once, on real input.** I found a real buyer
question on Reddit, read the thread to find the real need (ROI from workflow integration, not a
vendor list), and wrote a reply that follows the platform's rules, makes no pitch, and claims
nothing that can't be backed up. Nothing was posted. The run also showed where the effort really
goes. Writing was quick. Finding a real signal was slow and rare: 1 in 8 posts on Reddit, and
nothing on Hacker News or Dev.to. Deciding whether a post is worth answering, and what the person
really needs, was the judgment-heavy part. The sign-off and link rules were the mechanical part,
and the one I got wrong. The product had produced no drafts to compare against, so step 2 (doing it
in the app) should check whether the product finds and drafts for posts like signal 1 at all, once
its signal agent runs.
