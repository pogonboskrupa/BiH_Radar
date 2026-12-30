# BiH Radar

Dojave na cesti za Unsko-sanski kanton.

## Baza

`supabase/migrations/` sadrži šemu (RLS, istek dojava, glasanje) i granice 8 gradova i općina.

- Klijent čita `active_reports`, dodaje dojavu s `type, lat, lng` i glasa s `report_id, still_there`.
- `user_id` klijenti ne mogu čitati (column grants).
- Dva glasa „nema više“ gase dojavu; „još je tu“ ne produžava trajanje.
- Tačka izvan USK vraća grešku `outside_usk`.

## Aplikacija (`mobile/`)

Expo (SDK 58) + MapLibre. Prijava e-mail kodom, mapa s aktivnim dojavama, dojava u dva dodira, potvrde.

1. Napravi Supabase projekat i pokreni migracije: `npx supabase link`, pa `npx supabase db push`.
2. U **Authentication → Emails** dodaj `{{ .Token }}` u šablone **Confirm signup** (prva prijava) i **Magic Link** (svaka sljedeća), inače e-mail nosi samo link.
3. Kopiraj `mobile/.env.example` u `mobile/.env` i upiši URL i anon ključ.
4. APK preko EAS-a (treba Expo račun; iste `EXPO_PUBLIC_*` varijable unesi i kao EAS environment variables, jer se `.env` ne šalje):

```bash
cd mobile && npm ci && npx eas-cli build -p android --profile preview
```

Prije prve podjele APK-a potvrdi `android.package` u `app.json` (`ba.bihradar.app`): kasnije se ne može mijenjati bez nove instalacije.
Ugrađeni Supabase SMTP šalje samo na adrese članova Supabase organizacije i ima nizak limit; za probu s drugim vozačima treba vlastiti SMTP.

```bash
cd mobile && npm test && npm run typecheck
```

## Stranica za preuzimanje (Netlify)

Uzmi APK iz EAS builda (potpisan je tvojim ključem), pa:

```bash
npm run site -- ~/Downloads/app.apk
```

```bash
npx netlify-cli deploy --dir web/dist --prod
```

Umjesto druge naredbe možeš folder `web/dist` prevući na <https://app.netlify.com/drop> (prijavljen, da stranica ostane pod tvojim računom).
Link za dijeljenje je adresa stranice; direktni link na APK je `/bih-radar.apk`.
APK nije u gitu, pa automatski deploy iz repoa ne radi. Svako preuzimanje troši bandwidth Netlify plana.

## Testovi baze

Potreban je Node 22.6+ i lokalni PostgreSQL 16 s PostGIS-om. Veza se po potrebi zadaje kroz `TEST_DATABASE_URL`.
`supabase/tests/supabase-shim.sql` glumi `auth` šemu i role; na pravom Supabase projektu migracije još nisu pokrenute.

```bash
npm ci && npm run test:db
```

## Licenca podataka

Granice: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Aplikacija mora prikazati ovu atribuciju.
