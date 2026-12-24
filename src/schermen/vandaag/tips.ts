import { startAlsHijWacht, vraagMijlpaalTip } from '@/modules/ai';
import { fetchGevoeligheden, fetchMijlpaalTips, fetchVolgendeMijlpalen, type Mijlpaaltip } from '@/modules/goals';
import { reportError } from '@/lib/observability';
import { TIP_ZONDER_TIK, tipBijAntwoord } from '@/shared/aitoestemming';

/**
 * De tips bij de volgende mijlpaal van elk opgegeven doel — QS8-137.
 *
 * ⚠️ **Het aanvragen gebeurt hier en niet in een eigen effect**, en dat is een
 *    afweging. Een tweede effect zou een tweede `levend`-vlag vragen voor iets
 *    dat geen state schrijft; dit doet dat niet en heeft die bewaking dus niet
 *    nodig. De prijs is dat een laadfunctie een neveneffect heeft, en die staat
 *    hier opgeschreven zodat de volgende lezer hem niet per ongeluk weghaalt.
 *
 * ⚠️ **De aanvraag is stilzwijgend en kost uit het gedeelde dagbudget**,
 *    hetzelfde quotum als het opsplitsen van een doel en de weekstappen. Dat is
 *    aanvaardbaar omdat het per mijlpaal één keer gebeurt en niet per week — de
 *    grendel daarvoor staat in `vraag_ai_job()` (migratie 0103) en niet hier.
 *    Is het quotum op, dan komt er `quota_reached` terug, doet deze functie
 *    niets, en ziet de gebruiker de vaste regel. Met opzet geen foutmelding: hij
 *    heeft niets gevraagd.
 *
 * ⚠️⚠️ **Alleen bij een bewaard "nee" — QS8-974.** Een tip stuurt de titel van het doel en de mijlpaal naar Anthropic zonder
 *    tik. Daarom leest deze functie eerst `doel_gevoeligheid` en vraagt hij alleen aan waar `tipBijAntwoord()` ja zegt: niet bij
 *    "ja", niet bij "zeg ik liever niet", niet zonder antwoord, en niets als het lezen mislukt. `doelcoach` past dezelfde regel
 *    toe op de server; `tests/beloftes/tip-volgt-het-bewaarde-antwoord.test.ts` toetst de twee samen.
 *
 * ⚠️ `gevraagd` is de rem binnen één sessie. De échte grendel is de primaire
 *    sleutel op `milestone_tips`, maar een aanvraag die tóch elke ronde vertrekt
 *    kost wél een plek in het quotum.
 */
export async function laadTips(
  goalIds: readonly string[],
  gevraagd: { current: Set<string> },
): Promise<ReadonlyMap<string, Mijlpaaltip>> {
  const volgende = await fetchVolgendeMijlpalen(goalIds);
  if (volgende.size === 0) return new Map();

  const mijlpaalIds = [...volgende.values()].map((m) => m.id);
  let tips = await fetchMijlpaalTips(mijlpaalIds);
  let gegenereerd = false;

  const antwoorden = await antwoordenVoorTips([...volgende].filter(([, m]) => !tips.has(m.id)).map(([doelId]) => doelId));

  for (const [doelId, mijlpaal] of volgende) {
    if (!tipBijAntwoord(antwoorden.get(doelId) ?? null) || tips.has(mijlpaal.id) || gevraagd.current.has(mijlpaal.id)) continue;
    gevraagd.current.add(mijlpaal.id);

    // ⚠️ `startAlsHijWacht()` en niet `werkJobAf()` (QS8-1005, §4 van zijn beslisdocument): een hergebruikte job die nog op
    //    `queued` staat, start hij alsnog; een die loopt of klaar is, laat hij met rust.
    const aanvraag = await vraagMijlpaalTip(doelId, mijlpaal.id);
    if (aanvraag.ok) {
      await startAlsHijWacht(aanvraag.waarde);
      gegenereerd = true;
    }
  }

  // ⚠️ **Zonder deze tweede ophaling betaalde deze functie voor een tip die hij
  //    in dezelfde ronde weggooide.** `tips` is een momentopname van vóór de
  //    generatielus, dus een net gegenereerde tip zit er per definitie niet in —
  //    en niets draait `laadTips` daarna opnieuw: `useAsync` hangt aan
  //    `[userId, gehaaldeDoelen, ronde]`. De gebruiker zag niets, de job stond op
  //    `done` en de kosten waren geboekt.
  //
  // ⚠️ Alleen als er echt iets gegenereerd is: anders is dit een tweede verzoek
  //    per bezoek aan Vandaag, voor niets.
  if (gegenereerd) tips = await fetchMijlpaalTips(mijlpaalIds);

  return new Map(
    [...volgende].flatMap(([doelId, mijlpaal]) => {
      const tip = tips.get(mijlpaal.id);
      return tip === undefined ? [] : [[doelId, tip] as const];
    }),
  );
}

/**
 * De bewaarde antwoorden van de doelen die nog een tip missen. Leeg als er niets te vragen is, of als het lezen mislukt.
 *
 * ⚠️ **Een mislukte lezing is geen nee.** Dan gaat er niets weg, en de tips die er al zijn blijven zichtbaar: daarom geen
 *    `throw`, want dan toonde de kaart ook die niet meer.
 */
async function antwoordenVoorTips(doelIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (!TIP_ZONDER_TIK || doelIds.length === 0) return new Map();
  try {
    return await fetchGevoeligheden(doelIds);
  } catch (fout) {
    reportError(fout, 'vandaag.tips.gevoeligheid');
    return new Map();
  }
}
