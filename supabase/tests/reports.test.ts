import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { createTestDb, INSIDE_A, INSIDE_B, OUTSIDE, type TestDb } from './db.ts';

let db: TestDb;
let author: string;
let other: string;
let third: string;

before(async () => {
  db = await createTestDb();
  [author, other, third] = [await db.newUser(), await db.newUser(), await db.newUser()];
});
after(() => db?.drop());
beforeEach(() => db.admin.query('delete from public.reports'));

const report = (userId: string, type = 'police', at = INSIDE_A): Promise<string> =>
  db.as('authenticated', userId, async (c) => {
    const { rows } = await c.query<{ id: string }>(
      'insert into public.reports (type, lat, lng) values ($1, $2, $3) returning id',
      [type, at.lat, at.lng],
    );
    return rows[0]!.id;
  });

const vote = (userId: string, reportId: string, stillThere: boolean) =>
  db.as('authenticated', userId, (c) =>
    c.query('insert into public.report_votes (report_id, still_there) values ($1, $2)', [reportId, stillThere]),
  );

const activeIds = (): Promise<string[]> =>
  db.as('authenticated', other, async (c) => {
    const { rows } = await c.query<{ id: string }>('select id from public.active_reports');
    return rows.map((r) => r.id);
  });

describe('creating a report', () => {
  const ttlMinutes = { police: 60, accident: 120, traffic: 45, hazard: 360, roadworks: 1440, other: 120 };
  for (const [type, minutes] of Object.entries(ttlMinutes)) {
    test(`${type} expires after ${minutes} minutes`, async () => {
      await report(author, type);
      const { rows } = await db.admin.query(
        'select extract(epoch from expires_at - created_at)::int / 60 as ttl from public.reports',
      );
      assert.equal(rows[0].ttl, minutes);
    });
  }

  test('records the author and the municipality of the point', async () => {
    await report(author, 'police', INSIDE_B);
    const { rows } = await db.admin.query('select user_id, municipality_id from public.reports');
    assert.deepEqual(rows[0], { user_id: author, municipality_id: 2 });
  });

  test('is rejected outside USK', async () => {
    await assert.rejects(report(author, 'police', OUTSIDE), /outside_usk/);
  });

  test('cannot choose its own author or expiry', async () => {
    for (const column of ['user_id', 'expires_at']) {
      await assert.rejects(
        db.as('authenticated', author, (c) =>
          c.query(`insert into public.reports (type, lat, lng, ${column}) values ('police', 44.5, 16, null)`),
        ),
        /permission denied/,
      );
    }
  });
});

describe('access', () => {
  test('never exposes who reported', async () => {
    await report(author);
    for (const relation of ['reports', 'active_reports']) {
      await assert.rejects(
        db.as('authenticated', other, (c) => c.query(`select user_id from public.${relation}`)),
        /permission denied|does not exist/,
      );
    }
  });

  test('gives anonymous clients nothing', async () => {
    for (const relation of ['reports', 'active_reports', 'report_votes', 'municipalities', 'report_types']) {
      await assert.rejects(
        db.as('anon', null, (c) => c.query(`select 1 from public.${relation}`)),
        /permission denied/,
      );
    }
  });

  test('lets signed-in users only read the reference tables', async () => {
    for (const table of ['municipalities', 'report_types']) {
      await db.as('authenticated', author, (c) => c.query(`select * from public.${table}`));
      await assert.rejects(
        db.as('authenticated', author, (c) => c.query(`delete from public.${table}`)),
        /permission denied/,
      );
    }
  });

  test('does not let users change or delete reports', async () => {
    await report(author);
    for (const sql of ['update public.reports set closed_at = now()', 'delete from public.reports']) {
      await assert.rejects(db.as('authenticated', author, (c) => c.query(sql)), /permission denied/);
    }
  });

  test('has RLS enabled on every public table it creates', async () => {
    const { rows } = await db.admin.query(
      `select relname from pg_class where relnamespace = 'public'::regnamespace
         and relkind = 'r' and not relrowsecurity and relname <> 'spatial_ref_sys'`,
    );
    assert.deepEqual(rows, []);
  });

  test('publishes reports to realtime', async () => {
    const { rows } = await db.admin.query(
      `select tablename from pg_publication_tables where pubname = 'supabase_realtime'`,
    );
    assert.deepEqual(rows, [{ tablename: 'reports' }]);
  });
});

describe('expiry', () => {
  test('hides an expired report and refuses votes on it', async () => {
    const id = await report(author);
    await db.admin.query(`update public.reports set expires_at = now() - interval '1 second'`);
    assert.deepEqual(await activeIds(), []);
    await assert.rejects(vote(other, id, false), /row-level security/);
  });
});

describe('votes', () => {
  test('one negative vote keeps the report active', async () => {
    const id = await report(author);
    await vote(other, id, false);
    await vote(third, id, true);
    assert.deepEqual(await activeIds(), [id]);
  });

  test('two negative votes close it and further votes are refused', async () => {
    const id = await report(author);
    await vote(other, id, false);
    await vote(third, id, false);
    assert.deepEqual(await activeIds(), []);
    await assert.rejects(vote(author, id, true), /row-level security/);
  });

  test('allow one vote per user', async () => {
    const id = await report(author);
    await vote(other, id, false);
    await assert.rejects(vote(other, id, false), /duplicate key/);
  });

  test('are visible only to their owner', async () => {
    const id = await report(author);
    await vote(other, id, true);
    const count = (userId: string) =>
      db.as('authenticated', userId, async (c) => (await c.query('select * from public.report_votes')).rowCount);
    assert.equal(await count(other), 1);
    assert.equal(await count(third), 0);
  });

  test('cannot be cast in another user’s name', async () => {
    const id = await report(author);
    await assert.rejects(
      db.as('authenticated', other, (c) =>
        c.query('insert into public.report_votes (report_id, user_id, still_there) values ($1, $2, false)', [id, third]),
      ),
      /permission denied/,
    );
  });

  test('arriving at the same time still close the report', async () => {
    const id = await report(author);
    const [first, second] = [await db.connect(), await db.connect()];
    for (const [client, userId] of [[first, other], [second, third]] as const) {
      await client.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId]);
      await client.query('set role authenticated');
      await client.query('begin');
    }
    const sql = 'insert into public.report_votes (report_id, still_there) values ($1, false)';
    await first.query(sql, [id]);
    const pending = second.query(sql, [id]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await first.query('commit');
    await pending;
    await second.query('commit');
    assert.deepEqual(await activeIds(), []);
  });
});

test('deleting an account removes its reports and votes', async () => {
  const leaving = await db.newUser();
  const own = await report(leaving);
  await vote(leaving, await report(author), true);
  await db.admin.query('delete from auth.users where id = $1', [leaving]);
  const { rows } = await db.admin.query(
    `select (select count(*) from public.reports where id = $1)::int as reports,
            (select count(*) from public.report_votes)::int as votes`,
    [own],
  );
  assert.deepEqual(rows[0], { reports: 0, votes: 0 });
});
