import { useEffect } from 'react';

import { heeftNaam, isOnboarded } from './profile';
import { useProfiel } from './ProfielProvider';
import { bestemmingVoor, echteTak, type Bestemming } from './routewacht';
import { useSession } from './SessionProvider';

/**
 * Waar de routewacht heen stuurt, uit sessie, profiel en de huidige route — QS8-793.
 *
 * ⚠️ **Dit stond in `app/_layout.tsx`, en daar is het niet te toetsen** (die laadt
 *    niet onder de render-opstelling, zie `tests/render/scherm.ts`). De fout van
 *    QS8-793 zat precies hier: op de naad tussen wat het profielscherm in de
 *    provider zet en wat de wacht daaruit afleidt. Als hook naast de provider is
 *    die naad te renderen; `src/modules/auth/routewacht-afronden.test.ts` doet dat.
 *
 * ⚠️ Hij beslist alleen; navigeren doet de aanroeper. Wel ruimt hij `naAfronden`
 *    op zodra **de route de onboarding uit is** (of op de vragenlijst staat), anders
 *    stuurt een latere diepe link naar `/onboarding/profiel` in dezelfde sessie weer
 *    naar het eerste doel in plaats van naar `/`.
 *
 * ⚠️ Dat tweede geval bestaat echt: `Uitnodigingswacht` in `app/_layout.tsx`
 *    (`useInstapwacht()`) start op dezelfde overgang naar "afgerond" en navigeert
 *    asynchroon, dus later. Sinds QS8-805 zet het profielscherm bij zo'n instap
 *    geen bestemming (besluit Quinten: eerst de groep); deze opruiming blijft voor
 *    een navigatie die toch de onboarding uit gaat.
 *
 * @param segmenten de uitkomst van `useSegments()`: het eerste en tweede segment tellen.
 * @param pad de uitkomst van `usePathname()`, voor een dynamisch tweede segment (`echteTak()`, QS8-1083).
 */
export function useRoutebestemming(segmenten: readonly string[], pad?: string): Bestemming {
  const { session, loading: sessieLaadt } = useSession();
  const { profiel, loading: profielLaadt, error: profielFout, naAfronden, afrondenVoorbij } =
    useProfiel();
  const [wortel = '', bestandstak = ''] = segmenten;
  const tak = echteTak(wortel, bestandstak, pad);

  const voorbij = wortel !== 'onboarding' || tak === 'vragenlijst';
  useEffect(() => {
    if (naAfronden !== null && voorbij) afrondenVoorbij();
  }, [naAfronden, voorbij, afrondenVoorbij]);

  return bestemmingVoor({
    heeftSessie: session !== null,
    sessieLaadt,
    profielLaadt,
    profielFout,
    isOnboarded: isOnboarded(profiel),
    heeftNaam: heeftNaam(profiel),
    wortel,
    tak,
    naAfronden,
  });
}
