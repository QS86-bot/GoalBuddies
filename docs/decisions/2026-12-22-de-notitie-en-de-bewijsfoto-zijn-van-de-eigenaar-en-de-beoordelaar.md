# De notitie en de bewijsfoto zijn van de eigenaar en de beoordelaar

| | |
|---|---|
| **Status** | Gebouwd 22-12-2026 (QS8-954), nog niet op productie |
| **Migratie** | 0368 |
| **Raakt** | domeinregel 4 en 7 · rij 4 en 5 van `002-domeinregel7-oppervlakken.md` |

## Wat er mis was

`authenticated` had SELECT op de hele tabel `completions`, en `completions_select` laat de rij zien aan
iedere groepsgenoot van een gekoppeld doel. Die kon dus met één API-verzoek de notitie en de link naar de
bewijsfoto van elke voltooiing lezen. De koppeltekst belooft "niet je notities". De bewijsfoto zelf was via
dezelfde weg te ondertekenen, ook lang na de goedkeuring.

Op productie nagemeten door Orchestrator B, alleen lezend. Op de lokale stack nagespeeld met echte JWT's:
de nieuwe test ging vóór de reparatie op 8 van de 11 gevallen rood.

## Wat er nu geldt

- `note` en `attachment_url` staan niet in de kolomgrant. Een `select('*')` op `completions` wordt geweigerd.
- `voltooiing_bewijs()` geeft de twee kolommen aan de eigenaar, en aan een groepsgenoot of teamgenoot zolang
  het weekdoel `pending` is en de voltooiing niet vervangen.
- `openstaande_beoordelingen()` blijft invoker. Welke rijen erin staan beslist de RLS zoals voorheen; alleen
  de twee kolommen komen via de definer.
- `mag_bewijsfoto_lezen()` is nu definer met dezelfde voorwaarde. Dat keert de keuze van 0227 om: de kolom
  is voor de aanroeper niet meer leesbaar, dus de opzoeking op pad kan niet anders. Het statusfilter dat ze
  van de RLS erfde, staat daarom uitgeschreven in `mag_bewijs_zien()`.

## Aannames

1. **De beoordelaar ziet het bewijs alleen zolang de voltooiing `pending` is.** Besluit voor de bouw via
   Orchestrator B; de vraag ligt nog bij Quinten.
2. Wie al goedgekeurd heeft terwijl er nog meer goedkeuringen nodig zijn, houdt leesrecht tot de week niet
   meer `pending` is.
3. **Realtime: gelezen, niet met een event gemeten.** `completions` staat in de publicatie. Op productie
   (22-12, alleen lezend) zet `realtime.apply_rls()` per kolom een vlag uit `has_column_privilege()` van de
   rol van de abonnee. Dat de twee kolommen daardoor niet in een INSERT- of UPDATE-bericht staan, volgt uit
   die definitie; een echt event is niet afgevangen, want de lokale stack heeft geen Realtime.

## Uitrolvolgorde

**Eerst de webclient, dan migratie 0368.** De oude client rondt een week af met `insert … returning *`, en
dat weigert de database na 0368 (gemeten door de security-review). De nieuwe client werkt ook op het oude
schema. Een tab die nog de oude bundel draait, kan tot een herlaadbeurt niet afronden.

## Gemeten: elke grendel met de hand gebroken (22-12, lokale stack)

| Mutatie | Rood |
|---|---|
| statusfilter uit `mag_bewijs_zien()` | 4, o.a. de gemiste week en "na de goedkeuring" |
| vervangen voltooiing telt mee | 1 |
| teamtak weg | 3 in `aandeel-dicht` |
| groepstak weg | 7 |
| SELECT weer op de hele tabel | 3 |
| `mag_bewijsfoto_lezen()` zonder voorwaarde | 8 |

## Niet in deze wijziging

Zelf per voltooiing delen (DR4 "half", QS8-923) is een verruiming en hangt aan de toestemming van QS8-925. Dat is QS8-962.
