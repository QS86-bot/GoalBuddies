# Meldingsrust is een voorkeur en geen toestemming — QS8-933

Besluit van de bouwsessie op QS8-933 (functie 6, variant (c), van QS8-923), 21-12-2026,
met antwoorden van Orchestrator B op drie vragen. Migratie 0369 wacht op prompt E (de
volgende productie-uitrol) en op Quintens backup.

## Wat er gebouwd is (deel A)

Eén kolom `profiles.meldingsrust` (`direct` of `samenvatting`, `not null default 'direct'`,
CHECK `profiles_meldingsrust_bekend`), alleen voor de eigenaar leesbaar (`mijn_profiel`) en
schrijfbaar (kolomgrant `update`, geen `select`), en een keuze in Instellingen, Meldingen.
**Er verandert niets aan wat er verstuurd wordt:** geen verzender, RPC of trigger leest de
kolom. De samenvatting zelf is QS8-938 (geblokkeerd door dit issue).

## Besluiten

1. **`direct` is de stand van vandaag, er is geen derde waarde.** De enige groepssoort die
   bestaat is `group_digest`, en die doet al ten hoogste één per groep per lokale dag (index
   `notifications_sent_groepsdigest_per_dag`, 0310). Elke bestaande rij krijgt `direct`.
2. **Twee kolommen en geen enum.** `notify_group_digest` is de toestemming (óf je groepsnieuws
   krijgt, opt-in), `meldingsrust` de voorkeur (hóé). Een voorkeur neemt nooit stilzwijgend een
   toestemming mee.
3. **`approval_request` valt buiten meldingsrust** (akkoord Orchestrator B). Het is een verzoek
   om te handelen en gaat per voltooiing; in een samenvatting zou een buddy zijn punten pas 's
   avonds krijgen, en daarmee belooft de keuze iets aan een ander. Persoonlijke soorten
   (`nudge`, `cycle_summary`, `approval_received`, `commitment_*`) vallen er ook buiten.
   Porren en applaus (functie 3 en 5) sluiten later aan als groepssoort.
4. **Het scherm biedt `samenvatting` aan en zegt erbij dat die er nog niet is.** Een keuze die
   iets belooft wat nog niets doet liegt (0310 liet daarom bewust de schakelaar voor
   `notify_group_digest` weg). Orchestrator B vroeg om de UI in deel A; de eerlijke zin is de
   prijs. Geen optimistic update: het scherm toont wat de database bevestigde.

**Besluit Quinten 22-12:** de afdrukken van #941 zijn akkoord, inclusief de zin op het scherm dat de samenvatting er nog
niet is.

## Domeinregel 7, de twee vragen

- *Kan hieruit iemands gemiste week worden afgeleid?* Nee. De kolom zegt hoe iemand nieuws wil
  ontvangen, niet wat er gebeurd is, en er gaat niets naar de groep.
- *Kan iemand het met één API-verzoek uitlezen?* Nee: geen select-grant op `profiles`, en
  `mijn_profiel` geeft alleen de eigen rij. `tests/rls/meldingsrust.test.ts` toetst dat met echte
  JWT's (groepsgenoot, `select('*')`, en de view).

## AVG

De kolom is een persoonsgegeven in `profiles` en verdwijnt met het profiel bij
`verwijder_mijn_account()`. Geen nieuwe verwerking, geen nieuwe uitgaande stroom: er gaat niets
extra naar echte mensen (grens 1 niet geraakt).

## Aannames (niet gemeten)

- **De RLS-suite is hier niet gedraaid**: geen PostgREST-binary in deze omgeving. Wél gemeten met
  `psql` op een met `scripts/schema-opbouwen.sh` opgebouwde database (alle 370 migraties): default
  `direct`, `authenticated` mag `meldingsrust` niet selecteren en wel updaten, `anon` niet, de CHECK
  staat, `mijn_profiel` draagt alle 30 kolommen (ook `feeling`). CI draait de suite.
- **`database.types.ts` is met de hand bijgewerkt** in de vorm van de generator (zes regels); hergenereren
  met `npm run types:db` zodra 0369 is uitgerold. Geen correctie nodig: NOT NULL met default.
- **De cascade van `notifications_sent` bij accountverwijdering is niet nagemeten**; dit issue schrijft
  er niets in. Hoort bij QS8-938.
- **Voor QS8-938** (aanname, akkoord Orchestrator B): avonduur 20:00 lokaal, verschoven bij stille uren
  via `verschovenUur()`, ten hoogste drie groepsnamen, achter dezelfde vlag `groepsdigest_aan()` als de
  digest (staat uit), alleen opt-in. Het omzetten van die vlag is grens 1 en niet van dit issue.
- De toets dat niets de kolom leest was bewust tijdelijk; QS8-938 verving hem op 23-12-2026 door
  `tests/beloftes/avondsamenvatting-in-de-job.test.ts`.
