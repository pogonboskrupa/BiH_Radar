import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  ageLabel, createLatestOnly, errorMessage, isUsableFix, REPORT_TYPES, withoutExpired,
} from './model.ts';

const now = Date.parse('2026-12-30T12:00:00Z');
const at = (minutes: number): string => new Date(now + minutes * 60_000).toISOString();

describe('report types', () => {
  test('match the codes seeded in the database', async () => {
    const { readFile } = await import('node:fs/promises');
    const sql = await readFile(new URL('../../../supabase/migrations/20261230000000_schema.sql', import.meta.url), 'utf8');
    const seed = sql.slice(sql.indexOf('insert into public.report_types'), sql.indexOf('create table public.reports'));
    const codes = [...seed.matchAll(/\('(\w+)', '/g)].map((m) => m[1]);
    assert.deepEqual(REPORT_TYPES.map((t) => t.code), codes);
  });
});

test('withoutExpired drops reports whose time has passed', () => {
  const reports = [{ id: 'old', expires_at: at(-1) }, { id: 'now', expires_at: at(0) }, { id: 'live', expires_at: at(1) }];
  assert.deepEqual(withoutExpired(reports, now).map((r) => r.id), ['live']);
});

test('ageLabel', () => {
  assert.equal(ageLabel(at(0), now), 'upravo sada');
  assert.equal(ageLabel(at(1), now), 'upravo sada'); // server clock slightly ahead
  assert.equal(ageLabel(at(-5), now), 'prije 5 min');
  assert.equal(ageLabel(at(-135), now), 'prije 2 h');
});

describe('errorMessage', () => {
  const cases: [string, unknown, RegExp][] = [
    ['point outside the canton', { code: '23514', message: 'outside_usk' }, /izvan USK/],
    ['imprecise GPS', new Error('imprecise_location'), /GPS/],
    ['second vote', { code: '23505', message: 'duplicate key' }, /Već si glasao/],
    ['vote on a closed report', { code: '42501', message: 'row-level security' }, /više nije aktivna/],
    ['anything else', new Error('fetch failed'), /Pokušaj ponovo/],
    ['non-object', null, /Pokušaj ponovo/],
  ];
  for (const [name, error, expected] of cases) {
    test(name, () => assert.match(errorMessage(error), expected));
  }
});

test('isUsableFix rejects imprecise or unknown accuracy', () => {
  assert.equal(isUsableFix({ accuracy: 15 }), true);
  assert.equal(isUsableFix({ accuracy: 101 }), false);
  assert.equal(isUsableFix({ accuracy: null }), false);
});

test('createLatestOnly ignores a slow response that arrives after a newer one was requested', async () => {
  const applied: string[] = [];
  let releaseSlow = (_: string): void => {};
  const run = createLatestOnly<string>((value) => applied.push(value));
  const slow = run(() => new Promise<string>((resolve) => { releaseSlow = resolve; }));
  await run(async () => 'new');
  releaseSlow('old');
  await slow;
  assert.deepEqual(applied, ['new']);
});
