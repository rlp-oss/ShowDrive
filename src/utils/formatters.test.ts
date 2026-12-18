import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDuration,
  formatPositiveDuration,
  formatMoney,
  getNextWeekSundayIso,
} from './formatters.js';

test('formatDuration handles valid, zero, negative, and non-finite inputs', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(59.9), '0:59');
  assert.equal(formatDuration(60), '1:00');
  assert.equal(formatDuration(215), '3:35');
  assert.equal(formatDuration(-5), '0:00');
  assert.equal(formatDuration(Number.NaN), '0:00');
  assert.equal(formatDuration(undefined, '--:--'), '--:--');
});

test('formatPositiveDuration returns fallback for missing or non-positive durations', () => {
  assert.equal(formatPositiveDuration(0), '');
  assert.equal(formatPositiveDuration(undefined, '3:30'), '3:30');
  assert.equal(formatPositiveDuration(-10, '3:30'), '3:30');
  assert.equal(formatPositiveDuration(125, '3:30'), '2:05');
});

test('formatMoney formats integer cents with default CAD currency', () => {
  assert.equal(formatMoney(0), '$0.00 CAD');
  assert.equal(formatMoney(1999, 'CAD'), '$19.99 CAD');
  assert.equal(formatMoney(5000, 'USD'), '$50.00 USD');
  assert.equal(formatMoney(1250, ''), '$12.50 CAD');
});

test('getNextWeekSundayIso picks a Sunday at least 6 days ahead', () => {
  // Sunday 2026-12-20 -> next Sunday is 2026-12-27 (7 days)
  const sunday = new Date(2026, 11, 20, 12, 0, 0);
  assert.equal(getNextWeekSundayIso(sunday), '2026-12-27');

  // Monday 2026-12-21 -> 6 days ahead is Sunday 2026-12-27
  const monday = new Date(2026, 11, 21, 12, 0, 0);
  assert.equal(getNextWeekSundayIso(monday), '2026-12-27');

  // Tuesday 2026-12-22 -> 5 days < 6, so jumps to Sunday 2027-01-03 (12 days)
  const tuesday = new Date(2026, 11, 22, 12, 0, 0);
  assert.equal(getNextWeekSundayIso(tuesday), '2027-01-03');
});
