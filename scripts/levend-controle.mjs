#!/usr/bin/env node
/**
 * levend-controle — een ratel op de hand-geschreven `levend`-vlag.
 *
 * De bevinding van 16-08 zei dat `let levend = true` "negen keer" in `app/`
 * stond; de meting van 25-08 zei "achttien bestanden". Geteld: **32 keer**, in
 * achttien bestanden. Sinds `src/shared/ui/useAsync.ts` bestaat er één plek waar
 * die bewaking staat, met een test die hem élke faalrichting voorhoudt.
 *
 * ⚠️ **Sinds 03-09-2026 staat het plafond op 21** — QS8-219. Er is een tweede
 *    vorm bij gekomen, `useAsyncMetTerugval()`, en daar gingen er zes doorheen:
 *    één ophaal naar één waarde, een fout die de wáárde op iets neutraals zet, en
 *    geen laad- of foutstand. Die vorm past niet in `useAsync` — `data ??
 *    terugval` lijkt hetzelfde en is het niet, want dan houdt een mislukte
 *    hérlaadbeurt de oude waarde vast in plaats van terug te vallen.
 *
 * ⚠️ **Waarom een ratel en geen verbod.** Niet alle 32 zijn dezelfde vorm. Elf
 *    waren een getrouwe vervanger en zijn om; de rest niet:
 *
 *      - `groep/chat/[id].tsx` laadt eerst uit de cache en dán van de server —
 *        twee schrijfmomenten in één effect, geen `data`/`loading`/`error`.
 *      - `shared/ui/a11y.ts` en `voorkeuren.ts` combineren een eenmalige lezing
 *        met een abonnement dat óók opgeruimd moet worden.
 *      - Een reeks schermen zet uit één antwoord meerdere stukken state waar de
 *        gebruiker daarna zélf in typt (`beheer/[id].tsx` zet naam, huddledag en
 *        bewijseis als formuliervelden). Die door de hook persen zou de
 *        laadbeurt en het formulier aan elkaar knopen.
 *      - En een derde soort, gevonden bij QS8-219: state die óók buiten de
 *        laadbeurt gezet wordt. `Adempauzes` in `doel/[id].tsx` zet `pauzes` na
 *        het aanmaken en annuleren van een pauze, en `groep/[id].tsx` haalt een
 *        afgehandeld verzoek uit de lijst. Zulke state is niet van de laadbeurt
 *        alleen, en door een hook persen betekent dat een lokale wijziging
 *        nergens meer heen kan.
 *
 *    Ze allemaal in één vorm dwingen zou de code slechter maken, en een verbod
 *    zou twintig `eslint-disable`-regels opleveren die niemand meer leest. Wat
 *    wél moet: het aantal mag niet omhoog. **Een nieuwe kopie is vanaf nu een
 *    rode build; een bestaande mag blijven tot iemand hem aan de beurt laat
 *    komen.**
 *
 * ⚠️ **Het plafond hoort omláág te gaan.** Migreert er een, verlaag dan
 *    `PLAFOND`. Dat is het hele idee van een ratel: hij kan maar één kant op.
 *    Blijft hij jaren stilstaan, dan is dat zelf de bevinding.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { metSchuineStrepen } from './paden.mjs';
import { zonderCommentaar } from './zonder-commentaar.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Zoveel hand-geschreven vlaggen staan er nog, en niet meer.
 *
 * ⚠️ Alleen verlagen. Wie dit getal verhoogt om een build groen te krijgen,
 *    heeft de ratel omgedraaid in plaats van gebruikt.
 */
/**
 * ⚠️ **21 → 22 op 14-09-2026 (QS8-472), en dat is de verkeerde kant op.** Het
 *    gesprek dat de kop hierboven eist, staat hier.
 *
 *    De vlag erbij is die in `src/modules/auth/useTijdzoneSync.ts`. `useAsync()`
 *    past er niet op: dat is de vorm voor een lading die een scherm rendert, en
 *    dit is een schrijfactie zonder uitkomst op het scherm — er is niets om een
 *    loading- of foutstaat voor te tonen.
 *
 *    En de vlag is dáár load-bearing. Logt iemand uit terwijl de schrijfactie
 *    onderweg is, dan zou `zetProfiel()` het profiel van de vórige gebruiker in
 *    de context duwen — precies het doorlekken waar `ProfielProvider` in zijn
 *    eigen kop voor waarschuwt. Zonder vlag is dit geen stijlkwestie maar een
 *    gegevenslek tussen twee accounts op één toestel.
 */
/**
 * ⚠️ **21 → 22 op 22-12-2026 (QS8-932), en ook dat is de verkeerde kant op.** Het
 *    gesprek staat hier.
 *
 *    De vlag erbij is die in `src/modules/completions/useApplaus.ts`. `useAsync()`
 *    is daar niet te gebruiken: die staat in `src/shared/ui`, en de datalaag mag
 *    daar niets uit importeren (QS8-207, `no-restricted-imports`). Daarom heeft
 *    `useTeBeoordelen.ts` in dezelfde module ook een eigen vlag. Daarnaast past de vorm
 *    niet: de hook voegt porties samen met wat eerdere pagina's al ophaalden, en
 *    vervangt geen lading. Een poging met `useAsync` plus een samenvoegend effect
 *    gaf naast de importfout ook `set-state-in-effect`.
 *
 *    De vlag is daar load-bearing: wisselt de gebruiker terwijl een portie
 *    onderweg is, dan zou het antwoord voor de vorige gebruiker anders nog in de
 *    kaart van eigen reacties landen.
 */
export const PLAFOND = 22;

/** Waar de vlag telt. `useAsync` zelf en zijn test horen er niet bij. */
export const UITGEZONDERD = ['src/shared/ui/useAsync.ts', 'src/shared/ui/useAsync.test.ts'];

export const PATROON = /let\s+levend\s*=\s*true/g;

function bestanden(dir, uit = []) {
  for (const naam of readdirSync(dir)) {
    if (naam === 'node_modules' || naam === '.git') continue;
    const pad = join(dir, naam);
    if (statSync(pad).isDirectory()) bestanden(pad, uit);
    else if (/\.(ts|tsx)$/.test(naam)) uit.push(pad);
  }
  return uit;
}

/**
 * Telt de vlaggen per bestand.
 *
 * @param bronnen `[{ pad, inhoud }]` — als parameter zodat deze controle te
 *   voeden is zonder de hele codebase te wijzigen.
 */
export function tel(bronnen) {
  const perBestand = [];
  let totaal = 0;

  for (const { pad, inhoud } of bronnen) {
    if (UITGEZONDERD.includes(metSchuineStrepen(pad))) continue;
    // ⚠️⚠️ **Commentaar gaat er eerst af, en dat is sinds QS8-474 zo.** 📏 Een
    //    comment in `app/onboarding/vragenlijst.tsx` legt uit wáárom daar géén
    //    `let levend = true` staat — en telde als vlag. De ratel sloeg aan op
    //    drieëntwintig en wees naar een bestand dat de regel juist volgde.
    //
    //    Dat is de duurste richting die deze fout op kan: het comment dat een
    //    keuze uitlegt, is precies het comment dat je wilt kunnen schrijven, en
    //    de reactie erop is "haal die zin weg" in plaats van "repareer de
    //    meting". Zelfde klasse als `held.strix.naam` bij QS8-469 en het
    //    `.upsert()`-comment in `tests/scripts/kolomrechten-controle.test.ts`.
    //
    // 📏 Gemeten vóór het aanzetten: van de achtentwintig treffers in `app/` en
    //    `src/` verandert er precies één door deze knip, en dat is de valse.
    //    Het plafond blijft dus op 22 en beweegt niet mee — zou er een échte
    //    vlag door wegvallen, dan zákt de teller en wordt deze ratel rood langs
    //    zijn andere kant.
    const aantal = (zonderCommentaar(inhoud).match(PATROON) ?? []).length;
    if (aantal > 0) {
      perBestand.push({ pad, aantal });
      totaal += aantal;
    }
  }

  return { totaal, perBestand: perBestand.sort((a, b) => b.aantal - a.aantal) };
}

export function beoordeel(bronnen, plafond = PLAFOND) {
  const { totaal, perBestand } = tel(bronnen);
  return { totaal, perBestand, teveel: totaal > plafond, teruim: totaal < plafond };
}

function hoofd() {
  const bronnen = ['app', 'src']
    .flatMap((m) => bestanden(join(WORTEL, m)))
    .map((pad) => ({ pad: relative(WORTEL, pad), inhoud: readFileSync(pad, 'utf8') }));

  const { totaal, perBestand, teveel, teruim } = beoordeel(bronnen);

  if (teveel) {
    console.error(
      `✗ ${totaal} hand-geschreven \`levend\`-vlaggen, en het plafond is ${PLAFOND}.\n`,
    );
    for (const { pad, aantal } of perBestand) console.error(`    ${aantal}×  ${pad}`);
    console.error(
      '\nGebruik `useAsync(fn, deps)` uit `src/shared/ui` in plaats van de vlag met de hand.\n' +
        'Past die hier niet — een cache-dan-server-lading, een abonnement erbij, of\n' +
        'formuliervelden die uit het antwoord geseed worden — zet dan uit waaróm in een\n' +
        'commentaar en verhoog dit plafond alleen na dat gesprek.',
    );
    return 1;
  }

  if (teruim) {
    console.error(
      `✗ Nog maar ${totaal} vlaggen, en het plafond staat op ${PLAFOND}.\n\n` +
        'Dat is goed nieuws en toch rood: een ratel die niet meezakt, houdt ruimte\n' +
        'open voor een kopie die niemand ziet terugkomen. Zet PLAFOND op ' +
        `${totaal} in scripts/levend-controle.mjs.`,
    );
    return 1;
  }

  console.log(
    `levend-controle: ${totaal} hand-geschreven vlaggen, precies het plafond. ` +
      `Nieuwe kopieën gaan niet meer door.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(hoofd());
