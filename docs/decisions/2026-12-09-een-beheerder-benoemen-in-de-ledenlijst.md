# Een beheerder benoemen en terugtreden in de ledenlijst — QS8-879

**Datum:** 09-12-2026 · **Issue:** QS8-879 (epic QS8-650) · **Wie:** bouwsessie B38, onder Orchestrator B
**Raakt:** migratie `0318` (QS8-695), besluit 6, 13, 19 en 34 in `docs/decisions/2026-11-03-zakelijk-gebruik-met-organisaties-en-teamdoelen.md`, keuze 4 en 5 in `docs/decisions/2026-11-18-organisatieschermen.md`
**Afdrukken:** `docs/afdrukken/qs8-879/`

## Waarom

`benoem_organisatiebeheerder()` en `treed_terug_als_organisatiebeheerder()` staan sinds 0318 op
productie, maar er was geen scherm dat ze aanriep. QS8-657 was gebouwd op een tak zonder QS8-695.
Daardoor zat een organisatie met één beheerder vast aan die persoon. Dat vond de inventaris van
QS8-650 (B32, 09-12-2026).

## Besluiten van Quinten (09-12-2026)

Eerst kwam er een mock-up met afdrukken. Quinten keurde die goed en koos bij alle vier de vragen A,
het advies:

| # | Vraag | Gekozen |
|---|---|---|
| V1 | Waar staat terugtreden? | In het menu met drie puntjes op **je eigen rij** in de ledenlijst |
| V2 | De laatste beheerder tikt op terugtreden | De bevestiging verschijnt. De server weigert met `laatste_beheerder`, en de app noemt de uitweg |
| V3 | De zin bij *Organisatie verlaten* voor de laatste beheerder | Die krijgt dezelfde uitweg: eerst een ander lid beheerder maken |
| V4 | De waarschuwing bij accountverwijdering | Die verwijst naar *Beheerder maken* |

## De keuzes van de bouwsessie

| # | Keuze | Waarom |
|---|---|---|
| 1 | **Het bestaande menu met drie puntjes** (variant B van QS8-773) krijgt bij een gewoon lid twee woorden: *Beheerder maken* en *Uitzetten* | Er komt geen tweede patroon naast het eerste. Een rij is met en zonder knop even hoog |
| 2 | **Bij een andere beheerder staat geen knop** | Niemand degradeert of zet een andere beheerder uit (keuze 9 van 0316, keuze 2 van 0318). Een knop die altijd faalt, is erger dan geen knop |
| 3 | **De app telt het aantal beheerders niet zelf** | De ledenlijst bladert per 20. Een telling op de geladen rijen zou liegen, dus de server beslist (V2) |
| 4 | **`laatste_beheerder` krijgt bij terugtreden een eigen zin** | De gedeelde zin in `meldingen()` gaat over verlaten en klopte hier niet |
| 5 | **De bevestiging bij benoemen zegt dat het niet terug te draaien is** door de benoemer: alleen het lid zelf kan terugtreden. Ze noemt ook het teambeheer (besluit 34) en zegt dat een beheerder niets meer ziet dan een lid | Een benoeming is voor de benoemer onomkeerbaar (0318 neemt bij terugtreden geen `p_user_id`). Dat hoort de benoemer te lezen vóór de knop |
| 6 | **De bevestigknop zegt "Ja, maak beheerder"**, zonder naam | Met de naam erin liep *Annuleren* op 390 px buiten beeld. De naam staat al in de uitleg erboven |
| 7 | **Na terugtreden worden je rol en de ledenlijst opnieuw gelezen** | Anders blijven de beheerdersknoppen en de code staan, of blijft je eigen rij "beheerder" zeggen terwijl de kop "lid" zegt. Dat laatste vond de security-ronde |
| 8 | **Geen melding en geen systeembericht** bij een benoeming | Keuze 7 van 0318 blijft staan |

## Domeinregel 7 en besluit 6

Er komt geen nieuwe leesbron bij. Het scherm leest wat het al las: `organisatieleden()` (naam en
rol), en `organizations` en `organization_members` voor je eigen rol. Het spoor
`organization_role_events` blijft voor geen enkele client leesbaar. Een lid ziet dezelfde namen en
rollen als vóór dit issue, en geen enkele knop. Een beheerder ziet daarnaast alleen knoppen, geen
gegevens.

## Gemeten

- `tests/render/organisatiebeheer-naad.test.ts`, de naad. Het echte scherm, de echte `api.ts` en
  de echte catalogus; alleen de Supabase-client is nagemaakt. Zeven toetsen:
  - benoemen stuurt pas na de bevestiging één RPC met de organisatie en het lid;
  - een weigering bij benoemen laat de lijst staan;
  - terugtreden stuurt alleen de organisatie en leest daarna de rol en de lijst opnieuw;
  - de laatste beheerder krijgt de eigen zin en blijft beheerder;
  - verlaten als laatste beheerder noemt de uitweg;
  - een lid kan langs dit scherm geen van beide RPC's bereiken.
- `tests/render/organisatie-ledenlijst.test.ts` is bijgewerkt: de beheerder heeft nu een knop op
  zijn eigen rij met alleen terugtreden, een gewoon lid heeft benoemen en uitzetten, en een lid ziet
  geen enkele knop.
- `src/modules/organisaties/api.test.ts`: vijf nieuwe redenen van de twee RPC's worden catalogustekst.
- **IJking, zes mutaties, elk met de bedoelde toets rood:**
  - een verkeerde id bij benoemen;
  - de eigen zin bij `laatste_beheerder` weg;
  - de rol na terugtreden niet opnieuw lezen;
  - een lid krijgt knoppen (rood in beide schermtests);
  - een knop bij een andere beheerder;
  - na terugtreden de lijst niet opnieuw lezen.
- **De security-ronde: akkoord**, zonder kritieke, hoge of middelzware bevindingen. Verwerkt:
  - de ledenlijst wordt na terugtreden opnieuw gelezen (zelf nagemeten: rood zonder de fix);
  - de terugtreedtekst noemt nu ook het verlies van het teambeheer;
  - een naadtoets voor een weigering bij benoemen.

## Niet gemeten

- **Native.** De afdrukken en de schermtests zijn react-native-web.
- **Of 0317 en 0318 met deze definities op productie staan.** De security-ronde las de
  migratiebestanden en niet `pg_get_functiondef()`. QS8-695 meldt 0318 als uitgerold.
- **Een naadtoets voor `rate_limited`.** Die reden staat alleen in `api.test.ts`.
