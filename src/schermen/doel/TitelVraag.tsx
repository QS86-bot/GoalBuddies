import type { DoelGroep } from '@/modules/buddies';
import type { GevoeligAntwoord } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Caption } from '@/shared/ui';

import { GevoeligKeuzeVeld, type GevoeligKeuze } from './GevoeligheidsVraag';

/**
 * De gezondheidsvraag opnieuw, omdat de titel verandert — QS8-980.
 *
 * ⚠️ Staat het doel in een groep, dan ziet die de nieuwe titel meteen. Dat staat er bij een "ja" vóór de knop.
 */
export function TitelVraag({
  vorig,
  groepen,
  waarde,
  onKies,
}: {
  readonly vorig: Exclude<GevoeligAntwoord, 'ja'>;
  readonly groepen: readonly DoelGroep[];
  readonly waarde: GevoeligKeuze;
  readonly onKies: (keuze: GevoeligKeuze) => void;
}) {
  return (
    <>
      <GevoeligKeuzeVeld waarde={waarde} onKies={onKies} hint={t(`titelvraag.uitleg_${vorig}`)} />
      {waarde === 'ja' ? <TitelGroepen groepen={groepen} /> : null}
    </>
  );
}

/** Welke groepen de nieuwe titel zien. Staat er ook bij een "ja" dat blijft: de bevestiging per groep vervalt dan (0395). */
export function TitelGroepen({ groepen }: { readonly groepen: readonly DoelGroep[] }) {
  if (groepen.length === 0) return null;
  const namen = groepen.map((g) => g.name).join(', ');
  return <Caption>{t('titelvraag.groepen', { groepen: namen })}</Caption>;
}
