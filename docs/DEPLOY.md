# Deploy en databasewerk

> Twee dingen staan in dit bestand: hoe je de app uitrolt, en hoe je veilig aan
> de database komt. Houd het actueel tíjdens het bouwen. Straks is dit ook de
> migratiehandleiding naar Vercel.

## ⚠️ QS8-1054: `doelcoach` leest het antwoord vlak vóór de tip nog een keer

Alleen de Edge Function verandert: `npm run edge:sync && npx supabase functions deploy doelcoach`. Geen migratie en geen
volgorde met de app. Mee met of na QS8-974, en pas zinvol met de migratie `…_het_nee_vervalt_bij_een_nieuwe_of_bewerkte_mijlpaal.sql` (QS8-1049; in de batch van ronde 3 0435, eerder 0419 en 0433) op productie: zonder die migratie wist niemand het "nee". ⚠️ **Controleer op de bestandsnaam en niet op het nummer**: het nummer 0419 is inmiddels van een andere migratie.
Controleer na de deploy dat de gedeployde code per byte gelijk is aan `main`. Uitleg in
`docs/decisions/2026-12-23-de-mijlpaaltip-volgt-het-bewaarde-antwoord.md` §3a.

## ⚠️ QS8-974 (vervolg): de mijlpaaltip gaat aan — eerst `doelcoach`, dan de app

De vlag `TIP_ZONDER_TIK` staat aan. `doelcoach` laat een mijlpaaltip alleen door bij een bewaard "nee" in `doel_gevoeligheid`.
**Deploy de functie eerst en de webexport direct daarna:** `npm run edge:sync && npx supabase functions deploy doelcoach`. Andersom
vraagt de app tips aan die de oude functie weigert, en elke weigering kost een plek uit het dagbudget. ⚠️ **Erger:** `vraag_ai_job()`
telt die weigeringen als poging, en na drie geeft hij voor die mijlpaal **voorgoed** `opgegeven` (0400). Een doel raakt zo zijn tip
kwijt, ook nadat de goede functie live staat (security-review van QS8-974, M1). Voor de privacy is het in beide volgordes veilig. Controleer na de deploy dat
de gedeployde code per byte gelijk is aan `main`. Uitleg in `docs/decisions/2026-12-23-de-mijlpaaltip-volgt-het-bewaarde-antwoord.md`.

## ⚠️ QS8-1049: migratie 0435 mee met QS8-974

0435 laat een "nee" op de gezondheidsvraag vervallen zodra er een mijlpaal bij komt of een mijlpaaltekst verandert. Zonder
0435 stuurt de automatische mijlpaaltip van QS8-974 die tekst zonder tik naar de AI-provider. **Speel 0435 af vóór of samen
met de `doelcoach`-deploy van QS8-974.** De app heeft geen volgorde nodig. Uitleg in
`docs/decisions/2026-12-23-een-nieuwe-mijlpaal-vraagt-opnieuw.md`.

⚠️ **0435 wist niets met terugwerkende kracht (besluit Quinten, 23-12-2026, H1).** Tel daarom vlak vóór de uitrol:

```sql
select count(*) from doel_gevoeligheid d
 where d.antwoord <> 'ja' and exists (select 1 from milestones m where m.goal_id = d.goal_id);
```

**Is dat meer dan 0, dan eerst een melding aan Quinten en niet uitrollen.** Op 23-12-2026 was het 0 (de tabel was leeg).

## ⚠️ QS8-965: eerst `doelcoach`, dan de app

`doelcoach` weigert sinds QS8-965 een plan zonder antwoord op de gezondheidsvraag, en sinds QS8-974 een mijlpaaltip zonder bewaard "nee". **Deploy de functie eerst en de app direct
daarna.** Andersom gaat het antwoord op die vraag mee naar de AI-provider en is er geen grendel. Uitleg in
`docs/decisions/2026-12-22-eerst-de-vraag-dan-de-ai.md`.

## ⚠️ QS8-952: eerst migratie 0396, dan de app

De bewaarknop op `/proefplan` roept `bewaar_proefplan()` aan, en Vandaag roept `mijn_proefplan()` aan. Zonder 0396 mislukt
het bewaren met een melding en gaat er bij elke opening van Vandaag een fout naar Sentry. **Na de migratie:** `npm run
types:db` (gedaan op 23-12-2026 in QS8-990; de typebrug is weg). Meet met `select jobname from cron.job` dat
`wis-verlopen-proefplannen` er staat. De adviseur meldt daarna twee
oningelogde functies meer (`bewaar_proefplan`, `wis_proefplan`) en twee ingelogde (`mijn_proefplan`,
`wis_mijn_proefplan`); zet de plafonds in `scripts/adviseur-controle.mjs` dan mee omhoog.

⚠️ **Met QS8-974 erbij is de volgorde: migratie 0367, dan `doelcoach`, dan direct de webexport.** De functie leest dan `doel_gevoeligheid`; zonder
die tabel weigert ze elke aanvraag van de Doelcoach en de weekdoelen. **Controleer tussen stap 1 en 2 het leesrecht**, want 0367 geeft het niet
met zoveel woorden: `select has_table_privilege('service_role', 'public.doel_gevoeligheid', 'select');` moet `true` geven. Uitleg in
`docs/decisions/2026-12-22-de-doelcoach-en-de-weekdoelen-vragen-het-ook.md`.

## Huidige omgeving

| | |
|---|---|
| Hosting | Hostinger, account `u349450154`, `public_html/goalbuddies` |
| Doeladres | **`goalbuddies.q-projects.tech` — live sinds 21-08-2026** (QS8-99) |
| Database | Supabase `goalbuddies`, ref `wehgocadxehottiiyvsc`, `eu-west-3`, **gratis tier** |
| Build | Expo web-export: statische bestanden, geen Node-server |

---

## 1. Environment variables

`.env` staat in `.gitignore` en komt dus nooit uit de repo. Kopieer
`.env.example` en vul aan.

| Naam | Waarvoor | Waar | Nodig vanaf |
|---|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase-endpoint | **client** (publiek) | nu |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Publieke key; draait volledig onder RLS | **client** (publiek) | nu |
| `EXPO_PUBLIC_SENTRY_DSN` | Foutrapportage | **client** (publiek) | QS8-24 |
| `SUPABASE_SERVICE_ROLE_KEY` | ⚠️ Omzeilt RLS. Edge Functions en de RLS-testsuite | **server** | nu |
| `SUPABASE_DB_URL` | Directe verbinding, voor `pg_dump` | **server** | elke migratie |
| `ANTHROPIC_API_KEY` | De Doelcoach | **server** | EPIC 3 |
| `SENTRY_DSN` | Foutrapportage vanuit de Edge Functions | **server** | QS8-24 |
| `TOEGESTANE_HERKOMSTEN` | De CORS-allowlist van de Edge Functions, komma-gescheiden | **server** (Edge Function-omgeving) | QS8-195 |

⚠️ **Alles met `EXPO_PUBLIC_` ervoor zit in de bundle die de browser downloadt.**
Dat is geen instelling maar een eigenschap van Expo. Een secret dat daar per
ongeluk terechtkomt, is publiek vanaf de eerste deploy — ook als je hem daarna
weghaalt, want de bundle staat dan al in caches.

De validatie staat in `src/lib/env.ts`: een ontbrekende variabele faalt bij het
opstarten, niet halverwege een gebruikersactie.

⚠️ **`TOEGESTANE_HERKOMSTEN` staat bewust níét in `src/lib/env.ts` en niet in
`.env` van de webbuild.** Hij hoort in de omgeving van de Edge Functions, want
alleen die lezen hem:

```bash
npx supabase secrets set TOEGESTANE_HERKOMSTEN='https://goalbuddies.q-projects.tech'
```

Ontbreekt hij, dan geldt het adres uit CLAUDE.md als standaard — dezelfde waarde
en dezelfde reden als `STANDAARD_APP_URL` in `src/lib/env.ts`. Een lege standaard
zou de Doelcoach precies zo onbereikbaar maken als de bug van QS8-195, alleen dan
stil en pas op productie. Zet hem zodra er een tweede omgeving bijkomt; een
tweede adres is een tweede komma-gescheiden waarde en geen `*`.

⚠️ **`localhost` en `127.0.0.1` staan er altijd bij, op elke poort**, zonder dat
je iets hoeft te zetten (`isOntwikkelherkomst()` in `_shared/cors.ts`). Zonder
dat is de Doelcoach onbereikbaar vanaf `npm run dev:web` — dezelfde klasse fout
als QS8-195, alleen dan op de plek waar je hem zou repareren. Een pagina kan zijn
eigen `Origin` niet kiezen, dus alleen iets dat écht op jouw machine draait krijgt
die kop, en het JWT is nog steeds vereist.

### Hoe je controleert of CORS werkt

⚠️ **Kijk naar de kop, niet naar de status.** Op 31-08-2026 kostte dat een avond:
"de OPTIONS geeft 204" werd gelezen als bewijs dat de reparatie werkte. Dat is het
niet. `metCors` beantwoordt **elke** preflight met 204 — ook die van een herkomst
die niet op de lijst staat. Alleen `Access-Control-Allow-Origin` is voorwaardelijk,
en dáár blokkeert de browser op.

```bash
curl -i -X OPTIONS \
  -H 'Origin: https://goalbuddies.q-projects.tech' \
  -H 'Access-Control-Request-Method: POST' \
  https://<ref>.supabase.co/functions/v1/doelcoach
```

| Wat je ziet | Wat het betekent |
|---|---|
| `204` mét `access-control-allow-origin` | goed |
| `204` zónder die kop | de herkomst staat niet op de lijst — de browser blokkeert de POST |
| `405` | de reparatie van QS8-195 draait niet; controleer met `npm run edge:gedeployd` |

Dat gedrag ligt vast in `tests/beloftes/edge-cors.test.ts` ("de status bewijst
niets"), zodat niemand de statuscode alsnog als signaal gaat gebruiken.

---

## 2. Databasewerk

### 2.1 De regel

**Elke migratie begint met een dump.** De gratis tier heeft geen automatische
backups; er is geen knop om op terug te vallen.

```bash
npm run db:dump
```

Het script weigert door te gaan bij een ontbrekende `SUPABASE_DB_URL`, een
ontbrekende `pg_dump`, of een dump die verdacht klein is. Een half bestand is
gevaarlijker dan geen bestand, want daar vertrouw je op.

#### Bewaartermijn: na 30 dagen wissen — QS8-859

**Een dump wordt na 30 dagen gewist.** Dat is een belofte aan de gebruiker, geen
huishouding: wie zijn account verwijdert, leest *"Een kopie in onze back-up wordt na
30 dagen gewist"* (`profiel.backup_termijn`). Een dump bevat een verwijderd account
volledig.

- **Waar ze staan:** in `backups/` van de werkmap waarin `npm run db:dump` draaide,
  met de naam `goalbuddies-JJJJ-MM-DD-UU-MM.sql` (UTC). De map staat in `.gitignore`.
  Er is geen andere plek. ⚠️ Kopieer een dump nooit naar een cloudmap, een
  synchronisatieschijf of een chat: een kopie buiten `backups/` valt buiten deze
  controle, en dan klopt de belofte niet meer.
- **Wie wist:** wie de dump maakte. Vandaag is dat Quinten, op de eigen machine.
- **Wanneer:** bij elke nieuwe dump. `npm run db:dump` meldt na afloop op stderr welke
  dumps ouder zijn dan 30 dagen (op de tijdstempel in de naam, niet op de
  bestandsdatum). Hij wist ze **niet** zelf: dit is een procesregel. Wissen:

  ```bash
  rm backups/goalbuddies-2026-11-01-09-15.sql   # de namen die db:dump noemde
  ```

  Dumpt er langer dan 30 dagen niemand, kijk dan aan het begin van elke maand.
- **Controleren dat het gebeurd is:** `ls backups/`. Elke naam moet een datum dragen
  van minder dan 30 dagen geleden. Is de map leeg of bestaat hij niet, dan is er niets
  te wissen.
- ⚠️ **Een terugzet uit een dump** brengt elk account terug dat ná die dump verwijderd
  is, en maakt dat wisverzoek ongedaan. Er is vandaag geen lijst van verwijderde
  accounts, en `verwijder_mijn_account()` werkt alleen voor de ingelogde gebruiker
  zelf. Zet een dump dus nooit terug over een productie met echte gebruikers zonder
  eerst te besluiten hoe die accounts weer verdwijnen (grens 2 van de
  *Beslisbevoegdheid*).

Het getal staat op drie plekken: hier, in `BEWAARTERMIJN_DAGEN` in
`scripts/db-dump.mjs` en in de catalogus (nl en en).
`tests/beloftes/de-backuptermijn-staat-op-drie-plekken-gelijk.test.ts` wordt rood
zodra die drie uit elkaar lopen.

### 2.2 Een migratie toepassen — QS8-122

**Er is één nummering en die staat in de bestandsnaam.** `0072_naam.sql` in de
repo hoort één op één bij versie `0072` in `supabase_migrations.schema_migrations`
op het project. Loopt dat uiteen, dan kan de map het schema nergens anders
opbouwen — en dan toetst een RLS-suite daar een ánder schema dan productie.

⚠️ **De MCP-tool kiest zelf een tijdstempel als versie, ongeacht hoe je het
bestand noemt.** Dat is de bron van de drift die dit issue kwam opruimen, en het
is geen instelling die je uit kunt zetten. Vandaar de derde stap hieronder.

Een migratie toepassen gaat zo:

1. **Schrijf het bestand** als `NNNN_korte_naam.sql`, met het volgende vrije
   nummer. `npm run migraties:controle` zegt of de nummering klopt.
2. **Speel hem eerst lokaal af** op een lege database. Dat kost een minuut en
   het is de enige manier om te merken dat een migratie niet op zichzelf staat:

   ```bash
   scripts/schema-opbouwen.sh
   ```

3. **Pas hem toe** (MCP `apply_migration`, of met `psql` zoals §2.2b beschrijft;
   `npm run db:push` bestaat sinds 01-09-2026 niet meer) en **trek het register
   meteen daarna gelijk**:

   ```bash
   npm run register:uitlijnen
   ```

   Dat zoekt elke registerrij met een tijdstempel op, koppelt hem op **naam** aan
   het bestand in de repo, en zet de versie op het nummer van dat bestand. Daarna
   meet hij zelf na; blijft er iets staan, dan eindigt hij rood.

4. **Controleer**:

   ```bash
   npm run register:controle   # repo en project zeggen hetzelfde
   npm run types:db            # databasetypes hergenereren — niet vergeten
   ```

   ⚠️ **`register:controle` zwijgt zonder credentials, en dat is met opzet** —
   de service-role-key hoort niet bij een CI-runner. Sinds 27-08-2026 gaat die
   melding wél naar stderr met `OVERGESLAGEN` erin, want op stdout stond hij
   tussen de geslaagde controles en las hij als "gelukt". Wil je dat een
   ontbrekende sleutel een fout is — en dat wil je overal waar hij er wél hoort
   te zijn — draai hem dan met `--streng` of met `REGISTER_CONTROLE_STRENG=1`.
   (`npm run db:push` deed dat vroeger zelf; zie §2.2b voor waarom hij weg is.)

⚠️⚠️ **Op `storage.objects` kun je alles behalve een index — 📏 gemeten
12-09-2026 (QS8-439).** Die tabel is eigendom van `supabase_storage_admin`, en
**alles wat dit project heeft draait als `postgres`**: de Supabase-MCP, `psql`
met de projectcredentials én de SQL-editor in het dashboard. `postgres` is geen
lid van die rol, en lid wórden kan niet:

```
grant supabase_storage_admin to postgres;
ERROR: 42501: "supabase_storage_admin" role memberships are reserved,
              only superusers can grant them
```

Per handeling apart gemeten, elk in een eigen terugrollende transactie:

| Op `storage.objects` als `postgres` | 09-09-2026 | 12-09-2026 |
|---|---|---|
| `create policy` | geweigerd | ✅ **gaat** |
| `create trigger` | geweigerd | ✅ **gaat** |
| `create index` | geweigerd | ❌ `42501: must be owner of table objects` |

⚠️ **Hier stond tot 12-09 dat dit "de grens van de bouwsessie" was en dat een
`create policy` of `create trigger` eigendom vraagt. Allebei onjuist**, en de
tweede was op 09-09 nog wél waar — Supabase heeft de rechten daarna verruimd.
Die meting stond hier als feit **zonder datum**, en dat heeft QS8-243 drie dagen
laten wachten op een mens die precies dezelfde rechten heeft als een bouwsessie.
**Schrijf een gemeten grens nooit zonder zijn meetdatum op**; hij verloopt, en
wie hem overneemt neemt de conclusie over in plaats van de meting.

⚠️ **Een index op die tabel hoort daarom voorwaardelijk**, in een
`do $$ … exception when insufficient_privilege … end $$;` — dan legt hetzelfde
bestand hem lokaal wél aan (daar bezitten we de tabel) en slaat hij hem op
Supabase hoorbaar over. `npm run storage-eigendom:controle` wordt rood zodra er
een kale bij komt. Vormen en afweging in
`docs/decisions/2026-09-12-een-index-op-een-tabel-die-niet-van-ons-is.md`.

**Wat wél gaat vanuit een bouwsessie:** alles in `public` — tabellen,
constraints, functies, triggers, policies, indexen, grants. Dat is de reden dat
`0139` t/m `0221` er langs deze route op gekomen zijn, en op 16-09-2026 ook
`0225` t/m `0279` in één ronde (QS8-505).

⚠️⚠️ **De storage-helft gaat tegenwoordig dus óók, en de zin dat een gat "niet
vanuit een bouwsessie te dichten" is, is op 16-09 weerlegd.** Hij stond in
`docs/WERKVOORRAAD.md` §0 sinds 09-09, toen `0222` omviel op `42501`. Die meting
klopte; de algemene regel die eruit groeide — *elke migratie met DDL op
`storage.objects` kan hier niet* — overleefde de rechtenverruiming van 12-09 die
hierboven staat. 📏 Van de 55 bestanden deed er geen enkele een kále
`create index` op die tabel. **Lees de tabel hierboven dus als de grens, niet
een afgeleide zin ergens anders.**

#### ⚠️⚠️ 2.2a Een `\uXXXX` in de migratie haalt de server niet — QS8-505

📏 Gemeten op 16-09-2026. `0242` draagt in
`chat_messages_attachment_name_vorm` een regex met letterlijke
backslash-u-escapes (`[\u0000-\u001F…]`). `apply_migration` viel daarop om met:

```
ERROR:  08P01: invalid message format
```

Dat is een **protocol**fout en geen SQL-fout: de JSON-laag onderweg decodeert zo'n
reeks, dus er belandt een echte NUL-byte in het bericht. Bevestigd met een
testregel — `'A\u0041B'` kwam als `'AAB'` bij Postgres aan — en verdubbelen van
de backslash hielp niet.

⚠️ **De omweg mag de opgeslagen tekst niet veranderen**, anders loopt productie
op dit punt uiteen met wat `scripts/schema-opbouwen.sh` lokaal neerzet. Codeer
daarom het ómvallende statement — niet de hele migratie — als base64 en laat
Postgres het decoderen:

```sql
do $$
begin
  execute convert_from(decode('<base64 van het statement>', 'base64'), 'UTF8');
end $$;
```

📏 Nameten hoort erbij en is hier gedaan: `md5(pg_get_constraintdef(…))` gaf
op productie en op de lokale opbouw hetzelfde,
`7b6d8283d9f606439025710593118345` over 291 tekens.

⚠️ **De migratie in de map blijft ongewijzigd.** `psql` heeft dit probleem niet —
alleen de MCP-route. Een migratie herschrijven om een transportlaag te plezieren
zou de grendel verplaatsen naar de plek waar hij het minst thuishoort.

⚠️ **En dus: hou de volgorde heel.** Struikelt een migratie hierop, dan stopt de
hele reeks daar. Wie de volgende wél toepast, slaat een **gat** in het register,
en een gat is duurder dan wachten: de map bouwt het schema dan nergens meer op
en een RLS-suite toetst een ánder schema dan productie. Zie
`docs/decisions/2026-09-08-het-gat-is-erger-dan-de-botsing.md`.

⚠️ **Hier stond tot 12-09-2026: *"de storage-helft hoort dus van Quintens
machine te komen — de SQL-editor in het dashboard of `psql` met de
projectcredentials."*** Dat is onjuist en het is de zin die QS8-243 drie dagen
heeft laten wachten: die twee routes draaien **óók als `postgres`** en kunnen
dus precies evenveel als een bouwsessie. Zie de meettabel hierboven. Een index
op `storage.*` hoort voorwaardelijk; er is geen mens die hem er anders op krijgt.

⚠️ **Hier stond tot 24-08-2026 dat stap 3 een UPDATE met de hand was**, met als
geruststelling dat stap 4 het wel zou opmerken. Dat klopte, en het hielp niet:
diezelfde dag zijn er zes migraties toegepast zonder die UPDATE, terwijl deze
alinea er al stond. De controle wérd rood — alleen wordt de reparatie die een
rode controle voorschrijft net zo goed vergeten als de stap zelf.

**Een handeling die je bij élke migratie moet onthouden en die niets zichtbaars
kapotmaakt als je hem overslaat, hoort een commando te zijn en geen zin.**
Dezelfde les als bij regel 20 en de emoji-regel.

⚠️ **Uitlijnen repareert nooit een ontbrekend bestand.** Staat er iets op het
project waar geen `.sql` van bestaat — dat waren `0036`/`0037` en later `0057`
t/m `0061` — dan waarschuwt het script en laat het de rij met rust. Een nummer
verzinnen zou het register netjes maken en het gat onzichtbaar, en dat is precies
de verkeerde kant op: het bestand moet terug.

⚠️ **Een rij die al een nummer draagt wordt nooit aangeraakt**, ook niet als het
bestand inmiddels anders heet. Dat is geschiedenis die klopt; die herschrijven op
grond van een hernoemd bestand maakt het register onbetrouwbaar zonder dat het
opvalt. Migratie 0081 weigert het, en `tests/scripts/migratieregister-plan.test.ts`
breekt dat slot met de hand om te bewijzen dat het er is.

### 2.2a Het schema elders opbouwen

Dit is de proef onder alles hierboven: bouwen de bestanden hetzelfde schema als
productie?

```bash
scripts/schema-opbouwen.sh                       # lege database, alle migraties
psql -d goalbuddies_opbouw -f scripts/schema-vingerafdruk.sql
```

Draai diezelfde vingerafdrukquery op het echte project en vergelijk de negen
regels. Op 24-08-2026 waren ze alle negen gelijk: 255 kolommen, 155 constraints,
86 indexen, 65 policies, 87 functies, 31 triggers, 3395 rechten, 3
publicatieleden en 29 tabellen met RLS.

⚠️ Het vraagt een Postgres 16 waarop je superuser bent, en **niet** de Supabase
CLI of Docker. `supabase/shim/0000_supabase_shim.sql` zet neer wat een
Supabase-project vóór de eerste migratie al heeft: de rollen, `auth.uid()`,
`auth.users`, de realtime-publicatie — en de standaardrechten op `public`, die
de belangrijkste regel van dat bestand zijn. Zonder die laatste bouwt een lege
database een schema op dat *strenger* is dan productie, en dan bevestigt een
RLS-test iets wat daar niet waar is.

### 2.2b Toepassen op productie — met `psql`, niet met de CLI

⚠️ **`npm run db:push` bestaat sinds 01-09-2026 niet meer, en dat is een
reparatie en geen versobering** (QS8-251). Het commando riep `supabase db push`
aan, en **die CLI kan de drie letterversies niet lezen**:

```
0039a_weekpas_maximum_niet_voor_anon.sql
0041a_weekpas_maximum_search_path.sql
0052a_triggerfuncties_bewaking.sql
```

Sommige versies lezen een bestandsnaam met `^([0-9]+)_` en slaan die drie dus
stilzwijgend over — niet bij `push` en niet bij `repair`.
`docs/decisions/004-migratieregister.md` schreef dat in juli al op, met zoveel
woorden: *"Dit project gebruikt de CLI niet voor het toepassen van migraties."*

**Alleen: het commando stond er wél, en dit handboek noemde het hét pad.** Het
beslisdocument zei "niet met de CLI", `package.json` en §2.2b zeiden "zo doe je
het". Dat is dezelfde vorm als QS8-125 — één vraag, twee documenten, twee
antwoorden — en het is erger dan een verouderde regel: je komt erachter met een
half toegepaste migratieset op **productie**, op een gratis tier zonder
automatische backups, met een commando dat het handboek je net had aangeraden.

⚠️ `register:controle --streng` stond áchter `supabase db push` in dezelfde
keten, dus het gat was **luid en niet stil**. Dat deel van beslisdocument 004
klopte. Het is alleen de verkeerde plek om het te merken.

#### De route die wél werkt

Uitgevoerd op 31-08-2026 voor 0132 t/m 0138, en daarna nagemeten.

```bash
# 1. Dump vooraf. Gratis tier heeft geen automatische backups (regel 20).
npm run db:dump

# 2. Elk bestand, op nummer, met ON_ERROR_STOP zodat hij niet half doorloopt.
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0139_....sql

# 3. Per migratie een rij in het register — de CLI doet dit normaal voor je.
psql "$SUPABASE_DB_URL" -c \
  "insert into supabase_migrations.schema_migrations (version, name)
   values ('0139', 'de_week_startdag_verzet_de_lopende_week_mee');"

# 4. De schemacache van PostgREST verversen, anders geeft elke nieuwe functie
#    PGRST202 — ook al staat hij er.
psql "$SUPABASE_DB_URL" -c "notify pgrst, 'reload schema';"

# 5. Naast elkaar leggen. Dit is de stap die het verschil ziet tussen
#    "toegepast" en "toegepast én geregistreerd".
npm run register:controle -- --streng
npm run types:db
```

⚠️ **Stap 3 is de stap die je vergeet**, en hij is stil: de migratie draait, het
schema klopt, en het register loopt achter. `register:controle --streng` is de
enige die dat ziet.

⚠️⚠️ **Stap 5 schrijft sinds 17-09-2026 (QS8-517) ook `supabase/uitgerold.json`**
— de gemeten lijn, het aantal registerrijen, de datum en de bron. Commit dat
bestand mee; dat is het hele punt ervan. Dit is de enige plek waar de sleutel er
per definitie is, en daarmee de enige plek waar die meting gratis is.

Elke sessie daarna leest hem **zonder sleutel** met `npm run uitrolstand:controle`
— in de poort, in CI en in een cloudsessie. Die controle bewijst niet wat
productie draait (dat kan alleen stap 5), maar wel dat het opgeschreven getal
intern klopt met de map, en hij zegt hoe oud het is. 📏 De aanleiding is dat de
stand hiervóór alleen als met de hand overgetypt proza in `docs/WERKVOORRAAD.md`
stond, en de drift daardoor tot 52 bestanden groeide zonder dat er iets rood
werd (QS8-505). Afweging in
`docs/decisions/2026-09-17-de-uitrolstand-is-een-gegeven-en-geen-alinea.md`.

⚠️ **De volgorde is niet vrij.** Latere migraties herschrijven functies uit
eerdere; door elkaar afspelen zet een oudere definitie terug.

#### Waarom niet gewoon de letterversies hernummeren

Omdat ze op productie **al toegepast zijn**, met precies die versie in het
register. Hernummeren maakt de map onverenigbaar met wat er draait — zie QS8-122
en QS8-237. `npm run migratie:hernummer` weigert een bron die in het register
staat, en dat is met opzet.

#### De grendel

`npm run migraties:controle` wordt sinds QS8-251 rood zodra `package.json` een
script bevat dat `supabase db push` aanroept terwijl er letterversies in
`supabase/migrations/` staan. Daarmee kan deze tegenspraak niet terugkomen —
en de grendel is met de hand rood gemaakt voordat hij geloofd werd.

### 2.3 Wat een migratie moet hebben

Uit `CLAUDE.md`, procesregel 20 — elk bestand in `supabase/migrations/`:

1. **Idempotent.** `create table if not exists`, `create or replace`,
   `drop policy if exists` vóór `create policy`. Twee keer draaien mag niets
   kapotmaken.
2. **Rollback-pad in de kop**, als commentaar. Niet "dat verzin ik dan wel";
   op het moment dat je hem nodig hebt, heb je geen tijd om te verzinnen.
3. **Dump vooraf** zodra er data in staat.

#### ⚠️ 2.3a Verandert de migratie een RPC-handtekening? Dan hoort er een deploy bij

Een edge-functie roept een RPC aan via PostgREST, op naam **en argumentnamen**.
Dropt een migratie de oude handtekening, dan geeft PostgREST de gedeployde
functie `PGRST202` — de functie staat niet in de schemacache. De drie jobs vangen
hun fouten zacht af en geven een 200 terug (zie §"Foutrapportage vanuit de Edge
Functions"), dus **het valt stil zonder dat iets rood wordt**.

⚠️ Dat is geen theoretisch geval. `0185` dropt `activeer_weekplanstap(uuid, date,
integer)` en zet er `(uuid, date)` neer; de rollover die vandáág draait roept de
driearguments vorm aan. Tussen het toepassen van de migratie en het opnieuw
deployen schuift er geen enkele weekplanstap meer in — elk uur, voor iedereen —
terwijl het afschrijven van gemiste weken gewoon doorloopt. De rollover zegt zelf
wat dat betekent: *"een plan dat niet inschuift, is een week waarin de gebruiker
niets te doen heeft zonder dat iemand dat besloten heeft."*

**Dus: migratie en `npx supabase functions deploy <functie>` in dezelfde ronde.**

⚠️ **Of beter: neem de volgorde-eis wég in plaats van hem op te schrijven.** Laat
de oude handtekening één release als dunne wrapper staan die zijn verdwenen
argument negeert en doorgeeft aan de nieuwe vorm; drop hem in een volgmigratie
zodra de deploy gedraaid heeft. Dan is de deploy weer een gewone deploy in plaats
van een race die je stil verliest. `0186` doet dat voor `activeer_weekplanstap`
(QS8-324) en is het model om na te volgen — inclusief de revoke, want een verse
`create` krijgt van Supabase execute voor `anon` en `authenticated` en dan is de
wrapper zelf het gat. `npm run edge:gedeployd`
ziet het achteraf, en alleen met een `SUPABASE_ACCESS_TOKEN` — dat is een
controle, geen volgordegarantie.

⚠️⚠️ **Maar die wrapper neemt de eis maar in één richting weg, en dat stond hier
niet — gevonden in de security-ronde op QS8-548, 19-09-2026.** Hij dekt
*migratie vóór deploy*: de oude bundel blijft werken omdat de oude handtekening
er nog is. Hij dekt **niet** *deploy vóór migratie*: de nieuwe bundel roept de
**nieuwe** handtekening aan, en die bestaat op productie pas als de migratie
gelandt is. Wie dus `npx supabase functions deploy` draait terwijl de migratie
nog niet is toegepast, krijgt exact hetzelfde stille faalbeeld — `PGRST202`, een
`console.error`, een 200 en een telling van nul.

📏 Bij `0294` is dat geen randgeval: `supabase/uitgerold.json` zegt dat productie
op `0282` staat (gemeten 17-09-2026) terwijl de map veel verder is, dus de
migratie ligt daar gegarandeerd nog niet.

**De regel die hier dus geldt is: migratie eerst, deploy daarna — altijd.** De
wrapper maakt alleen dat je tussen die twee mag ádemen; hij maakt de volgorde
niet vrij. Draai `npm run uitrolstand:controle` vóór een deploy om te zien of de
map vóórloopt, en land eerst de migraties. Voor de **webbundel** is dat sinds
QS8-853 een grendel en geen zin meer: `npm run deploy` weigert zolang de map
vóórloopt (§3). Voor `npx supabase functions deploy` is het nog steeds een zin.

### 2.4 Volgorde van de bestaande migraties

| Bestand | Wat | Toegepast |
|---|---|---|
| `0001_schema.sql` | 23 tabellen, constraints, indexen | ja |
| `0002_functions_triggers.sql` | RLS-hulpfuncties, `join_group_with_code`, triggers | ja |
| `0003_rls.sql` | 48 policies | ja |
| `0004_harden_functions.sql` | `search_path` vastgezet op de functies | ja |
| `0005_fix_group_visible_streaks.sql` | Repareert de gedeelde reeks | ja, 16-08 |
| `0006_close_rls_gaps.sql` | Vijf RLS-gaten uit de security-review | ja, 16-08 |
| `0007_weekly_goals_points_bounded.sql` | Bovengrens op het puntenmodel | ja, 16-08 |
| `0008_join_group_rate_limit.sql` | 20 join-pogingen per dag; moderatie-bypass weg | ja, 16-08 |
| `0009_create_group_rpc.sql` | `create_group` — groep aanmaken kán weer | ja, 16-08 |
| `0010_chat_message_immutable_fields.sql` | Bericht hoort bij zijn gesprek | ja, 16-08 |

### 2.5 De RLS-tests

**Draai ze lokaal. Dat is sinds QS8-119 de standaard.**

```bash
npm run rls:stack      # schema opbouwen + PostgREST starten
npm run rls:lokaal     # de suite ertegenaan — ongeveer vijf seconden
npm run rls:stack:stop
```

Geen credentials, geen netwerk, en het echte project wordt niet aangeraakt. De
suite praat tegen een **echte PostgREST** op een database die uit
`supabase/migrations/` is opgebouwd — aantoonbaar hetzelfde schema als productie
(§2.2a).

#### Wat je lokaal niet toetst

Het platform. Er draait geen GoTrue, dus er is geen bewijs dat een echte sessie de
claims draagt die de policies verwachten. Eén test in `token.test.ts` doet die
vergelijking en slaat zichzelf lokaal over.

⚠️ **Draai vóór een merge die auth, RLS, goedkeuring of commitments raakt dus
beide** — lokaal voor het snelle bewijs, productie voor de bevestiging:

```bash
npm test                        # alleen het unit-project: draait de RLS-suite nooit
npm run rls:lokaal              # tegen de lokale stack (RLS_DOEL=lokaal)
npx cross-env RLS_DOEL=productie RLS_TEST_ALLOW_PROD=1 vitest run tests/rls/<bestand>   # bewust tegen productie (werkt in cmd, PowerShell en bash)
```

⚠️ **Productie is nooit een stille standaard (QS8-702).** Staan er Supabase-sleutels
in `.env` en is `RLS_DOEL` niet gezet, dan faalt de suite luid bij het laden. Hij
valt dus niet meer terug op productie. Een run tegen productie eindigt rood zolang
er testaccounts achterblijven (accountverwijdering faalt daar tot QS8-692 is
uitgerold), en dat is bedoeld.

Tegen productie maakt de suite echte gebruikers aan en ruimt ze op met de
service-role-key. Daar staan twee sloten op (`RLS_DOEL=productie` én
`RLS_TEST_ALLOW_PROD=1`; zet de tweede niet vast in `.env`) en ze blijven staan: er is nog één goede reden om er te draaien, en zolang die
bestaat kan de héle suite er per ongeluk heen.

#### In CI

**Ze draaien sinds 24-08 in CI**, in een eigen job (`rls` in `.github/workflows/ci.yml`)
met een `postgres:16`-service en de PostgREST-binary. **Geen secrets**, en dat hoort
zo te blijven: komt er ooit een `secrets.` in die job, dan draait CI weer tegen
iets echts en is de reden daarvoor het opschrijven waard.

De binary is vastgepind op versie én sha256. Een binary die in CI draait haal je
niet blind uit een release.

⚠️ Wat er **niet** in CI draait is de variant tegen productie. `SUPABASE_SERVICE_ROLE_KEY`
omzeilt RLS en hoort niet in een runner die op elke PR draait.

### 2.6 De lokale opstelling — wat er precies draait

Twee processen, allebei de échte software:

1. **Postgres 16**, met het schema uit `scripts/schema-opbouwen.sh`.
2. **PostgREST**, de binary van
   [github.com/PostgREST/postgrest/releases](https://github.com/PostgREST/postgrest/releases).
   Zet hem in `$TMPDIR/goalbuddies-lokale-stack/` of wijs hem aan met
   `POSTGREST_BIN`.

⚠️ **Geen** `supabase start`**, en dat is een omstandigheid en geen principe.**
Die haalt de volledige stack binnen (Postgres, PostgREST, GoTrue, Realtime,
Storage, Studio, een mailserver) en is de betere keus als hij het doet — meer
platform voor minder eigen gedoe. Op de machine waar dit gebouwd is, kon het niet:
Docker Hub was achter de proxy niet bereikbaar. Werkt `supabase start` bij jou wel,
gebruik dat dan en wijs `RLS_LOKAAL_URL` naar de API van die stack.

⚠️ `supabase/shim/0000_supabase_shim.sql` vult aan wat het platform normaal
meebrengt: de rollen, `auth.uid()`, `auth.users`, de realtime-publicatie, de
standaardrechten, en twee functies die de rol van GoTrue overnemen bij het
aanmaken en verwijderen van een testgebruiker.

**Die twee functies horen nooit op productie.** `supabase/shim/` zit niet in
`supabase/migrations/`, dus `db push` neemt ze niet mee — en
`tests/scripts/steiger.test.ts` wordt rood zodra een migratiebestand `shim_`
noemt.

---

### 2.5f ⚠️ De gezondheidsvraag en het delen per groep (QS8-955 en QS8-977) — eerst de webclient, direct daarna de migraties

Besluit van Quinten, 22-12-2026. De migraties zijn die van QS8-955 (`doel_gevoeligheid`) en QS8-977
(`doel_deelbevestiging`); hun nummers staan pas vast bij het mergen. Ze gaan in dezelfde ronde mee als die van QS8-954, en die
wil de webclient eerst, omdat anders niemand een week kan afronden.

⚠️ **Geldt niet voor E2 (besluit Quinten, 23-12-2026).** QS8-954 (#1029), de reden voor "web eerst", gaat naar ronde 2. In E2
gaan de migraties van QS8-955 en QS8-977 (0367 en 0368) dus **eerst, en daarna de webclient**, volgens §2.3a. Het venster
hieronder speelt dan andersom: een tab met de oude bundel, tot hij herlaadt. **Zodra #1029 in ronde 2 meegaat, geldt deze
paragraaf weer onverkort.**

1. Rol de webclient uit, met dezelfde vlag als bij QS8-954 (`--migraties-lopen-achter`).
2. Pas direct daarna de migraties toe, die van QS8-955 vóór die van QS8-977.

**Wat er in het venster ertussen niet werkt** (uit de code afgeleid, niet nagespeeld): een teamaandeel nemen mislukt, want de
client stuurt `p_antwoord` mee, en een antwoord op de gezondheidsvraag wordt niet bewaard. Houd het venster dus kort.

**Een tab met de oude bundel** kan na de migraties een doel zonder antwoord niet delen, geen teamaandeel nemen, en zegt op de
uitnodigingskaart "Werkt nog niet aan een gedeeld doel", ook bij wie wel deelt. Herladen lost dat op.

### 2.5g De vraag bij een straf van vóór een later "ja" (QS8-982)

⚠️ **In dezelfde ronde als §2.5f, direct na de migratie van QS8-977.** De migratie (`doel_strafvraag`) legt de vraag alsnog
vast voor wie al "ja" zei, maar niet voor "nee", dan een straf, dan "ja": het moment van het "ja" is nergens bewaard. Loopt
0367 al een tijd zonder deze migratie, dan krijgen die gebruikers de vraag nooit en leest hun getuige later wel de tekst.

Staat de tabel er nog niet, dan toont de webclient de vraag niet; er valt niets om. Na de uitrol: `npm run types:db` (gedaan op 23-12-2026 in QS8-990; de typebrug is weg).

### 2.5h Een andere titel laat het "nee" vervallen (QS8-980)

Alleen een trigger op `goals`, na de migraties van §2.5f en §2.5g. Komt hij later dan de webclient, dan stelt *Doel bewerken* de vraag
al wel, maar houdt een oude app zijn oude antwoord. Er zijn geen nieuwe typen nodig.

### 2.5i De uitdaging van een groep (QS8-935, migratie 0397) — volgorde

1. Dump, dan 0397 toepassen (§2.2b), **vóór** de deploy: de banner en de kaart in Groepsbeheer vragen `groepsuitdaging()` op.
2. `select jobname, schedule from cron.job where jobname = 'dagjob-uitdagingen';` geeft één rij, `20 3 * * *`. Ontbreekt
   hij, dan blijft de afspraak van een afgelopen uitdaging staan: draai het laatste blok van 0397 opnieuw.
   Kijk de volgende ochtend of hij ook geslaagd is: `select status, start_time from cron.job_run_details d join cron.job j
   using (jobid) where j.jobname = 'dagjob-uitdagingen' order by start_time desc limit 1;` geeft `succeeded`.
3. `npm run types:db`, daarna de tijdelijke typebrug weg (gedaan op 23-12-2026 in QS8-990, met de regel `soort` bij
   `OpenstaandeMelding` in `veiligheid.ts`), en in `scripts/adviseur-controle.mjs` het plafond van
   aanroepbare definer-functies met vier omhoog.
4. 0398 (QS8-948, meldpad voor de afspraak) gaat in dezelfde ronde, direct na 0397 en vóór de deploy.

### 2.5j Een weekafsluiting gaat mee met het account (QS8-987, migratie 0408) — volgorde

⚠️ **0408 vóór `deploy-web`.** Het verwijderscherm zegt dat je weekafsluitingen en de reacties verdwijnen.
Zonder 0408 blijven ze naamloos staan. Vanaf 0408 wist een accountverwijdering ook tekst van anderen, en die
komt alleen uit een back-up terug. Tel vlak vóór de migratie de rijen die al naamloos zijn, want 0408 ruimt
die niet op:

```sql
select (select count(*) from week_reviews where user_id is null) as afsluitingen,
       (select count(*) from week_review_replies where author_id is null) as reacties;
```

📏 Op 23-12-2026 waren dat er 0 en 0. Is het nu meer, dan is wissen een eigen besluit van Quinten. Na de
uitrol: in `docs/juridisch/` de blokken met `QS8-987` openen, en in artikel 8 van de privacyverklaring de regel
"Blijft, zonder je naam: je weekafsluitingen" weghalen (NL en EN), en P3 in `open-punten-voor-de-jurist.md` bijwerken.
### 2.5e ⚠️ De notitie, de bewijsfoto en het indienmoment (QS8-954 en QS8-969, migraties 0419 en 0420) — eerst de webclient, dan de migraties

**Dit is de omgekeerde volgorde van §2.3a, en dat is met opzet.** 0419 trekt het leesrecht op
`completions.note` en `completions.attachment_url` in. De oude webclient rondt een week af met
`insert … returning *`, en dat weigert de database daarna: **dan kan niemand een week afronden.** De
nieuwe client noemt zijn kolommen en werkt ook op het schema van vóór 0419.

1. Pas eerst alle migraties vóór 0419 toe (§2.2b) en werk `supabase/uitgerold.json` bij.
2. Rol de webclient uit met `npm run deploy -- --migraties-lopen-achter`. De vlag is hier nodig omdat
   0419 en 0420 dan nog ontbreken; de GitHub-workflow geeft hem niet door (§3).
3. Pas 0419 en direct daarna 0420 toe, en draai `npm run register:controle -- --streng`.

**0420 heeft dezelfde volgorde nodig:** hij trekt `completions.submitted_at` in, en de oude client vraagt die
kolom terug bij het afronden. ⚠️ Tussen stap 2 en 3 geeft Statistiek een foutmelding: de nieuwe client leest
`mijn_voltooiingsmomenten()`, en die komt pas met 0420. Houd die tijd kort.

Een tab die de oude bundel nog open heeft, kan tot een herlaadbeurt niet afronden.

### 2.5k `updated_at` van een doel dicht voor de groep (QS8-1019, migratie 0422) — volgorde

⚠️⚠️ **0422 pas ná `deploy-web`, andersom dan gewoonlijk.** De oude bundel vraagt `updated_at` terug bij het aanmaken
en wijzigen van een doel. Op het nieuwe schema weigert Postgres dat, en het doel wordt niet opgeslagen. De nieuwe
bundel werkt ook zonder 0422. Een tabblad dat nog open staat, moet eerst herladen. Na de migratie: `npm run types:db`.
Speel hem af **in één transactie** (`psql --single-transaction -f …`), en daarna `notify pgrst, 'reload schema';`. Hij
dropt `goal_dashboard` en `koppelbare_doelen()` en maakt ze opnieuw; breekt hij halverwege af, dan laadt geen doelenlijst.
Nameten: `select has_column_privilege('authenticated','public.goals','updated_at','select');` geeft `f`.

### 2.5l Zelf een notitie of foto delen (QS8-962, migratie 0423): na 0419, in hetzelfde venster

0423 leest `mag_bewijs_zien()` uit 0419, de poort uit 0370 en `doel_gevoeligheid` uit 0367, dus hij komt na die drie. De
webclient van QS8-962 roept drie functies uit 0423 aan. Staat die client er eerder, dan tonen het deelblok bij het afronden
en het blok op de groepspagina een laadfout. Afronden zelf blijft werken.

In de batch van ronde 2 zit QS8-962 in dezelfde bundel als QS8-954, dus in de webclient van stap 2 van §2.5e. Pas 0423 toe
in stap 3, direct na 0419 en 0420 (en 0421 en 0422), zodat die laadfout alleen in dat korte venster staat.

### 2.5m De rest van de batch van ronde 2 (migraties 0424 tot en met 0431): in hetzelfde venster, na 0423

| Migratie | Issue | Wat ervoor moet | Als de client er eerder staat |
|---|---|---|---|
| 0424 | QS8-1022 | na 0391 en 0404 (die staan er al) | niets: de client roept hem niet aan |
| 0425 | QS8-1028 | niets | de beheerder ziet "Iemand" in plaats van de naam, met een `reportError`; beslissen blijft werken |
| 0426 | QS8-1029 | ⚠️ **eerst `pg_dump --data-only -t public.groups`**: de migratie hernoemt bestaande automatische groepen | de melding bij een doel zonder streefdatum is de oude ("verstreken") |
| 0427 | QS8-962 | na 0423 en 0368 | `bevestigd` ontbreekt, de client valt terug op "ja"; de database weigert dan ook nog niet, dus 0427 hoort direct na 0423 |
| 0428 | QS8-1027 | na 0394 | niets: alleen triggerfuncties en interne helpers |
| 0429 | QS8-1028 | na 0425 | de knop "aanvraag intrekken" geeft een fout; de rest van de zoeklijst werkt |
| 0430 | QS8-989 | na 0370 | niets: alleen `groep_helden()` wordt strenger |
| 0431 | QS8-1053 | na 0428 (`drempel_haalbaar()`) | Vandaag toont de zin `vandaag.wachtend_zonder_termijn` niet; de client vangt de fout op met een `reportError` en toont de week zoals vóór QS8-1053 |

Allemaal in stap 3 van §2.5e, direct na 0423, in de volgorde van hun nummer. 0426 werkt `groups.name` bij; de trigger
`groups_beoordelaar_weg` die QS8-1027 (0428) herdefinieert vuurt alleen bij `update of status` (📏 `pg_get_triggerdef`
op de lokale stack), dus de volgorde tussen die twee maakt niet uit. Daarna `npm run types:db` en de typebruggen weg (`npm run poort` zegt welke).

⚠️ **De definer-ratel (`adviseur:controle`, QS8-1046) staat op 143 voor `authenticated`, gemeten vóór deze batch.**
0419–0431 voegen er negen toe die `authenticated` mag uitvoeren, alle negen besloten met een eigen `grant`:
`voltooiing_bewijs`, `mag_open_week_zien`, `mijn_voltooiingsmomenten`, `mijn_weekdelingen`, `zet_weekdeling`,
`gedeeld_in_groep`, `aanvragers_van_groep`, `trek_lidmaatschapsaanvraag_in` en `mijn_weken_zonder_termijn` (0431) (📏 lokaal nagelopen op 0431, met
`has_function_privilege` en `prosecdef`; `groep_had_beoordelaar`, die 0428 dropt, had geen grant). Na de uitrol wordt
de controle tegen productie dus rood op 152 (143 + 9). Zet het plafond dan in een eigen PR op wat de controle tegen productie meet, met deze negen namen als reden. ⚠️ Lokaal tel ik op 0431 **153**; de negen namen zijn per naam nagelopen, dus het verschil van één ligt niet in deze batch. Waar het wel ligt, is niet gemeten. Eerder kan niet: de ratel slaat twee kanten op.

### 2.5n De batch van ronde 3 (migraties 0432 tot en met 0438): na ronde 2

✅ **Uitgerold op 24-12-2026** (#1094, `main` 9c277545). 📏 Productie gemeten om 08:20 UTC, alleen lezen: register
0438|441, `goals.max_points` bestaat niet meer, één `drempel_haalbaar()` met vijf argumenten, definer-ratel 156.

⚠️⚠️ **Stap 0, vóór alles: `pg_dump --data-only -t public.goals`.** 0433 dropt de kolom `goals.max_points`, en dat is
niet terug te draaien zonder die dump (grens 2; akkoord van Quinten op QS8-1040 op precies die voorwaarde).

Daarna: **eerst `deploy-web`, dan alle zeven** in nummervolgorde na 0419–0431 van ronde 2, elk met
`psql --single-transaction`. 0432 dropt de oude `drempel_haalbaar()` voordat hij hem opnieuw maakt, en zonder
transactie kan niemand een groep meer verlaten als hij halverwege faalt. De nieuwe webclient werkt op het schema van
0431, dus eerst de web is overal veilig. ⚠️ **Voor 0435 is het nodig**: de oude client schrijft het gezondheidsantwoord
vóór de mijlpalen, en onder 0435 wist de eerste mijlpaal dat "nee" dan meteen. Voor 0436 (de oude client kent
`bevestiging_nodig` niet) en 0438 (hij kent `approval_rule_changed` niet) is het de voorkeur; de andere vier mogen in
elke volgorde. *(Tot 24-12-2026 stond hier "geen ervan vraagt een andere volgorde met `deploy-web`"; dat was voor 0435 te
ruim, gevonden bij het nalopen van de clientdiff voor de uitrol.)*

| Migratie | Issue | Wat ervoor moet | Als de client er eerder staat |
|---|---|---|---|
| 0432 | QS8-1027 (vervolg, "ja, meetellen") | na 0428 en 0431. Speelt het hele lichaam van 0428 opnieuw af; `drempel_haalbaar()` krijgt een vijfde argument met `default false`, en 0431 roept hem met vier aan | niets: alleen triggerfuncties en interne helpers |
| 0433 | QS8-1040 | ⚠️⚠️ **destructief: `alter table goals drop column max_points`.** Eerst `pg_dump --data-only -t public.goals`, daarna pas de migratie. **Akkoord van Quinten op 23-12-2026 (grens 2), op voorwaarde van die dump vooraf**: reactie op QS8-1040 van 19:03 UTC. De kolom is afgeleid (de som van de plafondpunten), en het rollback-pad in de kop rekent hem opnieuw uit. Na 0424 | niets: de client leest het plafond al uit `mijn_doelvelden` |
| 0434 | QS8-1041 | na 0420 (die dezelfde policy herdefinieert) | niets: alleen `weekly_goals_select` wordt strenger |
| 0435 | QS8-1049 | na 0368; vóór of samen met de doelcoach van QS8-974, en de telling van de sectie bovenaan dit document vlak ervoor | niets: alleen twee triggers op `milestones` |
| 0436 | QS8-1052 | na 0373 | niets: de vorm van `profiel_doelen_van_lid()` blijft gelijk |
| 0437 | QS8-1050 | na 0432 (herdefinieert `drempel_haalbaar()` met vijf argumenten en de vier stempeltriggers vanuit de lichamen van 0432, niet van 0428) | niets: alleen interne functies en triggers |
| 0438 | QS8-1048 | na 0432 en 0437 (herdefinieert `bevries_goedkeuringsdrempel()` en `beoordelaar_valt_weg()` vanuit de lichamen van 0432, en de allowlists: die van de chat uit 0387, die van `group_events` uit 0397) | een oude client kent `approval_rule_changed` niet en toont de opgeslagen zin ("Iemand heeft de goedkeuringsregel…"). ⚠️ Nummer voorlopig, botst met QS8-1050 (ook 0432); wie als tweede landt hernummert |

✅ **0435 en 0436 samen: in ronde 3 gerepareerd** (QS8-1052, 1ce47843). Een nieuwe of bewerkte mijlpaal laat "nee"
vervallen (0435), en 0436 telt een onbeantwoord doel niet meer mee (besluit van Quinten van 23-12-2026 19:25 op QS8-960).
Ook telt het alleen groepen die de kijker en het lid delen. Uitrollen mag dus zoals de tak nu is.

⚠️ **De definer-ratel (`adviseur:controle`) gaat na ronde 3 drie omhoog**, naar **156** tegen productie (153 na
ronde 2, per naam gemeten op 23-12-2026, #1085): `groepsgenoot_zichtbare_weekdoelen` (0434, nieuw), `profiel_doelen_van_lid`
(0436, van invoker naar definer) en `koppeling_leesbaar` (0436, nieuw; een policy roept hem aan als de aanroeper).
📏 Lokaal op 0438: 156. De andere nieuwe functies van 0432–0438 krijgen geen grant voor `authenticated`. Na de uitrol: `npm run types:db`, en de typebruggen van ronde 2 en 3 weg
(`npm run poort` zegt welke). ✅ Gedaan in de nazorg van ronde 3 (24-12-2026): de types van productie, de brug van 0434
weg, de ratel op 156 met de drie bij naam.

### 2.5o De sociale lus (QS8-1065, migraties 0439 tot en met 0444): eerst de database

Volgorde: `pg_dump --data-only -t public.completion_approvals`, dan 0439 tot en met 0444 (elk
`psql --single-transaction`), dan pas `deploy-web`. De nieuwe client roept drie nieuwe RPC's aan; op het oude schema
geven die een fout. De nummers zijn sinds batch R4b (24-12-2026) definitief; de volgorde van de hele batch staat in §2.5p.

| Migratie | Wat | Let op |
|---|---|---|
| 0439 | zin terug bij goedkeuren (CHECK 200), `bevestigingen_van_mijn_weken()`, zin wissen bij accountverwijdering van de beoordelaar | de CHECK faalt zichtbaar als productie al een goedgekeurde rij met meer dan 200 tekens heeft; niet vooraf gemeten |
| 0440 | tabel `feedback`, `stuur_feedback()`, `feedback_voor_beheerder()` | niets |
| 0441 | `groepskaart_signalen()` | niets |
| 0442 | tabel `groepsuitnodigingen`, `uitnodigbare_groepen_voor()`, `nodig_uit_voor_groep()`, `mijn_groepsuitnodigingen()`, `beantwoord_groepsuitnodiging()`; herdefinieert `toestemming_vast()` en `zet_groepszichtbaarheid()` (reden `met_onbekenden`) | herdefinities: vergelijk het lichaam met wat er op productie staat (`registerdrift:controle`) |
| 0443 | trigger die een zin terug in een groep die vindbaar is of was niet bewaart | niets; bestaande zinnen blijven staan en onleesbaar via 0439 |
| 0444 | CHECK `groups_vindbaar_goedkeuring_verplicht` leest ook `ooit_vindbaar`; herdefinieert `zet_groepsgoedkeuring()` (reden `met_onbekenden`) | de CHECK faalt zichtbaar als er een groep met `ooit_vindbaar` en goedkeuren uit is; 📏 24-12-2026: 0. Meet opnieuw vlak voor de uitrol: `select count(*) from groups where (ontdekbaar or ooit_vindbaar) and not goedkeuring_verplicht` moet 0 zijn |

⚠️ De definer-ratel (`adviseur:controle`) gaat omhoog met de vier van 0439–0441 (`bevestigingen_van_mijn_weken`,
`stuur_feedback`, `feedback_voor_beheerder`, `groepskaart_signalen`) en de zes van 0442; meet hem na de uitrol tegen productie. Daarna `npm run types:db` en
de typebruggen van QS8-1065 weg.

### 2.5p Batch R4b (QS8-1065, QS8-1066, QS8-1077, QS8-1074; migraties 0439 tot en met 0447): de volgorde

W = eerst de webapp, M = eerst de migratie. Productie stond bij het samenstellen op `0438` (`list_migrations`,
24-12-2026). ⚠️ Elke stap pas na Quintens eigen "backup gedaan". Op 0443 na bevatten ze allemaal een `security definer`
(0446 en 0447 zonder `grant`), en die vragen eerst een meerkeuzevraag aan Quinten.

| Stap | Wat | Soort | Backup vooraf |
|---|---|---|---|
| 1 | dumps: `pg_dump --data-only -t public.completion_approvals`; `-t public.groups -t public.group_events`; `--table=public.profiles --column-inserts` (`profiles-voor-0447.sql`) | | alle drie vóór stap 2 |
| 2 | 0439 tot en met 0444 (QS8-1065), elk `psql --single-transaction`; zie §2.5o | M | `completion_approvals` |
| 3 | 0445 (QS8-1066): twee kolommen op `porren`, `beantwoord_por()` en `mijn_porantwoorden()` | M | geen gevulde kolom verandert; de tabeldump van `porren` is optioneel |
| 4 | 0446 (QS8-1077): trigger `archiveer_lege_groep()` en een eenmalige inhaalslag die groepen zonder leden archiveert, behalve teams | M, de client hangt er niet van af | `groups` en `group_events`; het rollback-pad leest de spoorrij `geen_leden_inhaal` |
| 5 | `deploy-web` | | |
| 6 | 0447 (QS8-1074): maakt namen uit het mailadres leeg en laat `display_name` `null` toe | W | `profiles` (verplicht, raakt echte gebruikers) |

⚠️ **0447 komt ná de webapp.** De oude client leest een naam als verplichte tekst, en één lid zonder naam laat dan de
hele lijst mislukken. De nieuwe client leest beide vormen (`toonNaam()`, en `schrijver_bestaat` valt terug op
`false`). Stap 2 tot en met 4 komen vóór de webapp, omdat die client de nieuwe RPC's aanroept.

### 2.5d Een adempauze geeft een verbruikte weekpas terug (QS8-861, migratie 0353) — volgorde

⚠️ **Pas na de uitrol van 0344–0348, en 0353 vóór `deploy-web`.** De bundel van QS8-861 zegt in
het adempauzeformulier "De weekpas die je voor die week inzette, krijg je terug." Zonder 0353
houdt de database die pas. 0353 verandert de CHECK op `week_pass_events` (er komt `returned` bij)
en herdefinieert `plan_adempauze()` en `weekpas_standen()`; wacht dus op Quintens "backup gedaan".
Het nummer is **0353** (na #868, #869, #864 en #880), hernummerd op 13-12-2026. Beslisdocument:
`docs/decisions/2026-12-06-een-weekpas-achteraf-binnen-een-venster.md`.

### 2.5c De weekbelofte in het datamodel (QS8-758, migratie 0312) — volgorde

⚠️ **Wacht op Quintens "backup gedaan"**: 0312 wijzigt `commitments` (twee kolommen, een
CHECK, een versmalde unieke index en twee nieuwe) en herdefinieert vijf strafpaden. Geen
Edge Function leest de nieuwe kolommen. Ná de migratie: `npm run types:db`, en daarna
`NogNietInTypes` uit `src/modules/commitments/api.ts` weghalen.

⚠️⚠️ **Sinds QS8-760 (migratie 0314) heeft de bundel wél een volgorde: 0312 vóór
`deploy-web`.** `fetchCommitments()` en het aanmaken van een commitment vragen
`periode_start` op (`COMMITMENT_KOLOMMEN` in `src/modules/commitments/kolommen.ts`).
Zonder die kolom geeft PostgREST `42703`, en dan valt het doelscherm om en lukt geen
enkele straf of beloning meer. Volgorde op productie: 0312, 0313, 0314, dan pas de
bundel. 0314 zelf vervangt `commitments_insert` en zet een trigger op `commitments`;
ook die wacht op Quintens "backup gedaan".
Beslisdocument: `docs/decisions/2026-11-20-de-belofte-is-een-commitment-met-een-getuige.md`.

⚠️ **Sinds QS8-761 staat er een beloftescherm (`/doel/belofte/[id]`) met een knop op het
doelscherm, en dat scherm werkt pas ná 0312, 0313 en 0314.** `fetchBelofteStand()`
filtert op `periode_start`, en `gaWeekbelofteAan()` stuurt die kolom mee: vóór 0314
heeft `authenticated` er geen INSERT-grant op en geeft elke belofte `42501` ("Deze
belofte kon niet vastgelegd worden"). Dezelfde volgorde dus: de drie migraties, dan
`npm run types:db` (en `NogNietInTypes` plus `belofterij()` in
`src/modules/commitments/api.ts` vereenvoudigen), dan pas `deploy-web`.
Beslisdocument: `docs/decisions/2026-11-20-het-beloftescherm-vraagt-elke-keuze-en-toont-wat-het-opslaat.md`.

### 2.5d De pushmelding bij een por (QS8-976, migratie 0380) — volgorde en aanzetten

⚠️ **Migraties 0378, 0379 en 0380 vóór `functions deploy notificaties`, en vóór `deploy-web`.** De
profielquery van de job leest `notify_por` en `meldingsrust`; ontbreekt een van de twee, dan faalt
élke profielpagina en krijgt niemand een melding. Na de migraties: `npm run types:db`, en daarna
`NogNietInTypes` uit `src/modules/auth/profile.ts` weghalen. Wacht op Quintens "backup gedaan".

**Na de uitrol gebeurt er niets, en dat is de bedoeling:** `porpush_aan()` geeft `false`, de
schakelaar is niet te zien en er gaat geen melding uit. Aanzetten is een eigen migratie die alleen die
functie op `true` zet, na een besluit van Quinten; uitzetten is dezelfde migratie met `false`.
⚠️ **Eerst de privacytekst:** porren staan daar nog niet in
(`docs/juridisch/open-punten-voor-de-jurist.md`), en deze melding loopt via Expo of de pushdienst van de browser.
⚠️ **En `meldingsrust.nog_niet`:** die zin zegt dat er bij Samenvatting niets verandert aan wat je krijgt. Met de vlag
aan klopt dat niet meer, want de por-melding stopt daar wél.
Beslisdocument: `docs/decisions/2026-12-23-een-por-belt-hooguit-een-keer-en-zegt-niet-wie.md`.

### 2.5c Meldingsrust (QS8-933, migratie 0379) — volgorde

⚠️ **Migratie 0379 vóór `deploy-web`.** De instelling schrijft `profiles.meldingsrust`;
bestaat de kolom nog niet, dan faalt het bewaren van de keuze met een databasefout. Er is
geen deploy van `notificaties` nodig voor 0379 alleen; de job leest de kolom sinds QS8-976 (§2.5d) en QS8-938 (0381). Na de
migratie: `npm run types:db` (de zes regels in `src/lib/database.types.ts` zijn met de hand
in de vorm van de generator gezet, omdat er hier geen database met 0379 was). Wacht op
prompt E en op Quintens "backup gedaan".
Beslisdocument: `docs/decisions/2026-12-21-meldingsrust-is-een-voorkeur-en-geen-toestemming.md`.

### 2.5d De avondsamenvatting (QS8-938, migratie 0381) — volgorde

⚠️ **0379, 0380 en dan 0381, daarna `functions deploy notificaties`.** De profielquery van de job leest
sinds dit issue ook `meldingsrust` (0379); ontbreekt die kolom, dan faalt élke profielpagina en
staat het hele meldingenverkeer stil. 0381 wisselt een CHECK op `notifications_sent` en wacht op
Quintens "backup gedaan". Zonder de deploy krijgt wie `samenvatting` koos niets: dat faalt dicht.

⚠️ **QS8-932 (applaus) herdefinieert dezelfde CHECK `notifications_sent_kind_bekend`.** Wie als
tweede landt, neemt beide soorten op; git ziet dat conflict niet. In batch M staat ook `por_received` (0380) erin.

⚠️ **Aanzetten is één vlag voor allebei**, de losse melding en de samenvatting (§2.5a), en dus één
besluit van Quinten over beide. Haal in diezelfde release de zin "De samenvatting is er nog niet"
uit `meldingsrust.nog_niet` in nl en en: die klopt dan niet meer.

Terugdraaien: eerst de job, dan 0381, dan pas 0379 (en 0380 ertussen, zie §2.5d van de por). Beslisdocument:
`docs/decisions/2026-12-23-een-avondsamenvatting-over-al-je-groepen.md`.
### 2.5c Applaus op een voltooiing (QS8-932, migratie 0382) — volgorde

⚠️ **De applausmelding gaat aan bij de uitrol: besluit van Quinten, 22-12-2026.**
`applaus_melding_aan()` geeft in 0382 `true`. Er is dus geen aparte stap om hem aan te
zetten: zodra 0382 én de nieuwe `notificaties` draaien, kan wie die dag applaus kreeg
om 19:00 lokale tijd één melding krijgen ("Je groep gaf je applaus."). Dat geldt alleen
voor wie `notify_approval_received` aan heeft, en hooguit één keer per lokale dag.

Volgorde op productie:

1. **`pg_dump`, dan migratie 0382** (wacht op Quintens "backup gedaan"). Deze stap
   maakt de tabel, de RPC's en de trigger op `notifications_sent`, en breidt de
   CHECK `notifications_sent_kind_bekend` uit met `applause_digest`.
2. **`npx supabase functions deploy notificaties`.** De job roept
   `applaus_melding_voor()` aan. Draait de nieuwe functie vóór 0382, dan faalt die
   aanroep elk uur voor elk profiel. Dat stopt de rest van het verkeer niet, want een
   fout geeft `false` en `stuur()` wordt dan niet bereikt, maar het vult de logs.
   Controleer na deze stap dat productie draait wat de migratie belooft:
   `select public.applaus_melding_aan()` geeft `t`, en `pg_get_functiondef()` van
   `applaus_melding_voor` en `notifications_sent_applaus_grens` komt overeen met 0382.
   Het eerste mogelijke verzendmoment is 19:00 lokaal op de dag van de uitrol.
3. **`npm run types:db`**, en daarna de typebrug van applaus weg (gedaan op 23-12-2026 in QS8-990).
4. **`deploy-web`**. Vóór 0382 geven de knoppen onder een bevestigde week een fout
   (`geef_applaus` bestaat niet), en is de applausregel leeg.

Uitzetten kan altijd met een migratie van één regel: `applaus_melding_aan()` naar
`select false`. De trigger `notifications_sent_applaus_grens` weigert dan ook een rij die
de job toch zou schrijven. Beslisdocument:
`docs/decisions/2026-12-22-applaus-is-van-gever-en-ontvanger.md`.

### 2.5b Hoe wil je je voelen (QS8-733, migratie 0311) — volgorde

⚠️ **Migratie 0311 vóór `functions deploy notificaties`.** De profielquery van de job
leest nu ook `feeling`; bestaat die kolom nog niet, dan faalt élke profielpagina en
staat het hele meldingenverkeer stil (dezelfde val als 0310 hieronder). Na de migratie:
`npm run types:db` en de interface `NogNietInTypes` in `src/modules/auth/profile.ts` weghalen.
Beslisdocument: `docs/decisions/2026-11-20-hoe-wil-je-je-voelen-is-van-jou-alleen.md`.

### 2.5a De dagmelding per groep (QS8-755, migratie 0310) — volgorde en aanzetten

⚠️ **Migratie 0310 vóór `functions deploy notificaties`.** De profielquery van de job
leest `notify_group_digest`; bestaat die kolom nog niet, dan faalt élke profielpagina
en staat het hele meldingenverkeer stil (de job geeft toch een 200). Gebruik
`npm run uitrolstand:controle` voor de deploy.

⚠️ **Aanzetten is een handeling van Quinten** (grens 1): een migratie die
`public.groepsdigest_aan()` herdefinieert naar `select true`. Tot dan verstuurt niets.
Ook dan krijgt alleen wie `profiles.notify_group_digest` aanzette iets, en alleen uit een
groep met minstens drie actieve leden.

## 2.6a Storage — vier regels bij de eerste bucket

Sinds migratie `0126` heeft dit project een bucket **`avatars`** (privé, 2 MB,
`image/jpeg|png|webp`), sinds `0222` een tweede — **`chatfotos`** (privé, 1 MB,
dezelfde drie types) — en sinds `0227` een derde: **`bewijsfotos`** (privé, 1 MB,
idem). Wat bij de eerste geldt, geldt bij elke volgende.

⚠️ **Drie buckets delen één gratis tier van 1 GB.** Dat is geen detail meer bij
drie: loopt er één vol, dan liggen de profielfoto's er ook uit. Elke bucket heeft
daarom een dagteller met `// TODO(paid-tier)` erboven.

⚠️ **En ze delen bewust géén code.** `AVATAR_BUCKET`, `CHATFOTO_BUCKET` en
`BEWIJSFOTO_BUCKET` zijn drie letterlijke constanten in drie bestanden, en de
padbouwers zijn dat ook. `scripts/storage-controle.mjs` vindt alleen letterlijke
strings in `.storage.from(...)`; één gedeelde variabele maakt álle drie
onzichtbaar voor die controle. De duplicatie is de prijs en die is bewust
betaald — zie de kop van `src/modules/completions/bewijsfoto.ts`.

1. **Een bucket ontstaat in een migratie, nooit in het dashboard.** Een bucket
   die met de hand gemaakt is, staat nergens in deze repository — en dan kan
   `supabase/migrations/` het schema van productie niet meer opbouwen en toetst
   de RLS-suite een ánder schema dan er draait. `npm run storage:controle` gaat
   af zodra er code naar een bucket schrijft die geen migratie aanmaakt.
2. **`public = false`, en dat is geen voorzichtigheid.** Een openbare bucket
   omzeilt RLS volledig: elk bestand is met de URL alleen te lezen, buiten elke
   policy om. `storage:controle` wordt rood op élke openbare bucket.
3. **De bucketnaam is een constante, geen berekening.** `AVATAR_BUCKET` in
   `src/modules/auth/avatar.ts`. Een naam die uit een variabele komt, ontsnapt
   aan de controle hierboven.
4. **Tekenen gaat in één ronde per lijst.** Een privébucket vraagt een
   ondertekende URL per bestand; per rij tekenen is de N+1 uit
   schaalbaarheidsregel 12, en het groepsoverzicht is precies de plek waar dat
   pijn doet. Gebruik `metGetekendeAvatars(rijen, veld)` op het ophaalpad zelf.
   `npm run avatar:controle` wordt rood zodra een ophaalpad een avatar-kolom mapt
   zonder hem te tekenen.

⚠️⚠️ **Een `delete from storage.objects` verwijdert het bestánd niet, en dat is
het soort feit dat iemand over drie maanden aanneemt.** Die instructie haalt de
**metadata-rij** weg; de blob blijft in de objectopslag staan. Er is **geen manier
om vanuit een SQL-migratie te garanderen dat een bestand echt weg is** — dat
vraagt de Storage-API (`.remove()`) of een Edge Function.

Wat de rij weghalen wél doet: het bestand wordt onbereikbaar, want er is geen pad
meer om te ondertekenen. Dat is de grens van wat in een migratie haalbaar is, en
het raakt het hele AVG-verwijderpad:

- **een bericht verwijderen** ruimt het bestand wél op — `verwijderBericht()`
  roept de Storage-API aan, na de rij;
- **een account verwijderen** ruimt de metadata-rijen op (migratie `0224` voor de
  chat) en laat de bewijsfoto's als wees staan, onleesbaar. Sinds `0315` (QS8-692)
  raakt de verwijdering `storage.objects` niet meer, omdat `storage.protect_delete()`
  elke `delete` daarop per statement weigert; `verlopen_bewijsfotos()` wijst de wezen
  aan en de rollover verwijdert de objecten via de Storage-API, ten hoogste 500 per
  uur. ⚠️ **Volgorde van uitrollen: eerst de migratie, dan `rollover`** — de nieuwe
  rollover roept een functie aan die zonder de migratie niet bestaat (een fout per
  uur in Sentry, geen schade);
  Sinds `0413` (QS8-970) geldt hetzelfde voor de **profielfoto**:
  `verlopen_avatars()` wijst de foto van een account zonder profiel aan en dezelfde
  pas wist hem. ⚠️ Ook hier eerst de migratie, dan `rollover`. **De eerste run wist
  de foto's van álle eerder verwijderde accounts, en dat is niet terug te draaien**
  (besluit Quinten 22-12-2026). Tel ze vlak vóór de uitrol, alleen-lezend;
- **een groep verwijderen** laat de objecten volledig als wees achter: de cascade
  raakt alleen `chat_messages`;
- **een weekdoel of doel verwijderen** doet hetzelfde voor `bewijsfotos`:
  `completions` cascadeert weg en de objecten hangen daar niet aan.

⚠️ **Bij `bewijsfotos` weegt dat zwaarder dan bij de chat.** Een bewijsfoto is
vaker een portret in een beoordelingscontext, en artikel 17 AVG telt
"onbereikbaar" niet als "gewist". Zie de Laag-rij van 09-09 in
`docs/ENGINEER-REVIEW.md`, en `docs/decisions/2026-09-09-een-foto-als-bewijs.md` §4.

Een opruimpas over wezen hoort een eigen issue te zijn — een `delete` over
`storage.objects` valt onder grens 2 van de beslisbevoegdheid en verdient een
dry-run. Onderbouwing in `docs/decisions/2026-09-09-een-foto-in-de-chat.md` §4.

⚠️ **Toegepast op productie op 28-08-2026: `0126` t/m `0130`.** De laatste drie
komen uit de reviewronde en horen erbij — `0126` alleen is niet af. Zie
`docs/decisions/2026-08-28-de-eerste-bucket.md` §7.

⚠️ **Bij het toepassen van 0126 op productie:** de insert in `storage.buckets`
staat op `on conflict (id) do update`, dus een bucket die er per ongeluk al is
wordt op de juiste stand gezet in plaats van te botsen. De vier policies staan
elk achter een `drop policy if exists`. Controleer na afloop:

```sql
select id, public, file_size_limit, allowed_mime_types from storage.buckets;
select polname from pg_policy p
  join pg_class c on c.oid = p.polrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'storage' and c.relname = 'objects';
```

Verwacht: één rij `avatars | f | 2097152 | {image/jpeg,image/png,image/webp}` en
vier policies `avatars_select`, `avatars_insert`, `avatars_update`,
`avatars_delete`.

En na `0129`/`0130` er nog twee bij:

```sql
select pg_get_constraintdef(oid) from pg_constraint
 where conname = 'profiles_avatar_url_eigen_pad';
select tgname from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'storage' and c.relname = 'objects' and not t.tgisinternal;
```

Verwacht: een CHECK met `~ ('^' || id || '/[A-Za-z0-9._-]+$')` — een `like` daar
is de zwakkere versie van `0127` en laat `../` door — en een trigger
`avatars_aantal_begrensd`.

⚠️ **Twee dingen die deze repository níét kan meten en die je met de hand moet
doen zodra je bij het project kunt.** De bucket heet in de kop van `0126` "de
grendel" voor onwrikbare regel 3, maar `file_size_limit` en `allowed_mime_types`
worden afgedwongen door de storage-diénst en niet door de tabel — en die dienst
draait niet in de lokale schil. Eén upload van 3 MB en één van `application/pdf`
tegen het echte project, en kijken of hij weigert. Zolang dat niet gedaan is, is
die grendel een aanname en geen meting.

## 2.7 Verbindingen en pooling

**`max_connections` staat op 60**, nagemeten op 24-08-2026. Dat is voor de héle
database: PostgREST, de Auth-server, de realtime-server, `pg_dump` en alles wat
Supabase zelf draait, delen dat budget. Het is geen instelling van de gratis tier
die je kunt ophogen zonder te betalen.

### Wie er vandaag verbindingen opent

| Wie | Hoe | Verbindingen |
|---|---|---|
| De app (web en native) | `supabase-js` → PostgREST over HTTPS | **geen** — PostgREST houdt zijn eigen pool |
| De Edge Functions | idem, met de service-role-key | **geen** |
| `npm run db:dump` | `pg_dump` op `SUPABASE_DB_URL` | één, kortdurend |
| `scripts/lokale-stack.sh` | een lokale database die het script zelf maakt | raakt productie niet |

⚠️ **Er zit geen Postgres-driver in `package.json`**, en dat is de eigenlijke
reden dat "connection pooling vanaf dag één" (CLAUDE.md, gratis tier) vandaag
klopt. Niet een instelling, maar de afwezigheid van iets dat een socket kan
openen. `npm run verbindingen:controle` houdt dat vast en draait mee in `/audit`.

### De dag dat dit verandert

`CLAUDE.md` schrijft die dag zelf voor: *"Server-side code als gewone
langdraaiende Node-server"* op Hostinger. Zodra zo'n proces er is en het praat
rechtstreeks met Postgres, gelden drie dingen:

1. **De transactiepooler, poort 6543** — niet de directe poort 5432. De directe
   poort is voor `pg_dump` en voor migraties; een langdraaiend proces dat daar
   een pool van tien op zet, gebruikt een zesde van het hele budget.
2. **`prepare: false`** (of `statement_cache_size: 0`, afhankelijk van de
   driver). Supavisor draait in transactiemodus, en daarin overleeft een
   prepared statement de transactie niet — de tweede aanroep faalt dan met
   *"prepared statement already exists"*. Dat is een fout die pas onder belasting
   verschijnt.
3. **Een kleine pool.** Twee tot vijf verbindingen per proces. Meer helpt niet:
   de pooler multiplext ze toch, en het budget is gedeeld.

⚠️ **De pooler is géén oplossing voor de app zelf.** Die praat met PostgREST en
hoort dat te blijven doen — dat is waar RLS wordt toegepast. Een Node-server die
rechtstreeks op de database zit, draait als de databasegebruiker en heeft dus
geen RLS boven zich; alles wat daar binnenkomt, moet zijn eigen autorisatie
dragen. Dat is een andere afweging dan pooling en hij weegt zwaarder.

### ⚠️ Wat er op deze laag staat te wachten

Deze paragraaf gaat over pooling, maar de laag die hier beschreven wordt is ook
de plek waar twee openstaande dossierrijen hun grendel krijgen. Ze staan hier bij
naam zodat ze meekomen op de dag dat die server er is, en niet pas gevonden
worden als iemand het dossier doorleest.

1. **Het `copy`-eindpunt van de Storage-API** (rij van 11-09-2026, QS8-416 /
   QS8-578). Een `copy` is een INSERT met een vrij gekozen doelnaam, dus hij
   passeert alleen de INSERT-policy van de doelemmer en omzeilt
   `file_size_limit` en `allowed_mime_types` van die emmer. 📏 De zwaarste
   richting is `chatdocs` → een fotoemmer: 5242880 tegen 1048576 bytes, en een
   `application/pdf` in een emmer die alleen `image/*` toestaat.

   **Wat deze laag eraan verandert:** een langdraaiende server kan `copy`
   afknijpen of helemaal niet doorgeven, omdat de client dan niet meer
   rechtstreeks met `<ref>.supabase.co` hoeft te praten. Vandaag bestaat die plek
   niet — Hostinger serveert alleen de statische bundel.

2. **Een rate limit vóór PostgREST** (rij van 08-09-2026, QS8-347). Zelfde
   blokkade en dezelfde oplossing: er is geen laag om hem in te zetten.

⚠️ **Geen van beide is een reden om deze server te bouwen** — ze zijn allebei
misbruik-op-schaal en geen rechtenverhoging. Ze staan hier als werk dat er
gratis bij hoort zodra de laag er om een ándere reden komt.

---

## 2.8 Wat kost de Doelcoach?

QS8-42, laatste acceptatiecriterium. Elke AI-call wordt geboekt in `ai_jobs`
met model, tokens en kosten; dit is de plek waar je het optelt.

```sql
select * from ai_kosten_per_week(8);
```

Geeft per week: aantal jobs, aantal unieke gebruikers, in- en uitvoertokens en
de kosten in centen. Draai hem als `service_role` — in de SQL-editor van
Supabase, of via de MCP-tool.

⚠️ **Bewust niet aanroepbaar door een ingelogde gebruiker.** Dit gaat over alle
gebruikers samen, want het is één rekening bij Anthropic. Het totaal zou een
gebruiker vertellen hoeveel andere mensen de coach gebruiken.

⚠️ Het dagplafond per gebruiker staat in `ai_dag_limiet()` en **alleen daar**.
`vraag_ai_job()` en `ai_verbruik()` lezen het allebei op. Wil je het verhogen,
dan is dat één regel SQL en geen release:

```sql
create or replace function public.ai_dag_limiet()
returns integer language sql immutable set search_path to 'public', 'pg_temp'
as $$ select 20; $$;
```

Tot migratie 0056 stond dat getal op twee plekken — zie de kop van die migratie
voor waarom dat een probleem was.

### Een indicatie van de kosten

Eén generatie van twaalf mijlpalen kostte op 21-08-2026 ongeveer **1,3 cent**
(704 invoertokens, 1149 uitvoertokens, `claude-sonnet-5`). Met het plafond van
tien per gebruiker per dag is de bovengrens dus ruwweg dertien cent per
gebruiker per dag — maar in de praktijk gebruikt niemand zijn plafond, en de
cache vangt herhaalde vragen af.

## 2.9 De bewaartermijn van chatfoto's — en wat een rollback níet terugdraait

Sinds migratie 0235 (QS8-396) is de fotobucket een doorgeefluik en geen archief.
De rollover-functie haalt bij elke run op wat weg mag en wist het. ⚠️ *Elke run* is
bedoeld als *elk uur*, maar GitHub's `schedule:` is best-effort: 📏 gemeten op
05-10-2026 draaide hij over zeven dagen 31 keer in plaats van ~168, met een
grootste gat van 9 uur (QS8-637). Een foto verdwijnt dus uiterlijk een paar uur
later dan de termijn, en nooit eerder:

```sql
select * from verlopen_chatfotos(500);   -- als service_role
select chatfoto_bewaartermijn();          -- 21 days
```

Twee redenen komen eruit, en ze staan als kolom in de teruggave:

| Reden | Wat het is | Vanaf |
|---|---|---|
| `verlopen` | ouder dan `chatfoto_bewaartermijn()` | 21 dagen |
| `wees` | geen chatbericht meer dat naar dit pad wijst | een uur na de upload |

De termijn verhogen of verlagen is één regel SQL en geen release — zelfde vorm
als `ai_dag_limiet()` hierboven:

```sql
create or replace function public.chatfoto_bewaartermijn()
returns interval language sql immutable set search_path = public, pg_catalog, pg_temp
as $$ select interval '21 days' $$;
```

⚠️ **Maar dan ook in de app.** `CHATFOTO_BEWAARDAGEN` in
`src/shared/bewaartermijn/index.ts` staat in de zin die de gebruiker ziet waar
zijn foto stónd. `tests/rls/chatfoto-bewaartermijn.test.ts` legt de twee naast
elkaar en wordt rood zodra ze uiteenlopen — dus dit is één regel SQL **en** één
regel TypeScript, of anders een rode poort.

### ⚠️⚠️ Wat een rollback wél en niet terugdraait

Het ROLLBACK-PAD in de kop van 0235 zet de leesgrens, de teller en de
opruimfuncties terug. **Het zet geen foto's terug.**

- **De bytes zijn weg.** `storage.remove()` heeft ze verwijderd; er is geen
  prullenbak, en op de gratis tier zijn er geen automatische backups. Alles wat
  de pas heeft opgehaald in de tijd dat 0235 draaide, is onherroepelijk weg.
- **`pg_dump` helpt hier niet.** Die dumpt de metadata-rijen in
  `storage.objects`, niet de blobs. Een teruggezette dump geeft dus rijen die
  naar bestanden wijzen die er niet meer zijn — en de app toont daar netjes
  *"Deze foto staat er niet meer"*.
- **Wil je de pas alleen stilzetten** zonder de rest van 0235 terug te draaien,
  dan is dat de veiligste stap en hij is één regel: zet de bewaartermijn
  belachelijk hoog (`interval '3650 days'`). De weestak blijft dan draaien — die
  ruimt alleen op wat sowieso onleesbaar is — en er verdwijnt niets wat nog in
  een chat staat.

  ```sql
  create or replace function public.chatfoto_bewaartermijn()
  returns interval language sql immutable set search_path = public, pg_catalog, pg_temp
  as $$ select interval '3650 days' $$;
  ```

⚠️ **Draai die stap vóór een rollback en niet erna.** De rollover is bedoeld elk uur
en draait in de praktijk gemiddeld om de ~5 uur (QS8-637); tussen "ik ga
terugdraaien" en "het is teruggedraaid" kan dus een ronde vallen, en wie wacht
tot hij zeker weet dat er geen komt, wacht langer dan een uur. `npm run
uurjobs:controle` zegt hoe lang geleden de laatste geslaagde run was.

---

---

## 2.9a Een dump terugzetten — wat `--data-only` breekt

⚠️ **Een vólledige `pg_restore` gaat goed. Een `--data-only` terugzet van
`completion_approvals` niet**, en dat is precies de vorm die je gebruikt om één
migratie ongedaan te maken.

**Waarom.** Sinds `0275` toetst de trigger op goedkeuringen ook of de voltooiing
nog de actieve is. Voor levend verkeer is dat juist: je keurt geen voltooiing
goed die al vervangen is. Maar bij een groep met `approval_rule = 'quorum'` is
een goedkeuring op een inmiddels vervángen voltooiing de **gewone gang van
zaken**:

1. Bob keurt goed → de week blijft `pending` (1 van 2)
2. Alice dient opnieuw in → de eerste voltooiing wordt vervangen
3. die eerste draagt nu een volkomen legitieme goedkeuring

`dien_opnieuw_in()` ruimt die goedkeuring niet op, en dat hoort ook niet:
voltooiingen en goedkeuringen zijn append-only (domeinregel 6). Bij een volledige
`pg_restore` merk je er niets van — triggers zitten in de post-data-sectie, dus
de rijen staan er al vóór de trigger bestaat.

**Wat je doet.** Zet zo'n dump terug met de triggers uit:

```bash
pg_restore --data-only --disable-triggers -t completion_approvals ...
```

Of, als je met de hand `psql` gebruikt:

```sql
begin;
set session_replication_role = replica;
-- \copy of insert ...
set session_replication_role = origin;
commit;
```

⚠️⚠️ **De prijs daarvan is niet nul, en hij is gemeten (16-09-2026).** Met de
triggers uit valt domeinregel 3 in tweeën uiteen:

| grens | waar hij zit | overleeft een terugzet met triggers uit |
|---|---|---|
| je keurt nooit jezelf goed | CHECK `completion_approvals_not_self` | **ja** |
| alleen een lid van dezelfde groep keurt goed | trigger `fill_approval_subject()` | **nee** |

Een CHECK wordt getoetst tegen de rij, wie hem ook schrijft — `security definer`,
`service_role`, `COPY` en `pg_restore` komen er geen van allen langs. Een trigger
niet. 📏 Gemeten in een teruggedraaide transactie: onder
`session_replication_role = replica` weigert een zelfgoedkeuring nog steeds, en
komt een **wildvreemde** als goedkeurder er wél doorheen.

**Daarom: zet alleen je eigen dump terug, en nooit data van buiten.** Dat is de
hele reden dat deze grens met twee middelen is afgedwongen en niet met één.

`tests/rls/goedkeuring-terugzetten.test.ts` legt alle vier de eigenschappen vast,
zodat wie de trigger ooit verzacht, ziet wát hij verzacht.

## 2.10 De uurjobs op `pg_cron` (QS8-835, migratie 0345) — stappenlijst voor Quinten

Vanaf 0345 roept `pg_cron` elk uur `rollover` (:00) en `notificaties` (:30) aan,
met een eigen cron-geheim. GitHub blijft als reservenet. ⚠️ **Tot en met stap 11
draaien de GitHub-workflows nog elk uur**: zolang 0345 niet op productie staat, is
GitHub de enige planner. Pas in stap 11 gaan ze naar elke zes uur.
Het waarom staat in
`docs/decisions/2026-12-06-de-uurjobs-lopen-op-pg-cron-met-een-eigen-geheim.md`.

⚠️ **Het geheim komt nooit in een chat, een issue of de repo.** Je maakt het
lokaal aan en plakt het alleen in het dashboard of de CLI.

| # | Stap | Verwachte uitkomst |
| --- | --- | --- |
| 1 | Lokaal een geheim maken: `openssl rand -hex 32` | 64 hextekens. Bewaar ze alleen tot stap 2 en 4. |
| 2 | Edge-secret zetten: `supabase secrets set CRON_SECRET=<geheim> --project-ref wehgocadxehottiiyvsc` | `supabase secrets list` toont `CRON_SECRET`. |
| 3 | `rollover` en `notificaties` deployen, **zonder** `--no-verify-jwt` (`koppelen` niet, zie QS8-790). `verify_jwt = true` komt sinds QS8-831 uit `supabase/config.toml`; zie §"`verify_jwt` staat in `supabase/config.toml`". De `pg_cron`-route stuurt de anon-key mee als JWT en heeft die controle dus ook nodig | `list_edge_functions`: beide een nieuwe versie, `verify_jwt: true`. Een handmatige GitHub-run van `rollover.yml` blijft groen. Tot stap 5 meldt de functie in Sentry `rollover_slot_onbekend`: het slot bestaat dan nog niet. Hij draait gewoon door. |
| 4 | In de SQL-editor van het dashboard (niet via de MCP, dan blijft het geheim uit elk transcript): `select vault.create_secret('https://wehgocadxehottiiyvsc.supabase.co', 'uurjobs_project_url');` `select vault.create_secret('<anon-key, de legacy JWT>', 'uurjobs_anon_key');` `select vault.create_secret('<geheim uit stap 1>', 'uurjobs_cron_geheim');` | `select name from vault.secrets where name like 'uurjobs_%' order by 1;` geeft 3 rijen. |
| 5 | Dump, dan 0345 toepassen via de route van §2.2b | `select jobname, schedule from cron.job order by 1;` geeft `uurjob-notificaties \| 30 * * * *` en `uurjob-rollover \| 0 * * * *`. |
| 6 | **Rechten op `pg_net` meten** (aanname 2 van het beslisdocument): `select has_schema_privilege('authenticated','net','usage'), has_function_privilege('authenticated','net.http_post(text,jsonb,jsonb,jsonb,integer)','execute'), has_table_privilege('authenticated','net.http_request_queue','select');` en hetzelfde voor `anon` | ⚠️ **Zes keer `true`, en dat is bekend (QS8-893).** 📏 Gemeten op 10-12-2026: de grants zijn van `supabase_admin` (ook aan PUBLIC), en de revoke van 0345 draait als `postgres`. Die trekt ze niet in, en zonder `supabase_admin` kan dat ook niet. Besluit van Quinten: niet via Supabase-support, maar bewaken. De grendels zijn `npm run netblootstelling:controle` (`net` staat niet in de exposed schemas of het extra zoekpad) en `npm run netaanroep:controle` (niets buiten `net` dat `net` raakt, direct of via een aanroep, en dat een client bereikt). Draai die eerste hier; hij moet groen zijn. Uitleg in `docs/decisions/2026-12-10-de-grants-op-net-blijven-en-worden-bewaakt.md`. |
| 7 | Na de eerste :00 en :30, **alleen lezend**: `select job, request_id, aangevraagd_op, status_code, geslaagd, fout from public.uurjob_aanroepen order by aangevraagd_op desc limit 4;` | Per job een rij. `geslaagd = true` zodra het antwoord is overgenomen. Staat hij nog op `null`, dan is het antwoord er nog niet uit `net._http_response` uit gehaald: dat gebeurt bij de volgende aanroep of in stap 10. ⚠️ **Gebruik hier niet `uurjob_hartslag()`.** Die roept `oogst_uurjob_antwoorden()` aan, en die doet een `update` (antwoorden overnemen, en wat na 6 u nog open staat op mislukt zetten) en een `delete` (rijen ouder dan 30 dagen). Dat is onschadelijk, maar het is geen meting. De hartslag zelf leest `uurjobs.yml` in stap 10. |
| 8 | **De eerste meting van aanname 1:** `select id, status_code, left(content, 120), error_msg from net._http_response order by created desc limit 4;` naast `function_edge_logs` voor dezelfde minuut | Status 200 met `"ok":true`, en in de logs geen `shutdown` vóór het antwoord. Een rollover van ~120 s past ruim in de timeout van 240 s. |
| 9 | `select status, return_message from cron.job_run_details order by start_time desc limit 4;` | `succeeded`. Een `failed` met "Vault-geheim ontbreekt" betekent dat stap 4 niet klopt. |
| 10 | De volgende run van `uurjobs.yml` (of `workflow_dispatch`) | Groen, met de regels `pg_cron/notificaties` en `pg_cron/rollover`. ⚠️ De frequentiegrens (≥ 20 per 24 u) haalt hij pas 20 uur na stap 5. Tot dan is hij **terecht rood**. ⚠️ Vanaf de PR die `supabase/uitgerold.json` op `0345` zet (§2.2b), is een hartslag die `uurjobs.yml` niet kan lezen óók rood en niet meer ongemeten (QS8-841): een verlopen sleutel of een ontbrekende `uurjob_hartslag()` mailt dan. Er is niets om aan te zetten; de workflow zet `HARTSLAG_VERPLICHT=1` al. |
| 11 | **Pas als stap 10 groen is**, in een eigen PR: de reservenetten op `*/6` zetten. In `.github/workflows/rollover.yml` wordt de cron `'0 */6 * * *'` en in `notificaties.yml` `'30 */6 * * *'`, met de tijdelijke kop weg. In `tests/scripts/uurjobs-controle.test.ts` komen ze dan onder `reservejobsUit` (72 u) in plaats van `uurjobsUit`. | `uurjobs:controle` groen: `pg_cron` ≥ 20 per 24 u, de twee workflows als reservejob. ⚠️ Niet eerder: zonder `pg_cron` kreeg op `*/6` bijna niemand zijn herinnering, want die gaat alleen in het exacte lokale uur (`regels.ts`). |

**Het slot vóór en na stap 5 (QS8-842).** Tot stap 5 bestaat `neem_uurjob_slot()`
niet. De functie draait dan zonder slot en meldt `rollover_slot_onbekend` of
`notificaties_slot_onbekend`, zoals stap 3 zegt. Vanaf stap 5 faalt het slot
**dicht**: een andere fout dan "functie bestaat niet" geeft geen run, een 503
`slot_fout` en een melding `…_slot_fout`. De workflow wordt dan rood en de
hartslag telt een mislukte run. Er is niets om om te zetten; de functie leest het
verschil uit de fout.

**Het uurvenster (QS8-846, migratie 0349).** ⚠️ De kop van 0345 (§5b) zegt dat zijn slot de vraag naar dubbel draaien "overbodig" maakt. Dat is achterhaald: dat slot hield alleen gelijktijdige runs tegen, en 0349 dicht het gat van een tweede run in hetzelfde uur. 0345 gaat ongewijzigd uit. Na 0345, en **vóór** de deploy van
`rollover` en `notificaties` met `sluitVenster()`:

1. `pg_dump` vooraf, zoals bij elke migratie.
2. 0349 afspelen. Meting: `select job, bezet_tot, venster_lopend, venster_af from public.uurjob_slot;`
   geeft na de eerste volledige run per job een `venster_af` gelijk aan het UTC-uur van die run.
3. De twee functies deployen. Meting: geen `…_venster_onbekend` of `…_venster_fout` in Sentry, en een
   tweede aanroep in hetzelfde uur antwoordt `{"ok":true,"overgeslagen":"loopt_al"}`.

⚠️ **Stap 2 en 3 in dezelfde ronde, zeker als 0350 meegaat** (QS8-1012). Een functie van vóór 0349 sluit het
venster niet, en `herkans_uurjob()` roept de job dan elk uur een tweede keer aan. 📏 Op 22-12-2026 zat er twaalf
uur tussen: 13 herkansingen van `rollover` en 12 van `notificaties`, alle hoofdruns geslaagd, geen punt of melding
dubbel. `uurjobs:controle` is dan rood en blijft dat tot ongeveer een etmaal na de deploy.

Andersom (eerst de functies) werkt ook: `PGRST202` geeft `zonder_venster` en de run gaat door, maar elke
volledige run meldt dan `…_venster_onbekend`. Rollback: de `ROLLBACK-PAD`-kop van 0349.

**De herkansing (QS8-847, migratie 0350).** Na 0349; er hoort geen Edge-deploy bij.

1. `pg_dump` vooraf.
2. 0350 afspelen **in één transactie** (`psql --single-transaction -f …`). De migratie dropt en maakt
   `uurjob_hartslag()` opnieuw; in autocommit bestaat de RPC daartussen even niet (security-review
   QS8-847, L3). Daarna `notify pgrst, 'reload schema';`. Meting: `select jobname, schedule, command from cron.job order by jobname;` geeft
   vier jobs: `uurjob-notificaties` (`30 * * * *`), `uurjob-notificaties-herkansing` (`45 * * * *`),
   `uurjob-rollover` (`0 * * * *`) en `uurjob-rollover-herkansing` (`15 * * * *`).
3. Na een uur: `select status, count(*) from cron.job_run_details where command like '%herkans_uurjob%' group by 1;`
   geeft `succeeded`, en `select count(*) from public.uurjob_aanroepen where herkansing;` blijft 0 zolang
   de hoofdruns volledig zijn. Een herkansing in een dicht uur schrijft geen rij.
4. `uurjobs:controle` toont per job `… herkansing(en)` in plaats van `herkansingen onbekend (vóór 0350)`.

Rollback: de `ROLLBACK-PAD`-kop van 0350.

**Rollback van de uurjobs als geheel (QS8-863):** **nieuwste migratie eerst**, elk volgens
zijn eigen `ROLLBACK-PAD`-kop:

1. 0351 (koppelen, QS8-839): ⚠️ **eerst** de vorige versie van `koppelen` deployen
   (zonder slot en zonder `CRON_SECRET`, zie §2.11). Dan `cron.unschedule` voor
   `uurjob-koppelen` (er is geen `uurjob-koppelen-herkansing`), de rijen met
   `job = 'koppelen'` uit `uurjob_aanroepen` en `uurjob_slot` wissen, en de CHECK's
   `uurjob_aanroepen_job_bekend` en `uurjob_slot_job_bekend` terug zonder 'koppelen'.
   `roep_uurjob_aan()` terug naar de vorm van 0345, `neem_uurjob_slot()` en
   `sluit_uurjob_venster()` naar die van 0349, `uurjob_hartslag()` naar die van 0350.
   `herkans_uurjob()` raakt 0351 niet;
2. 0350: `cron.unschedule` voor `uurjob-rollover-herkansing` en
   `uurjob-notificaties-herkansing`, `herkans_uurjob()` laten vallen, `uurjob_hartslag()`
   terug naar de vorm van 0345, de kolom `herkansing` laten vallen;
3. 0349: `sluit_uurjob_venster()` laten vallen, `neem_uurjob_slot()` terug naar de vorm
   van 0345, de kolommen `venster_lopend` en `venster_af` laten vallen;
4. 0345: `cron.unschedule` voor `uurjob-rollover` en `uurjob-notificaties`, daarna de
   vier functies (`uurjob_hartslag`, `roep_uurjob_aan`, `oogst_uurjob_antwoorden`,
   `neem_uurjob_slot`), `uurjob_aanroepen` en `uurjob_slot` laten vallen.

⚠️ **Eerst de planning eraf, dan pas de functies.** Een plpgsql-lichaam legt geen
afhankelijkheid vast, dus Postgres houdt een `drop function` niet tegen terwijl een
cron-job hem nog aanroept. Dan staat `cron.job_run_details` elk uur op `failed`.
Meting na afloop: `select jobname from cron.job where jobname like 'uurjob-%';` geeft
geen rijen.

De extensies blijven staan. Daarna de drie Vault-geheimen en `CRON_SECRET`
weghalen. Het reservenet van GitHub draait door, maar haalt dan weer het ritme
van QS8-835 (~14 per week). Zet de cron in `rollover.yml` en `notificaties.yml`
dan terug op elk uur.

**Roteren:** een nieuw geheim (stap 1), dan `CRON_SECRET` (stap 2) en
`vault.update_secret()` voor `uurjobs_cron_geheim` binnen hetzelfde uur. Daartussen
mislukt hooguit één run, en die zie je in de hartslag.

**De anon-JWT in Vault meeroteren — QS8-855.** `uurjobs_anon_key` is een **kopie**
van de legacy anon-key (stap 4). `pg_net` stuurt hem als `Authorization: Bearer`
mee, en het platform toetst hem met `verify_jwt = true` vóór de functie draait.
Roteer je het JWT-geheim van het project (dashboard → *JWT Keys*), dan krijgt de
anon-key een nieuwe handtekening en is de kopie in Vault ongeldig. Elke
`pg_cron`-aanroep krijgt dan een **401**, nog vóór `toegangVan()` het cron-geheim
ziet.

- **In hetzelfde uur als de rotatie**, in de SQL-editor van het dashboard (niet via
  de MCP):
  `select vault.update_secret((select id from vault.secrets where name = 'uurjobs_anon_key'), '<nieuwe anon-key>');`
- **Dan meten, alleen lezend**, na de eerstvolgende :00 of :30: de query van stap 7.
  `status_code = 200` en `geslaagd = true`. Een `401` betekent dat de kopie nog de oude
  sleutel is.
- **Dezelfde rotatie raakt `EXPO_PUBLIC_SUPABASE_ANON_KEY`** in `.env` en in de
  secrets van de omgeving `productie`. De webbundel draagt die waarde; een nieuwe
  webdeploy is dan nodig (§3).
- **Wie het mist:** de hartslag van `uurjobs.yml` wordt rood zodra de laatste
  geslaagde run ouder is dan `MAX_LEEFTIJD_PG_CRON_UUR` (3 uur), en noemt sinds
  QS8-855 deze rotatie als eerste verdachte als er tegelijk mislukte runs staan.
  Hoe snel dat rood je bereikt, hangt af van wanneer `uurjobs.yml` zelf vuurt.
  Dat is een `schedule:` en dus best-effort. Het reservenet van GitHub draait
  intussen door: het stuurt `CRON_SECRET`, niet deze kopie.

⚠️ **De overstap naar de nieuwe API-sleutels (`sb_publishable_…`) breekt deze
route.** Een publishable key is **geen JWT**, dus `verify_jwt = true` weigert hem.
Zet Supabase de legacy-sleutels uit, of stap je zelf over, dan werkt `uurjobs_anon_key`
niet meer en is er geen vervangende waarde om in Vault te zetten. Dat vraagt een
eigen besluit vóór de overstap: de uurjobs uit `verify_jwt` halen en alleen op
`CRON_SECRET` laten leunen (dat is de controle die `toegangVan()` toch al doet), of een
andere JWT laten meesturen. Zet die keuze niet als bijvangst om: §"`verify_jwt` staat
in `supabase/config.toml`" verbiedt `--no-verify-jwt`, en die regel geldt tot er
anders besloten is.

## 2.11 De koppelpas op `pg_cron` (QS8-839, migratie 0351) — stappenlijst voor Quinten

Vanaf 0351 roept `pg_cron` ook `koppelen` elk uur aan, op :45, met hetzelfde
cron-geheim als §2.10. `koppelen.yml` is sinds stap 6 (23-12-2026) een
reservenet dat elke zes uur draait.
Het slot van `koppelen` is ook een **minimumpauze van 50 minuten**, bovenop het
uurvenster van 0349: een tweede start binnen 50 minuten, of in een UTC-uur dat al
volledig gedraaid heeft, antwoordt `{"ok":true,"overgeslagen":"te_vroeg"}`, ook bij
een handmatige run. Koppelen krijgt **geen herkansing** (0350 kent hem niet). Het waarom staat in
`docs/decisions/2026-12-06-koppelen-loopt-op-pg-cron-met-een-minimumpauze.md`.

**Voorwaarden:** §2.10 is helemaal doorlopen (0345, 0349 en 0350 op productie, de
drie Vault-geheimen en `CRON_SECRET` staan er), en `koppelen` is gedeployd en PR
#841 gemerged (QS8-790). Er komt geen nieuw geheim bij. ⚠️ De versie van `koppelen` die `tijd_op` doorgeeft (QS8-865) bewaakt alleen iets als #880 (QS8-854, het tijdsbudget van de matcher) ook uitgerold is; zonder die migratie ontbreekt de sleutel en telt elke run als volledig.

| # | Stap | Verwachte uitkomst |
| --- | --- | --- |
| 1 | Dump, dan 0351 toepassen via de route van §2.2b, **vóór** de deploy van stap 2 | `select jobname, schedule from cron.job order by 1;` geeft er vijf: de twee hoofdruns en twee herkansingen van §2.10, en `uurjob-koppelen \| 45 * * * *`. Er is géén `uurjob-koppelen-herkansing`. Tot stap 2 krijgt de cron-aanroep van de oude functie een 403 (die leest het geheim nog niet); de hartslag toont dat als `mislukt`. Een GitHub-run draait gewoon door: de oude functie neemt geen slot. |
| 2 | `koppelen` deployen, **zonder** `--no-verify-jwt`, met de versie die `CRON_SECRET` leest | `list_edge_functions`: nieuwe versie, `verify_jwt: true`. ⚠️ Niet vóór stap 1: zonder 0351 kent `neem_uurjob_slot()` `koppelen` niet, en dat is een fout en geen ontbrekende RPC (QS8-842). Dan krijgt elke run `503 slot_onbekend` met de melding `koppelen_slot_fout`, ook die van GitHub, en vormt niemand groepen. |
| 3 | De pauze meten: `select public.neem_uurjob_slot('koppelen');` twee keer achter elkaar, en daarna `select bezet_tot - now() from public.uurjob_slot where job = 'koppelen';` | `true`, dan `false`, en een termijn van ~50 minuten. Daarna `select venster_lopend, venster_af from public.uurjob_slot where job = 'koppelen';`: het lopende uur, en `venster_af` leeg (er is nog niets gesloten). ⚠️ Daarmee is de pas de komende 50 minuten bezet; doe het niet vlak voor :45, of reken op één `te_vroeg`. |
| 4 | Na de eerste :45: `select * from public.uurjob_hartslag(1) where job = 'koppelen';` en `select status_code, left(content, 160) from net._http_response order by created desc limit 1;` | `geslaagd = 1`, `herkansingen = 0`, status 200 met `"ok":true`. Het antwoord bevat alleen tellingen. Staat er `"tijd_op":true` en `"volledig":false` in, dan stopte de matcher op zijn budget en telt de hartslag de run als mislukt (QS8-865); één keer is geen bevinding, elke run wel (verhongering achter onvormbare bakken). `select venster_af = venster_lopend from public.uurjob_slot where job = 'koppelen';` geeft `true`: de run sloot zijn uur. |
| 5 | De volgende run van `uurjobs.yml` | De regel `pg_cron/koppelen`. ⚠️ De frequentiegrens (≥ 20 per 24 u) haalt hij pas 20 uur na stap 2. Tot dan is hij **terecht rood**. |
| 6 | ✅ **Gedaan op 23-12-2026.** **Pas als stap 5 groen is**, in een eigen PR: het reservenet op `*/6` zetten. In `.github/workflows/koppelen.yml` wordt de cron `'45 */6 * * *'`, met de tijdelijke kop weg. In `tests/scripts/uurjobs-controle.test.ts` komt hij dan onder `reservejobsUit` (72 u) in plaats van `uurjobsUit`. Zelfde vorm als stap 11 van §2.10. | `uurjobs:controle` groen: `pg_cron/koppelen` ≥ 20 per 24 u, `koppelen.yml` als reservejob. ⚠️ Niet eerder: zonder `pg_cron` zou de wachtrij dan maar vier keer per dag leeglopen. |

**Rollback:** ⚠️ **eerst** de vorige versie van `koppelen` deployen (zonder slot en zonder `CRON_SECRET`), **dan** de `ROLLBACK-PAD`-kop van 0351. Andersom kent het slot `koppelen` niet meer, en de functie van 0351 antwoordt dan elke run `503`, ook aan het reservenet. De SQL: `cron.unschedule('uurjob-koppelen')`,
en de objecten terug naar hun vorige vorm (`roep_uurjob_aan()` uit 0345, het slot en het venster uit 0349, de hartslag uit 0350). Zet de cron in `koppelen.yml`
dan terug op elk uur (`45 * * * *`). Die haalt dan het ritme van QS8-835.

## 2.12 AI-tekst wissen na 30 dagen (QS8-971, migratie 0401)

⚠️⚠️ **Toepassen is wissen.** Binnen een uur na 0401, op :20, leegt `pg_cron` de tekst
van elke AI-aanvraag ouder dan 30 dagen. Dat is alleen terug te halen uit een dump van
vooraf. Er is geen Edge Function en geen geheim bij nodig.

| # | Stap | Verwachte uitkomst |
| --- | --- | --- |
| 1 | Vóór 0401: `select count(*), sum(cost_cents) from public.ai_jobs;` en noteer het | Op 22-12-2026 was dat 2 rijen en 4,4181 cent. |
| 2 | 0401 toepassen via §2.2b | `select schedule from cron.job where jobname = 'wis-oude-ai-teksten';` geeft `20 * * * *`. |
| 3 | Na de eerste :20: `select public.ai_teksten_over_termijn();` en de query van stap 1 opnieuw | `0`, en hetzelfde aantal rijen met hetzelfde bedrag. |
| 4 | `supabase/uitgerold.json` bijwerken en `npm run types:db` | Vanaf dan is een onleesbare telling rood in `uurjobs.yml`. |

**Is `uurjobs:controle` rood op `ai-tekst`?** Kijk eerst of de job loopt:
`select status, return_message, start_time from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'wis-oude-ai-teksten') order by start_time desc limit 5;`
Loopt hij en blijft de telling boven nul, dan is er een achterstand van meer dan 5000
rijen per uur of draagt een rij tekst die de wisser niet ziet.

**Rollback:** de `ROLLBACK-PAD`-kop van 0401. Die stopt het wissen; gewiste tekst komt
er niet mee terug.
## 2.13 De dagtellers van verwijderde accounts — migratie 0407 (QS8-988)

⚠️⚠️ **Deze migratie wist rijen, en dat is onomkeerbaar.** Besluit van Quinten, 23-12-2026: alle wezen gaan weg, ook als
het er meer dan 43 zijn. Het nummer 0407 is voorlopig (QS8-318).

| # | Stap | Verwachte uitkomst |
| --- | --- | --- |
| 0 | `select count(*) from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id);` | `0` (📏 23-12-2026: 0). Is het meer, stop dan: zo'n account kan na deze migratie niet meer zoeken of uploaden. |
| 1 | Tellen vooraf, met de query hieronder | 📏 Op 23-12-2026: `43`, `44`. Schrijf op wat er nu staat. |
| 2 | `npm run db:dump` | Een dump van normale grootte. Alleen daar staan de gewiste rijen nog in. |
| 3 | De migratie toepassen via de route van §2.2b | De melding `QS8-988: … dagtellers zonder account gewist.` met het getal van stap 1. ⚠️ Niet elke route toont een `NOTICE`; stap 4 is het bewijs. |
| 4 | Dezelfde query nog eens | Eerste getal `0`. Het tweede is gezakt met het getal van stap 1, op nieuwe tellers van echte gebruikers na. |

```sql
select count(*) filter (where d.soort in ('uploader', 'gebruiker')
                          and d.sleutel ~ '(^|/)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                          and not exists (select 1 from auth.users u where u.id::text = right(d.sleutel, 36))) as wezen,
       count(*) as totaal
  from public.dagtellers d;
```

**Rollback:** de kop van de migratie. De gewiste rijen terugzetten hoeft niet: hun account bestaat niet meer.

---


## 3. Build en uitrollen

**Eén commando** — QS8-100:

```bash
npm run deploy
```

Dat doet, in deze volgorde: env controleren, **de uitrolstand lezen** (QS8-853), bouwen, de `.htaccess` schrijven
en de routering ervan tegen `dist/` meten (QS8-789), **de bundel op geheimen scannen**, inpakken, uploaden en live zetten op
`goalbuddies.q-projects.tech`.

Alleen kijken wat er zóu vertrekken, zonder iets live te zetten:

```bash
npm run deploy:droog
```

### De deploy weigert zolang de migratiemap vóórloopt — QS8-853

`npm run deploy` leest `supabase/uitgerold.json` naast `supabase/migrations/`,
met dezelfde `beoordeel()` als `npm run uitrolstand:controle`. Staat er in de
map een migratie die productie volgens dat bestand nog niet draagt, of klopt
het bestand zelf niet, dan **weigert een echte deploy vóór het bouwen**. De
bundel van `main` kan een RPC aanroepen die productie nog niet kent, en dat is
een Sentry-event of een kapot scherm per laadbeurt (`open_weekpasvensters` vóór
0346).

De volgorde is dus: migraties uitrollen (§2), `npm run register:controle -- --streng`
op een plek mét de productiesleutel (die schrijft `supabase/uitgerold.json`), en
dán `npm run deploy`.

- **`npm run deploy:droog` weigert nooit.** Hij draait in CI op elke PR, en
  tussen twee uitrollen is een gat de normale toestand. Hij meldt het gat wel
  luid, op stderr.
- **Bewust tóch uitrollen** (de bundel raakt geen van de ontbrekende migraties):
  `npm run deploy -- --migraties-lopen-achter`. De deploy noemt dan de migraties
  en gaat door.
- ⚠️ **Niet voor 0383 (QS8-906).** `fetchTaken()` vraagt `todo_details` en `todo_omschrijvingen` mee op; zonder die
  tabellen laadt De Lijst niet. Bij een rollback van 0383 gaat de webversie eerst terug.
- ⚠️ **Ook niet voor 0386 (QS8-901).** `fetchTaken()` vraagt `todo_details.foto_id` mee op. De volgorde is: migratie
  0386, dan de Edge Function `rollover` deployen, dan de webversie. Zonder die deploy blijven foto's van een verwijderde
  foto of een verwijderd account in de emmer staan: alleen `rollover` roept `verlopen_todofotos()` aan.
- ⚠️ **De workflow (`deploy-web.yml`) geeft die vlag niet door.** Vanuit GitHub
  rol je pas uit als de bijgewerkte `supabase/uitgerold.json` op `main` staat.
  Dat is met opzet: wie vanaf een telefoon uitrolt, kan de bundel niet naast
  de migraties leggen.

Uitleg in `docs/decisions/2026-12-06-de-webdeploy-weigert-zolang-de-map-voorloopt.md`.

### Wat je eenmalig nodig hebt

`HOSTINGER_API_TOKEN` in `.env`. Maak er een in hpanel → Account → API.

⚠️ **Dit token hoort nóóit in de bundel.** Het begint niet met `EXPO_PUBLIC_`,
dus de scan hieronder slaat erop aan zodra het er ooit in belandt.

### Deployen vanuit GitHub Actions — QS8-718

Kun je niet lokaal `npm run deploy` draaien, dan start je de workflow
`.github/workflows/deploy-web.yml` vanuit GitHub, ook vanaf de telefoon. Het is
**geen tweede deploypad**: hij draait `npm run deploy:droog` en, alleen bij modus
*echt*, `npm run deploy`. Dezelfde `scripts/deploy-web.mjs`, dezelfde secret-scan
vóór de upload, en dezelfde PWA-controle erna. Wat anders is: de waarden komen uit
GitHub-secrets in plaats van uit `.env`.

De deploy-job draait op een **Windows-runner**. Dat was nodig zolang `pakIn()` inpakte
met PowerShell's `Compress-Archive` (📏 gemeten op 19-11-2026: een droge run op de
Linux-runner stopte op *Inpakken mislukte*). **Sinds 23-12-2026 (QS8-1032) pakt
`pakIn()` in met gewoon Node** (`scripts/zip-archief.mjs`), en werkt de deploy ook op
Linux en in een cloudsessie. De runner is nog niet omgezet: dat gebeurt pas na een
eerste groene droge run. Uitleg in
`docs/decisions/2026-12-23-de-deploy-pakt-in-zonder-powershell.md`.

**Eenmalig instellen (handelingen van jou; de sessie die dit bouwde heeft niets
ingesteld en niets gedeployd):**

1. Repository → *Settings* → *Environments* → *New environment*, naam
   **`productie`**. Zet bij *Deployment branches and tags* alleen `main`.
   ⚠️ Dit is de echte grendel op de secrets: de controle "alleen vanaf main" in
   de workflow beschermt niet tegen een gewijzigde workflow op een andere branch,
   een omgeving beperkt tot `main` wel.
   ⚠️ Zet bij *Required reviewers* ook **jezelf**. Zonder dat kan iedereen met
   schrijfrechten, een geautomatiseerde sessie met een GitHub-token inbegrepen,
   modus *echt* starten en een oude commit live zetten; met reviewer wacht de job
   tot jij op je telefoon goedkeurt. Ook de droge run vraagt dan om goedkeuring.
2. In die omgeving, onder *Environment secrets*, deze namen (waarden zoals in je
   `.env`; een secret in de omgeving en niet als repository-secret):

   | Secret | Nodig voor |
   |---|---|
   | `EXPO_PUBLIC_SUPABASE_URL` | verplicht bij *echt* |
   | `EXPO_PUBLIC_SUPABASE_ANON_KEY` | verplicht bij *echt* |
   | `HOSTINGER_API_TOKEN` | verplicht bij *echt*; hpanel → Account → API |
   | `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | verplicht bij *echt*: zonder deze bouwt de bundel zonder webpush-sleutel en staan meldingen voor iedereen stil uit, zonder dat een stap rood wordt |
   | `EXPO_PUBLIC_APP_URL` | optioneel; leeg valt terug op het productieadres |
   | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | optioneel, alle drie of geen: de source-map-upload naar Sentry |
   | `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | alleen om af te wijken van de standaard in `src/lib/env.ts` |

   ⚠️ **`EXPO_PUBLIC_OAUTH_GOOGLE` staat níet in deze lijst, en dat is met opzet
   (QS8-1098).** De Google-knop op het aanmeldscherm verschijnt alleen met
   `EXPO_PUBLIC_OAUTH_GOOGLE=aan`. Voor productie staat die vlag op één plek:
   `VASTE_BOUWWAARDEN` in `scripts/deploy-web.mjs`. `npm run deploy` geeft hem
   aan `expo export` mee, en de workflow draait `npm run deploy`, dus beide
   deploypaden krijgen dezelfde waarde. Een andere waarde in `.env` of in de
   omgeving wordt genegeerd, en de deploy meldt dat. Zet de vlag dus niet als
   secret of in de workflow; `tests/scripts/deploy-google-vlag.test.ts` wordt
   dan rood. Wil je de knop uit, haal de regel dan uit `VASTE_BOUWWAARDEN` en
   deploy opnieuw. Een lokale bouw (`npm run dev`) leest de vlag nog gewoon uit
   `.env`.

   ⚠️ **Maak een optioneel secret niet aan met een lege waarde.** De workflow zet
   een leeg secret niet (voor de app is leeg iets anders dan niet gezet: een lege
   DSN zet Sentry uit), maar laat hem liever helemaal weg.

**Starten vanuit de GitHub-app:** repository → *Actions* → *Deploy web* → *Run
workflow*. Kies bij *Use workflow from* de branch **main**, bij *modus* `droog` of
`echt`, en laat *sha* op `main` staan (of vul de hash van een commit op `main` in,
bijvoorbeeld om terug te gaan naar een eerdere uitrol). Eén run tegelijk: een
tweede start wacht, en een lopende deploy wordt nooit afgebroken.

**Wat de workflow doet, in volgorde:** (1) weigert alles wat niet vanaf `main`
gestart is; (2) weigert een sha die niet op de hoofdlijn van `main` staat (de first-parent-keten:
merge-commits en directe commits, geen tussencommits van een gemergde PR); (3) weigert als `Alles
groen` op die commit niet geslaagd is, onvoltooid is, of een rode run heeft naast
een groene; (4) bij *echt*: stopt vóór het bouwen als een verplicht secret
ontbreekt, en noemt dan de naam, nooit de waarde; (5) bouwt, scant en pakt in als
droge run; (6) alleen bij *echt*: bouwt opnieuw en uploadt en zet live.

**Wat een droge run toont.** Hij krijgt **nooit** een secret, ook niet als ze er zijn: hij
bouwt altijd met vaste, herkenbare nepwaarden (`droog.invalid`), zodat de hele
Expo-build en zijn dependencies het Hostinger-token niet zien. Het log opent
met een regel "Let op: … nepwaarden" en de samenvatting zegt het ook. De secret-scan met de echte waarden doet de echte deploy. Je ziet in
het log de stappen *Env controleren*, *Bouwen*, *SPA-routing schrijven*, *Bundel
controleren op geheimen* (met het aantal gecontroleerde geheimen en bestanden),
*Source maps naar Sentry* (overgeslagen, de droge run krijgt die secrets niet),
*Source maps uit de bundel halen*, *De DSN in de bundel natrekken* en *Inpakken*
met de grootte, en eindigt met *Droge run: de bundel is schoon en ingepakt*. Er is
dan niets geüpload en niets live gezet. De Sentry-secrets krijgt de droge run niet,
want het uploaden van source maps is een neveneffect buiten `--droog`.

**Nooit een geheim in het log.** Secrets staan in de workflow alleen als waarde
direct onder `env:` en worden in geen enkel `run:`-blok gelezen; GitHub maskeert ze
daarbovenop (en dat is de echte vangrail voor een getransformeerde waarde).
`tests/scripts/deploy-workflow.test.ts` leest het bestand in en wordt rood zodra er
een andere trigger dan `workflow_dispatch` bij komt, een secret buiten `env:`, of
een van de bekende manieren om een waarde te schrijven (`echo`, `set -x`,
`printenv`, `$env:`, `process.env`, …). ⚠️ **Fail-closed, maar niet volledig:** een
YAML-vorm die de controle niet leest (flow-mappings, gequote sleutels, `|2`) is zelf
een bezwaar, maar een nieuwe manier om te schrijven die niet in de lijst staat kan
erdoor. De controle is een regelparser en geen YAML-parser.

⚠️ **Terugrollen deployt ook het deployscript van toen.** Geef je een oudere `sha`
op, dan draait `npm run deploy` met `scripts/deploy-web.mjs` van die commit; de
secret-scan van toen, en een commit van vóór de API-wijziging van 16-09-2026 (QS8-504)
faalt pas bij de upload. Alleen commits op de hoofdlijn van `main` worden
geaccepteerd. De concurrency-groep houdt één lopende en één wachtende run: een
derde start annuleert de wachtende. Ook de droge run maakt een *deployment* aan in
de omgeving `productie` en wacht dus op de goedkeuring van een required reviewer.
De Actions-logs en de samenvatting van een run zijn bij een publieke repository voor
iedereen leesbaar; de workflow schrijft er alleen namen, de modus en de sha in. De
keuzes staan in
`docs/decisions/2026-11-19-deploy-vanuit-github-actions.md`.

⚠️ **Wat hier niet gemeten is.** De echte Hostinger-verbinding en de eerste run op
GitHub zelf zijn niet gedraaid: een sessie heeft geen productiesleutel en start
geen deploy. Lokaal zonder echte secrets gemeten tot en met de DSN-controle;
*Inpakken* op de runner van GitHub en alles daarna is een aanname tot de
eerste droge run op GitHub. Start daarom de eerste keer *droog*.

### ⚠️ De secret-scan is de belangrijkste stap, en hij staat vóór de upload

Een statische webbundel is publiek: alles wat erin zit, kan iedereen lezen. Expo
neemt uitsluitend `EXPO_PUBLIC_*` mee, maar dat is een belofte van de bundler en
geen controle. Het script leest `.env`, pakt élke variabele die níét met
`EXPO_PUBLIC_` begint, en zoekt zijn wáárde terug in de gebouwde bestanden — niet
de naam, want een bundler die iets inlijnt zet de sleutel erin en niet de
variabelenaam.

Vindt hij er één, dan stopt de deploy en gaat er niets naar buiten.

**Deze controle is aantoonbaar werkend**: er is een keer met opzet een
service-role-key in `dist/` gezet, en de deploy sloeg af met de melding waar hij
stond. Een controle die nog nooit rood is geweest, is een aanname.

Gaat hij af, dan is de sleutel **gelekt** zodra hij in een build heeft gezeten —
ook als je hem een minuut later weghaalt. Ververs hem.

#### ⚠️ Elke naam in `.env` staat in `SCREAMING_SNAKE_CASE` — anders bestaat hij niet voor de scan

Gemeten op 31-08-2026 (QS8-242). Er stond een regel in `.env` die letterlijk
`Google OAuth secret=…` heette: spaties, kleine letters. De parser leest namen
met `[A-Z0-9_]+`, dus die regel kwam er niet doorheen, stond niet in de
namenlijst, en de waarde is **nooit met de bundel vergeleken**. De scan meldde
geen fout — hij meldde dat er niets te controleren viel.

*(Er is niets gelekt: `.env` staat in `.gitignore` en is nooit gecommit.)*

Dezelfde spaties lieten `source .env` struikelen. Het bestand vertelde dus wél
dat er iets mis was, alleen tegen de mens en niet tegen de controle.

**Drie dingen zijn daarop veranderd, en alle drie zijn ze te ijken:**

| | |
|---|---|
| Een regel die de parser niet kan lezen | **stopt de deploy** met het regelnummer erbij, in plaats van stil overgeslagen te worden |
| "Nul gecontroleerd" | is **niet** meer hetzelfde als "schoon". Nul geheimen met een waarde stopt de deploy; het aantal wordt altijd geprint |
| Welke namen bewaakt worden | komt uit **`.env.example`** plus wat er in `.env` staat — dus ook een geheim dat alleen via de omgeving binnenkomt, zoals de secrets van een CI-runner |

⚠️ Die eerste kolom is precies het onderscheid dat dit document elders zelf maakt
bij `functies:controle` en `register:controle`: **ongemeten ziet er hetzelfde uit
als groen**, en wie naar de exitcode kijkt telt het als bewijs. Die val stond
hier ook, maar dan zonder dat er iemand voor gewaarschuwd was.

⚠️ **Zet een nieuw geheim dus ook in `.env.example`**, met een lege waarde. Dat
bestand is sinds QS8-242 niet alleen documentatie maar de bron van wat de
secret-scan bewaakt — een tweede lijst in het script zou onvermijdelijk gaan
afwijken. `HOSTINGER_API_TOKEN` ontbrak er en viel daardoor buiten de scan van
de deploy die hem zélf gebruikt.

De ijking staat in `tests/scripts/deploy-geheimen.test.ts`: vijf grendels, elk
met een eigen mutatie rood gemaakt, plus de vormen die de scan met **rust** moet
laten — `TZ=UTC` zit in elke bundel, en een controle die altijd afgaat wordt
uitgezet.

### ⚠️ De deploy bouwt altijd met `--clear` — QS8-837

Metro haalt zonder `--clear` getransformeerde modules uit een cache die over de hele
machine gedeeld wordt. Die cache kijkt niet naar `app.json` en niet naar `EXPO_PUBLIC_*`.
📏 Gemeten op 06-12-2026: een bouw zonder `--clear` droeg het Supabase-adres van een
bouw een uur eerder, in een andere map. In de workflow draaien de droge run (met
`https://droog.invalid`) en de echte deploy in dezelfde job, en `rm -rf dist` leegt die
cache niet.

`npm run deploy` bouwt daarom met `--clear` (`BOUW_ARGUMENTEN` in
`scripts/deploy-web.mjs`, ~25 s extra). Na de bouw eist hij dat de bundel de
`EXPO_PUBLIC_SUPABASE_URL` en `EXPO_PUBLIC_SUPABASE_ANON_KEY` van deze run letterlijk
bevat. Dat geldt ook bij `--geen-build`. Bouw je zelf met `npm run build` om iets te
bekijken, gebruik dan ook `--clear` zodra je `app.json` of een `EXPO_PUBLIC_*` veranderd
hebt.

### Diepe links: de `.htaccess` wordt gegenereerd

⚠️ `expo export` met `output: "static"` schrijft een dynamische route weg als een
bestand mét de haakjes in de naam: `groep/[id].html`. Apache zoekt bij
`/groep/abc-123` naar een bestand dat zo heet en vindt niets. **Zonder rewrite
geeft élke uitnodigingslink een 404** (QS8-59).

Het script leidt de regels af uit wat er écht in `dist/` staat en schrijft ze in
`dist/.htaccess`. Een route erbij betekent dus alleen opnieuw deployen; een
handgeschreven lijst zou stilletjes achterlopen en dat merk je pas als iemand een
link deelt die niet werkt.

⚠️ **Bewerk `dist/.htaccess` niet met de hand** — hij wordt bij elke deploy
overschreven.

### Een route en een map met dezelfde naam — QS8-789

⚠️⚠️ **De export maakt `groep.html` (de tab) én een map `groep/` (voor
`app/groep/*`), en mappen zonder eigen pagina (`doel/`, `mensen/`).** De oude
regels lieten elke bestaande map ongemoeid door. Dan stuurde Apache `/groep`
door naar `/groep/` (een **permanente** 301 van mod_dir), en in `groep/` staat
geen `index.html`: een 403 van Hostinger in plaats van de app. 📏 Gemeten op
22-11-2026: `/groep` en `/doel` 301 → 403, `/mensen/` 403; `/groep/ontdek` en
`/groep/<id>` gewoon 200.

De serverregel die dat oplost staat in `htaccessInhoud()` en bestaat uit vier
delen; elk draagt een eigen deel van de belofte:

| Regel | Wat hij doet | Zonder hem |
|---|---|---|
| `DirectorySlash Off` (in `<IfModule mod_dir.c>`) | geen doorsturen van `/groep` naar `/groep/` | 301 — op Apache gemeten: die komt vóór de herschrijving |
| alleen een echt **bestand** doorlaten, geen map | een map valt door naar de regels eronder | 403 |
| `/x` en `/x/` → `x.html`, en `/x` → `x/index.html` | ook het adres mét streep krijgt de pagina | `/groep/` blijft 403 — en dat adres vragen browsers zelf, na de oude 301 |
| `RewriteCond $1#%{REQUEST_FILENAME} ^([^#]+)#.*/\1/*$` | het adres moet het einde van de bestandsnaam zijn | `/doelen/x` → 500: Apache vult de bestandsnaam alleen tot `/doelen`, de toets vond `doelen.html` en de regel maakte `doelen/x.html`, tien keer rond. 📏 Ook op productie, en ouder dan QS8-789 |

Een map zonder eigen pagina (`/doel`) valt door naar `index.html`, en de app
toont dan zelf "niet gevonden".

⚠️ **De deploy meet dit vóór de upload**, tegen de echte `dist/`: elk adres
(elke pagina en elke map, met en zonder streep) moet direct een pagina geven,
geen 301 en geen 403 — anders stopt hij en is er niets geüpload. Het model
daarachter (`scripts/htaccess-routering.mjs`) is op 22-11-2026 tegen echte
Apache 2.4 geijkt: 192 adressen (ook `/<pagina>/x` en adressen met een query),
vier varianten van de regels, status én geserveerd bestand allemaal gelijk.
De toetsen staan in `tests/scripts/htaccess-routering.test.ts`.

⚠️ **Wat dat niet bewijst: dat Hostinger zich gedraagt als die Apache.** De
respons komt van `hcdn`, en wat erachter draait is niet gemeten. Na de deploy
dus nameten, uitgelogd:

```bash
for p in /groep /groep/ /doel /doel/ /mensen/ /instellingen /doelen /groep/ontdek /doelen/x "/groep?x=1"; do
  curl -s -o /dev/null -w "%{http_code} $p\n" "https://goalbuddies.q-projects.tech$p"
done
```

Allemaal `200`. Een `301` op `/groep` betekent dat de server `DirectorySlash`
negeert; de app komt dan nog steeds (via `/groep/`), maar het is een afwijking
van het model en hoort een rij in `docs/ENGINEER-REVIEW.md`.

### Een statisch bestand dat er niet is, geeft 404 — QS8-945

Alles onder `/_expo/static/`, en elk adres op `.js`, `.css` of `.map`, valt niet terug op de app. Bestaat het bestand
niet, dan is het antwoord 404. De terugval op `index.html` geldt alleen voor adressen van schermen. Zonder deze regels
kreeg een oude pagina die naar een weggehaalde bundel wijst HTML als script. De deploy toetst dit vóór de upload.

Na de deploy nameten, want op Hostinger is dit nog niet gemeten:

```bash
for p in /_expo/static/js/web/entry-bestaat-niet.js /bestaat-niet.js /bestaat-niet.css /groep/bestaat-niet.js; do
  curl -s -o /dev/null -w "%{http_code} $p\n" "https://goalbuddies.q-projects.tech$p"
done
```

Allemaal `404`. Start de app niet, dan toont de pagina na 8 seconden een melding met een herlaadknop, of na 30 seconden
als de bundel geen antwoord geeft (QS8-949). Uitleg in `docs/decisions/2026-12-22-als-de-app-niet-start.md`.

⚠️ Er is géén pad-voorvoegsel meer. Het subdomein heeft een eigen documentroot
(`public_html/goalbuddies`), dus de app staat in de root van dat adres. De oude
versie van dit document ging uit van `/goalbuddies/` als voorvoegsel; dat klopte
niet en zou elke absolute asset-verwijzing gebroken hebben.

Geverifieerd na de eerste deploy, alle vier `200`:

| Pad | Wat het bewijst |
|---|---|
| `/` | de app zelf |
| `/aanmelden` | een statische route zonder parameter |
| `/groep/<uuid>` | een dynamische route — zou zonder rewrite 404 geven |
| `/uitnodiging/ABC123` | de uitnodigingslink uit QS8-59 |

### Rollback

De vorige versie terugzetten is dezelfde weg met een oudere bundel:

```bash
git checkout <vorige-commit>
npm ci
npm run deploy
```

⚠️ **Er is geen versiegeschiedenis op de host.** De deploy-route overschrijft de
map; Hostinger bewaart geen vorige uitrol. De repo ís het rollback-pad, en dat
werkt alleen als wat je deployt ook gecommit is. Deploy daarom nooit vanuit een
vuile werkboom.

⚠️⚠️ **De routes heetten tot 16-09-2026 `upload-url` en `static-deploy`, en die
bestaan niet meer** (QS8-504). Hostinger heeft zijn API geherstructureerd; beide
gaven 404 en de deploy liep vast op een script dat maanden had gewerkt. Ze staan
nu bij de constante `API` in `scripts/deploy-web.mjs`, met de oude vorm ernaast
zodat je bij een volgende 404 in één blik ziet wat er verhuisd is. Dit document
noemt ze met opzet niet meer bij naam: twee plekken die hetzelfde endpoint
opschrijven lopen uiteen, en dan is de verkeerde de plek waar je het leest.

### Supabase Auth: de URL's — QS8-99

✅ **Gezet op 25-08-2026.** Dit hoeft niet met de hand:

```bash
npm run auth:urls       # laat zien wat er nu staat, wijzigt niets
npm run auth:urls:zet   # zet het goed en leest het terug
```

Wat er staat:

| | |
|---|---|
| **Site URL** | `https://goalbuddies.q-projects.tech` |
| **Redirect URLs** | `https://goalbuddies.q-projects.tech/**`, `http://localhost:8081/**` |

⚠️ **`goalbuddies://**` staat er sinds 30-12-2026 niet meer op (QS8-1097).** Een eigen
schema kan elke Android-app claimen, en met de implicit flow staan de tokens in het
terugkeeradres; met Google aan was dat een weg om ze te onderscheppen
(security-review QS8-25, H2). ⚠️ **PKCE maakt het niet veilig om het terug te
zetten**: deze aanval start de aanvaller zelf, en dan kiest hij ook de
code-verifier. Een native terugkeer vraagt een geverifieerde https-link (App Link
of Universal Link op ons domein) of native Google Sign-In met `signInWithIdToken`.
Op productie geldt dit pas nadat `npm run auth:urls:zet` gedraaid heeft.

⚠️ **`localhost` blijft een restrisico** (besluit Quinten, 30-12-2026). Op een
telefoon kan elke app op `localhost:8081` luisteren. En Supabase Auth laat
`http://127.0.0.1:<elke poort>/` altijd door, los van deze lijst.

⚠️ **`auth:urls` weigert, ook zonder `--zet`, een Site URL die niet `https://` is
op een host uit `SITE_HOSTS`** (`siteUrlVeilig()`). De Site URL is zelf een terugkeeradres:
alles met hetzelfde schema, dezelfde host en dezelfde poort komt erdoor zonder de
lijst. Draai daarom eerst `npm run auth:urls` en lees *Site URL straks*.

⚠️ **Hier stond tot 25-08-2026 dat dit niet via een API of de CLI kon en een
dashboardhandeling was.** Dat gold toen het opgeschreven werd en niet meer sinds
`scripts/auth-urls.mjs` bestaat — en dat is precies de vorm die dit project vaker
gekost heeft: een document dat je naar de handmatige weg stuurt terwijl er een
vastgelegde is. De Site URL bepaalt waar de bevestigingslink in élke aanmeldmail
heen wijst; die hoort niet van een muisklik af te hangen die niemand kan nalezen.

⚠️ **Dit vraagt een personal access token en niet de service-role-key.** De
Management API is een ander systeem dan je project. Maak er een op
<https://supabase.com/dashboard/account/tokens> en zet hem in `.env` als
`SUPABASE_ACCESS_TOKEN`. Die token geeft toegang tot je hele Supabase-account:
nooit in de client, nooit in een commit. `.gitignore` vangt `.env` en `.env.*` af,
en `scanOpGeheimen()` in `scripts/deploy-web.mjs` slaat aan als hij ooit in de
bundel belandt.

⚠️ **Een vierde adres hoort in het script en niet in het dashboard.** Het script
doet een PATCH met de héle `uri_allow_list`, dus wat je in het dashboard toevoegt
is weg zodra `--zet` opnieuw draait — en je ziet dat niet gebeuren, want het
script vergelijkt de uitkomst met zíjn eigen lijst en die klopt dan gewoon. Zet
een nieuw adres dus in `redirectsVoor()` in `scripts/auth-urls.mjs`, met de reden
erbij. Een eigen schema (`iets://`) maakt de test rood; zie hierboven.

⚠️ **Wat er kapot was zolang dit niet stond:** de bevestigingslink in een
aanmeldmail wees naar het oude adres. De app gebruikt `signUp` met
e-mailbevestiging, dus dat raakte élke nieuwe gebruiker. OAuth breekt er ook op,
maar dat staat sowieso stil op QS8-25.

⚠️ Het script leest terug na het schrijven en vergelijkt, in plaats van op HTTP
200 te vertrouwen: de API accepteert een veld dat hij niet kent zonder te klagen.
Je bent klaar als er "Goed gezet en teruggelezen" staat.

### Push-notificaties: wat waar hoort

`expo-notifications` staat sinds 21-08-2026 in `package.json` en is ingeplugd via
één `zetPushBron(expoPush)` in `app/_layout.tsx`.

⚠️ **Er wordt vandaag nog niets bezorgd**, en dat heeft twee losse oorzaken:

| Platform | Wat ontbreekt | Waar het hoort |
|---|---|---|
| **native** (iOS/Android) | Een EAS-project met FCM- en APNs-sleutels | In de **build**, niet op de server. Zonder `projectId` geeft Expo geen token uit; `expo-bron.ts` stopt daar met een begrijpelijke reden in het logboek |
| **web** | Een VAPID-sleutelpaar in `.env` | QS8-114/QS8-124. De service worker en het manifest stáán (zie hieronder); wat ontbreekt is de sleutel. **Dit is vandaag de belangrijkste**, want de app draait alleen op het web |

⚠️ **Tot 25-08-2026 stond hier dat de Edge Function hier níéts voor nodig heeft.
Dat klopte alleen omdat het verzendpad voor web nooit gebouwd was.** De functie
kende één bestemming — de Expo-push-API — en een webabonnement is een
endpoint-URL van de browserleverancier; daar kan Expo niets mee. `webpush-crypto.ts`
stond compleet en getoetst in `_shared/notificaties/` en werd door geen enkel
bestand geïmporteerd.

Sinds 25-08 splitst `stuur()` op platform. Voor **native** verandert er niets: het
token ís het adres en Apple- en Google-sleutels zitten in de build. Voor **web**
heeft de Edge Function het VAPID-sleutelpaar in zijn eigen omgeving nodig:

| Variabele | Waar |
|---|---|
| `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | in de bundel **en** in de Edge Function-omgeving |
| `VAPID_PRIVATE_KEY` | **alleen** in de Edge Function-omgeving — nooit in `.env` van de webbuild |
| `VAPID_SUBJECT` | idem; een `mailto:`- of `https:`-adres |

Zet ze met `npx supabase secrets set` op het project, niet in de repo. Ontbreken
ze, dan gaan native meldingen gewoon door en worden web-abonnementen overgeslagen
met een regel in het log — geen storing, wel stilte.

**Of ze goed staan, zegt elke run zelf, ook zonder één abonnement** (QS8-124).
Het antwoord van `notificaties` (in het runlog van `notificaties.yml`) draagt
`webpush`:

| waarde | betekent |
|---|---|
| `aan` | het paar ondertekent wat de publieke sleutel belooft |
| `ontbreekt` | een van de drie secrets is leeg |
| `onbruikbaar` | ze staan er, maar een pushdienst zou de handtekening weigeren; ook een regel `VAPID-sleutels onbruikbaar` in de functielogs |

⚠️ **Dit vangt wat `npm run vapid:controle` in de secrets niet kan zien.** 📏 In
Deno 2.1.4, de runtime van productie, wordt een `VAPID_PRIVATE_KEY` die niet bij
de publieke sleutel hoort **niet** geweigerd (gemeten 06-12-2026, QS8-690). Node
weigert hem wel, en `vapid:controle` draait in Node op `.env`. Zonder deze stand
blijkt een half omgezet paar pas als 403 van de pushdienst, bij een echte gebruiker.

⚠️⚠️ **`aan` gaat alleen over de functiekant.** De browser abonneert met de
publieke sleutel uit de webbundel, en die komt bij een deploy via
`deploy-web.yml` uit de **GitHub**-secret `EXPO_PUBLIC_VAPID_PUBLIC_KEY`, niet uit
Supabase. Zet je het paar (opnieuw), zet de publieke sleutel dan op **drie**
plekken gelijk: `.env`, de Supabase-secrets en de GitHub-omgeving `productie`.
Wijkt de bundel af, dan zegt de run `aan` en weigert elke pushdienst met 403.

**Het paar maak je met `npm run vapid:genereer`** (`scripts/vapid-genereer.mjs`).

⚠️ **Tot 26-08-2026 stond hier een instructie die je niet kon uitvoeren:** "eenmalig
genereren met `genereerVapidSleutelpaar()` uit `webpush-crypto.ts`". Die functie
stond er, was getest, en had geen enkele ingang — geen script, geen commando. Dat is
de vorm van QS8-113, alleen zat de breuk in de handleiding en niet in de code, en
daarom vond geen enkele test hem: er was niets kapot.

⚠️ **Het script is een eigen implementatie van dezelfde sleutelgeneratie** en niet
een aanroep van `genereerVapidSleutelpaar()`. Bewuste keuze van 26-08-2026; de
afweging staat in de rij van die datum in `docs/ENGINEER-REVIEW.md`. Wijzig je aan
één kant het curve- of exportformaat, dan legitimeert de server zich met een ander
schema dan waarmee de sleutel gemaakt is — en dat komt terug als een 403 van de
pushdienst, niet als een rode test.

⚠️ **Opnieuw genereren is geen herstelactie maar een breuk.** Een browser bindt een
abonnement aan de publieke sleutel waarmee het is aangemaakt; een nieuw paar maakt
élk bestaand abonnement ongeldig en dat merk je niet — de pushdienst geeft een 403
en de meldingen houden op. Genereren is niet toepassen: het script schrijft niets.

⚠️ **Er is géén controle die zegt of de drie waarden bij elkaar horen**, en dat is
de open kant. De publieke sleutel staat in de webbundel, de privésleutel in de
omgeving van de Edge Function, het subject weer ergens anders. Elk van de drie kan
op zichzelf perfect zijn terwijl ze gekruist staan — en dan weigert WebCrypto pas
bij het ondertekenen, in een job die eens per uur draait, en de gebruiker merkt
alleen dat er geen melding komt. Zie de rij van 26-08 in `docs/ENGINEER-REVIEW.md`.

⚠️ Een abonnement dat 404 of 410 geeft, wordt uit `push_tokens` verwijderd (RFC
8030 §7: de gebruiker heeft de toestemming ingetrokken). Elke andere fout laat de
rij staan; een storing van dit moment mag geen dataverlies worden.

### ⚠️ Controleer dat er draait wat je denkt — QS8-24, 26-08-2026

```bash
npm run edge:gedeployd
```

Haalt de gedeployde bundel van elke Edge Function op en legt de modulelijst
naast wat de repo er transitief in zou stoppen. Vraagt `SUPABASE_ACCESS_TOKEN`
in `.env` — de personal access token van de Management API, niet de
service-role-key.

**Waarom dit er is.** Op 26-08-2026 bleek dat alle drie de functies gedeployd
waren vanuit een lokale werkmap. De gedeployde `notificaties` importeerde
`_shared/sentry/index.ts`, een module die op `main` niet bestond en op geen
enkele remote branch stond. Er draaide dus productiecode die niemand kon
uitchecken — en die de schoonmaaklaag miste waar QS8-24 criterium 3 om draait:
`fout.message` en `fout.stack` gingen ongeschoond naar Sentry, met in het
commentaar precies de aanname die op 24-08 al onjuist bleek.

Datzelfde deployde bovendien een `notificaties` van vóór het web-push-werk van
25-08: één bestemming, en `p256dh` en `auth` werden niet uitgelezen. Een
VAPID-sleutelpaar kan daar niets mee.

⚠️ **Deployen doe je vanaf een gecommitte tak, nooit vanaf een werkboom.** Dat
was hier de eigenlijke fout, en hij is niet zichtbaar zolang er niets misgaat.

⚠️ **Wat de controle níét ziet:** dezelfde bestandsnamen met andere inhoud. De
bundel is een ESZip en de inhoud is er niet betrouwbaar uit te lezen zonder een
parser die zelf onder test zou moeten staan. Hij vindt een andere bóóm, niet een
andere regel. Wil je dat laatste ook, dan is een herkomststempel in de deploy —
het commit-id dat `edge:sync` erin schrijft — de volgende stap.

### Foutrapportage vanuit de app — QS8-24, criterium 1

De app meldt zijn fouten sinds 26-08-2026 aan Sentry. Eén variabele zet hem aan:

```bash
# .env — de client-DSN, niet dezelfde als die van de Edge Functions
EXPO_PUBLIC_SENTRY_DSN='https://<sleutel>@<host>/<project-id>'
npm run deploy
```

⚠️ **`EXPO_PUBLIC_SENTRY_DSN` en `SENTRY_DSN` zijn twee losse variabelen**, met
opzet: de eerste zit in de webbundel die je publiceert, de tweede is een secret
op het Supabase-project. Verwar ze niet, en zet de tweede nooit in `.env` van de
webbuild.

⚠️ **Deze DSN is niet geheim** — hij staat in elke clientbundel, zoals bij elke
frontend-foutrapportage. Wel iets om te weten: wie hem heeft, kan gebeurtenissen
in je project schrijven.

Zonder DSN gebeurt er niets: `maakSentrySink()` geeft `undefined` en
`reportError()` valt terug op `console.error`. Dat is in ontwikkeling precies wat
je wilt zien.

**Wat er gemeld wordt:** elke expliciete `reportError()` (34 plekken), en op web
bovendien elke onafgevangen fout en elke afgewezen `Promise` zonder `.catch()`.

⚠️ **Wat er níét gemeld wordt, en dat is een grens en geen omissie:** native
crashes, en op native de onafgevangen fouten. Er is geen `eas.json` en geen
native build, dus die code zou nooit uitgevoerd zijn. De afweging staat in
`docs/decisions/2026-08-26-sentry-in-de-app.md`.

#### Source maps — QS8-24, criterium 2

`npm run deploy` bouwt met externe source maps, stuurt ze naar Sentry en haalt ze
daarna uit de bundel. Drie variabelen zetten het aan:

```bash
# .env — alle drie nodig; ontbreekt er één, dan slaat de stap zichzelf over
SENTRY_AUTH_TOKEN='<token met scope project:releases en org:read>'
SENTRY_ORG='<je organisatie-slug>'
SENTRY_PROJECT='<je project-slug>'
```

**Waar je die drie vindt — nagelopen op 10-09-2026:**

| Waarde | Waar | Let op |
|---|---|---|
| `SENTRY_AUTH_TOKEN` | Settings → Auth Tokens → *Create New Token* (`https://sentry.io/settings/auth-tokens/`) | Scopes `project:releases` en `org:read`. Je ziet hem één keer. |
| `SENTRY_ORG` | de eerste padcomponent in de URL van je project, en Settings → General Settings → *Organization Slug* | de **slug**, niet het nummer |
| `SENTRY_PROJECT` | Settings → Projects → je project → *Name* / de URL | idem |

⚠️ **Het zijn de slugs en niet de id's.** Uit de DSN zijn allebei de nummers af
te lezen — organisatie `4511976142274560`, project `4511976458027088` — en die
horen hier níét. Het project-id is wél een goede kruiscontrole dat je naar het
juiste project kijkt: het staat in Settings → General Settings van het project.

✅ **Er is géén `SENTRY_URL` nodig, ook al wijst de DSN naar
`ingest.de.sentry.io`.** 📏 Gemeten op 10-09-2026: `sentry-cli` uploadde de
source maps in één keer met alleen die drie variabelen, zonder fout erna. Dit
staat er met zoveel woorden omdat de EU-regio er precies uitziet als iets dat een
vierde variabele vraagt, en `sentry-cli` er ook een aanbiedt. Wat hier gemeten is
is de uitkomst — de upload slaagde — en niet waaróm; ga dus niet op zoek naar een
instelling die het probleem niet is.

⚠️ **`SENTRY_AUTH_TOKEN` is wél geheim**, anders dan de twee DSN's. Hij geeft
schrijftoegang tot je Sentry-organisatie. Hij begint niet met `EXPO_PUBLIC_`, dus
de secret-scan slaat erop aan als hij ooit in de bundel belandt — en die scan
draait vóór de upload naar Sentry, met opzet.

⚠️ **De maps gaan nooit mee naar Hostinger.** Het script verwijdert ze na het
uploaden en controleert daarna dat er geen enkele achterblijft; blijft er toch
één staan, dan stopt de deploy. Een `.map` naast een publieke bundel geeft
iedereen je volledige broncode.

⚠️ **Zonder token gebeurt er niets ergs.** De stap zegt welke variabele ontbreekt,
de maps worden gewoon verwijderd, en de deploy gaat door. Stacks blijven dan
wijzen naar `bundle.js:1:284213` — de melding komt aan, hij is alleen lastig te
lezen.

⚠️ De source maps hangen aan een **release** (`goalbuddies@<versie>` uit
`app.json`), en de app stuurt precies diezelfde naam mee bij elke gebeurtenis.
Verander je die vorm op één van beide plekken, dan matcht er niets terwijl alles
lijkt te werken. `tests/scripts/release-naam.test.ts` bewaakt dat.

### `verify_jwt` staat in `supabase/config.toml` — QS8-831

Elke Edge Function in dit project wordt gedeployd met `verify_jwt = true`. Dat
staat sinds QS8-831 in `supabase/config.toml`, en `npx supabase functions
deploy` leest het daar.

⚠️⚠️ **Deploy nooit met `--no-verify-jwt`.** `rollover`, `notificaties` en
`koppelen` lezen de rol uit het token met `rolUit()` en controleren de
handtekening niet zelf: dat doet het platform, alleen als `verify_jwt` aan
staat. Staat hij uit, dan draait een zelfgemaakt, ongetekend token met
`"role":"service_role"` de rollover (minpunten en straffen) of de koppelpas
(vreemden in één groep).

`npm run edge:gedeployd:controle` meet per functie of `verify_jwt` in
`config.toml` én op productie `true` is, en wordt rood als een van beide dat niet
is. Zonder `SUPABASE_ACCESS_TOKEN` meet hij niets: dan is dat ongemeten, niet
groen.

### Foutrapportage vanuit de Edge Functions — QS8-24

De drie functies vangen hun fouten af en geven daarna een 200 terug. Dat is
bewust: een mislukte job is geen kapotte functie. Het gevolg is dat **niemand het
merkt** — de Doelcoach schrijft de reden in `ai_jobs.error`, de rollover en de
notificatiejob roepen `console.error`, en beide plekken leest niemand uit
zichzelf.

⚠️ Dat is geen theorie. In de reviewronde van 25-08 bleek de Doelcoach bij élke
aanroep om te vallen met een `ReferenceError`, met HTTP 200 erop. Hoe lang dat al
zo was, is niet meer vast te stellen.

Zet één variabele en dat is voorbij:

```bash
npx supabase secrets set SENTRY_DSN='https://<sleutel>@<host>/<project-id>'
npm run edge:sync && npx supabase functions deploy rollover notificaties doelcoach koppelen todo-voorstellen
```

**Zonder `SENTRY_DSN` gebeurt er niets.** `meldEdgeFout()` doet dan geen enkele
netwerkaanroep en geeft `'geen-dsn'` terug; dat is vandaag de toestand en er is
niets stuk. Een onbruikbare DSN levert één regel in het log op en verder niets —
stilletjes niet werken zou erger zijn dan geen DSN, want dan denk je dat je
bewaakt wordt.

⚠️ **Het is dezelfde schoonmaak als in de app, met dezelfde code.** `scrub.ts`
gaat via `npm run edge:sync` mee naar `_shared/observability/`. Een tweede versie
zou betekenen dat de app en de jobs een verschillende opvatting krijgen van wat
een persoonsgegeven is. De naadtest die bewijst dat er niets persoonlijks over de
lijn gaat, staat in `src/lib/observability/edge-rapport.test.ts` — en die toetst
wat de sink daadwerkelijk krijgt, niet wat een onderdeel belooft.

#### Controleer dat er daadwerkelijk iets aankomt

```bash
npm run sentry:proef            # bouwt de envelope en verstuurt hem
npm run sentry:proef -- --droog # alleen bouwen en afdrukken
```

Het script leest `SENTRY_DSN` uit `.env` of uit de omgeving, bouwt de envelope
met **de code die de Edge Function zelf draait** (`_shared/observability/`), en
drukt af wat er over de lijn gaat. De proeffout draagt met opzet een e-mailadres,
een token, een geciteerde Postgres-waarde en een notitie, dus de run is meteen een
lekcontrole op de échte bytes. Komt er een 2xx uit, dan noemt hij het event-id om
in Sentry op te zoeken.

⚠️ **Draai hem vanaf je eigen machine.** De omgeving waarin dit gebouwd wordt
laat het ingest-adres niet door en geeft 403 — een grens van de werkplek, niet
van Sentry.

✅ **De ingest heeft déze envelope geaccepteerd — 26-08-2026, HTTP 200**, met
event-id `4dff823071264594bafc6f4222b40565`. Daarmee is de laatste aanname van dit issue dicht: de
draadvorm is niet meer beredeneerd maar gemeten, en in dezelfde run is op de
échte bytes vastgesteld dat er geen e-mailadres, token, geciteerde waarde of
notitie in zit.

⚠️ **Dat maakt de controle niet overbodig.** Draai hem opnieuw na elke wijziging
aan de envelope, de DSN of het project — het is de enige stap die het verschil
ziet tussen "de code lijkt te kloppen" en "er is iets aangekomen".

⚠️ **En dat ene echte verzoek vond meteen een gat.** `fetch()` verwerpt alleen
bij een netwerkfout, dus een 403 was een geslaagde belofte en `meldEdgeFout()`
meldde `'verstuurd'` terwijl er niets aankwam. Sinds 26-08 geeft het vervoer de
HTTP-status terug en is een niet-2xx een eigen uitkomst `'geweigerd'` met een
regel in het log. Achttien groene tests zagen dat niet; één echt verzoek wel.

### De service worker en het manifest — QS8-124

⚠️ **De SPA-rewrite hierboven is níét het probleem, en dat is een correctie op
wat QS8-114 en QS8-124 vermoedden.** `RewriteCond %{REQUEST_FILENAME} !-f` laat
elk bestaand bestand ongemoeid, dus `/sw.js`, `/manifest.json` en de iconen
komen gewoon door. Nagelopen op de regels zoals ze er staan.

Wat er wél moet, en waarom:

```apache
# De service worker mag nooit uit de cache komen: een browser die een oude
# sw.js vasthoudt, blijft die draaien tot hij vanzelf verloopt. Dan levert een
# nieuwe versie van de app meldingen af via code van vorige week.
<Files "sw.js">
  Header set Cache-Control "no-cache, no-store, must-revalidate"
</Files>

# Sommige Apache-installaties kennen .webmanifest/manifest.json niet en sturen
# text/plain. Safari negeert het manifest dan stil, en dan is er op iOS geen
# "zet op beginscherm" en dus geen push.
<Files "manifest.json">
  Header set Content-Type "application/manifest+json"
</Files>
```

⚠️ **De scope van een service worker is zijn eigen map.** `public/sw.js` komt
als `/sw.js` in de root te staan en bedient daarmee de hele app — dat is wat
`src/modules/notifications/webpush-registratie.ts` registreert, en het klopt met
`start_url: "/"` en `scope: "/"` in `public/manifest.json`.

✅ **Uitgezocht op 25-08-2026: er is geen spanning.** Deze alinea waarschuwde
voor een `RewriteBase /goalbuddies/` "hierboven", en die staat er niet meer —
`scripts/deploy-web.mjs` schrijft alleen `RewriteEngine On`, zonder voorvoegsel.
`goalbuddies.q-projects.tech` is een subdomein met een eigen documentroot, dus de
app staat in de root van dat adres en `scope: "/"` klopt. Zie ook de alinea over
het pad-voorvoegsel in §3.

⚠️ **`public_html/goalbuddies` is het pad op de schíjf, niet in de URL.** Dat
onderscheid heeft één meting in `docs/ENGINEER-REVIEW.md` al fout gelezen; het
staat daar rechtgezet.

⚠️ **Verhuist de app ooit tóch naar een pad**, dan verhuizen het manifest, de
iconen en de servicewormer mee — anders werkt alles behalve de meldingen. Dat is
sinds 25-08 geen oplettendheid meer maar `npm run pwa:controle`, die het manifest
tegen `EXPO_PUBLIC_APP_URL` legt en meedraait in CI. En de deploy zelf trekt na
het live zetten `/manifest.json` en `/sw.js` na op status én content-type — een
200 met `application/octet-stream` laat een browser de wormer weigeren, stil.

De herhaalbare deploy zelf is QS8-100 en staat nog open.

**Het beeld van het linkvoorbeeld (QS8-1063).** `public/linkvoorbeeld.png` (1200x630) is wat WhatsApp en
mail bij een gedeelde link tonen. Opnieuw maken na een wijziging van tekst of kleur:
`node scripts/maak-linkvoorbeeld.mjs` (vraagt Playwright met Chromium), en de PNG mee committen. De deploy
eist `/linkvoorbeeld.png` met `image/png`. Crawlers bewaren het voorbeeld; een nieuwe versie komt daar
niet vanzelf aan.

### De app-schil offline — QS8-916

Sinds QS8-916 bewaart `public/sw.js` naast de push ook de **app-schil**: HTML,
JS, CSS, lettertypen en pictogrammen. Zonder netwerk opent de app daaruit, met de
balk *"Geen verbinding"* bovenaan. **Gegevens komen nooit in de cache**: geen
Supabase-antwoord, geen token, geen foto. Het waarom staat in
`docs/decisions/2026-12-14-de-app-schil-wel-de-gegevens-nooit.md`.

**Wat de deploy erbij doet.** Na het strippen van de source maps schrijft
`scripts/sw-lijst.mjs` twee bestanden in `dist/`:

| Bestand | Wat erin staat |
|---|---|
| `sw-lijst.json` | elk schilbestand met zijn SHA-256, en een `bouw` die uit die inhoud volgt. Een afbeelding boven 512 KiB stopt de bouw |
| `sw.js` | `public/sw.js` met diezelfde `bouw` ingevuld |

`npm run build` doet het ook, zodat elke lokale export dezelfde vorm heeft. De
stap is idempotent: hij leest het sjabloon uit `public/`, niet uit `dist/`.

**De cache-headers (in de gegenereerde `.htaccess`).**

| Bestand | Cache-Control | Waarom |
|---|---|---|
| `sw.js` | `no-cache, no-store, must-revalidate` | een oude worker blijft anders draaien |
| `sw-lijst.json` | `no-cache, no-store, must-revalidate` | hoort bij precies één `sw.js`; een lijst uit de HTTP-cache laat de installatie mislukken |
| `*.html` | `no-cache, must-revalidate` | zoals voorheen |
| `*.js`, fonts, beelden | `public, max-age=31536000, immutable` | de naam draagt een hash |

`pwa:controle` en de controle na het live zetten eisen nu ook `/sw-lijst.json`
met status 200 en `application/json`.

**Na het live zetten haalt de deploy de schil op zoals een browser.** Hij
vraagt `/sw-lijst.json`, `/sw.js` en elk bestand uit de lijst live op, en toetst
het bouw-id en de SHA-256 per bestand (`beoordeelSchil()` in
`scripts/pwa-controle.mjs`). Een afbeelding toetst hij op type en grootte, want
de CDN van Hostinger codeert elke PNG opnieuw (QS8-1003); hij noemt hoeveel dat
er zijn, en dat is geen fout. Uitleg in
`docs/decisions/2026-12-23-een-afbeelding-in-de-schil-heeft-geen-som.md`. Wordt dat rood, dan installeert geen enkele browser
de nieuwe worker. Bezoekers met een worker houden dan hun vorige bouw. Wie nog
nooit een worker had, opent niet offline en kan geen meldingen aanzetten.
⚠️ **Herstel het binnen een uur (vaak: een cache van de host legen en opnieuw
deployen), of zet de noodschakelaar hieronder aan.** Wacht niet: een uitrol die
een fout in de client dicht, bereikt zo niemand die de vorige bouw uit de cache
krijgt.

**Hoe een nieuwe versie aankomt.**

1. Een nieuwe export geeft (bij gewijzigde inhoud) een nieuwe `bouw`, dus een
   ándere `sw.js`. De browser ziet dat bij de volgende navigatie, en de app
   vraagt er ook om bij terugkeer naar het tabblad (hoogstens eens per uur).
2. De nieuwe worker installeert alleen als `sw-lijst.json` dezelfde `bouw`
   draagt en elk bestand op zijn som klopt (een afbeelding: op type en
   grootte). Een halve upload installeert dus
   niet; de vorige worker en zijn cache blijven staan.
3. Lukt het, dan neemt hij meteen over (`skipWaiting` en `clients.claim`). Een
   tabblad dat al open stond krijgt de balk *"Er is een nieuwe versie"* met
   **Vernieuwen**; het draait tot dan zijn eigen bouw door.
4. Bij het activeren blijft de cache van de vorige bouw staan (voor zo'n open
   tabblad) en gaat alles daarvoor weg. Er staan dus hoogstens twee schillen.

Een navigatie gaat altijd **netwerk eerst**. De bewaarde HTML komt alleen
zonder netwerk, bij een 5xx, of na vijf seconden zonder antwoord. Wie online is,
krijgt dus nooit oude HTML en dus nooit oude JS.

**De noodschakelaar.** Gaat er iets mis met de schil, zet dan in `public/sw.js`

```js
const NOODSCHAKELAAR = true;
```

en deploy. De worker wist dan bij elke bezoeker zijn caches en onderschept niets
meer; de app werkt zoals vóór QS8-916. ⚠️ **Hij schrijft zich níét uit**, anders
dan de worker van de Status Tracker: deze registratie draagt ook het
pushabonnement, en uitschrijven zou bij iedereen de meldingen uitzetten.
Terugzetten is de regel weer op `false` en opnieuw deployen.

⚠️ **Een worker met scope `/` is niet met een git-revert weg te halen.** Een
revert van deze PR laat de geregistreerde worker bij bezoekers gewoon staan; de
noodschakelaar is de weg terug.

---

## 4. Vercel-blockers

Alles wat nu Hostinger-specifiek is en straks aangepast moet worden:

- [ ] De gegenereerde `.htaccess`. Op Vercel vervangt `vercel.json` met rewrites
      dat — en let op: de regels zijn per dynamische route en niet één
      SPA-fallback, want `output: "static"` levert een bestand per route.
      `scripts/deploy-web.mjs` leidt ze af uit `dist/`; die afleiding is
      herbruikbaar, het formaat niet.
- [ ] `scripts/deploy-web.mjs` zelf: de TUS-upload en de deploy-route zijn
      Hostinger-API's. De secret-scan en de `.htaccess`-generatie zijn dat níét
      en horen te blijven — de scan hoort dan in de CI-stap vóór `vercel deploy`.
- [x] ~~Het pad-voorvoegsel `/goalbuddies/`~~ — vervallen. Het subdomein heeft een
      eigen documentroot, dus de app staat al in de root van zijn adres.
- [ ] Edge Functions draaien nu bij Supabase (Deno), niet bij Hostinger. Dat
      blijft bij Vercel ongewijzigd — geen blocker, wel goed om te weten.

Geen Vercel-specifieke API's of packages gebruiken (`CLAUDE.md`). De omgekeerde
weg is duurder dan hij lijkt.
