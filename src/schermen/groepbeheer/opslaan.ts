import { useState } from 'react';

import { huddledagLabel, wijzigGroep, zetHuddledag } from '@/modules/buddies';
import { t } from '@/shared/i18n';

import type { BeheerContext } from './context';
import { slaOpMetBevestiging } from './bevestigen';
import type { FormulierWaarden } from './formulier';

/**
 * De wijziging die naar de server gaat.
 *
 * ⚠️ Het quorum gaat alleen mee als de regel erom vraagt, en dan als getal. Bij elke andere regel stuurt `wijzigGroep()`
 *    zelf `null`: de CHECK `groups_quorum_bij_regel` eist dat de twee bij elkaar horen.
 *
 * ⚠️ `null` is bij categorie, omschrijving en voertaal "haal weg" en niet "laat staan" (zie `groepPatchSchema`). De
 *    database weigert het leegmaken zolang de groep ontdekbaar is, en dat is de juiste kant op: zonder onderwerp is hij
 *    niet te vinden.
 */
export function patchVan(w: FormulierWaarden) {
  return {
    name: w.naam,
    evidence_policy: w.bewijseis,
    approval_rule: w.regel,
    ...(w.regel === 'quorum' ? { approval_quorum: Number(w.quorum.trim()) } : {}),
    season_cadence: w.cadans,
    categorie: w.categorie === 'geen' ? null : w.categorie,
    omschrijving: w.omschrijving.trim() === '' ? null : w.omschrijving,
    voertaal: w.voertaal === 'geen' ? null : w.voertaal,
  };
}

/**
 * Opslaan, met voorop een bevestiging als de huddledag verschuift.
 *
 * ⚠️⚠️ **De huddledag vraagt eerst een bevestiging, en dan pas slaat alles op.** Domeinregel 5: de prijs van deze knop wordt
 *      door de ánderen betaald (hun lopende week schuift mee en kan eerder aflopen). De bevestiging noemt die prijs; de
 *      RPC weigert zonder.
 *
 * ⚠️⚠️ **De huddledag gaat langs een eigen weg, en eerst** (QS8-360, migratie 0208): hij verschuift de groepsperiode, en een
 *      kale PATCH liet een openstaande weekafsluiting onbereikbaar achter. Weigert de RPC, dan stopt de handeling hier en
 *      is er nog niets anders veranderd; andersom hield de beheerder een half opgeslagen scherm over.
 */
export function useOpslaan(ctx: BeheerContext, w: FormulierWaarden) {
  const { groep, meldingen } = ctx;
  const [bezig, setBezig] = useState(false);
  const [huddleVraag, setHuddleVraag] = useState(false);
  const dagVerzet = w.huddledag !== groep.huddle_day;

  async function bewaar() {
    setHuddleVraag(false);
    setBezig(true);
    meldingen.wis();
    if (dagVerzet) {
      const dag = await zetHuddledag(groep, w.huddledag, true);
      if (!dag.ok) {
        setBezig(false);
        meldingen.faal(dag.melding);
        return;
      }
      ctx.bijwerken({ huddle_day: dag.waarde });
    }
    const uitkomst = await wijzigGroep(groep.id, patchVan(w));
    setBezig(false);
    if (!uitkomst.ok) {
      meldingen.faal(uitkomst.melding);
      return;
    }
    ctx.vervang(uitkomst.waarde);
    // ⚠️ Twee meldingen, want er zijn twee handelingen geweest: wie de huddledag verzet heeft, hoort te lezen wat er met
    //    de lopende week gebeurd is.
    meldingen.meld(
      dagVerzet
        ? t('beheer.melding_huddledag', { dag: huddledagLabel(w.huddledag) })
        : t('beheer.melding_opgeslagen'),
    );
  }

  async function slaOp() {
    meldingen.wis();
    await slaOpMetBevestiging(dagVerzet, () => setHuddleVraag(true), bewaar);
  }

  return { bezig, huddleVraag, annuleer: () => setHuddleVraag(false), bewaar, slaOp };
}
