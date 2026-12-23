# Een quorum is een belofte over de week

**Datum:** 23-12-2026
**Issue:** QS8-1048 (gevonden in security-review ronde 3 van QS8-1027)
**Besluit:** Quinten, 23-12-2026, als reactie op het issue: **A.** De drempel die bij het indienen gold, blijft voor die
voltooiing gelden. Dat geldt ook voor een groep die later gekoppeld wordt, voor opnieuw indienen na ontkoppelen, en voor
een verlaagde `approval_rule`. Een wijziging van de regel laat een rij in `group_events` en een systeembericht na.
**Migratie:** `0438_een_quorum_is_een_belofte_over_de_week.sql`, gebouwd op de ronde-3-tak (`1ce47843`) plus QS8-1050
(0437). ⚠️ `bevries_goedkeuringsdrempel()` en `beoordelaar_valt_weg()` komen van hun laatste definitie,
`0432_een_eigen_uitzetting_in_de_keten_telt_mee.sql` (QS8-1027, "ja, meetellen"), en niet van 0428.

## Wat er mis was

📏 Nagespeeld in `tests/rls/quorum-belofte.test.ts`, met echte JWT's, op 0431:

1. De eigenaar koppelt na het indienen een eigen groep H met regel `any`. B2 keurt goed onder H en de week is meteen
   `approved`, terwijl de quorumgroep G op 0 van 2 stond.
2. Hij ontkoppelt G, koppelt H en dient opnieuw in. De drempel voor H wordt 1 en de week wordt `approved`, +2.
3. Zelfde als 1, maar met een uitzetting die H maskeert en een vertrek uit H. De termijn keurt goed met 1 van 2.
4. (M1) Een beheerder zet een buddy eruit, zet de regel op `any`, de eigenaar dient opnieuw in. De drempel wordt 1. In
   `group_events` stond alleen `member_removed`.

Productie (alleen gelezen, 23-12-2026): alle groepen staan op `any`. Niemand is geraakt.

## Wat er gebouwd is

| Onderdeel | Wat het doet |
|---|---|
| `completion_approval_rules.bron` | `indiening`, `belofte` (bij het indienen door de belofte opgetild) of `koppeling`: waar een bevroren drempel vandaan komt. Alleen `indiening` maakt een groep oorspronkelijk |
| `weekvloer()` | de hoogste drempel die bij enige indiening in het weekvenster bevroren werd, en de laatste indiening met een drempel tot en met deze voltooiing (de referentie) |
| `weekvloer_voor_groep()` | die belofte voor een groep die op de referentie niet gekoppeld was, anders 0 |
| `beoordelaar_valt_weg()` | een lid weghalen uit, of ontkoppelen van, een later gekoppelde groep die de belofte nooit kon halen, neemt geen stem weg (review V1) |
| `bevroren_drempel()` | één berekening voor indienen én koppelen: de regel van nu, de eerdere drempel van de groep in deze week (begrensd door wie nog kan stemmen), en de belofte |
| `koppeling_krijgt_weekvloer()` (trigger op `goal_group_links`) | een groep die gekoppeld wordt, krijgt voor elke open voltooiing in een week met een belofte de `bevroren_drempel()` |
| `bevries_goedkeuringsdrempel()` | roept `bevroren_drempel()` aan; de ondergrens uit eerdere indieningen wordt niet meer door de regel van nu begrensd, en de stempel telt de belofte niet als "eruit gezet" |
| `meld_goedkeuringsregel()` (trigger op `groups`) | een rij `approval_rule_changed` in `group_events` met de oude en nieuwe regel, en het systeembericht `approval_rule_changed` |
| allowlists | `approval_rule_changed` in `group_events_type_valid` en `chat_messages_system_event_bekend`, en in `src/modules/buddies/chat-schemas.ts` |

Het bericht noemt alleen de persoon en de gebeurtenis:

- NL: *"{naam} heeft de goedkeuringsregel van deze groep veranderd. Een week die al ingediend is, houdt de regel van toen."*
- EN: *"{naam} changed this group's approval rule. A week that was already submitted keeps the rule it had then."*

Geen regel, geen getal, geen week en geen lid (domeinregel 7, tweede slot).

## Aannames van de bouw

Deze vier staan niet letterlijk in het besluit. Ze zijn gemeld aan de orchestrator.

1. **De belofte is de hoogste drempel die bij enige indiening in het weekvenster bevroren werd.** De eerste vorm nam
   de laagste drempel van de eerste indiening. De security-review vond twee routes naar een belofte van 1: een lege
   groep die meegekoppeld werd, en een eerdere indiening onder een `any`-groep (K3). Prijs van de hoogste: met G op quorum 2 en K op `any` bij de
   eerste indiening vraagt een later gekoppelde groep 2, terwijl K zelf met 1 kan. K houdt zijn 1.
2. **Een week zonder enige gekoppelde indiening heeft geen belofte.** Een later gekoppelde groep volgt dan zijn eigen
   regel, zoals voorheen. Een indiening zonder koppeling neemt een latere belofte niet weg (review K2).
3. **Een meerderheidsgroep houdt na een vrijwillig vertrek de drempel van toen, zolang er genoeg leden zijn.** 3 van 4
   blijft 3 en wordt niet 2 van 3. Voorheen begrensde de regel van nu de ondergrens. Die begrenzing is weg omdat ze M1
   mogelijk maakte. Het aantal wie nog kan stemmen begrenst hem nog steeds, dus de drempel wordt nooit onhaalbaar door
   een vertrek. ⚠️ Dit is een gedragswijziging voor de gebruiker: een week vraagt dan één stem meer dan de groep van nu.
4. **Een regelwijziging zonder `auth.uid()` (service_role, een migratie) plaatst geen bericht.** De rij in `group_events`
   komt er wel. Er is geen persoon om te noemen.

Verder: een later gekoppelde groep met te weinig leden voor de belofte kan de week niet alleen goedkeuren. Liggen alle
groepen dan vast, dan beslist de bestaande keten (stempel, termijn) zoals altijd. De belofte telt daarbij niet als een
buddy die eruit gezet is: opnieuw indienen stempelt er niet om (review H1), en pad 3 keurt zo'n week na zeven dagen goed
als de buddies uit zichzelf vertrokken.

## De security-review

Ronde 1 vond twee routes die nog open waren en één regressie, alle drie gemeten en nu onder test:

- **K1:** ontkoppelen, opnieuw indienen zonder groep en dezelfde groep weer koppelen gaf de regel van nu. Daarom rekenen
  indienen en koppelen nu met één functie.
- **K2:** een eerste indiening zonder koppeling nam de belofte weg.
- **H1:** een eerlijke eigenaar kreeg een stempel omdat de belofte telde als "eruit gezet".

Ronde 2 vond er nog twee, ook gemeten en nu onder test:

- **K3:** een lokindiening onder een `any`-groep, daarna een indiening onder een quorum, dan de `any`-groep opnieuw
  koppelen: `approved` met één stem.
- **V1:** een eerlijke eigenaar die een later gekoppelde groep ontkoppelde die de belofte nooit kon halen, kreeg een
  stempel en bleef voorgoed open.

Ronde 3 vond er nog twee:

- **K4:** een rij die de belofte optilde, maakte de groep een indiening later oorspronkelijk. Daarna begrensde het
  aantal leden de overdracht tot 1, en één sokpop keurde de week goed nadat hij twee keer om toelichting had gevraagd.
  Zo'n rij heet nu `belofte`.
- **V1b:** de V1-uitzondering telde de leden ná het weghalen, zodat een buddy die met een nieuwkomer de belofte nog kon
  halen zonder stempel weg kon.

Ronde 4 vond er nog één. K4 en V1b waren toen dicht.

- **K5:** koppelen terwijl de week `approved` is, en daarna een intrekking door een buddy van de quorumgroep. De koppeltrigger
  sloeg een goedgekeurde week over, en `trek_goedkeuring_in()` zet de week terug op `pending` zonder nieuwe indiening.
  Hij koppelt nu ook aan een goedgekeurde week.

Ronde 6, op de ronde-3-basis, vond er nog één:

- **R6 (Hoog):** zodra een groep de belofte kreeg (`bron = 'belofte'`), was de belofte even hoog als de ondergrens van
  een eruit gezette buddy, en zag de stempeltoets bij opnieuw indienen die buddy niet meer als oorzaak. Via ontkoppelen,
  opnieuw indienen en weer koppelen, daarna de K1-route van 0432, keurde de termijn goed met 1 van 2. De stempeltoets
  vraagt nu óók `drempel_haalbaar(..., p_spoken => true)`: alleen te halen dankzij een eigen uitzetting is een stempel.

Laag en blijft liggen (zie ENGINEER-REVIEW):

- het aantal regelwijzigingen per beheerder heeft geen grens;
- een buddy uit een later gekoppelde groep die de belofte niet kon halen, kan zonder stempel weg, ook als hij om
  toelichting vroeg (zonder die groep loopt de week via pad 3 net zo af);
- een koppeling van vóór 0438 op een open week krijgt achteraf geen drempel (productie: alleen `any`);
- de belofte kan een eerlijke week laten wachten op een tweede stem of op de termijn van zeven dagen, waar de week op
  `main` meteen goedgekeurd was.

## Hoe het getoetst is

`tests/rls/quorum-belofte.test.ts`, tweeëntwintig tests met echte JWT's:

- **must-deny:**
  - scenario 1, 2, 2b en 3;
  - M1 en M1b;
  - K1, K3 en K4, elk in twee varianten;
  - K5 en R6;
  - V1b;
  - K2;
  - de lege groep.
- **must-allow:**
  - H1 en V1;
  - een groep op `any` die bij het indienen al gekoppeld was;
  - een later gekoppelde groep met genoeg leden;
  - zonder koppeling bij het indienen geen belofte.

📏 Elke grendel is apart met de hand gebroken op de lokale stack:

| Breuk | Rood |
|---|---|
| koppeltrigger slaat een oorspronkelijke groep over (de eerste vorm) | K1 (beide) |
| `weekvloer()` zonder de eis dat de indiening een drempel kreeg | K2, must-allow zonder koppeling |
| `weekvloer()` met `min` in plaats van `max` | de lege groep, K3 (beide) |
| `weekvloer()` neemt alleen de eerste indiening (de vorige vorm) | K3 (beide) |
| de stempeltoets laat de voltooiing zelf meetellen als referentie | H1 |
| de V1-uitzondering in `beoordelaar_valt_weg()` weg | V1 |
| een rij die de belofte optilde heet `indiening` | K4 (beide) |
| de V1-uitzondering telt de leden ná het weghalen | V1b |
| de koppeltrigger alleen voor een week op `pending` | K5 |
| de spooktoets weg uit de stempel bij opnieuw indienen (ronde 6) | R6 |

📏 **Opnieuw gemeten op de ronde-3-basis (0438, na 0432 en 0437).** Elke breuk hierboven geeft dezelfde rode tests, op
twee na. Die twee hebben nu een dubbel net:

- **De V1b-telling** (de leden van vóór het weghalen): `noteer_uitzetting_in_de_keten()` uit 0432 zet in dat scenario
  dezelfde stempel. Breek je die trigger er ook bij, dan wordt V1b rood. Elk van de twee vangt het geval alleen.
- **`p_zelf = false` in de stempeltoets** (H1): sinds K4 heet de eigen rij `belofte`, en die stelt niet vrij. Breek je
  ook die naam, dan worden H1 en K4 rood.

Wat 0438 uit 0432 overneemt, staat ook onder een rode test in `tests/rls/quorumgat.test.ts`:

| Breuk | Wat rood wordt |
|---|---|
| `not stempel_dekt_week(new.id)` weg uit `bevries_goedkeuringsdrempel()` | herreview ronde 9 (m2): een vastzittende week opnieuw indienen |
| de tak "ja, meetellen" weg uit `beoordelaar_valt_weg()` | maskering over twee groepen, en dan de groep met de nieuwkomer ontkoppelen |