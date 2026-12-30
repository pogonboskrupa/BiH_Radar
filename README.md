# BiH Radar

Dojave na cesti za Unsko-sanski kanton.

## Baza

`supabase/migrations/` sadrži šemu (RLS, istek dojava, glasanje) i granice 8 gradova i općina.

- Klijent čita `active_reports`, dodaje dojavu s `type, lat, lng` i glasa s `report_id, still_there`.
- `user_id` klijenti ne mogu čitati (column grants).
- Dva glasa „nema više“ gase dojavu; „još je tu“ ne produžava trajanje.
- Tačka izvan USK vraća grešku `outside_usk`.

## Testovi

Potreban je Node 22.6+ i lokalni PostgreSQL 16 s PostGIS-om. Veza se po potrebi zadaje kroz `TEST_DATABASE_URL`.
`supabase/tests/supabase-shim.sql` glumi `auth` šemu i role; na pravom Supabase projektu migracije još nisu pokrenute.

```bash
npm ci && npm run test:db
```

## Licenca podataka

Granice: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Aplikacija mora prikazati ovu atribuciju.
