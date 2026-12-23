# Het budget dekt niet wat vóór de eerste toets gebeurt

**QS8-862, 14-12-2026, B49 onder Orchestrator B.** Optie (a) uit het issue (het budget onder de 8 s
van PostgREST) was akkoord van de hoofdorchestrator.

## Wat er al stond

Optie (a) was al gebouwd vóór deze sessie begon. #880 is tijdens de review onder QS8-862
bijgesteld: 0352 en de kopie in 0355 hebben een budget van **6 s** vanaf `statement_timestamp()`.
De toets staat tussen twee bakken, en op is op: `tijd_op: true` en geen fout.
`tests/migraties/matcherbudget-onder-postgrest.test.ts` legt `≤ 8 − 2 s` statisch vast.
`koppelen` laat het uur open bij `tijd_op` (QS8-865), en het commentaar over `BAKKEN_PER_RONDE`
was al weg.

**Besluit: géén migratie 0369.** De opdracht vroeg om het budget in 0369 te verlagen. Het staat al
op 6 s, en de meting hieronder vraagt geen andere waarde. Een migratie die een functie woordelijk
opnieuw definieert, kost een uitrol en een kans op registerdrift, en levert niets op. Dit is een
afwijking van de opdracht, op grond van wat er op `main` stond. Hij staat in het issue en in de
melding aan de orchestrator.

## Wat deze sessie toevoegt

1. **De time-out van productie, maar alleen tijdens de test die hem toetst.** De lokale stack heeft
   geen `statement_timeout`. Daardoor kon een budget erboven hier niet rood worden: 📏 zonder de 8 s
   en met de 60 s terug liep de run gewoon af in 17 bakken. De nieuwe test zet daarom
   `alter role service_role set statement_timeout = '8s'` voor zijn eigen duur, en laat PostgREST
   die instelling oppikken. 📏 Een service_role-RPC krijgt dan binnen 0,2 s `"8s"`, en na de reset
   weer `"0"`.

   ⚠️ **De eerste versie zette de 8 s op `authenticator` in de shim, voor de hele suite, en dat is
   teruggedraaid.** 📏 In CI viel daardoor `tests/rls/dagplafond-batch-tien.test.ts` om: 201
   goedkeuringen in één POST gaven 57014 na 8,0 s in plaats van 23514. Lokaal bleef hij groen.
   Een test die van de snelheid van een runner afhangt, bewijst niets over de regel die hij
   toetst. Daarom staat de grens nu alleen waar hij getoetst wordt.

   ⚠️ **Wat dat wel zegt over productie.** Ook daar heeft `authenticated` 8 s. Een batch van die
   omvang krijgt daar dus mogelijk 57014 in plaats van 23514: geweigerd, maar met een andere code.
   Dat raakt de belofte van het dagplafond niet (het verzoek landt niet), maar wel de melding aan
   de gebruiker. Niet gemeten op productie, en buiten dit issue.
2. **Een test op de naad, via de echte PostgREST** (`tests/rls/matcherbudget-via-postgrest.test.ts`).
   Een run die langer duurt dan 8 s (zestien onvormbare bakken, met een `blokkade_tussen()` die
   tijdens de test 0,1 s slaapt) geeft `200` en `tijd_op: true`. Daarna staat niemand in een
   groep en staat elke rij nog op `wachtend`. De volgende run vormt de bak die de eerste niet
   bereikte. De ijking per grendel staat in de kop van de test.

Migratie 0355 is níét aangeraakt: een migratie op `main` blijft byte voor byte gelijk, ook voor
commentaar (de uitrol controleert de md5). De uitleg die eerst in de kop van 0355 stond, staat
hier.
3. **De drempel waarboven het budget niet meer helpt, gemeten.**

## De meting

📏 **Lokaal, alleen lokaal.** Postgres 16.15 op 4 vCPU, PostgREST 12.2.12. `authenticator` heeft
`statement_timeout = 8s` en `service_role` geen eigen waarde, zoals productie volgens B28.

**De effectieve timeout.** Een service_role-RPC die `current_setting('statement_timeout')`
teruggeeft, krijgt via PostgREST `"8s"`.

**De worstcase.** 336 bakken (12 categorieën × 4 banden × 7 week-startdagen) van elk 50 mensen.
Binnen elke bak blokkeert iedere helft zichzelf volledig: het niet-blokkadegraaf is K25,25, dus
driehoekvrij, en er vormt nooit een groep. Vulrijen worden daarna als jongste aan elke bak
toegevoegd. Ze komen nooit in de oudste 50, maar de matcher moet ze wel lezen.

| wachtenden | budget 60 s (de eerste vorm van #880) | budget 6 s (`main`) |
|---|---|---|
| 9.500 (190 bakken) | `200`, 5,7 s | |
| 11.000 (220 bakken) | `200`, 7,2 s | |
| 13.000 (260 bakken) | **`500` 57014, 8,0 s** | |
| 16.800 (336 bakken) | **`500` 57014, 8,0 s** (via `psql` zonder grens: 9,2 s) | `200`, 6,0 s, 211–218 bakken bekeken |
| 50.400 | | `200`, 6,0 s, 117–118 bakken |
| 117.600 | | `200`, 6,1 s, 56–57 bakken |
| 352.800 | | `200`, 6,1–6,2 s, 16–18 bakken; de bakquery alleen 1,7 s |
| 716.800 | | `200`, 6,4 s, 3 bakken; bakquery 4,0 s |
| 966.800 | | `200`, 6,2 s, 1 bak; bakquery 5,4 s |
| 1.166.800 | | `200`, 6,6 s, **0 bakken**; bakquery 6,3 s |
| 1.366.800 | | `200`, 7,6 s, 0 bakken; bakquery 7,7 s |
| 1.696.800 | | **`500` 57014, 8,0 s**; bakquery 9,3 s |

⚠️ De rijen tot 13.000 zijn gemeten in een tabel die er 1,7 miljoen `verlopen` rijen bij had: per
bak trager dan op een schone tabel (149 tegen 211 bakken in 6 s). De drempel "vóór" ligt daar
tussen 11.000 en 13.000. Op een schone tabel kwam de volledige run van 16.800 op 9,2 s, wat
lineair rond 14.700 uitkomt. **Vóór: ~11.000–15.000 wachtenden in deze vorm.**

**Na: ~1,4 miljoen wachtenden**, lokaal. Daarboven duurt de bakquery alleen al langer dan 8 s.
Die draait vóór de eerste budgettoets, en geen budget kan hem onderbreken.

## Wat het budget niet dekt

- **De bakquery.** `for v_bak in select … group by … order by min(created_at)` aggregeert de hele
  wachtrij voordat de eerste bak bekeken wordt. 📏 Ongeveer 5,6 µs per wachtende rij.
- **De laatste bak.** De `per_persoon`-query van een bak leest de hele wachtrij, want er staat geen
  index op categorie of band. 📏 0,1 s per bak bij 117.600, 0,8 s bij 716.800. De overschrijding
  van de 6 s groeit mee (6,0 → 6,4 s). Die marge van 2 s raakt pas op ruim boven de drempel van de
  bakquery.
- **De verhongering komt eerder dan de time-out.** Boven ~1,1 miljoen bekijkt een run nul bakken
  en vormt dus niemand iets, zonder dat er een fout valt. `koppelen` meldt dan elke run
  `koppelen_tijd_op` (QS8-865), dus het is wel zichtbaar.

## Aannames

- ⚠️ **Dat het gehoste PostgREST hetzelfde doet als 12.2.12 lokaal.** Niet op productie gemeten.
- ⚠️ **De rolinstellingen van productie** (`authenticator` 8 s, `service_role` geen) komen van B28
  (07-12-2026). In deze sessie zijn ze niet opnieuw gelezen: de alleen-lezen-query op productie is
  geweigerd door de permissielaag. De productiestand (2 profielen, lege wachtrij) komt uit de
  opdracht van Orchestrator B.
- ⚠️ **De gratis tier is trager dan 4 lokale vCPU's**, met een onbekende factor. Bij een factor 3
  ligt de drempel rond 450.000 wachtenden, en de verhongering rond 350.000.

## Wordt zwaarder als

- de wachtrij boven ~100.000 wachtende rijen komt. Dan is de marge tot de gemeten drempel nog maar
  een factor 4 tot 14, afhankelijk van hoe traag de tier is. Bij 100.000+ gebruikers is dat
  denkbaar, als een groot deel een doel laat wachten.
- er een kolom of join bij komt in de bakquery of in `per_persoon`. Beide lezen de hele wachtrij,
  dus elke rij kost meer.

De voor de hand liggende vervolgstap is een index op wat `per_persoon` filtert, of een
bakquery die alleen de oudste N wachtenden aggregeert. Dat is een eigen issue: de volgorde van de
bakken is een besluit van 0347 (wie het langst wacht eerst).
