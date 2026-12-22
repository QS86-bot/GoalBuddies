import { useEffect, useState } from 'react';

import { fetchBeoordelingen, volgBeoordelingen } from './approvals';

import type { Beoordeelstand } from '../../shared/standen';

const LEEG: Beoordeelstand = { aantal: 0, mislukt: false };

/**
 * Hoeveel voltooiingen er op jouw oordeel wachten, live — QS8-148.
 *
 * ⚠️ **Waarom dit een hook in de module is en geen code in het scherm.** De
 *    kaart hangt sinds QS8-148 op twee tabbladen. Zou elk scherm zijn eigen
 *    telling en zijn eigen abonnement opzetten, dan zijn dat twee lijsten die
 *    hetzelfde horen te zeggen — de fout van 0032/0034 — én twee realtime-kanalen
 *    voor dezelfde vraag.
 *
 * ⚠️ **Falen is hier niet stil, en dat is met opzet.** `mislukt` gaat aan in
 *    plaats van dat de telling op nul valt. Nul en onbekend zien er in de UI
 *    identiek uit als je dat verschil weggooit, en dan verdwijnt de kaart precies
 *    wanneer iemand hem nodig heeft. Wat de kaart daar vervolgens mee doet, staat
 *    in `toonBeoordeelkaart()`.
 *
 * ⚠️ Het abonnement staat in een eigen effect met alleen het account als dependency:
 *    het hoort één keer per account opgezet te worden en niet bij elke telling opnieuw.
 *    De telling volgt het account ook: een tabblad blijft gemount na uitloggen (QS8-940). Dezelfde
 *    val als bij `useAsync` en `useVertrekwacht` — een verse pijlfunctie in de
 *    lijst registreert elke render opnieuw.
 */
export function useTeBeoordelen(userId: string | null): Beoordeelstand {
  // ⚠️ Van wie de telling is staat erbij: zo ziet B nooit even de telling van A (security-review QS8-940).
  const [stand, setStand] = useState<Beoordeelstand & { readonly van: string | null }>({ ...LEEG, van: null });
  const [ronde, setRonde] = useState(0);

  useEffect(() => {
    if (userId === null) return;
    let levend = true;

    fetchBeoordelingen()
      .then((wachtrij) => {
        if (!levend) return;
        setStand({ aantal: wachtrij.totaal, mislukt: false, van: userId });
      })
      .catch(() => {
        if (levend) setStand((oud) => ({ aantal: oud.van === userId ? oud.aantal : 0, mislukt: true, van: userId }));
      });

    return () => {
      levend = false;
    };
  }, [userId, ronde]);

  useEffect(() => volgBeoordelingen(userId, () => setRonde((n) => n + 1)), [userId]);

  return stand.van === userId ? { aantal: stand.aantal, mislukt: stand.mislukt } : LEEG;
}
