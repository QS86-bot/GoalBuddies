# De grants op `net` blijven, en worden bewaakt

**Datum:** 10-12-2026
**Issue:** QS8-893 (gevonden bij de uitrol van 0345, QS8-835)
**Besluit:** Quinten, 10-12-2026: optie 1 + 3, geen Supabase-support (optie 2 vervalt)

## Wat er aan de hand is

Migratie 0345 wil `anon` en `authenticated` weghouden van de extensie `pg_net`
(schema `net`). De kop zegt: *"Alleen `postgres` (en `service_role`, die toch alles
mag) houdt het."* **Dat is op productie onwaar.**

📏 Gemeten op 10-12-2026, alleen lezend:

- `nspacl` van `net` geeft `usage` aan PUBLIC, `anon` en `authenticated`, met
  `supabase_admin` als grantor.
- Alle twaalf functies in `net` zijn uitvoerbaar voor `anon` en `authenticated`,
  ook `http_post`, `http_get`, `http_delete` en `worker_restart`.
- `net.http_request_queue` en `net._http_response` zijn voor beide rollen leesbaar
  en schrijfbaar.

De revoke in 0345 draait als `postgres`. Een revoke trekt alleen in wat de eigen
rol gegeven heeft, dus de grants van `supabase_admin` blijven staan. PUBLIC staat
er niet eens in. Zonder `supabase_admin` is dit niet terug te draaien, en de
extensie opnieuw aanmaken helpt niet: de event-trigger `issue_pg_net_access` deelt
de grants dan opnieuw uit.

**De migratie blijft zoals ze is.** Een gedraaide migratie herschrijf je niet. Dit
document is de correctie op haar kop, en `docs/DEPLOY.md` §2.10 stap 6 verwacht nu
`true` in plaats van `false`.

## Waarom het vandaag geen lek is

Een grant op `net` is pas een gat als een client er ook bij kan. Er zijn drie
routes, en alle drie zijn gemeten:

| Route | Stand op 10-12-2026 | Grendel |
| -- | -- | -- |
| `net` in de exposed schemas of het extra zoekpad van PostgREST | dicht (dashboard, Quinten) | `netblootstelling:controle` |
| pg_graphql-introspectie | dicht: de extensie staat niet aan (`pg_extension`) | geen; zie *Wat open blijft* |
| een functie, view, trigger, policy, rule, default of CHECK buiten `net` die `net` raakt (direct of via een aanroep) en voor een client bereikbaar is | dicht: alleen `roep_uurjob_aan()`, `oogst_uurjob_antwoorden()` en (via de aanroep) `uurjob_hartslag()`, en geen ervan is voor een client uitvoerbaar of een trigger; nul views en expressies | `netaanroep:controle` |
| `net`-tabellen in de realtime-publicatie, of database-webhooks (`supabase_functions.http_request`) | dicht: geen `net`-tabel in een publicatie (meting van het issue), schema `supabase_functions` bestaat niet | geen; zie *Wat open blijft* |

## De twee controles

**`netblootstelling:controle` (optie 1).** Leest via de Management API
(`GET /v1/projects/{ref}/postgrest`, met `SUPABASE_ACCESS_TOKEN`) `db_schema` en
`db_extra_search_path`. Het extra zoekpad telt ook: PostgREST zet het op elke
aanvraag, dus een functie die `net` niet kwalificeert, vindt het dan. Zonder token
doet hij een REST-proef met de anon-sleutel en `Accept-Profile: net`. Een 2xx is
rood. PGRST106 is **half gemeten**: `net` staat niet in de exposed schemas, maar het
extra zoekpad ziet de proef niet. Dan print hij `OVERGESLAGEN` (ongemeten in de
poort) en met `--streng` is hij rood. Elk ander antwoord is rood. Zonder sleutel
print hij ook `OVERGESLAGEN`. Hij staat in `ZONDER_CI`: CI heeft geen sleutel, en
een netwerkaanroep maakt de uitslag afhankelijk van bereikbaarheid.

**`netaanroep:controle` (optie 3).** Leest de catalogus in drie stappen:

1. **Wat raakt `net` direct:** de bron noemt `net.<iets>`, of een pg_net-naam zonder
   schema (`http_post(`, `http_request_queue`), of de functie draagt `net` in haar
   eigen `search_path` (`proconfig`), of hangt er volgens `pg_depend` aan. Dat laatste
   vangt een view, en een SQL-functie met `BEGIN ATOMIC` (daarvan is `prosrc` leeg).
2. **Wat raakt `net` via een ander:** de aanroepgraaf, op naam, tot hij niet meer
   groeit. Een aanroepbare wrapper die `net` niet noemt maar een functie aanroept
   die dat wel doet, valt erin.
3. **Wat een client bereikt:** `anon` of `authenticated` mag de functie uitvoeren of
   de view lezen, of de functie is een trigger op een tabel waar een van beide in
   mag schrijven. Postgres toetst `EXECUTE` op een triggerfunctie alleen bij
   `CREATE TRIGGER`. Een policy, rule, default of CHECK is altijd bereikbaar: die
   draait mee met een gewone lees- of schrijfactie.

Hij draait in de databasebaan van CI en in de poort. CI bouwt op een kale Postgres
zonder `pg_net`, maar een plpgsql-lichaam dat `net.http_post` noemt wordt daar gewoon
aangemaakt. De functiekant meet in CI dus hetzelfde als op productie. Een view of
`BEGIN ATOMIC`-functie op `net` kan daar niet bestaan; die kant is op productie
gemeten.

Hij sluit aan op `tests/rls/functiegrants.test.ts`. Die suite vraagt of een
migratie een uitvoerrecht met zoveel woorden gunt; deze controle vraagt of zo'n
gegund recht naar `net` leidt.

Het register in het script heeft één rij, op volledige handtekening zodat een
overload niet meeliftt: `extensions.grant_pg_net_access()`, de
functie van het platform achter de event-trigger. Die geeft `event_trigger` terug en
is door niemand aan te roepen. Het register is éénzijdig, omdat die functie in CI
niet bestaat.

## IJking (regel 18)

Elke grendel is met de hand gebroken, en telkens viel de test om die bij die
grendel hoort:

| Grendel | Mutatie | Wat omviel |
| -- | -- | -- |
| grens vóór `net` | weg | `internet.x`, `t.net.y`, een aanroepbare functie zonder `net` |
| commentaar weghalen | weg | regel- en blokcommentaar |
| rechtentoets | weg | de wrappers van 0345, en de groene keten |
| `pg_depend` voor views | weg | een view die aan `net` hangt zonder het te noemen |
| register | uit | de uitgezonderde rij |
| exitcode bij een lek | 0 | "is rood op een lek" |
| extra zoekpad | weg | `net` alleen in het zoekpad |
| alleen PGRST106 is dicht | elke 4xx dicht | 401, 406 zonder code, 404, 500 |
| `db_schema` ontbreekt | als dicht gelezen | lege configuratie, geen tekst, de keten |
| aanhalingstekens en hoofdletters | weg | `"Net"` |
| `--streng` | uit | "rood zonder sleutel als hij streng draait" |
| open of onbekend is rood | 0 | de bijbehorende ketentest |
| trigger op een schrijfbare tabel | weg | security-review 1 |
| aanroepgraaf | weg | keten van twee schakels, view, wrapper, rule, de hartslag |
| expressie altijd bereikbaar | weg | policy en rule |
| pg_net-namen zonder schema | weg | vier vormen zonder schema |
| grens vóór een aanroepnaam | weg | "een naam die ermee eindigt" |
| PGRST106 is half gemeten | als groen gelezen | "half gemeten en niet groen", "rood bij een halve meting als hij streng draait" |

## De security-review van de eerste versie

De eerste versie van `netaanroep:controle` las alleen `prosrc` en de uitvoerrechten.
De security-reviewer (10-12-2026) vond acht routes waarop hij groen bleef terwijl een
client `net` bereikte. Elk ervan is nagelezen, klopte, en is gerepareerd:

| # | Route | Reparatie |
| -- | -- | -- |
| 1 | een triggerfunctie zonder uitvoerrecht op een schrijfbare tabel | trigger plus schrijfrecht op `tgrelid` telt als bereikbaar |
| 2 | een aanroepbare wrapper die een functie aanroept die `net` raakt | de aanroepgraaf |
| 3 | `set search_path = net` met een aanroep zonder schema | `proconfig`, en pg_net-namen zonder schema |
| 4 | een SQL-functie met `BEGIN ATOMIC` (`prosrc` leeg) | `pg_get_functiondef()` en `pg_depend` voor functies |
| 5 | een policy, rule, default of CHECK die `net` aanroept | die expressies lezen, altijd bereikbaar |
| 6 | een view die een functie aanroept die `net` raakt | views doen mee in de aanroepgraaf |
| 7 | de REST-proef heette groen zonder het extra zoekpad te zien | half gemeten: ongemeten, of rood met `--streng` |
| 8 | het register werkte op naam, dus een overload liftte mee | volledige handtekening |

Elk heeft een eigen test in `tests/scripts/netaanroep-controle.test.ts` of
`tests/scripts/netblootstelling-controle.test.ts`.

📏 **En op een echte database** (10-12-2026, Postgres 16, schema opgebouwd met
`scripts/schema-opbouwen.sh` zoals CI): groen, 3 van 1048 objecten raken `net`
(`roep_uurjob_aan()`, `oogst_uurjob_antwoorden()` en `uurjob_hartslag()`). Daarna
elf mutaties, elk apart en weer teruggezet. Alle elf werden rood met de juiste naam:

1. `grant execute on function public.roep_uurjob_aan(text) to authenticated`;
2. een security-invoker-functie die `net.http_get` aanroept, met de geërfde grant;
3. een view op `net.http_request_queue`, `select` voor `anon`;
4. een definer-triggerfunctie zonder uitvoerrecht, als trigger op een tabel met
   `insert` voor `authenticated`;
5. een aanroepbare wrapper die een functie zonder grant aanroept die `net` raakt;
6. een functie met `set search_path = net, public`;
7. een SQL-functie met `BEGIN ATOMIC` die `net.http_get` aanroept;
8. een policy die `net.http_get` aanroept;
9. een rule die `net.http_get` aanroept;
10. een default die `net.http_get` aanroept;
11. een view die een functie zonder grant aanroept die `net` raakt.

Voor 4 tot en met 11 is een schema `net` met een nep-`http_get` aangemaakt, omdat de
kale Postgres geen `pg_net` heeft.

De SQL is ook op productie gedraaid, alleen lezend: 507 functies, 7 views, 803
expressies; direct geraakt zijn alleen `grant_pg_net_access()` (register),
`roep_uurjob_aan()` en `oogst_uurjob_antwoorden()`, en de aanroepgraaf voegt alleen
`uurjob_hartslag()` toe. Geen van de vier is voor een client bereikbaar.

## De dagelijkse proef: half, en dat staat erbij

**Besluit van Quinten (10-12-2026 ±14:45 UTC):** dagelijks, met een anon-proef, en
**geen nieuw secret**. Een persoonlijk Supabase-token geeft toegang tot het hele
account, en hoort dus niet in GitHub.

- `.github/workflows/netproef.yml` draait elke dag
  `node scripts/netblootstelling-controle.mjs --half-is-genoeg`, met twee
  **repo-variabelen**: `vars.SUPABASE_URL` (bestaat al, `uurjobs.yml`) en
  `vars.SUPABASE_ANON_KEY`. De anon-sleutel is openbaar (hij zit in de webbundel),
  dus een variabele en geen secret.
- ⚠️ **Het secret `EXPO_PUBLIC_SUPABASE_ANON_KEY` van `deploy-web.yml` werkt hier
  niet.** Die job draait in de omgeving `productie` (QS8-718), en een
  environment-secret bereikt een workflow zonder `environment:` niet. Of
  `SUPABASE_ANON_KEY` als repo-variabele bestaat, is niet gemeten: de proxy van de
  bouwsessie weigert `actions/secrets` en `actions/variables`. Ontbreekt hij, dan
  zegt de run welke variabele je moet zetten en is hij rood. Er is niets aangemaakt.
- **PGRST106 is daar de verwachte uitslag, en de uitvoer zegt HALF:** de exposed
  schemas wel, het extra zoekpad niet. Een 2xx is rood, elk ander antwoord ook, en
  een run zonder sleutel ook: `--half-is-genoeg` maakt de controle streng.
- **Het volle meten** (met het extra zoekpad, via de Management API) is stap 23c
  van `/audit`, met het token lokaal en `--streng`.
- **De hartslag** komt van `uurjobs.yml`: `nachtjobsUit()` bewaakt elke workflow met
  een dagelijkse cron, en wordt rood als de laatste geslaagde run op `main` ouder
  is dan drie dagen (QS8-810). Een rode geplande run mailt GitHub.
- `tests/scripts/netblootstelling-controle.test.ts` toetst de workflow zelf: de
  vlag staat in de `run`-regel, er staan alleen die twee variabelen in en geen
  secret of token,
  en de cron is dagelijks (anders valt de hartslag weg). Elk van die drie is met de
  hand gebroken en werd rood.

## Wat open blijft

- **Het extra zoekpad wordt alleen wekelijks gemeten.** De dagelijkse proef ziet
  het niet; staat `net` daar, dan ziet pas de volgende `/audit` het.
- **pg_graphql.** Zet iemand de extensie aan, dan hoort de introspectieproef van de
  security-review bij de netblootstellingscontrole.
- **Optie 4 / d1:** geen ruw cron-geheim in de wachtrij, maar een kortlevende HMAC.
  Niet besloten; hoort bij QS8-847.
- **Dynamische SQL die de naam bouwt** (`format('%I.%I', 'net', …)`) ontsnapt
  aan `netaanroep:controle`. Een letterlijke `'net.http_post'` in een
  `execute`-tekst niet.
- **Realtime en database-webhooks** zijn gemeten (geen `net`-tabel in een
  publicatie, geen schema `supabase_functions`), maar niet bewaakt. Een
  database-webhook in het dashboard maakt `supabase_functions.http_request` aan;
  die functie raakt `net` en `netaanroep:controle` ziet hem dan wel, mits hij voor
  een client bereikbaar is.
