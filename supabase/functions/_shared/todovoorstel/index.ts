// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/todovoorstel, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

import { schoneEneRegel, schoneVrijeTekst, kapAf, zoekvorm } from '../tekst/index.ts';
import { DATUMSOORTEN, datumUitWoord, type Datumwoord } from '../time/datumwoord.ts';
import type { IsoDate, UserClock } from '../time/types.ts';
import { isGeldigeIsoDatum } from '../time/zoned.ts';

/**
 * Van het antwoord van de AI naar voorstellen voor De Lijst — QS8-902.
 *
 * ⚠️ **Het model wordt hier niet geloofd.** De Edge Function voert elk antwoord hierdoor voordat het de database in
 *    gaat (`npm run edge:sync` kopieert dit bestand). Drie regels, en alle drie zijn zonder model te toetsen:
 *
 *    1. Elk voorstel noemt het stuk tekst waar het uit komt. Staat dat stuk niet in wat de gebruiker zei, dan vervalt
 *       het voorstel. Dat houdt een verzonnen taak tegen, geen
 *       kwaadwillende tekst: het model kiest de woorden van de titel. De echte grens is dat de gebruiker elk voorstel keurt.
 *    2. Een datum bestaat alleen als de woorden ervoor in de tekst staan, en `datumUitWoord()` rekent hem uit.
 *    3. Er zijn er hoogstens `VOORSTELLEN_MAX`. Viel er iets weg, dan zegt `onvolledig` dat.
 *
 * ⚠️ Dit maakt voorstellen en nooit taken. Een taak ontstaat pas als de gebruiker een voorstel goedkeurt.
 */

/** De langste ingesproken tekst in codepunten. Zelfde getal als `todo_voorstel_tekst_max()`; staat onder test. */
export const VOORSTEL_TEKST_MAX = 2000;
export const VOORSTELLEN_MAX = 20;
/** Zelfde grenzen als `TAAK_MAX` en `TAAK_OMSCHRIJVING_MAX` in de module todos; staan onder test. */
export const VOORSTEL_TITEL_MAX = 500;
export const VOORSTEL_OMSCHRIJVING_MAX = 2000;

export interface TodoVoorstel {
  readonly titel: string;
  readonly omschrijving: string | null;
  readonly datum: IsoDate | null;
  /** Wat de gebruiker over het moment zei, letterlijk. Ook gevuld als er geen datum uit te halen was. */
  readonly moment: string | null;
}

export interface TodoVoorstellen {
  readonly voorstellen: readonly TodoVoorstel[];
  /** Er viel iets weg: te veel voorstellen, of een voorstel dat niet in de tekst terug te vinden was. */
  readonly onvolledig: boolean;
}

/** Wat het model moet teruggeven. Elk veld is verplicht; niet van toepassing is een lege tekst of 0. */
export const VOORSTEL_SCHEMA = {
  type: 'object',
  properties: {
    taken: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          bron: { type: 'string' },
          titel: { type: 'string' },
          omschrijving: { type: 'string' },
          moment_bron: { type: 'string' },
          moment: {
            type: 'object',
            properties: {
              soort: { type: 'string', enum: [...DATUMSOORTEN] },
              aantal: { type: 'integer' },
              weekdag: { type: 'integer' },
              dag: { type: 'integer' },
              maand: { type: 'integer' },
              jaar: { type: 'integer' },
            },
            required: ['soort', 'aantal', 'weekdag', 'dag', 'maand', 'jaar'],
            additionalProperties: false,
          },
        },
        required: ['bron', 'titel', 'omschrijving', 'moment_bron', 'moment'],
        additionalProperties: false,
      },
    },
  },
  required: ['taken'],
  additionalProperties: false,
} as const;

export interface VoorstelContext {
  readonly tekst: string;
  readonly klok: UserClock;
  readonly nu: Date;
}

/** Gooit nooit: onbruikbare uitvoer is een lege lijst met `onvolledig`. */
export function voorstellenUit(antwoord: unknown, context: VoorstelContext): TodoVoorstellen {
  const ruw = veld(antwoord, 'taken');
  if (!Array.isArray(ruw)) return { voorstellen: [], onvolledig: true };

  const gelezen = ruw.map((rij) => leesVoorstel(rij, context));
  const goed = gelezen.filter((v): v is TodoVoorstel => v !== null);
  return {
    voorstellen: goed.slice(0, VOORSTELLEN_MAX),
    onvolledig: goed.length < gelezen.length || goed.length > VOORSTELLEN_MAX,
  };
}

function leesVoorstel(rij: unknown, { tekst, klok, nu }: VoorstelContext): TodoVoorstel | null {
  const titel = kapAf(schoneEneRegel(tekstveld(rij, 'titel')), VOORSTEL_TITEL_MAX);
  if (titel === '' || !staatIn(tekst, tekstveld(rij, 'bron'))) return null;

  const omschrijving = kapAf(schoneVrijeTekst(tekstveld(rij, 'omschrijving')), VOORSTEL_OMSCHRIJVING_MAX);
  const momentBron = tekstveld(rij, 'moment_bron');
  const moment = staatIn(tekst, momentBron) ? schoneEneRegel(momentBron) : '';
  return {
    titel,
    omschrijving: omschrijving === '' ? null : omschrijving,
    datum: moment === '' ? null : datumUitWoord(leesMoment(veld(rij, 'moment')), klok, nu),
    moment: moment === '' ? null : moment,
  };
}

/** Of `stuk` letterlijk in `tekst` staat, op hoofdletters, accenten en witruimte na. Een leeg stuk staat nergens in. */
function staatIn(tekst: string, stuk: string): boolean {
  const vorm = (s: string): string => zoekvorm(s.replace(/\s+/g, ' '));
  return vorm(stuk) !== '' && vorm(tekst).includes(vorm(stuk));
}

function leesMoment(ruw: unknown): Datumwoord {
  const getal = (naam: string): number => {
    const n = veld(ruw, naam);
    return typeof n === 'number' && Number.isInteger(n) ? n : 0;
  };
  return {
    soort: DATUMSOORTEN.find((s) => s === veld(ruw, 'soort')) ?? 'geen',
    aantal: getal('aantal'),
    weekdag: getal('weekdag'),
    dag: getal('dag'),
    maand: getal('maand'),
    jaar: getal('jaar'),
  };
}

function veld(ruw: unknown, naam: string): unknown {
  return typeof ruw === 'object' && ruw !== null ? (ruw as Record<string, unknown>)[naam] : undefined;
}

function tekstveld(ruw: unknown, naam: string): string {
  const waarde = veld(ruw, naam);
  return typeof waarde === 'string' ? waarde : '';
}

/** Leest een voorstel terug zoals `neem_todo_voorstel()` het geeft. Wat niet klopt, vervalt; dit gooit nooit. */
export function leesTodoVoorstellen(ruw: unknown): TodoVoorstellen {
  const rijen = veld(ruw, 'voorstellen');
  if (!Array.isArray(rijen)) return { voorstellen: [], onvolledig: true };

  const voorstellen = rijen
    .map((rij) => ({
      titel: tekstveld(rij, 'titel'),
      omschrijving: tekstveld(rij, 'omschrijving') || null,
      datum: datumveld(rij),
      moment: tekstveld(rij, 'moment') || null,
    }))
    .filter((v) => v.titel !== '');
  return { voorstellen, onvolledig: veld(ruw, 'onvolledig') === true || voorstellen.length < rijen.length };
}

function datumveld(rij: unknown): IsoDate | null {
  const datum = tekstveld(rij, 'datum');
  return isGeldigeIsoDatum(datum) ? (datum as IsoDate) : null;
}
