import { reportError } from '@/lib/observability';
import type { AfrondOpties, Profiel } from '@/modules/auth';
import {
  openstaandeUitnodiging,
  toegetredenGroep,
  type OpenstaandeUitnodiging,
} from '@/modules/buddies';
import { fetchMijnProefplan } from '@/modules/goals';
import { openstaandeWerkcode } from '@/modules/organisaties';

/**
 * Komt iemand ergens binnen via een uitnodiging of een werkcode? — QS8-805.
 *
 * ⚠️ **Besluit Quinten (23-11-2026, variant B): wie zo instapt, gaat na Klaar eerst
 *    naar zijn groep of naar het lid-worden-scherm.** Een gewone aanmelding gaat na
 *    Klaar naar het eerste doel; K04 (QS8-1063, besluit Quinten 24-12-2026) vervangt
 *    daarmee A56, waarbij de vragenlijst na het afronden kwam. De vragenlijst is nu
 *    een kaart op Vandaag.
 *
 * ⚠️ **Eén beslissing voor twee lezers, en dat is de reden dat ze hier staat.** Het
 *    profielscherm leest haar bij Klaar (wel of geen eigen bestemming),
 *    `Uitnodigingswacht` leest haar daarna (waarheen). Zeggen die twee iets anders,
 *    dan raceten de twee navigatoren weer, en dat is precies de klasse van QS8-793.
 *
 * ⚠️ Hier en niet in `modules/auth`: `buddies` importeert `auth`, dus `auth` kan niet
 *    weten of er een uitnodiging openstaat zonder een kringverwijzing.
 */
export type Instap =
  | { readonly soort: 'groep'; readonly groupId: string }
  | { readonly soort: 'uitnodiging'; readonly wachtend: OpenstaandeUitnodiging }
  | { readonly soort: 'werkcode'; readonly code: string };

/**
 * ⚠️ **De volgorde is de regel.** Een groep waar je al in zit gaat voor: daar hoeft
 *    niets meer te gebeuren. Daarna de uitnodiging vóór de werkcode, zoals de twee
 *    wachten het vóór QS8-805 al deden; de werkcode blijft staan tot de volgende
 *    start (`organisaties/pending.ts`).
 *
 * ⚠️ Elke bewaarde uitnodiging telt, ook een van een ander account: de wacht stuurt
 *    altijd naar het uitnodigingsscherm, en dan is er geen eigen bestemming na Klaar.
 */
export function instapNa(bronnen: {
  readonly groep: string | null;
  readonly uitnodiging: OpenstaandeUitnodiging | null;
  readonly werkcode: string | null;
}): Instap | null {
  if (bronnen.groep !== null) return { soort: 'groep', groupId: bronnen.groep };
  if (bronnen.uitnodiging !== null) return { soort: 'uitnodiging', wachtend: bronnen.uitnodiging };
  if (bronnen.werkcode !== null) return { soort: 'werkcode', code: bronnen.werkcode };
  return null;
}

/** De drie bronnen op dit apparaat. Een lezer die faalt geeft `null` en meldt zelf. */
export async function leesInstap(userId: string): Promise<Instap | null> {
  const [groep, uitnodiging, werkcode] = await Promise.all([
    toegetredenGroep(userId),
    openstaandeUitnodiging(),
    openstaandeWerkcode(),
  ]);
  return instapNa({ groep, uitnodiging, werkcode });
}

/**
 * Waar een nieuwe gebruiker zonder instap na Klaar heen gaat, of `null` voor `/`.
 *
 * ⚠️ Een meegenomen proefplan (QS8-952) gaat vóór een leeg plan: anders begint
 *    iemand opnieuw terwijl zijn plan klaarstaat. Deze lezing koppelt het plan
 *    meteen aan het account; `/doel/proefplan` leest het daarna opnieuw.
 *    Mislukt het lezen, dan is het een nieuw doel: de kaart op Vandaag haalt het
 *    plan later alsnog op.
 */
async function eersteDoel(profiel: Profiel): Promise<AfrondOpties['na']> {
  if (profiel.wants_own_goal === false) return null;
  const plan = await fetchMijnProefplan().catch((fout: unknown) => {
    reportError(fout, 'onboarding.proefplan', { user_id: profiel.id });
    return null;
  });
  return plan === null ? '/doel/plan' : '/doel/proefplan';
}

/**
 * Het afgeronde profiel in de provider zetten, met de bestemming erna.
 *
 * ⚠️ **Eerst lezen, dan zetten.** Zodra het profiel afgerond in de provider staat,
 *    starten de routewacht en `Uitnodigingswacht`. Staat de instap dan nog niet vast,
 *    dan stuurt de routewacht naar het eerste doel terwijl de wacht naar de groep
 *    gaat: twee navigatoren, en de laatste wint (📏 0,1 s in beeld op de web-export
 *    met alleen QS8-793).
 */
export async function afrondenMetInstap(
  profiel: Profiel,
  zet: (profiel: Profiel, opties: AfrondOpties) => void,
): Promise<void> {
  const instap = await leesInstap(profiel.id);
  const na = instap === null ? await eersteDoel(profiel) : null;
  zet(profiel, { na });
}
