import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDb, type TestDb } from './db.ts';

let db: TestDb;
before(async () => {
  db = await createTestDb({ realBoundaries: true });
});
after(() => db?.drop());

const municipalityAt = async (lat: number, lng: number): Promise<string | undefined> => {
  const { rows } = await db.admin.query<{ name: string }>(
    `select name from public.municipalities
      where extensions.st_covers(geom, extensions.st_setsrid(extensions.st_makepoint($2, $1), 4326))`,
    [lat, lng],
  );
  return rows.map((r) => r.name).join(', ') || undefined;
};

const towns: [string, number, number][] = [
  ['Bihać', 44.8169, 15.8708],
  ['Bosanska Krupa', 44.8824, 16.1577],
  ['Bosanski Petrovac', 44.5542, 16.37],
  ['Bužim', 45.0531, 16.0325],
  ['Cazin', 44.9665, 15.9423],
  ['Ključ', 44.5325, 16.7764],
  ['Sanski Most', 44.7661, 16.6664],
  ['Velika Kladuša', 45.185, 15.8056],
];

for (const [name, lat, lng] of towns) {
  test(`the centre of ${name} is in ${name} only`, async () => {
    assert.equal(await municipalityAt(lat, lng), name);
  });
}

for (const [place, lat, lng] of [['Sarajevo', 43.8563, 18.4131], ['Prijedor', 44.98, 16.71], ['Slunj (HR)', 45.115, 15.585]] as const) {
  test(`${place} is outside USK`, async () => {
    assert.equal(await municipalityAt(lat, lng), undefined);
  });
}

test('eight valid polygons covering roughly the area of the canton', async () => {
  const { rows } = await db.admin.query(
    `select count(*)::int as count,
            bool_and(extensions.st_isvalid(geom)) as valid,
            sum(extensions.st_area(geom::extensions.geography)) / 1e6 as km2
       from public.municipalities`,
  );
  assert.equal(rows[0].count, 8);
  assert.equal(rows[0].valid, true);
  assert.ok(rows[0].km2 > 3900 && rows[0].km2 < 4350, `area was ${rows[0].km2} km2`);
});
