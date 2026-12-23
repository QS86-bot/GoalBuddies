# js-yaml bijgewerkt binnen de major, en de NAGEKEKEN-rij eruit — 13-12-2026 (QS8-895)

**Beslist door:** een bouwsessie, onder *Beslisbevoegdheid*. Geen commitment device, kost geen geld, raakt geen auth, RLS, punten of groepsoppervlak. Terug te draaien met `git revert`. Geen migratie, geen UI, geen Edge Functions.

## Het probleem

CI (PR #888, job 151214407706) meldde op 13-12-2026 ±19:58 UTC dat `audit:controle` rood was: *"nieuw: js-yaml (moderate)"*. Die PR raakt geen pakketten, dus het kwam van een advisory-wijziging bij npm.

## Gemeten

| Vraag | Antwoord |
|---|---|
| Pad (`npm ls js-yaml`) | `eslint > @eslint/eslintrc > js-yaml@4.3.1` en `expo > @expo/cli > @expo/xcpretty > js-yaml@4.3.1` (gededupliceerd), één exemplaar |
| Advisory | GHSA-2883-xcg3-v3hh (1193727), `>=4.0.0 <4.3.2`, high. De CI-melding zei *moderate*: de ernst staat bij npm niet vast |
| Gepatcht? | Ja: `js-yaml@4.3.2` en `4.3.3` (`v4-legacy`), zelfde major. De ranges van beide ouders laten dat toe |
| Reproduceerbaar? | Gedeeltelijk. Op `main` (eb0ce943) met 4.3.1 was `audit:controle` lokaal groen, omdat er al een rij voor 1193727 stond (QS8-375). De CI-melding is dus niet 1-op-1 na te bootsen; de upgrade haalt de vraag weg |
| Na `npm update js-yaml` | `npm audit` kent `js-yaml` niet meer; 4.3.3 |

## Afweging

Volgorde uit QS8-821: update binnen de major, dan `overrides`, dan een rij.

1. **Update binnen de major:** kan, en breekt niets: zelfde major, de ranges `^4` van beide ouders blijven kloppen. Gekozen. Alleen `package-lock.json` verandert, `package.json` niet.
2. **Override of rij:** niet nodig. Een rij houden voor een pakket dat al gepatcht kan worden is precies de schuld die `reparatie: 'gratis'` in het register al aanduidde.

De bestaande rij uit QS8-375 is verwijderd: `audit:controle` weigert een rij waarvoor npm niets meer meldt, en dat is correct gedrag.

## Aanname

Dat 4.3.3 voor `eslint` en `@expo/xcpretty` functioneel gelijk is aan 4.3.1 volgt uit de semver-belofte en uit de groene poort, niet uit een eigen vergelijking van de broncode. De CI-melding van 19:58 is niet nagebootst; wat er toen precies in npm's lijst stond is niet gemeten. Dat een volgende advisory op js-yaml 4.x opnieuw komt, is niet uit te sluiten; dan geldt dezelfde volgorde.
