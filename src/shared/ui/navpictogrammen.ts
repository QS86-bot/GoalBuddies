/**
 * De vijf pictogrammen van de navigatie, als gegevens — K01, QS8-1062.
 *
 * ⚠️ **Eigen lijntekeningen, geen emoji en geen icoonfont.** SVG-paden in een vak van 24 bij 24, alleen gestreken.
 *    De kleur komt van de aanroeper uit het thema, zodat het pictogram met het label meekleurt. Daarom staan ze niet
 *    in `pictogrammen.ts`: die zijn meerkleurig, met een vaste betekenis per tekening.
 */
export const NAV_PICTOGRAMMEN = {
  // Een zon.
  vandaag: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0z M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  // Een doelwit.
  doelen: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0z M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0z M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0z',
  // Twee mensen.
  groep: 'M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0z M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6 M14.5 9a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0z M16.5 14.5c2.7 0 4.5 2.2 4.5 5.5',
  // Een lijst met vinkjes.
  lijst: 'M3 6l1.5 1.5L8 4.5 M11 6h10 M3 12l1.5 1.5L8 10.5 M11 12h10 M4 18h3 M11 18h10',
  // Een persoon.
  ik: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0z M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7',
} as const;

export type NavPictogramNaam = keyof typeof NAV_PICTOGRAMMEN;
