import { useState } from 'react';

import { geefPor } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Button, Caption } from '@/shared/ui';

/**
 * De porknop bij een lid — QS8-928.
 *
 * ⚠️ **De knop leest niets over iemands week.** Hij staat bij elk porbaar lid, ook bij wie al klaar is: een knop die
 *    alleen verschijnt bij wie nog niets deed, zou zelf vertellen wie dat is (domeinregel 7).
 *
 * ⚠️ Niet optimistisch en zonder "verstuurd": de por staat in de app klaar, meer is er niet beloofd.
 */
export function PorKnop({
  groupId,
  userId,
  naam,
  alGepord,
}: {
  readonly groupId: string;
  readonly userId: string;
  readonly naam: string;
  readonly alGepord: boolean;
}) {
  const [bezig, setBezig] = useState(false);
  const [net, setNet] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);

  async function por() {
    setBezig(true);
    setMelding(null);
    const uitkomst = await geefPor(groupId, userId);
    setBezig(false);
    if (uitkomst.gepord) setNet(true);
    else setMelding(uitkomst.melding);
  }

  if (net || alGepord) {
    return <Caption muted={!net}>{t(net ? 'porren.klaar' : 'porren.gepord_vandaag')}</Caption>;
  }

  return (
    <>
      <Button
        variant="secundair"
        block
        disabled={bezig}
        accessibilityLabel={t('porren.knop_label', { naam })}
        onPress={() => void por()}
      >
        {t('porren.knop')}
      </Button>
      {melding === null ? null : <Caption danger>{melding}</Caption>}
    </>
  );
}
