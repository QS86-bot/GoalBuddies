# De app-schil wel, de gegevens nooit: GoalBuddies opent offline

QS8-916. Besluit van Quinten van 14-12-2026: GoalBuddies moet, net als de Status Tracker, snel en ook zonder netwerk openen. Hij legde ook de grens vast: **alleen de app-schil, geen gegevens.** Dit document zegt hoe die grens is uitgevoerd en wat daarbij gekozen is. Er is geen migratie.

## 1. Waarom de grens bij de gegevens ligt

Een cache van Supabase-antwoorden zou de app offline bruikbaarder maken. Hij zou ook drie dingen kapotmaken:

- **Domeinregel 7.** De Cache Storage hoort bij de origin en niet bij de ingelogde gebruiker. Na uitloggen op een gedeeld apparaat zou het antwoord van de vorige gebruiker blijven staan: een doel, een chatbericht, een foto van een groep. Dat lekt buiten RLS om. Elk antwoord met een `Authorization`-header is per definitie persoonlijk.
- **Verouderde stand.** Een goedkeuring, een puntentotaal of een straf die op `due` staat, ziet er uit de cache hetzelfde uit als vers. Bij een autorisatiegrens (domeinregel 3) of een commitment (domeinregel 5) is "wat de app laat zien" een belofte.
- **Tokens.** Een `/auth/v1/token`-antwoord bevat een refresh-token. Die hoort in de sessieopslag van supabase-js en nergens anders.

De schil (HTML, JS, CSS, lettertypen, pictogrammen) is voor elke bezoeker gelijk en bevat niets van een gebruiker. Die mag dus in de cache.

## 2. Hoe de grens is afgedwongen: drie lagen

**Laag 1: de worker schrijft alleen bij de installatie, en alleen wat in de lijst staat.** `public/sw.js` roept `cache.put` aan in de installatie en nergens anders. Een antwoord van het netwerk tijdens het gebruik wordt nooit bewaard, ook niet bij een navigatie. Zo kan een Supabase-antwoord, een token of een pagina met `?code=` in het adres er per constructie niet in komen, wat de rest van de worker ook doet. Dat is overgenomen van de Status Tracker (daar controle 32).

**Laag 2: de lijst bevat alleen statische bestanden van deze origin.** `scripts/sw-lijst.mjs` loopt `dist/` af en neemt een bestand alleen op als `schilBestand()` het toelaat: `*.html`, `/_expo/static/**.{js,css}`, `/assets/**` met een beeld- of fontextensie, en de vaste pictogrammen en het manifest. Geen `.map`, geen `.htaccess`, geen `_expo/.routes.json`. De worker toetst de lijst opnieuw (`lijstGeldig()`): een pad buiten de schil, en dus ook een Supabase-adres, laat de installatie mislukken.

**Laag 3: de worker bemoeit zich nergens mee wat geen schil is.** `soortVerzoek()` laat het verzoek aan de browser zodra het een andere methode dan GET is, een `Authorization`-header draagt, naar een andere origin gaat (Supabase staat op `*.supabase.co`) of een Supabase-pad heeft (`/auth/`, `/rest/`, `/storage/`, `/functions/`, `/realtime/`, `/graphql/`). Dat laatste is een tweede grendel voor het geval dat er ooit een proxy op dezelfde host komt.

**Getoetst in `tests/pwa/sw-schil.test.ts`**, op het echte `public/sw.js` in een VM met een nagebootste Cache Storage. De kerntest kijkt naar de héle Cache Storage vóór en na een reeks verzoeken (online en offline), en niet naar één functie. Per grendel met de hand gebroken (14-12-2026):

| Mutatie | Wat rood werd |
|---|---|
| `authorization`-toets weg | "een schilbestand met Authorization" en "een navigatie met Authorization" |
| GET-toets weg | "een POST naar een JS-bestand uit de schil" en "een POST-navigatie" |
| origin-toets weg | "een schilpad op een andere host" |
| Supabase-paden weg | "een navigatie naar auth op deze host" |
| bij het beantwoorden ook bewaren | "na elk soort verzoek … staat er niets anders in de cache" |
| een navigatie bewaren | idem |
| opruimen houdt de oudste in plaats van de vorige | "na twee nieuwe bouwen staan alleen de nieuwste en de vorige er nog" |

📏 Bij de eerste ronde bleef de GET-mutatie groen op "een POST naar een schilbestand": dat bestand was `/index.html`, en HTML komt bij een gewoon verzoek toch niet uit de cache. Toen is een POST naar een JS-bestand uit de schil toegevoegd. Ook de origin-toets bleef eerst groen, omdat elk Supabase-adres in de test ook een Supabase-pad had en de derde grendel het opving. Daarom staat er nu een schilpad op een andere host bij.

De naad met een echte browser staat in `tests/browser/offline.test.ts`. Die kijkt na het offline openen in de Cache Storage: elk adres is van deze origin, zonder querystring, en een schilbestand.

## 3. Versies: een nieuwe export vervangt de oude schil

- **Het bouw-id volgt uit de inhoud.** `sw-lijst.mjs` neemt de SHA-256 van elk schilbestand en van het sjabloon `public/sw.js`. Een export zonder wijziging geeft dezelfde `sw.js` en dus geen nieuwe installatie. Een gewijzigd bestand geeft een andere `sw.js`, en dus een nieuwe worker met een eigen cache `gb-schil-<bouw>`.
- **Een halve upload installeert niet.** De worker installeert alleen als `sw-lijst.json` zijn eigen bouw noemt en elk bestand op zijn som klopt (sinds QS8-1003 behalve een afbeelding, zie `docs/decisions/2026-12-23-een-afbeelding-in-de-schil-heeft-geen-som.md`). Mislukt dat, dan blijft de vorige worker met zijn cache, en de halve cache van de poging gaat weg. Een captive portal of de SPA-terugval van de `.htaccess` (HTML voor een bestand dat er niet is) komt er zo ook niet in.
- **De deploy schrijft de lijst ná het strippen van de source maps**, want dat verandert de bundel. `npm run build` schrijft hem ook; de stap is idempotent.

## 4. De update-strategie: geen oude JS na een deploy

- **Een navigatie gaat altijd netwerk eerst.** De bewaarde HTML komt alleen zonder netwerk, bij een 5xx of na vijf seconden zonder antwoord. Wie online is, krijgt de HTML van de server, die naar de JS van de server wijst. De vijf seconden zijn overgenomen van de Status Tracker (C2a, keuze van Quinten daar). Bij één streepje bereik hangt het openen anders zo lang als het besturingssysteem wacht.
- **Een nieuwe worker neemt meteen over** (`skipWaiting` en `clients.claim`). Een tabblad dat al open stond draait zijn bouw door en haalt zijn bestanden uit de vorige cache. Die blijft daarom staan; alles daarvóór gaat weg bij het activeren. Er staan hoogstens twee schillen.
- **Dat tabblad krijgt de balk "Er is een nieuwe versie" met Vernieuwen.** Het signaal is `controllerchange`, maar alleen als er vóór die wissel al een worker was. De eerste installatie geeft ook een wissel, en dan is de pagina al de nieuwste. Niet vanzelf herladen: wie midden in een formulier zit, verliest dan zijn invoer.
- **De app vraagt bij terugkeer naar het tabblad om een update**, hoogstens één keer per uur. Zo bereikt een deploy ook een tabblad dat dagen open staat.

**Bewust anders dan de Status Tracker:** daar vraagt de app bij elke lading `sw-lijst.json` op om een nieuwe bouw te zien, ook als de worker de pagina uit de cache gaf. Hier staat de vijf-secondengrens ook, maar zonder die controle. Een pagina die na vijf seconden uit de cache kwam, ziet de nieuwe bouw pas bij de volgende `update()` (de browser doet dat bij elke navigatie, de app bij terugkeer naar het tabblad). Dat is eenvoudiger, en het risico is klein: zonder netwerk is er toch geen nieuwe bouw te halen.

## 5. Offline: een nette staat in plaats van een wit scherm

Zonder netwerk start de app uit de cache, en `Verbindingsbalk` (`src/shared/ui/Verbindingsbalk.tsx`) toont bovenaan "Geen verbinding" met één zin uitleg. De schermen eronder tonen hun eigen foutstaat (regel 16). De balk zegt één keer voor de hele app waaróm.

- Het signaal is `navigator.onLine` met de events `online` en `offline`. Dat signaal liegt alleen de andere kant op (`true` bij een wifi zonder internet). Dan is er geen balk en tonen de schermen hun foutstaat, zoals voorheen.
- De balk neemt de bovenmarge van het toestel over. Anders tekenen balk en scherm allebei de ruimte voor de statusbalk.
- De boom blijft gelijk met en zonder balk. Anders hing React de navigator bij elke wissel opnieuw op.
- Hij staat ná de hydratie (in `Shell`), net als de rest van wat van het apparaat afhangt (QS8-740).

## 6. De noodschakelaar schrijft zich niet uit

In de Status Tracker wist de noodschakelaar de caches en schrijft hij de worker uit. Hier wist hij de caches en onderschept hij niets meer, maar **hij blijft geregistreerd.** Dezelfde registratie draagt het pushabonnement (QS8-124). Uitschrijven zou bij iedereen de meldingen uitzetten, en dat is een gevolg dat niemand bij een noodschakelaar verwacht. `tests/pwa/sw-schil.test.ts` toetst dat push met de schakelaar aan blijft werken en dat `unregister` niet wordt aangeroepen.

## 7. De registratie bij het opstarten

Tot nu toe registreerde de app de worker alleen achter de knop "meldingen aanzetten". Nu registreert `installeerWerker()` (`src/shared/werker/werker.ts`) hem bij elk bezoek, na `load`, alleen in een productiebouw en alleen op een beveiligde verbinding. Registreren vraagt geen toestemming; push blijft achter de klik. Beide aanroepen gebruiken dezelfde opties (`scope: '/'`, `updateViaCache: 'none'`). Anders zette de ene de instelling van de andere terug.

## 8. De security-review en wat ermee gedaan is

Regel 19: verplicht, want dit raakt gebruikersdata en auth. Oordeel: niets kritieks. De belofte houdt. Elke bevinding is zelf nagelopen in de code vóór ze verwerkt werd.

| Bevinding | Wat ermee gebeurd is |
|---|---|
| **M1** Mislukt de installatie stil (een cache van de host serveert één ander bestand), dan krijgt een nieuwe bezoeker geen actieve worker, en `subscribe()` weigert dan: geen meldingen aan te zetten. | (a) De deploy haalt na het live zetten elk schilbestand op en toetst bouw-id en som (`beoordeelSchil()`, geijkt per grendel). (b) `zetMeldingenAan()` wacht met een termijn op een actieve worker vóór `subscribe` (`wachtOpActieveWorker()`, geijkt). Wat over is (Hostinger zelf nooit gemeten) staat als Middel in `docs/ENGINEER-REVIEW.md`. |
| **M2** De kerntest keek naar sleutels zonder querystring en zonder inhoud. "Een navigatie als `/index.html` bewaren" bleef groen. | De nagebootste cache sleutelt nu op pad plus querystring, de momentopname draagt een som per sleutel, er staan navigaties met `?code=` bij, en een statische toets eist dat `.put(` alleen in `bewaar()` en `installeer()` staat. De mutatie van de reviewer wordt nu op twee tests rood. |
| **M3** Bij een blijvend mislukte installatie blijft de vorige bouw uit de cache komen. | Gedekt door M1(a); `docs/DEPLOY.md` zegt nu wat je dan doet (herstellen of de noodschakelaar, binnen een uur). |
| **M4** `redirect: 'error'`, de `basic`-toets, de 5xx-uitwijk en de grens waren nooit rood geweest. | Elk een eigen test, elk met de hand rood gemaakt (14-12-2026). |
| **L1** `notificationclick` met `/\evil.example` of `/<tab>/evil.example` opende een andere site. Dit zat er al vóór deze PR, maar was niet te misbruiken, want het pad komt van de server. | `veiligPad()` laat de URL-parser beslissen en eist dezelfde origin. Vier gevallen onder test, geijkt. |
| **L2** `lijstGeldig()` liet elk `.html`-pad door, ook een adres of een Supabase-pad. | Alleen een pad op deze host, zonder `//` of `\`, nooit onder een Supabase-pad. Geijkt. |
| **L3–L5** Terugrol en opruimvolgorde; een gecompromitteerde deploy blijft offline actief; 6 MB per nieuwe bezoeker. | Laag, met hun "Wordt zwaarder als" in `docs/ENGINEER-REVIEW.md`. |

## 9. Wat gemeten is en wat een aanname blijft

**Gemeten (14-12-2026):**

- `tests/browser/offline.test.ts` op een echte export met `npm run build`, in Chromium via Playwright, op 390 en 1280 px, licht en donker: de worker installeert. Dan gaat de server echt uit en zet het toestel zich offline. Na herladen opent de app met "Geen verbinding". De Cache Storage bevat alleen schilbestanden van deze origin. Weer online verdwijnt de balk. 4 van 4 groen.
- De export van 14-12-2026 heeft 76 schilbestanden, samen 6,0 MB. Daarvan is de bundel 3,5 MB. Hostinger stuurt die al met `immutable`, en de installatie haalt ze op met `cache: 'no-cache'`. Een browser die de bundel al heeft, krijgt dan een 304 en niet opnieuw 3,5 MB.

**Aanname, niet gemeten:**

- **Safari en iOS.** Gemeten is alleen Chromium. Op iOS ruimt Safari de Cache Storage van een site op die zeven dagen niet geopend is, behalve als hij op het beginscherm staat. Dan opent de app gewoon via het netwerk.
- **De update-route in een echte browser.** "Een nieuwe bouw vervangt de oude" en "de vorige blijft, de rest gaat weg" zijn getoetst in de VM-test, niet met twee echte exports na elkaar in Chromium.
- **Hostinger zelf.** De `.htaccess` zet de headers van `sw-lijst.json`, en de deploy toetst na het live zetten status, content-type, bouw-id en de som van elk bestand. Geen van die stappen heeft al tegen productie gedraaid: er is geen deploy uitgevoerd.
- **De ingelogde offline staat.** De afdrukken tonen het aanmeldscherm, want de test heeft geen sessie. Met een sessie opent de app op het laatste scherm, met de balk en de foutstaat van dat scherm. supabase-js leest de sessie uit `localStorage`, en een mislukte verversing zonder netwerk wist de sessie niet. Dat laatste is gelezen in de documentatie, niet gemeten.
