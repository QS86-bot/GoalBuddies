# Een organisatie archiveren (QS8-880, besluit 13)

**Status:** voorstel. Vijf keuzes liggen als meerkeuze bij Quinten (grens 1); de rest
is ontwerp onder de *Beslisbevoegdheid*. Er is nog niets gebouwd.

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
en vóór de organisatie. Er komt een sessiesleutel (`app.organisatie_archief`) als
`archief_blijft_archief()` of een andere bewaker dat nodig heeft; die komt dan in
`sleutelzetters()`.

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

## Aannames

- De afdrukken van de mock-up zijn HTML in de stijl van uiterlijk B (navy). Ze zijn
  niet uit de echte componenten gerenderd. De afdrukken van het eindresultaat
  worden dat wel, op de manier van `docs/afdrukken/qs8-879/LEESMIJ.md`.
- QS8-878, QS8-884 en QS8-888 staan nog open. De blokkeerrelatie van QS8-880 op
  QS8-878 is niet opgelost, en dit document bouwt op wat er in 0326 staat.
