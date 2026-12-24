# Een naam komt niet meer uit het mailadres

**Datum:** 24-12-2026 · **Issue:** QS8-1074 · **Migratie:** 0447 (als voorlopige 0439 gebouwd, in batch R4b hernummerd)
**Besluit:** Quinten, in twee reacties op QS8-1074 (24-12-2026).

## Wat er aan de hand was

`handle_new_user()` vulde `profiles.display_name` bij elke aanmelding: eerst `full_name`, dan
`name`, dan het deel vóór de `@` en als laatste `Naamloos`. Een e-mailaanmelding stuurt geen
metadata mee, dus in de praktijk kreeg iedereen het deel vóór de `@` als naam. Die naam is
groepszichtbaar, vindbaar via `zoek_mensen()` en staat bij een aanvraag aan een beheerder. Wie
`voornaam.achternaam@werk.nl` gebruikt, toonde zo zijn mailadres aan vreemden.

## Gemeten, niet geraden: waarom de naamstap het niet ving

📏 Uit de productielogs van 24-12-2026 (alleen lezen). Een gebruiker meldde zich aan om 13:06:39, bevestigde om
13:07:00 en was om 13:07:01 ingelogd (impliciete flow, Android Chrome). Om 13:07:07,9 kwam de PATCH op
`profiles` van `updateProfiel()` binnen, en om 13:07:09,4 die van `rondOnboardingAf()`. De naamstap
heeft dus wel gedraaid. Dat gebeurde binnen anderhalve seconde, en het veld was al ingevuld:
`app/onboarding/profiel.tsx` vulde het met `profiel?.display_name`, en dat was de naam die de
trigger uit het adres had gemaakt. Op "Verder" drukken bewaarde precies die naam.

`onboarded_at` wordt alleen door `rondOnboardingAf()` gezet. Er is geen pad dat de onboarding
overslaat. Dit heeft niets te maken met #1106 (QS8-1070); dat is aan B gemeld.

## Wat er gebouwd is

1. **De trigger vult geen naam meer.** `display_name` is nullable. De CHECK
   `profiles_display_name_zichtbaar` laat `null` toe, en een niet-lege naam moet er zichtbaar
   blijven. De avatarlogica (0154, 0291) blijft zoals ze was.
2. **Zonder naam geen groep en geen koppelen, in de database.** Er zijn twee triggers en geen
   policy, omdat lidmaatschap en de wachtrij langs veel `security definer`-paden ontstaan en een
   policy die niet ziet:
   - `group_members_lid_heeft_een_naam` weigert een nieuw lidmaatschap of een terugkeer uit
     `inactive` met `naam_ontbreekt`. Wie al lid is, blijft lid en kan vertrekken.
   - `goal_match_queue_heeft_een_naam` weigert `wachtend` zonder naam.
   - `vorm_buddygroepen()` slaat een wachtende over van wie de naam sindsdien leeg is. Hij kopieert
     het lichaam van 0368 en voegt twee regels toe. Die wachtende blijft `wachtend` en verloopt
     vanzelf.
3. **Een naam gaat niet terug naar leeg.** `profiles_naam_blijft` weigert `naam → null` met
   `naam_kan_niet_leeg`, voor elke rol. Leegmaken mag alleen stap 3 van de migratie, en die zet de
   trigger zelf pas daarna neer.
4. **Bestaande namen.** Een naam wordt alleen leeggemaakt als hij precies gelijk is aan
   `schone_naam(split_part(email, '@', 1))`. 📏 Productie heeft vandaag één zo'n profiel. Een naam
   die iemand zelf koos, blijft staan, ook als hij toevallig op het adres lijkt.
5. **De app.** De routewacht stuurt wie wel onboarded is maar geen naam heeft naar
   `/onboarding/naam`. Het veld begint leeg, en `profielPatchSchema` weigert een lege of onzichtbare
   naam. Het uitnodigingsscherm vraagt de naam vóór "Deelnemen", omdat een nieuwe gebruiker via
   een uitnodiging binnenkomt vóór de onboarding. Overal waar een naam getoond wordt, staat "Nog
   geen naam" (`toonNaam()` in `src/shared/naam.ts`).

## Wat de security-review erbij bracht

Wie in stap 3 zijn naam kwijtraakte, blijft lid. Op drie plekken ging de groep daar slecht mee om:

- **M1, de Dagzetten van de groep.** Het Zod-schema eiste een naam, dus één lid zonder naam brak de lijst voor
  iedereen. Nu staat er `nullable()` en "Nog geen naam".
- **M2, de schrijver van een afspraak.** `schrijver = null` betekende "geen account", en dan verdween de meldknop.
  Daardoor kon een lid zonder naam een afspraak schrijven die in de app niet te melden was. `groepsuitdaging()` geeft
  nu ook `schrijver_bestaat` terug (stap 8).
- **M3, een aanvraag.** `vraag_lidmaatschap_aan()` weigert zonder naam met `naam_ontbreekt`. Als een aanvrager
  sindsdien zijn naam kwijt is, geeft `beslis_lidmaatschapsverzoek()` `aanvrager_zonder_naam` in plaats van de
  exception van stap 5 (stap 9).

- **L6, een organisatie.** Besluit van Quinten (24-12-2026, via Orchestrator B): ook organisaties vragen een naam.
  `word_organisatielid()` en `maak_organisatie()` weigeren zonder naam met `naam_ontbreekt`, vóór de lock en de
  dagteller (stap 10). Wie al lid is, blijft lid. Beide weigeringen zijn met de hand gebroken en vielen op hun toets om.

Wat open blijft, staat in `docs/ENGINEER-REVIEW.md` (24-12-2026, L3 tot en met L5).

## Wat er bewust niet veranderd is

- **`weergavenaam()`** blijft "Een buddy" geven. Die functie bakt een naam in de tekst van een
  systeembericht, en "Nog geen naam" zou daar blijven staan nadat iemand een naam gekozen heeft.
- **`zoek_mensen()`** hoefde niet aangepast te worden: `lower(null) like …` is nooit waar, dus
  iemand zonder naam is niet vindbaar.
- **Meldingen** gebruiken al `zonderNaam` als de naam leeg is.

## Aannames

- `database.types.ts` is met de hand bijgewerkt (`display_name: string | null`). Dat is een
  bewuste uitzondering op de regel van QS8-569: er is hier geen generator, en productie kent 0447
  nog niet. Na de uitrol moet `npm run types:db` draaien. Komt daar hetzelfde uit, dan was het
  afschrift juist.
- De RLS-suite maakt testgebruikers aan zonder naam. Een testhulp
  (`tests/rls/naam-voor-testgebruikers.ts`) geeft ze de oude naam terug, zodat 181 testbestanden (📏 gemeten zonder de hulp)
  niet hoeven te veranderen. De toetsen van dit issue en `aanmelding.test.ts` zetten die hulp uit.

## Rollback

Dat staat in de kop van 0447. De dump vooraf is
`pg_dump --data-only --table=public.profiles --column-inserts`. Zonder die dump zijn de
leeggemaakte namen niet terug te halen, behalve door ze opnieuw uit `auth.users.email` af te leiden.
Dat geeft voor deze rijen precies hetzelfde terug, omdat alleen die exacte vorm leeggemaakt is.
