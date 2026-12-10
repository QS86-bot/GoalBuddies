# Een organisatie archiveren (QS8-880, besluit 13)

**Status:** besloten en gebouwd. Quinten koos op 10-12-2026 (±13:55 UTC, rechtstreeks
in meerkeuze, via Orchestrator B) bij V1–V5 telkens het advies (A), en keurde de mock-up
goed (https://claude.ai/artifact/3F7Cx84fm7L9C2h58ZB2nv). Gebouwd in migratie 0352
(voorlopig nummer). De rest van dit document is ontwerp onder de *Beslisbevoegdheid*.

| # | Vraag | Besluit |
|---|---|---|
| V1 | Wat gebeurt er met de teams? | Ze gaan in dezelfde transactie mee het archief in |
| V2 | Wat gebeurt er met ieders aandeel? | Het blijft van de eigenaar; de koppeling aan het team vervalt en het kan weer aan een eigen buddygroep |
| V3 | Een openstaande afrondaanvraag | Vervalt, zonder teambonus; de bevestiging zegt dat vooraf, zonder aantallen |
| V4 | Kan het worden teruggedraaid? | Nee, definitief in de app; er wordt niets gewist |
| V5 | Wat zien de leden? | Eén systeembericht per team, geen pushmelding |

## Waarom dit er moet zijn

Besluit 13 in `docs/decisions/2026-11-03-zakelijk-gebruik-met-organisaties-en-teamdoelen.md`
laat een beheerder de organisatie archiveren. Keuze 7 en 10 in
`docs/decisions/2026-11-17-organisaties-en-lidmaatschappen.md` rekenen erop:
`organizations.status = 'archived'` bestaat, maar niets schrijft die waarde, en
`verlaat_organisatie()` weigert de laatste beheerder met *"archiveren wordt de
uitweg"*. Die uitweg is er nog niet.

## Wat er vandaag al gebeurt als de status `archived` is

📏 Gelezen in de migraties, niet met `pg_get_functiondef()` op productie.

| Plek | Gedrag bij een gearchiveerde organisatie | Bron |
|---|---|---|
| `organizations_select` | De rij is voor niemand leesbaar, ook niet voor een beheerder | 0316 |
| `is_organisatielid()`, `is_organisatiebeheerder()` | Onwaar. Elke organisatie-RPC antwoordt `niet_toegestaan` | 0316 |
| `word_organisatielid()` | De code geeft `invalid` | 0316 |
| Het plafond van tien organisaties | Telt alleen actieve organisaties: archiveren maakt ruimte | 0316 |
| `actief_organisatielid()` | Onwaar, dus niemand kan nog lid worden van een team | 0317 |
| `is_teambeheerder()` | Onwaar: de organisatiebeheerder beheert de teams niet meer | 0317 |
| Leesregels van een team, aandelen, de teambalk, afronden | Kijken naar de **groep** en het **lidmaatschap**, niet naar de organisatie. Een team loopt dus gewoon door | 0317–0326 |

Het gevolg zonder verdere regels: de organisatie verdwijnt, maar de teams blijven
open. Ze hebben dan geen beheerder meer (de organisatiebeheerder is weg, en een
team heeft vaak geen eigen beheerder), geen nieuwe leden en geen manier om dicht
te gaan. Dat is de toestand die deze migratie moet voorkomen.

## Wat archiveren raakt, en wat ik voorstel

### 1. Teamgroepen — vraag V1

**Voorstel:** alle teams die nog niet gearchiveerd zijn, gaan in dezelfde transactie
mee het archief in. Een gearchiveerd team gedraagt zich als elke gearchiveerde groep
sinds 0153: de chat en de weekafsluitingen blijven terug te lezen, en schrijven
kan niet meer. Per team komt er een `group_events`-rij `group_archived`, met
`via: organisatie` in de nieuwe waarde.

⚠️ **Niet via `archiveer_groep()`.** Die vraagt `is_group_admin()`, en de
organisatiebeheerder verliest die rol op het moment dat de organisatie op
`archived` gaat. De RPC zet de teams daarom zelf op `archived`, ná de autorisatie
en vóór de organisatie. Een sessiesleutel bleek niet nodig: `guard_group_update()`
laat een definer-functie door, en `archief_blijft_archief()` bewaakt alleen de weg
terug.

### 2. Teamdoelen en lopende afrondaanvragen — vraag V3

**Voorstel:** een teamdoel op `active` gaat naar `archived`. Dat is de eerste
schrijver van die waarde (0319 kent haar, maar niemand zet haar). Staat er een
afrondaanvraag open (`afronding_gevraagd_door` gezet, nog niet goedgekeurd), dan
vervalt die. Er wordt geen teambonus uitgekeerd. Een teamdoel dat al `completed` is,
blijft dat, en zijn teambonussen blijven staan.

⚠️ Hier zitten drie issues tegelijk aan dezelfde kolommen: QS8-878 (het scherm),
QS8-884 (intrekken of afwijzen) en QS8-888 (vervallen bij vertrek). Wat "vervallen"
in de database betekent, neem ik over van QS8-888 zodra die landt. Ik bouw geen
eigen variant.

⚠️ **Geen aantallen in de bevestiging.** Hoeveel aanvragen er openstaan zou de
beheerder iets laten zien van teams waar hij geen lid van is, en besluit 6 zegt dat
een beheerder niet meer ziet dan een lid. De tekst zegt daarom in het algemeen wat
er vervalt.

### 3. Aandelen (de persoonlijke doelen onder een teamdoel) — vraag V2

Besluit 14 zegt dat het doel van de gebruiker blijft. Dat staat niet ter discussie.
De vraag is wat er met de **koppeling** gebeurt.

📏 `aandeel_wacht_op_teamgenoot()` (0321) eist een team dat niet gearchiveerd is.
Gaat het team het archief in, dan kan niemand een weekdoel van het aandeel nog
goedkeuren. Het weekdoel blijft dan op `pending` staan of verloopt. En het aandeel
kan niet aan een andere groep worden gehangen, want de grendel van 0321 houdt dat
tegen.

**Voorstel:** de koppeling van het aandeel aan het team vervalt, de rij in
`team_goal_shares` blijft staan (de teamteller en de geschiedenis kloppen dan
nog), en de grendel laat een aandeel van een **gearchiveerd** teamdoel weer aan een
eigen buddygroep koppelen. Dan kan een buddy de weken weer goedkeuren. Een weekdoel
dat op het moment van archiveren op `pending` stond, wacht daarna op die nieuwe
groep.

### 4. Lidmaatschappen en de uitnodigcode

**Ontwerpkeuze (geen vraag):**

- **De lidmaatschapsrijen blijven ongewijzigd.** Ze zijn al onzichtbaar via de
  status van de organisatie (0316). Ze op `inactive` zetten zou een "vertrek"
  suggereren dat niemand deed, en de cascade van 0317 aanzetten (een
  `member_left` per team).
- **De code gaat op `invite_revoked = true`.** De statustoets geeft al `invalid`;
  dit is een tweede slot, voor het geval dat iemand de status ooit terugzet.
- **De groepslidmaatschappen van de teams blijven staan.** Zo kunnen de leden het
  archief teruglezen, net als bij een gewone gearchiveerde groep.

### 5. Punten en de teambonus

**Ontwerpkeuze (geen vraag):** er wordt niets teruggeboekt. Verdiende punten,
teambonussen en XP blijven staan (domeinregel 6 en 10). Een team heeft nooit een
klassement (besluit 22), dus daar verandert niets. Het enige effect op punten is
dat er geen nieuwe teambonus meer kan ontstaan. Dat valt onder V3.

### 6. Straffen met een team als begunstigde of getuige

**Ontwerpkeuze (geen vraag), en het volgt wat er al is:** een team gedraagt zich als
elke gearchiveerde groep (0153). Een lopende straf blijft lopen. Wordt hij
verschuldigd, dan wordt hij in het archief leesbaar voor de begunstigde groep, zoals
domeinregel 11 belooft. Dat 0153 dit uitdrukkelijk heeft afgewogen, is de reden om
hier geen nieuwe regel te maken.

### 7. Wat leden te zien krijgen — vraag V5

**Voorstel:** in elk team komt één systeembericht: *"{beheerder} heeft de
organisatie gearchiveerd."* Het bericht noemt alleen de persoon en de gebeurtenis
(domeinregel 7, de tweede regel). Het is een nieuw type, dus er komt een migratie
op `chat_messages_system_event_bekend` en een regel in
`src/modules/buddies/chat-schemas.ts`. Er gaat geen pushmelding uit. De organisatie
verdwijnt uit *Organisaties* op het profiel. Een oude link geeft *"Organisatie niet
gevonden"*, en dat is de bestaande tekst.

Valt dit onder domeinregel 7? Nee. Archiveren is een handeling van een beheerder en
zegt niets over de voortgang van iemand.

### 8. Terugdraaien — vraag V4

**Voorstel:** archiveren is **definitief in de app**. Er komt geen knop om het terug
te halen. Er wordt niets gewist, dus herstel blijft technisch mogelijk, maar alleen
met een migratie.

*Waarom:* terughalen moet teams, aandelen, codes en afrondaanvragen terugzetten.
Een organisatiebeheerder kan een gearchiveerd team vandaag niet heropenen
(open punt L1 van 0317). De leden hebben dan ook al een bericht gekregen dat het
voorbij is. Een definitieve handeling met een eerlijke bevestiging is kleiner en
eerlijker dan een terughaalknop die maar half terugzet.

## Wie mag archiveren

Elke actieve beheerder van een actieve organisatie (besluit 13). Er is één
bevestigingsvlag, zoals bij `archiveer_groep()` en `zet_groepszichtbaarheid()`. Een
dagteller is niet nodig: na de eerste keer is de aanroeper geen beheerder meer,
dus een tweede keer kan niet. De RPC vergrendelt eerst de organisatierij
(`for update`), net als `verlaat_organisatie()`. Zo kan een gelijktijdige
`benoem_organisatiebeheerder()` of `maak_team()` er niet tussendoor.

## De vorm van de migratie (fase 2)

- `archiveer_organisatie(p_organization_id uuid, p_bevestigd boolean)` → `jsonb`,
  `security definer`, `revoke ... from public, anon, authenticated` en daarna
  `grant execute ... to authenticated`.
- Antwoorden: `ok`, en verder `niet_toegestaan` (wie geen beheerder is, met een
  verzonnen id en met een al gearchiveerde organisatie: geen orakel, eigenschap 1
  van 0316) en `niet_bevestigd`.
- Een nieuw `chat_messages`-type, en zo nodig een `group_events`-type.
- RLS: er komt geen tabel bij. Alle schrijfpolicies op `organizations` blijven
  `false`; de RPC is de enige schrijver.
- Rollback: de RPC droppen en het systeemberichttype terugzetten. ⚠️ Een
  organisatie die al gearchiveerd is, zet het rollback-pad niet terug. Daarvoor
  is de `pg_dump` van vóór de migratie nodig.

## Toetsen (fase 2)

- **Naad:** scherm → `api.ts` → RPC, en daarna als lid: het team is gearchiveerd
  en leesbaar, de organisatie is weg, de code geeft `invalid`.
- **RLS-suite:**
  - een lid, een buitenstaander en een beheerder van een **andere** organisatie
    krijgen `niet_toegestaan`;
  - een groep zónder organisatie blijft onaangeroerd;
  - een open afrondaanvraag geeft geen teambonus;
  - na V2: een aandeel kan aan een buddygroep, en een buddy keurt het goed.
- Elke ijking met de hand rood, per grendel.

## Hoe het gebouwd is (QS8-880, 10-12-2026)

- **`archiveer_organisatie(p_organization_id, p_bevestigd)`** in 0352. Eerst `for update` op de
  organisatie, dan de autorisatie (`niet_toegestaan` voor iedereen die niets mag, ook bij een
  verzonnen id of een al gearchiveerde organisatie), dan de bevestiging (`niet_bevestigd`). Per team
  op volgorde van id:
  1. het systeembericht;
  2. lopende teamdoelen naar `archived`, met de aanvraag leeg;
  3. de koppeling van elk aandeel aan het team weg;
  4. het team op `archived`, met een `group_events`-rij (`via: organisatie`).

  Als laatste gaat de organisatie op `archived`, de code wordt ingetrokken en er komt een rij in
  `organization_role_events` (nieuw type `organisatie_gearchiveerd`, voor niemand leesbaar).
- **Een los aandeel** is een aandeel waarvan het teamdoel `archived` is. Twee helpers kennen het
  begrip: `is_aandeel_van_een_ander()` sluit het niet meer uit, en `aandeel_blijft_in_teamgroep()`
  laat het weer koppelen. Wat bewust niet meegaat, staat in de kop van 0352 en als Laag-rij in
  `docs/ENGINEER-REVIEW.md`: er komen geen positieve berichten in de buddygroep, er is geen
  buddywachtrij, en weggooien kan niet.
- **V4 zit in de trigger `archief_blijft_archief()`** en niet in `heropen_groep()`. 📏 Een team kan
  een eigen groepsbeheerder hebben, en die kon het team via `heropen_groep()` terughalen terwijl de
  organisatie weg was. De trigger leest de status van de organisatie via
  `organisatie_is_gearchiveerd()`, een definer zonder grant, omdat een lid een gearchiveerde
  organisatie niet kan lezen.
- **Het scherm:**
  - het blok *Organisatie archiveren* staat in `app/organisatie/[id].tsx`, alleen voor een
    beheerder, met de bevestiging in het blok;
  - na afloop gaat de beheerder naar `/profiel?organisatie=gearchiveerd`, waar één algemene zin
    staat;
  - `LosAandeel` staat op het doelscherm, boven *Gedeeld met*;
  - de weigering bij verlaten voor de laatste beheerder noemt archiveren nu als tweede uitweg.

### Na de securityreview (10-12-2026)

De reviewer vond geen datalek en geen autorisatiegat. Wel twee gevallen waarin V2 niet waargemaakt werd, en die zijn
gemeten:

- **H1. Een aandeel van een áfgerond teamdoel zat na het archiveren voorgoed vast.** De koppeling verviel, maar de
  grendel zag het aandeel niet als los, omdat het teamdoel `completed` bleef (definitief, 0326). *Hersteld:* "los"
  hangt nu af van het teamdoel **of** de organisatie (`organisatie_is_gearchiveerd()`), in beide helpers en in de
  nieuwe lees-RPC `mijn_aandeel_is_los()`.
- **H2. Een team dat al los gearchiveerd was, werd overgeslagen.** Zijn teamdoelen bleven `active` en zijn aandelen
  gekoppeld, terwijl V4 de weg terug afsloot. *Hersteld:* de lus neemt elk team mee voor de teamdoelen en de
  koppelingen. Zo'n team krijgt geen bericht en geen tweede `group_archived`.
- **M1. `maak_teamgroep()` toetst vóór de lock.** Wie tegelijk een team aanmaakte, kon een actief team onder een
  gearchiveerde organisatie zetten. De migratiekop beweerde het omgekeerde. *Hersteld:* een inserttrigger op `groups`
  (`teamgroep_in_actieve_organisatie()`), en de kop is gecorrigeerd.
- **M2. Het bericht noemde meestal "Een oud-lid".** De beheerder is vaak geen lid van het team, dus `groepschat()` kan
  zijn naam niet lezen. *Hersteld in de catalogus:* zonder leesbare naam staat er *"Een beheerder heeft de organisatie
  gearchiveerd."* ⚠️ **Dat wijkt af van de tekst die Quinten bij V5 zag** (*"{beheerder} heeft…"*). De naam van een
  niet-lid alsnog tonen vraagt een nieuw besluit (besluit 6). In de praktijk staat er dus meestal "Een beheerder".
- **L3. Twee races die iets in het archief zetten** (`maak_teamdoel()`, `neem_aandeel()`). *Hersteld:*
  `bewaak_teamdoel()` weigert een nieuw teamdoel in een gearchiveerd team of een gearchiveerde organisatie, en
  `aandeel_blijft_in_teamgroep()` weigert een aandeel in een gearchiveerde groep.
- **L1, L2 en L4** staan als Laag-rij in `docs/ENGINEER-REVIEW.md`.

### Afwijkingen van de mock-up

- **Geen rode knop.** `Button` kent drie varianten en geen gevaarvariant. Het blok gebruikt
  `secundair`, en de bevestiging is dezelfde `Bevestiging` als bij verlaten en uitzetten.
- **De melding op het profiel noemt de organisatie niet.** De naam zou als routeparameter in de URL
  staan, en dan kan een gemaakte link *"X is gearchiveerd"* laten zeggen. Er staat dus één algemene
  zin.
- **De losse-aandeelmelding heeft geen eigen knop.** De kaart *Gedeeld met*, met de koppelknoppen,
  staat er direct onder.

### Wat het systeembericht betekent bij een accountverwijdering

Het bericht noemt de beheerder via `actor_id`. Verwijdert die beheerder later zijn account, dan wordt
`actor_id` leeg (de foreign key is `set null`). Het bericht blijft staan, en de zin wordt *"Een
beheerder heeft de organisatie gearchiveerd."*: dezelfde zin als voor een lid dat de naam niet mag
lezen (securityreview M2), en niet "een oud-lid", wat zou zeggen dat er iemand vertrok. Het valt **niet** onder de twee benoemde uitzonderingen van
domeinregel 7 (`commitment_due`/`commitment_unlocked` en `prestatie_gedeeld`). Het bericht draagt geen
titel, notitie of niveau, en ook geen naam van de organisatie, dus er is niets dat de autorisatie
overleeft.

## Aannames

- De mock-up was HTML. De eindafdrukken zijn uit de echte componenten gerenderd, in
  `docs/afdrukken/qs8-880/`.
- 0352 bouwt op 0349–0351 (QS8-878, QS8-884, QS8-888), die nog niet op `main` staan. De tak is
  daarop gestapeld, en de PR landt na die keten.
- De functies van 0316–0326 zijn gelezen in de migraties en op de lokale stack met
  `pg_get_functiondef()`, niet op productie.
- Een wachtende week van een aandeel van een **lid** valt na het archiveren onder de bestaande route
  voor vastgelopen goedkeuringen (0135/0147). Ik heb dat afgeleid uit `noteer_ontkoppeling()` en het
  niet apart getoetst. Getoetst is wel dat een buddy die week goedkeurt nadat de eigenaar het doel
  aan zijn groep heeft gekoppeld.
