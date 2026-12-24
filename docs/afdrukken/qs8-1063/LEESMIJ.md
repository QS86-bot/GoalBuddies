# QS8-1063: de eerste indruk (expertronde T2)

Gemaakt op 24-12-2026. Per bestand links vóór (`main` @ `24b3d9a8`), rechts na (deze tak @ `d248e732`; `07-*`, `08-*`, `08b-*` en `11-*` opnieuw @ `19a8deea`, na de merge van T1 en T6. Daar staat rechts de onderbalk van T1 (QS8-1062) in plaats van het menu bovenaan, en op Uiterlijk is de dichtheid weg (T6, QS8-1067). De rest van die schermen is niet veranderd. 01 t/m 06 en 10 zijn op `19a8deea` pixel voor pixel gelijk), met een grijze streep ertussen.
Breedte 390, schaal 2, Chromium, venster 1500 hoog. Uiterlijk B en C-baai, donker en licht. Beide kanten zijn de echte
webexport met een nagebootste Supabase erachter. Het profiel ("Sam"), het e-mailadres en de nieuwe gebruiker zijn verzonnen.
De schermen 1 tot en met 5 draaien zonder sessie, 6, 7, 8, 8b, 10 en 11 met een verzonnen sessie. De klok staat op maandag
21-12-2026 07:00 in Amsterdam. De plaatjes zijn tot 256 kleuren teruggebracht, dus meet er geen kleur op na. Het verloop van
C-baai krijgt daardoor een korrel.

Het script staat ernaast: `docs/afdrukken/qs8-1063/maak-afdrukken.mjs <export-voor> <export-na> <uitmap> [scherm]`. Links en
rechts zijn in één run met dezelfde gegevens gemaakt. De export van links komt uit een worktree van `main`. Het script zet
de twee helften zelf naast elkaar, met ImageMagick (`convert`).

## Wat er te zien is

| Bestand | K | Wat er verandert |
|---|---|---|
| `01-welkom-*` | K06 | Zonder sessie kom je op `/welkom`: merk, kop "Doelen haal je samen.", de belofte, "Begin met je eerste doel" en de stille knop "Ik heb al een account". Links staat wat `main` zonder sessie toont: het aanmeldscherm. |
| `02-aanmelden-*` | K11, K14 | Nieuwe positionering zonder "tot 25 mensen". Het werkblok is ingeklapt achter de link "Kom je via je werk?". Er is een terugknop naar `/welkom`, en het oog staat in het wachtwoordveld. |
| `03-aanmelden-werk-*` | K11 | Na een tik op "Kom je via je werk?" klapt het werkblok open, zonder microfoon naast het codeveld. Links staat het blok altijd open; daar is niets aangetikt. |
| `04-aanmelden-inbox-*` | K13 | "Account maken" met een antwoord zonder sessie (e-mailbevestiging aan). Rechts staat een eigen staat "Check je inbox." met het adres, "Mail opnieuw sturen" (nog op slot: de rem van 60 s begint bij de aanmelding) en "Ander adres gebruiken". Links staat het formulier er nog, met het bijschrift "Gelukt. Staat e-mailbevestiging aan, kijk dan even in je inbox." |
| `05-wachtwoordveld-*` | K14 | Uitsnede rond het ingevulde wachtwoord: links staat het oog los onder het veld, rechts zit het rechts in het veld. |
| `06-onboarding-profiel-*` | K14, K17 | Eén avatar (alleen in de kaart Profielfoto), geen microfoon en geen info-knop bij de naam, en geen eyebrow "NOG ÉÉN SCHERM". Nieuw is het blok Stijl met drie tegels, waarvan Klassiek voorgeselecteerd is. Bij C-baai staat Kleurrijk aangevinkt, omdat dat de gekozen stijl is. |
| `07-uiterlijk-*` | K17, K18 | Dezelfde stijltegels in plaats van drie knoppen. De namen zijn Rustig, Klassiek en Kleurrijk, niet "A: vlak, blauwgroen" enzovoort. Ook de voorbeeldkaart zegt "Uiterlijk: Kleurrijk, Baai". |
| `08-doel-plan-*` | K32 | De voorbeeldtekst is "Mijn scriptie voor 1 april af" in plaats van "20 kg afvallen voor de zomer". |
| `08b-doel-plan-voorstel-*` | K69 | Het voorstel na "Maak mijn plan" (zin, datum 31-12-2026 en "Nee" ingevuld; de nagebootste Doelcoach geeft meteen een verzonnen plan terug). Rechts staat onder "Deze week" een nieuwe regel boven Vloer en Plafond: "Het plafond is wat je wilt halen. De vloer is de versie die je op je slechtste week nóg haalt. De vloer halen telt: je reeks loopt door." Links staan Vloer en Plafond zonder uitleg. De omlijnde knop "Ik wil iets anders" links is de stijl van `main`, geen focusrand. |
| `10-onboarding-uitleg-*` | K15, V2 | `/onboarding/uitleg` met een profiel zonder `onboarded_at`. Links stap 1 van 4 (eyebrow, voortgangsbalk, Verder, terug, Overslaan). Rechts één scherm: de kop, het Meridian-embleem met "Meridian · De Ontdekkingsreiziger", de twee zinnen over één doel en de week, en één knop Verder. |
| `11-groep-uitlegkaart-*` | K12, V1 | Het tabblad Groep (`/groep`) met een lege groepenlijst. Rechts staat boven de lege staat de kaart "Je groep kijkt mee": wat je groep ziet (Quintens zin van 24-12-2026: "Je groep ziet je voortgang en je reeks, nooit je gemiste weekdoel. Een afspraak die je zelf aan de groep hangt, ziet ze pas als die aan de beurt is."), wie je week bevestigt, en de knop "Wat ziet mijn groep?" (naar `/instellingen/privacy`). Links alleen de lege staat. |
| `09-linkvoorbeeld.png` | K16 | Het nieuwe linkvoorbeeld, een kopie van `public/linkvoorbeeld.png` (1200x630, grote kaart). |
| `09-linkvoorbeeld-voor.png` | K16 | Het oude linkvoorbeeld: `/icon-512.png` uit `main` (512x512, kleine kaart), het pad dat in `src/shared/web/linkvoorbeeld.ts` stond. |

## Wat er niet is afgedrukt

- **K04** (waar je na Klaar op het profiel heen gaat: het eerste doel of een meegenomen proefplan, en de vragenlijst als
  kaart op Vandaag): dat is een routebeslissing en geen scherm. Ze staat onder test in
  `src/modules/auth/routewacht-afronden.test.ts`, `src/schermen/onboarding/instap-naad.test.ts` en
  `tests/beloftes/onboarding-eindigt-ergens.test.ts`. De kaart op Vandaag (`Vragenlijstkaart`) is niet nagebootst.
- **"Mail opnieuw sturen" na de wachttijd**, met de melding daarna: de rem van 60 s is niet doorgespoeld. Onder test in
  `tests/render/aanmelden-inbox-qs8-1063.test.ts` en `src/modules/auth/aanmeldbevestiging.test.ts`.
- **Het linkvoorbeeld zoals een chatapp het toont**: alleen de afbeelding zelf is gekopieerd, geen kaart in WhatsApp of
  iMessage. Afbeelding en metatags staan onder test in `tests/scripts/linkvoorbeeld-beeld.test.ts`.
- **Op `05-wachtwoordveld-*`** is de rechterhelft lager, omdat het oog geen eigen regel meer neemt. Het grijs eronder is
  opvulling.
- **De groepskaart in een andere stand**: dat hij wegblijft tijdens het laden, bij een fout en zodra je in een groep zit, is
  niet afgedrukt. Onder test in `tests/render/groep-uitlegkaart-qs8-1063.test.ts`.
- iOS, Android, Engels en een breed scherm zijn niet afgedrukt.
