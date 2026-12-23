/**
 * De sjablonenbibliotheek: kant-en-klare doelen in een vaste lijst — QS8-934.
 *
 * ⚠️ **Een vaste lijst in code en geen tabel.** Geen migratie, geen RLS-oppervlak en geen enkele kans dat een
 *    voorbeeld de gegevens van een echt lid draagt. Alle teksten komen uit de catalogus (nl en en), en zijn eigen
 *    teksten. Groeit de lijst tot iets dat gepagineerd moet worden, dan is dat een datamodelbesluit en een eigen issue.
 *
 * ⚠️ **Geen schrijfpad hier.** Een sjabloon wordt `PlanRijen` en gaat door `pasPlanToe()`, de route die ook het plan
 *    van de Doelcoach wegschrijft. Dit bestand rekent en toont; het raakt de database niet en roept geen AI aan.
 */

import { t } from '../../shared/i18n';
import { schoneEneRegel, schoneVrijeTekst, zoekvorm } from '../../shared/tekst';
import { addDays, type IsoDate } from '../../shared/time';

import { categorieLabels, type Categorie } from './schemas';

export const SJABLOON_IDS = [
  'hardlopen_5k',
  'groente_dagelijks',
  'slaapritme',
  'meditatie',
  'schrijfgewoonte',
  'weekplanning',
  'vrienden_contact',
  'boek_per_maand',
  'nieuwe_taal',
  'eerste_klant',
  'project_afmaken',
  'instrument_leren',
] as const;

export type SjabloonId = (typeof SJABLOON_IDS)[number];

export interface Sjabloon {
  readonly id: SjabloonId;
  readonly categorie: Categorie;
  /** De streefdatum is vandaag plus dit aantal dagen, in de tijdzone van de gebruiker. */
  readonly dagen: number;
}

export const SJABLONEN: readonly Sjabloon[] = [
  { id: 'hardlopen_5k', categorie: 'fitness', dagen: 84 },
  { id: 'groente_dagelijks', categorie: 'nutrition', dagen: 60 },
  { id: 'slaapritme', categorie: 'self_care', dagen: 42 },
  { id: 'meditatie', categorie: 'mindfulness', dagen: 56 },
  { id: 'schrijfgewoonte', categorie: 'creativity', dagen: 60 },
  { id: 'weekplanning', categorie: 'productivity', dagen: 42 },
  { id: 'vrienden_contact', categorie: 'connection', dagen: 60 },
  { id: 'boek_per_maand', categorie: 'study', dagen: 90 },
  { id: 'nieuwe_taal', categorie: 'skills', dagen: 120 },
  { id: 'eerste_klant', categorie: 'business', dagen: 90 },
  { id: 'project_afmaken', categorie: 'building', dagen: 90 },
  { id: 'instrument_leren', categorie: 'skills', dagen: 120 },
];

export interface SjabloonTeksten {
  readonly titel: string;
  readonly omschrijving: string;
  readonly mijlpalen: readonly [string, string, string];
  readonly weekdoel: string;
  readonly vloer: string;
  readonly plafond: string;
}

/**
 * ⚠️ De sleutels zijn een template literal type zonder `as Sleutel`: een ontbrekende tekst is een `tsc`-fout en
 *    geen stille sleutel op het scherm.
 */
function tekst(id: SjabloonId, veld: 'titel' | 'omschrijving' | 'mijlpaal_1' | 'mijlpaal_2' | 'mijlpaal_3' | 'weekdoel' | 'vloer' | 'plafond'): string {
  return t(`sjablonen.${id}.${veld}`);
}

export function sjabloonTeksten(id: SjabloonId): SjabloonTeksten {
  return {
    titel: tekst(id, 'titel'),
    omschrijving: tekst(id, 'omschrijving'),
    mijlpalen: [tekst(id, 'mijlpaal_1'), tekst(id, 'mijlpaal_2'), tekst(id, 'mijlpaal_3')],
    weekdoel: tekst(id, 'weekdoel'),
    vloer: tekst(id, 'vloer'),
    plafond: tekst(id, 'plafond'),
  };
}

/**
 * De sjablonen die bij een zoekterm passen, in de volgorde van de lijst.
 *
 * Elk woord van de term moet voorkomen in titel, omschrijving, vloer, plafond of categorielabel, in willekeurige
 * volgorde. Een lege term geeft de hele lijst. ⚠️ Alleen de huidige taal telt.
 *
 * ⚠️ Vergelijken gaat via `zoekvorm()`, nooit via `.length` of `.slice` op gebruikerstekst: de term kan een emoji of
 *    een onzichtbaar teken dragen en daar mag niets op breken.
 */
export function zoekSjablonen(term: string): readonly Sjabloon[] {
  const delen = zoekvorm(term).split(/\s+/u).filter((d) => d !== '');
  if (delen.length === 0) return SJABLONEN;

  const labels = categorieLabels();
  return SJABLONEN.filter((s) => {
    const x = sjabloonTeksten(s.id);
    const hooi = zoekvorm([x.titel, x.omschrijving, x.vloer, x.plafond, labels[s.categorie]].join(' '));
    return delen.every((d) => hooi.includes(d));
  });
}

/** Structureel gelijk aan `PlanRijen` uit `modules/ai`, zonder die module te importeren (laagscheiding). */
export interface SjabloonRijen {
  readonly doel: {
    readonly title: string;
    readonly category: Categorie;
    readonly identity_statement: null;
    readonly target_date: string;
  };
  readonly mijlpalen: readonly {
    readonly title: string;
    readonly description: null;
    readonly target_date: null;
    readonly order_index: number;
  }[];
  readonly weekdoel: {
    readonly title: string;
    readonly floor_text: string;
    readonly ceiling_text: string;
    readonly milestone_index: number;
  };
}

/**
 * De rijen die onder een sjabloon moeten, met de streefdatum die bij `vandaag` hoort.
 *
 * ⚠️ `vandaag` komt van de aanroeper, uit `shared/time` in de tijdzone van de gebruiker. Hier wordt geen
 *    tijd of week berekend (correctheidsregel 7); de cyclus van het weekdoel bepaalt `pasPlanToe()`.
 */
export function sjabloonRijen(sjabloon: Sjabloon, vandaag: IsoDate): SjabloonRijen {
  const x = sjabloonTeksten(sjabloon.id);
  return {
    doel: {
      title: schoneEneRegel(x.titel),
      category: sjabloon.categorie,
      identity_statement: null,
      target_date: addDays(vandaag, sjabloon.dagen),
    },
    mijlpalen: x.mijlpalen.map((m, i) => ({
      title: schoneEneRegel(m),
      description: null,
      target_date: null,
      order_index: i + 1,
    })),
    weekdoel: {
      title: schoneEneRegel(x.weekdoel),
      floor_text: schoneVrijeTekst(x.vloer),
      ceiling_text: schoneVrijeTekst(x.plafond),
      milestone_index: 0,
    },
  };
}
