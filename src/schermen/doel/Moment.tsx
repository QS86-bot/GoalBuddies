import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { fetchBadges } from '@/modules/goals';
import { magVieren, useAsync, useVieringenAan, Viering } from '@/shared/ui';

/**
 * Het feestje bij een gehaalde mijlpaal en een afgerond doel — QS8-1066, K08 (besluit Quinten 24-12-2026).
 *
 * Tot dit issue bestonden de teksten `viering.mijlpaal` en `viering.doel` wel, maar toonde geen enkel scherm ze: alleen
 * de goedgekeurde week werd gevierd. Nu viert het doelscherm het moment zelf, één keer per handeling, direct na het
 * afvinken of afronden, en niet bij elk bezoek.
 *
 * ⚠️ **"Je hebt een nieuwe prestatie" alleen als er echt een bij kwam.** De badges van vóór de handeling worden bij het
 *    openen gelezen, en na de handeling nog een keer. Alleen een badge die er vóór niet was, telt. Een vergelijking
 *    op tijd zou de klok van het toestel tegen die van de database zetten, en die lopen niet gelijk. Is de eerste lezing
 *    niet gelukt, dan zeggen we niets: liever een gemiste melding dan een die niet klopt.
 * ⚠️ **Zonder getal**: geen XP, geen punten, geen naam van de badge (K08). Domeinregel 7 speelt hier niet, want het is
 *    je eigen scherm, maar de viering noemt ook voor jezelf alleen het positieve.
 */
export type Moment = 'mijlpaal' | 'doel';

export function useMoment() {
  const { aan } = useVieringenAan();
  const [moment, setMoment] = useState<{ readonly soort: Moment; readonly prestatie: boolean } | null>(null);
  const [ronde, setRonde] = useState(0);
  const { data: bekend } = useAsync(() => fetchBadges(), [ronde]);

  const vier = useCallback(
    (soort: Moment) => {
      if (!magVieren({ aan, alGezien: false })) return;
      setMoment({ soort, prestatie: false });
      if (bekend === undefined) return;
      const voor = new Set(bekend.map((b) => b.badge));
      fetchBadges()
        .then((na) => {
          if (na.some((b) => !voor.has(b.badge))) setMoment({ soort, prestatie: true });
          setRonde((n) => n + 1);
        })
        .catch(() => undefined);
    },
    [aan, bekend],
  );

  return { moment, vier, klaar: () => setMoment(null) };
}

/** Het moment zelf, of niets. */
export function MomentViering({ m }: { readonly m: ReturnType<typeof useMoment> }) {
  const router = useRouter();
  if (m.moment === null) return null;
  return (
    <Viering
      soort={m.moment.soort}
      onKlaar={m.klaar}
      onPrestatie={m.moment.prestatie ? () => router.push('/prestaties') : undefined}
    />
  );
}
