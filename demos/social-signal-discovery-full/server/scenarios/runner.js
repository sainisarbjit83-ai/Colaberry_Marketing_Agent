/*
 * Scenario runner. Every scenario runs against its OWN new in-memory SQLite database and agent,
 * created here and closed afterwards, so the server's database (runs, memory, reviews, logs) is
 * never read or written. Results are returned, not stored.
 *
 * Each result: expected vs actual, named checks with pass/fail, per-run execution details, and two
 * checks added to every scenario: network attempts recorded (must be 0) and the isolated database.
 * The fingerprint covers outcomes only (statuses, checks, result ids and labels), never timings, so
 * running a scenario twice must give the same fingerprint.
 */
'use strict';

const crypto = require('crypto');
const { open } = require('../db');
const { createAgent } = require('../agent');
const { createRunStore } = require('../run-store');
const { SCENARIOS } = require('./catalog');

const NOTE = 'Software behavior check on fictional records in an isolated in-memory database. It is separate from the fictional benchmark\'s classification quality and is not evidence of real-world lead discovery.';

function same(expected, actual) {
  return typeof expected === 'object' ? JSON.stringify(expected) === JSON.stringify(actual) : String(expected) === String(actual);
}

function catalog() {
  return SCENARIOS.map(({ id, number, category, title, description, request, expected }) => ({ id, number, category, title, description, request, expected }));
}

function runOne(id) {
  const def = SCENARIOS.find((s) => s.id === id);
  if (!def) return null;
  const opened = [];
  const checks = [];
  const ctx = {
    /** A fresh in-memory database (seeded with the 20 fictional records) and an agent on it. */
    isolated({ seed, tools, providerConfig, providerInstance } = {}) {
      const { db } = open(':memory:');
      opened.push(db);
      if (seed) seed(db);
      const opts = { db };
      if (tools) opts.tools = tools;
      if (providerConfig) opts.providerConfig = providerConfig;
      if (providerInstance) opts.providerInstance = providerInstance;
      return { db, agent: createAgent(opts), store: createRunStore(db) };
    },
    check(name, expected, actual, passed) {
      checks.push({ name, expected, actual: actual === undefined ? null : actual, passed: passed === undefined ? same(expected, actual) : Boolean(passed) });
    },
  };
  const started = process.hrtime.bigint();
  let out = { runs: [], actual: '' };
  let error = null;
  try {
    out = def.run.call(def, ctx);
  } catch (err) {
    error = { class: err.name || 'Error', message: err.message };
    checks.push({ name: 'Scenario ran without an unexpected error', expected: 'no error', actual: `${error.class}: ${error.message}`, passed: false });
  } finally {
    for (const db of opened) db.close();
  }
  const networkAttempts = out.runs.reduce((n, r) => n + r.networkAttempts, 0);
  checks.push({ name: 'Network attempts recorded', expected: 0, actual: networkAttempts, passed: networkAttempts === 0 });
  checks.push({ name: 'Isolated database', expected: 'new in-memory database, closed afterwards', actual: `${opened.length} in-memory database(s), closed`, passed: opened.length > 0 });
  const passed = checks.every((c) => c.passed);
  const fingerprint = crypto.createHash('sha256').update(JSON.stringify({
    id, passed, checks: checks.map((c) => [c.name, c.passed, c.actual]),
    runs: out.runs.map((r) => [r.status, r.tasks.map((t) => `${t.name}:${t.status}`), r.results.map((x) => `${x.signalId}:${x.code}:${x.reviewStatus}`)]),
  })).digest('hex').slice(0, 12);
  return {
    id, number: def.number, category: def.category, title: def.title, description: def.description, request: def.request, expected: def.expected,
    actual: out.actual, passed, checks, runs: out.runs, error, extra: out.extra || null,
    isolation: { database: ':memory:', databases: opened.length, closed: true },
    externalActions: 0, networkAttempts,
    durationMs: Number(process.hrtime.bigint() - started) / 1e6,
    fingerprint, note: NOTE,
  };
}

function runAll() {
  const results = SCENARIOS.map((s) => runOne(s.id));
  const checks = results.flatMap((r) => r.checks);
  return {
    results,
    summary: {
      scenarios: results.length, passed: results.filter((r) => r.passed).length,
      checks: checks.length, checksPassed: checks.filter((c) => c.passed).length,
      isolatedDatabases: results.reduce((n, r) => n + r.isolation.databases, 0),
      networkAttempts: results.reduce((n, r) => n + r.networkAttempts, 0), externalActions: 0,
      durationMs: results.reduce((n, r) => n + r.durationMs, 0),
    },
    note: NOTE,
  };
}

module.exports = { catalog, runOne, runAll, NOTE };
