# De eerste indruk eindigt bij het eerste doel

*QS8-1063 · expertronde T2 (bundel QS8-1043) · besluiten van Quinten, 24-12-2026, via Orchestrator B*

## Wat er besloten is

| K | Keuze | Wat het in de code werd |
|---|---|---|
| K04 A | Het eerste doel binnen een minuut: aanmelden, uitleg, profiel, eerste doel | Na Klaar stuurt de routewacht naar `/doel/plan`, of naar `/doel/proefplan` bij een meegenomen proefplan. De vragenlijst is een kaart op Vandaag. |
| K06 A | Een welkomstscherm vóór aanmelden | `app/welkom.tsx`, de bestemming voor wie geen sessie heeft |
| K11 A | Nieuwe positionering, werkroute als link | `aanmelden.positionering`, en `Werkingang` achter "Kom je via je werk?" |
| K12 A | "Je groep kijkt mee" | Een kaart bovenaan het tabblad Groep, zolang je in geen groep zit (V1, optie a) |
| K13 A | Een eigen staat "Check je inbox" met opnieuw sturen en een limiet | `src/modules/auth/aanmeldbevestiging.ts` en `Inboxstand` |
| K14 A | Eén avatar, geen microfoon en geen info; het oog in het wachtwoordveld | `app/onboarding/profiel.tsx` en `src/shared/ui/Field.tsx` |
| K15 A | De uitleg wordt één scherm met de held als gids | Eén scherm met Meridian, embleem en heldenpalet (V2) |
| K16 A | Linkvoorbeeld 1200x630 met de belofte | `public/linkvoorbeeld.png`, gemaakt door `scripts/maak-linkvoorbeeld.mjs` |
| K17 A | Het uiterlijk kiezen in het onboardingprofiel, met tegels | `src/schermen/uiterlijk/Stijltegels.tsx`, ook gebruikt in Uiterlijk |
| K18 A | Rustig, Klassiek, Kleurrijk | `uiterlijk.stijl_*` |
| K32 A | Voorbeelddoel "Mijn scriptie voor 1 april af" | `plan.wat_voorbeeld` |
| K69 A | Begrippen stap voor stap | Alleen binnen de eerste indruk (V3), met een controle op de catalogus |

## 1. K04 vervangt A56

A56 (`2026-08-31-ritme-klassement-en-kleur.md` §4) zette de vragenlijst direct na het afronden. K04 haalt hem
daar weg, omdat het eerste doel het moment is waarop iemand zich gebonden voelt, en dat kwam als laatste.

⚠️ **De keten blijft één navigator (QS8-793).** De vlag `netAfgerond` is een bestemming geworden (`naAfronden`).
Die wordt gezet in dezelfde batch als het profiel, en de routewacht stuurt zelf door. De volgorde staat in één
functie, `afrondenMetInstap()`: eerst een instap (groep, uitnodiging, werkcode), dan "Ik kom helpen" (naar `/`),
dan een meegenomen proefplan, en anders het eerste doel. Twee lezers die het oneens zijn, is de klasse fout van QS8-805.

⚠️ **De prijs.** Nieuwe gebruikers zien de vragenlijst minder vaak: alleen nog via de kaart op Vandaag en de vaste
ingang op Profiel. Ook de heldkeuze en de context die de Doelcoach uit de vragenlijst haalt, komen voor hen
later of niet.

## 2. `welkom` is een uitgelogde wortel en geen publieke

Met dezelfde redenering als `wachtwoord-vergeten`: wie ingelogd is, heeft er niets te zoeken. Het scherm haalt niets op.
Wie uitgelogd een afgeschermd adres opent, landt nu op `/welkom` en niet op `/aanmelden`. Wie al een account heeft,
tikt dus één keer extra. Dat is de prijs van een eerste scherm met merk en belofte.

## 3. Opnieuw sturen verraadt geen adres

Zelfde vorm als `vraagHerstelAan()` (`2026-12-23-wachtwoord-vergeten-verraadt-geen-adres.md`).
- Elk serverantwoord geeft dezelfde neutrale bevestiging. Alleen "zeker geen verbinding" is een fout.
- `signUpWithEmail()` beslist alleen op `data.session === null` en nooit op `identities`.
- De rem van 60 s staat op het toestel en begint al bij de aanmelding.
- De rem is gemak, geen grens. De grens is de auth-limiet van Supabase (onwrikbare regel 5).

## 4. Geen teller op het onboardingprofiel

"NOG ÉÉN SCHERM" klopte niet meer, want na Klaar volgt het eerste doel. Een stappenteller is in een van de paden onwaar,
want wie komt helpen heeft er een stap minder. Daarom staat er niets.

## 5. Begrippen stap voor stap, alleen in de eerste indruk

De onboarding noemt geen vloer, plafond, weekpas, adempauze, Dagzet, Ketting, XP of punten meer. De toets leidt
de sleutels af uit de catalogus (`welkom.*`, `aanmelden.*`, `auth.inbox.*`, `onboarding.*`), zodat een nieuwe sleutel
vanzelf meetelt. Vloer en plafond worden uitgelegd op `/doel/plan`, waar je ze voor het eerst ziet. Domeinregel 8 wil
dat de UI de vloer aanmoedigt, en die plek is daar. Vandaag valt hier buiten (K03).

⚠️ De belofte-toets op `onboarding.stap4.b` (QS8-927) verhuisde mee met de tekst naar de groepskaart. "Je groep weet
het nooit" zou onwaar zijn door de weekpas (QS8-958).

**De zin op de groepskaart is van Quinten (24-12-2026, reactie op QS8-1063).** De eerste versie zei "Wat je groep
wel ziet, kies je zelf", en dat was ruimer dan de werkelijkheid: een beschermde groep ziet altijd je reeks (A15), en
een afspraak met de groep als begunstigde wordt leesbaar zodra hij aan de beurt is (domeinregel 11). Nu staat er: "Je
groep ziet je voortgang en je reeks, nooit je gemiste weekdoel. Een afspraak die je zelf aan de groep hangt, ziet ze
pas als die aan de beurt is." Het Engels volgt de stijlregel van K67 (die komt met #1102) en gebruikt "agreement". De sleutel heet nu
`groepen.uitleg_ziet`. In dezelfde ronde zegt de goedkeurzin "Je eigen week bevestigen kan nooit" (K66).

## Aannames

- Eén Nederlands linkvoorbeeld in de B-kleuren. Crawlers bewaren het lang, dus een wijziging is in de praktijk traag zichtbaar.
- De onboarding toont alleen de drie stijlen. De kleurvariant van Kleurrijk (standaard Baai), de weergave en de dichtheid blijven in Uiterlijk.
- "Probeer eerst zonder account" blijft op het aanmeldscherm staan.
