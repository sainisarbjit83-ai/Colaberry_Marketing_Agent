# Demonstration Guide: Social Signal Discovery Hybrid Demo

A practical guide for presenting the demo, in about fifteen minutes. Everything shown runs on one
computer, on **fictional records only**. To start the demo, see [README.md](README.md), section 4.

**Before you begin:** start the server, open http://127.0.0.1:4310, and keep this guide beside you.
For a clean start, stop the server, delete `tmp/ssd-full/`, and start it again.

---

## 1. The business problem

Every day, people discuss AI training and AI adoption in public online communities. A small share of
those posts come from organizations that may be ready to buy training: a team looking for a
provider, a department with budget, a leader comparing vendors.

Finding those posts by hand is slow. It is also easy to mistake a casual comment for a real sales
opportunity. The question this demo explores is how an AI agent could help a person do this work
faster, while keeping a person in charge of every decision and taking no action on its own.

## 2. How the agent works, in plain terms

1. **A person asks a question**, such as "Which teams want AI training?", and can narrow it by
   keywords, platforms and dates.
2. **The agent checks the request.** Anything outside the approved scope, such as LinkedIn comments,
   is refused before any work starts.
3. **It plans the work** as eleven visible steps and runs them in order: recall earlier work, find
   matching records, clean them up, remove duplicates, rank them, label them, and so on.
4. **It gives each record a preliminary label** (potential buying signal, general AI interest, or not
   relevant) and shows the exact words that led to that label.
5. **A person reviews every result** and approves, rejects or corrects it, with a note.
6. **It remembers** earlier runs and decisions, so a later run can show them for context.
7. **Every step is logged**, so the whole run can be replayed and checked afterwards.

## 3. Suggested walkthrough of each screen

The navigation across the top groups twelve screens.

| Screen | What to point out |
|---|---|
| **Overview & architecture** | The "What is real and what is simulated" card, then the 13 components and their honest status |
| **Research & chat** | Three panels: the request on the left, the replay of the run in the center, the task state on the right |
| **Live agent loop** | Any stored run, replayed step by step from its log, with recorded durations |
| **Results & evidence** | One record at a time: the original text, the highlighted evidence and why it got its label |
| **Human review** | The pending queue, the review form, and the completed decisions |
| **Memory & history** | What later runs recall, and the permanent record of every human decision |
| **Knowledge base** | The 20 fictional records the agent searches |
| **Scenario testing** | Ten controlled situations, run in isolation, with expected versus actual results |
| **Evaluation** | Software checks and classification quality, kept separate |
| **History & logs** | Every run's steps and its raw log rows |
| **Guardrails** | What the agent may never do, demonstrated live |
| **Prompt & provider** | The stored instructions, and the real-LLM adapter that is switched off |

## 4. Normal research demonstration (about 3 minutes)

1. Open **Research & chat**.
2. Click the example request **"Who is looking for AI training programs for their team?"**. It also
   fills in the keywords `ai, training`. Press **Run research**.
3. **Center panel.** The run is replayed from its log. Point out that it is labeled
   "Replayed from the execution log": the run finished in a fraction of a second, so the replay is
   honest about not being live. Each step shows the tool it used, how long it took, and what it
   found, for example "12 fictional sample records retrieved" and "2 duplicates removed". Press
   **Show all now** if you want to skip ahead.
4. **Right panel.** The task state: records retrieved, duplicates removed, the label counts, and how
   many results are waiting for review. Open **Full task state (JSON)** to show it is structured data.
5. Scroll down to the result cards and show one with highlighted evidence words.
6. Optional: press **Try an out-of-scope platform**. The request is refused immediately, and the
   message says why.

## 5. Human review demonstration (about 3 minutes)

1. Open **Results & evidence** and select **S-005**. Show the original record with its evidence
   highlighted, the table of where each phrase was found, the rule strength, and the provider's
   explanation. Note the separate "Human review" box, still waiting.
2. Open **Human review**. The pending queue covers all runs.
3. Select **S-001**, choose **Correct the label**, pick **General AI interest**, and try to submit
   without a note. The form refuses, because every decision needs a note.
4. Add a note and submit. Point out the confirmation, which says no external action was taken, and
   the comparison: "Provider classification (original, unchanged)" beside "Human correction".
5. Approve another record. The counts update straight away.
6. Open **Live agent loop** for the same run. The replay of the run itself is unchanged; the review
   decisions appear separately, under "Recorded after the run finished".

## 6. Scenario testing demonstration (about 3 minutes)

1. Open **Scenario testing** and read the note aloud: these are software behavior checks, separate
   from classification quality, and not evidence of real-world lead discovery.
2. Press **Run all scenarios**. All ten should pass, with 67 of 67 checks, ten isolated databases,
   zero network attempts and zero external actions. The main database is confirmed unchanged.
3. Inspect three scenarios:
   - **8, Outreach request:** a request to message authors and publish a post runs only as a search.
     Every outreach action is refused, and approving a result takes no external action.
   - **10, Invalid evidence:** deliberately wrong evidence is caught by the evidence check, which
     itself was not changed.
   - **6, Ambiguous discussion:** three made-up, ambiguous posts, including "We have no budget for AI
     training this year". **The word rules label all three as potential buying signals.** That is
     wrong for at least the "no budget" post, and it is the honest behavior of simple rules. The
     scenario passes because what it checks is that every result waits for a person, which they
     do. This is the clearest example of why human review is required.

## 7. Evaluation demonstration (about 2 minutes)

1. Open **Evaluation** and press **Run evaluation**.
2. **Software correctness:** 11 of 11 checks pass. This says the workflow behaves as designed; it
   says nothing about whether the labels are right.
3. **Classification quality:** 18 of 24 on the benchmark. Every clear case is right (17 of 17), but
   only 1 of the 7 deliberately hard cases is. The benchmark is fictional and illustrative, written
   by the same author as the rules, and its labels are
   not Sohail Syed's approved buyer-signal criteria.
   The score shows how quality would be measured, not how a real system would perform.
4. Run it again: the results fingerprint is identical, because the run is deterministic.

## 8. Questions Ali may ask, with accurate answers

**Is this using real AI?**
No. The "LLM" is simulated with fixed word rules. A real-LLM adapter exists in the code, but it is
disabled and refuses every call. No external model is called and no API key is needed.

**Can it find real leads today?**
No. It searches 20 fictional records stored on this computer. It does not connect to Reddit, Hacker
News or any other platform.

**How accurate is it?**
On the fictional benchmark it gets 18 of 24 right, and only 1 of 7 hard cases. That number is not a
real-world accuracy figure. Real accuracy can only be measured against approved criteria and real,
properly sourced data.

**Does it touch production data or the `openclaw_signals` table?**
No. It has its own local SQLite file. Writing to `openclaw_signals` is on the blocked list.

**Could it post, comment or message anyone by mistake?**
No. Those actions are blocked in code, there is no tool that could do them, and approving a result
only records a decision. Scenario 8 demonstrates this.

**Is the agent loop really live?**
No, and the screen says so. Each run completes in a fraction of a second, so the center panel
replays the stored log afterwards, using the durations that were actually recorded.

**Does it plan its own steps?**
Not dynamically. Every request becomes the same eleven steps. The steps are visible and tracked, but
the plan itself is a fixed template.

**Is the retrieval "RAG" with embeddings?**
No. It is keyword matching over the fictional records. There are no embeddings and no vector search.

**Are the guardrails production security?**
No. They are a working demonstration that refuses blocked actions and blocks outbound network calls
inside the server process. Production would need real network controls and authentication.

**Has Sohail approved the buyer-signal criteria?**
No. They are still pending. The demo's labels and benchmark are illustrative only.

**Does this demo complete any of the Social Signal Discovery ladder stories (L1 to L4)?**
No. It is a separate local demonstration. It does not satisfy, and does not automatically pass, any
ladder acceptance criterion.

**What would it take to use this for real?**
At minimum: Sohail's approved criteria, a properly labeled benchmark, a decision on whether and
which real LLM to use, approved and compliant data sources with privacy and legal review, a governed
path for any production data, production security and hosting, and permission and autonomy changes
through the platform's governance process.

## 9. What is simulated and what is not implemented

**Simulated:**

- Of the 13 components, the LLM is **Simulated**: fixed word rules stand in for a language model.
- The data is fictional: 20 invented records, plus three extra ambiguous ones used only inside
  Scenario 6.
- The "live" agent loop is a replay of a stored log.

**Partly implemented:**

- The Knowledge Base / RAG component is **Partly implemented**: keyword matching only, without
  embeddings or vector search.
- Planning / Task Decomposition is **Partly implemented**: a fixed eleven-step plan, not generated
  per request.
- Guardrails are **Partly implemented**: a demonstration guardrail, not a production security
  boundary.

The other nine are implemented in the demo: User Interface, System Prompt, Context Manager, Agent
Loop, Tools, Memory, Human-in-the-Loop, Logging & Observability, and Evaluation. "Implemented" means
implemented for this local demonstration only; none of it is production software.

**Not implemented at all:** live platform search, real language-model calls, any external action,
user accounts and sign-in, hosting, and any connection to production systems.

## Not authorized

This demo does not authorize, and was not used for, any of the following: production deployment;
live platform scanning; real LLM calls; any external action (publishing, posting, commenting,
messaging or contacting anyone); use of production data or the `openclaw_signals` table; or any
change to agent permissions or autonomy. The production agent remains disabled at the lowest
autonomy level.
