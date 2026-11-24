# Social Signal Discovery: Full Hybrid Demo

A local, working demonstration of how a Social Signal Discovery agent could be built from the
13-component agent architecture. It runs on one computer, uses **fictional records only**, and is
meant for internal review. For a guided presentation, see [DEMO_GUIDE.md](DEMO_GUIDE.md).

> **This is a demonstration, not a lead-generation tool.** No live platform is searched, no real
> language model is called, and nothing is published, posted, commented, messaged or contacted.

---

## 1. What it does

People discuss AI training and AI adoption in public communities every day. A small share of those
posts show an organization that may be ready to buy. Finding them by hand is slow, and it is easy to
over-read a casual comment as a sales lead.

The demo shows how an agent could help, safely:

- take a research question and check that it is in scope;
- plan the work as visible steps and run them in order;
- find matching fictional records, remove duplicates and rank what is left;
- give each record a **preliminary** label, with the exact words that support it;
- put every result in front of a person, who approves, rejects or corrects it;
- remember earlier runs and decisions, log every step, and measure itself honestly.

## 2. What it does not do

| It does not | Why it matters |
|---|---|
| Search any live platform | All 20 records are fictional and stored locally |
| Call a real LLM or any external API | Classification is simulated with fixed word rules |
| Use production data or the `openclaw_signals` table | The demo has its own local SQLite file |
| Identify, profile or contact the authors of posts | No record names a real person |
| Publish, post, comment or message anyone | Those actions are blocked in code |
| Change any agent permission, autonomy level or production setting | The production agent stays disabled at the lowest autonomy level |
| Claim any result is a verified lead or buyer | Every label is preliminary until a person reviews it |
| Represent its benchmark as approved buyer criteria | The labels are illustrative, not Sohail Syed's approved buyer-signal criteria |

## 3. What is real and what is simulated

The same nine statements appear on the Overview screen.

- **The LLM is simulated.** Classification uses fixed word rules. No real language model is called;
  the real-LLM adapter is present but disabled.
- **All records are fictional.** The 20 sample records and the benchmark are invented for this demo.
- **The benchmark score is not real-world accuracy.** It shows how quality would be measured.
- **Scenario tests check software behavior.** They say nothing about lead quality.
- **Retrieval is keyword matching.** There are no embeddings and no vector search.
- **Planning is a fixed plan.** Every request becomes the same eleven subtasks, run in order.
- **Guardrails are demo-grade.** They are not a production security boundary.
- **Human review is local to the demo.** Decisions stay in the local SQLite file.
- **No external action is ever taken.**

## 4. Requirements and starting it

- **Node.js 22.5 or newer** (tested on Node 24). Nothing to install: the demo uses only Node's
  built-in web server, SQLite and test runner, and plain HTML, CSS and JavaScript in the browser.
- **Microsoft Edge** is needed only for the browser tests (they are skipped if it is missing).

From the repository root:

```
node demos/social-signal-discovery-full/server/server.js
```

Then open **http://127.0.0.1:4310** in a browser. The server listens on 127.0.0.1 only, so it cannot
be reached from another computer.

| Option | Effect |
|---|---|
| `--port 5000` (or environment variable `SSD_PORT=5000`) | Use a different port |
| `--memory` | Use a throwaway in-memory database; nothing is kept |
| `--db path/to/file.sqlite` | Use a specific database file |

Node prints a one-line "ExperimentalWarning" about SQLite when it starts. It is harmless; hide it by
adding `--disable-warning=ExperimentalWarning` after `node`.

**To stop the server**, press **Ctrl+C** in the terminal where it is running.

**To start again from a clean state**, stop the server and delete the folder `tmp/ssd-full/`.

## 5. The screens

The top navigation groups twelve screens. Every screen shows the local-demo banner and the provider
status.

| Group | Screen | Purpose |
|---|---|---|
| Research | Overview & architecture | What is real and simulated, a walkthrough, the 13 components and their status |
| Research | Research & chat | Three panels: the request on the left, a step-by-step replay of the run in the center, the task state on the right; full results below |
| Research | Live agent loop | Replay any stored run step by step, rebuilt from its execution log |
| Review | Results & evidence | Why each record got its preliminary label: the original record, the evidence phrases and where they were found, the provider's explanation, and any review |
| Review | Human review | One queue across all runs: approve, reject or correct, with a required note |
| Review | Memory & history | What later runs recall, and the permanent review audit history |
| Review | Knowledge base | The 20 fictional records, searchable |
| Test bench | Scenario testing | Ten scenarios, each in its own isolated in-memory database |
| Test bench | Evaluation | Software checks and benchmark quality, reported separately |
| Test bench | History & logs | Every run's subtasks and its structured log rows |
| System | Guardrails | Allowed and blocked actions, with live demonstrations |
| System | Prompt & provider | The stored system prompt, the active provider and the disabled real adapter |

A note on the "live" replay: a run finishes in a fraction of a second, before the page even receives
the result. The replay is therefore always labeled **"Replayed from the execution log"**. Its pace
is for readability only, each step shows the duration that was actually recorded, and "Show all now"
skips the pacing. Users who prefer reduced motion see every step at once.

## 6. The 13 architecture components

| # | Component | Status in this demo | What it actually does | Limits |
|---|---|---|---|---|
| 1 | User Interface (UI) | Implemented in the demo | Local browser console on 127.0.0.1 with twelve screens | One local user, no sign-in |
| 2 | System Prompt | Implemented in the demo | Versioned instructions stored as configuration, validated and shown in every trace | The simulated provider does not interpret it like a real LLM |
| 3 | Context Manager | Implemented in the demo | Validates question, keywords, platforms, dates and limits; carries results between steps | Excluded platforms are refused |
| 4 | LLM (Brain) | **Simulated** | Deterministic word rules behind a provider interface; a real-LLM adapter exists but is disabled | Demo-only rules; real criteria pending Sohail Syed |
| 5 | Agent Loop (Orchestrator) | Implemented in the demo | Runs subtasks in order; stops on a guardrail block or critical failure | One run at a time |
| 6 | Tools | Implemented in the demo | Six local tools with input and output contracts and permission checks | None can reach a network or publish |
| 7 | Knowledge Base / RAG | **Partly implemented** | Keyword retrieval over 20 fictional records, each traceable to its source | No embeddings or vector search |
| 8 | Memory | Implemented in the demo | Run summaries, processed records and review feedback, recalled by later runs | Local only |
| 9 | Planning / Task Decomposition | **Partly implemented** | Every request becomes eleven visible, tracked subtasks | Fixed plan template, not generated per request |
| 10 | Guardrails | **Partly implemented** | Action allow-list, platform scope, evidence checks, in-process network block | Demonstration guardrail, not a production security boundary |
| 11 | Human-in-the-Loop (HITL) | Implemented in the demo | Approve, reject or correct every result, with a reviewer note | Approval triggers no external action |
| 12 | Logging & Observability | Implemented in the demo | Structured log row for every task, tool call, decision and guardrail event | No dashboards or alerting |
| 13 | Evaluation | Implemented in the demo | Software checks plus classification metrics, stored and repeatable | Benchmark is fictional and illustrative |

The Overview screen shows the same components with the same statuses (from
`server/components-status.js`); a test fails if this table and that file ever disagree.

## 7. How the local database and memory work

- **One local file**, `tmp/ssd-full/demo.sqlite`, is created on first start. The repository already
  ignores `tmp/`, so it is never committed. It holds the 20 fictional records, every run and its
  subtasks, results, review decisions, memory, execution logs and evaluation results.
- **Runs are stored permanently**, so any run can be replayed or inspected later, including after
  the server restarts.
- **Memory.** After each run the agent remembers the question, keywords, counts and the records it
  processed, and each review decision. A later run that shares a keyword recalls them, and a record
  seen before shows its earlier decision **beside** the new classification, never in place of it.
  Clearing memory deletes what runs recall; it does **not** delete the review audit history.
- **Human review never rewrites the provider's label.** The original classification and the human
  decision are stored separately and shown side by side.
- **Scenario testing never touches this file.** Each scenario runs in its own throwaway in-memory
  database, and the server checks that its own row counts are unchanged before returning a result.

## 8. Running the tests

From the repository root:

```
node --disable-warning=ExperimentalWarning --test tests/social-signal-full/*.test.js
```

The suite covers every component, the API against the real server, failure and stop conditions,
the task state, the replay, the review queue, the ten scenarios, and browser walkthroughs in
headless Microsoft Edge (skipped if Edge is not installed; set `EDGE_PATH` to point at it). The
browser tests check every screen at desktop and 390px phone width, keyboard focus, reduced motion,
form labels and headings, and that every request stays on 127.0.0.1.

To also save screenshots from the browser tests, set `SSD_SCREENSHOT_DIR` to a folder.

The original first prototype has its own checks:

```
node tests/social-signal-demo/logic.test.js
node tests/social-signal-demo/render.test.js
```

Evaluations can also be run from the command line:
`node demos/social-signal-discovery-full/server/evaluate.js --memory` (or `--list`, `--show EVAL-0001`).

## 9. Important limitations

**Of this demo**

- Rule-based classification on fictional data. It misreads negation ("no budget"), double meanings
  and unusual phrasing. Scenario 6 shows this openly: three ambiguous posts are all labeled as
  potential buying signals, which is exactly why every result waits for a person.
- Keyword retrieval only, a fixed plan, one user and one run at a time.
- The benchmark is small, written by the same author as the rules, and labeled by one person.
- The replay cannot show tool arguments, because they are not logged; runs stored before the step
  facts were added show some details as "not recorded".
- Review decisions are final; there is no undo.
- The network block works inside the server process only.

**Before any real-world use, at minimum**

- Sohail Syed's approved buyer-signal criteria, and a benchmark labeled against them by more than
  one reviewer.
- A decision on whether and which real LLM to use (an AI-model escalation), including how it fits
  the "no outbound network" constraint.
- Approved, compliant data sources for each platform, plus privacy and legal review.
- A governed path for any production data, including whether `openclaw_signals` is involved.
- Production security (real network egress controls, authentication), hosting and monitoring.
- Permission and autonomy changes through the platform's governance process. The agent is
  currently disabled at the lowest autonomy level, and this demo changes none of that.
