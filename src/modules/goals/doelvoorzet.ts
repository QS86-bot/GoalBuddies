import { z } from 'zod';

import { schoneEneRegel } from '../../shared/tekst';
import type { IsoDate } from '../../shared/time';

import { datumLigtInDeToekomst, isoDatum } from './schemas';

/**
 * Wat `/doel/plan` meegeeft aan `/doel/nieuw`: de zin en de datum — QS8-946.
 *
 * ⚠️ **De schrijver en de lezer staan met opzet in één bestand.** `plan.tsx`
 *    stuurde `?titel=&datum=` mee en `nieuw.tsx` las ze niet. Elk scherm klopte op
 *    zichzelf, terwijl de tekst op het scherm beloofde: *"Wat je hierboven typte,
 *    nemen we mee."* De naad staat onder test in
 *    `tests/render/plan-geeft-door-aan-nieuw.test.ts`.
 *
 * ⚠️ **Een voorzet is geen invoer.** Een adres kan door iedereen gemaakt worden,
 *    dus de lezer vult alleen velden in en slaat niets op. `doelSchema` blijft bij
 *    het bewaren de grens.
 */
export interface Doelvoorzet {
  readonly titel: string;
  readonly datum: string;
}

/** Het adres van het handmatige formulier, met mee wat er al getypt is. */
export function naarNieuwDoel({ titel, datum }: Doelvoorzet): string {
  return `/doel/nieuw?titel=${encodeURIComponent(titel.trim())}&datum=${encodeURIComponent(datum.trim())}`;
}

/**
 * ⚠️ **Een regelovergang wordt een spatie en verdwijnt niet.** De zin op
 *    `/doel/plan` is een veld met meer regels, de titel is er één. `schoneEneRegel()`
 *    alleen maakt van "een marathon\nlopen" het woord "marathonlopen".
 *
 * ⚠️ **Geen lengtegrens.** Een te lange zin komt heel aan en krijgt bij het bewaren
 *    de gewone melding. Afkappen of weggooien neemt de gebruiker zijn eigen tekst af.
 */
const titelVoorzet = z.string().transform((v) => schoneEneRegel(v.replace(/[\t\n\r]+/g, ' ')));

/**
 * Leest de voorzet uit de routeparameters. Wat niet klopt, wordt een leeg veld.
 *
 * ⚠️ **Per veld, zodat een kapotte datum de titel niet meeneemt.** Een herhaalde
 *    parameter komt als `string[]` binnen en valt daarmee ook af.
 *
 * ⚠️ **`vandaag` is `null` zolang het profiel er niet is**, en dan is er geen datum:
 *    zonder de tijdzone van de gebruiker is niet te zeggen of een dag voorbij is. De
 *    grens is dezelfde als die van de kalender, die pas vanaf morgen laat kiezen.
 */
export function leesDoelvoorzet(
  params: Readonly<Record<string, unknown>>,
  vandaag: IsoDate | null,
): Doelvoorzet {
  const titel = titelVoorzet.safeParse(params['titel']);
  const datum = isoDatum.safeParse(params['datum']);

  return {
    titel: titel.success ? titel.data : '',
    datum:
      datum.success && vandaag !== null && datumLigtInDeToekomst(datum.data, vandaag)
        ? datum.data
        : '',
  };
}
