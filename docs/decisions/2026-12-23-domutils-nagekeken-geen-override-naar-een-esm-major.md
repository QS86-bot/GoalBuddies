# domutils nagekeken, geen override naar een ESM-major (QS8-1006)

**Datum:** 23-12-2026

## Aanleiding

`audit:controle` werd rood zonder dat de repo veranderde: zes advisories op
`domutils <=4.0.2` (1254456 tot en met 1254460 en 1254538, twee met ernst high).
Het gaat om CPU-uitputting en stackoverflow bij diep geneste of brede
documenten.

## Gemeten

- Pad: `react-native-svg@15.15.4 > css-select@5.2.2 > domutils@3.2.2`, alleen daar.
- Export met source maps voor web en Android (dummy-`EXPO_PUBLIC`-waarden): geen
  bron uit `domutils`, `css-select` of `react-native-svg/src/css`. In de
  webbundel nul treffers op de marker `media:content`, tegen 331 op de
  controlegrep `supabase`.
- `domutils` 3.2.2 is de laatste 3.x. De eerste vaste versie is 4.1.0.
- `domutils` 4.x is `type: module`, eist Node 20.19 en `domhandler@^6`.
  `css-select@5` vraagt `domutils@^3` en `domhandler@^5`.
- `react-native-svg@15.16.2` (nieuwste) vraagt nog `css-select@^5.1.0`.
  `npm audit` biedt `react-native-svg@10.0.0` aan, een downgrade.

## Besluit

Geen override en geen upgrade. Een rij in `NAGEKEKEN` met `in_bundel: false`,
zelfde afweging als bij `css-what` (10-12) en `plist` (22-12).

Een override zet een ESM-major onder een CommonJS-gebruiker die daar niet op
getest is, voor code die niet uitgeleverd wordt. Dat ruilt een theoretisch
risico voor een echt risico op een kapotte bouw.

De aanname achter de rij (niemand importeert `react-native-svg/css`) stond bij
`css-what` alleen in tekst. `tests/beloftes/svg-css-komt-niet-binnen.test.ts`
maakt er een grendel van.

## Wordt zwaarder als

Eigen code `react-native-svg/css` gaat gebruiken met SVG van buiten. De rij valt
weg zodra `react-native-svg` een `css-select` meeneemt met `domutils` 4.1.0 of
hoger.
