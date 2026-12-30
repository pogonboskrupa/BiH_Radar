import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/postgres';
const testsDir = new URL('./', import.meta.url);
const migrationsDir = new URL('../migrations/', import.meta.url);

// Two synthetic square "municipalities"; real boundaries are a separate migration.
export const INSIDE_A = { lat: 44.5, lng: 16.0 };
export const INSIDE_B = { lat: 44.5, lng: 17.0 };
export const OUTSIDE = { lat: 43.85, lng: 18.41 };

const square = (w: number, s: number): string =>
  `MULTIPOLYGON(((${w} ${s},${w + 1} ${s},${w + 1} ${s + 1},${w} ${s + 1},${w} ${s})))`;

const insertSyntheticBoundaries = (admin: pg.Client) =>
  admin.query(
    `insert into public.municipalities (id, name, geom) values
       (1, 'A', extensions.st_geomfromtext($1, 4326)),
       (2, 'B', extensions.st_geomfromtext($2, 4326))`,
    [square(15.5, 44), square(16.5, 44)],
  );

export interface TestDb {
  admin: pg.Client;
  newUser(): Promise<string>;
  connect(): Promise<pg.Client>;
  as<T>(role: 'authenticated' | 'anon', userId: string | null, fn: (c: pg.Client) => Promise<T>): Promise<T>;
  drop(): Promise<void>;
}

export async function createTestDb({ realBoundaries = false } = {}): Promise<TestDb> {
  const name = `radar_test_${randomUUID().replaceAll('-', '')}`;
  const root = new pg.Client({ connectionString: ADMIN_URL });
  await root.connect();
  await root.query(`create database ${name}`);

  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  const clients: pg.Client[] = [];
  const connect = async (): Promise<pg.Client> => {
    const client = new pg.Client({ connectionString: url.href });
    await client.connect();
    clients.push(client);
    return client;
  };
  const drop = async (): Promise<void> => {
    await Promise.all(clients.map((c) => c.end()));
    await root.query(`drop database ${name} with (force)`);
    await root.end();
  };

  try {
    const admin = await connect();
    await admin.query(await readFile(new URL('supabase-shim.sql', testsDir), 'utf8'));
    const migrations = (await readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql') && (realBoundaries || !f.endsWith('_boundaries.sql')))
      .sort();
    for (const file of migrations) {
      await admin.query(await readFile(new URL(file, migrationsDir), 'utf8'));
    }
    if (!realBoundaries) await insertSyntheticBoundaries(admin);
    const session = await connect();

    return {
      admin,
      connect,
      drop,
      async newUser() {
        const id = randomUUID();
        await admin.query('insert into auth.users (id) values ($1)', [id]);
        return id;
      },
      async as(role, userId, fn) {
        await session.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? '']);
        await session.query(`set role ${role}`);
        try {
          return await fn(session);
        } finally {
          await session.query('reset role');
        }
      },
    };
  } catch (error) {
    await drop();
    throw error;
  }
}
