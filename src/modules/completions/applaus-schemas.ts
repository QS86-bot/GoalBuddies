import { z } from 'zod';

/**
 * Applaus op een goedgekeurde voltooiing — QS8-932.
 *
 * ⚠️ **Een eigen bestand zonder app-imports, en dat is met opzet.** De RLS-suite
 *    legt deze lijsten naast de database, en die draait in Node zonder React
 *    Native. Zelfde vorm als `push-redenen.ts` en `chat-schemas.ts`.
 *
 * ⚠️⚠️ **`APPLAUS_SOORTEN` is een kopie van de CHECK
 *    `completion_applause_soort_bekend`** (migratie 0367). `tests/rls/applaus.test.ts`
 *    vergelijkt beide kanten; een soort erbij is een migratie en een rode test,
 *    nooit alleen een regel hier.
 *
 * ⚠️ Geen emoji: een soort is een sleutel met een vertaalde tekst en een
 *    vectorpictogram. A24 gaat over reacties op een bericht, en deze lijst
 *    hoeft de emoji-controle niet te laten wijken.
 */
export const APPLAUS_SOORTEN = ['applaus', 'top', 'sterk'] as const;

export type ApplausSoort = (typeof APPLAUS_SOORTEN)[number];

/** De weigergronden van `geef_applaus()`, één-op-één met de `reason`-literalen. */
export const APPLAUS_WEIGERGRONDEN = [
  'already',
  'eigen_voltooiing',
  'not_found',
  'not_member',
  'not_signed_in',
  'onbekende_soort',
  'rate_limited',
  'team_off',
] as const;

export type ApplausWeigergrond = (typeof APPLAUS_WEIGERGRONDEN)[number];

/** Rate limit per gever per voortschrijdend etmaal; kopie van `applaus_plafond()`. */
export const APPLAUS_PLAFOND = 60;

export const applausSchema = z.object({
  completionId: z.uuid(),
  groupId: z.uuid(),
  soort: z.enum(APPLAUS_SOORTEN),
});

export type ApplausInvoer = z.infer<typeof applausSchema>;

/** Is dit een bekende weigergrond? Een onbekende krijgt de algemene zin. */
export function isApplausWeigergrond(reden: unknown): reden is ApplausWeigergrond {
  return typeof reden === 'string' && (APPLAUS_WEIGERGRONDEN as readonly string[]).includes(reden);
}

/** Eén rij zoals de ontvanger of gever hem onder RLS leest. */
export interface ApplausRij {
  readonly completion_id: string;
  readonly giver_id: string;
  readonly receiver_id: string;
  readonly soort: ApplausSoort;
}

/**
 * De applausrijen per voltooiing, en per voltooiing de soorten die ík gaf.
 *
 * Puur, zodat de naad tussen "rijen uit de database" en "knoppen op het
 * bericht" zonder scherm te toetsen is.
 */
export function groepeerApplaus(
  rijen: readonly ApplausRij[],
  ik: string,
): Map<string, { readonly eigen: ReadonlySet<ApplausSoort>; readonly gevers: readonly string[] }> {
  const uit = new Map<string, { eigen: Set<ApplausSoort>; gevers: string[] }>();
  for (const rij of rijen) {
    const per = uit.get(rij.completion_id) ?? { eigen: new Set<ApplausSoort>(), gevers: [] };
    if (rij.giver_id === ik) per.eigen.add(rij.soort);
    // Alleen de ontvanger leest andermans rijen; RLS laat ze voor ieder ander weg.
    if (rij.receiver_id === ik && !per.gevers.includes(rij.giver_id)) per.gevers.push(rij.giver_id);
    uit.set(rij.completion_id, per);
  }
  return uit;
}
