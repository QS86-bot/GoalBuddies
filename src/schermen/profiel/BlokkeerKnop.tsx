import { useState } from 'react';

import { blokkeer } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Bevestiging, bevestigingen, Button, Caption } from '@/shared/ui';

/**
 * De knop "Blokkeren" op een profiel en op een zoekkaart — QS8-1075, besluit Quinten 24-12-2026 (optie c).
 *
 * ⚠️ **Waarom hier en niet alleen in de ledenlijst.** Tot dit issue kon je iemand alleen blokkeren via het
 *    ledenscherm van een groep die je al met hem deelt. Wie je vóór een automatische koppeling wilt weren,
 *    deelt per definitie nog geen groep met je. Deze knop staat op `/mensen/[id]` en op elke zoekkaart; de
 *    `userId` is daar al bekend, dus er komt niets nieuws in beeld.
 *
 * ⚠️ **Bevestigen eerst, en daarna een stille uitkomst.** Dezelfde tekst als in de ledenlijst
 *    (`bevestiging.persoon_blokkeren`): blokkeren zet niemand uit een gedeelde groep, en de ander krijgt geen
 *    bericht. Na het blokkeren verdwijnt de knop en staat er waar je het opheft; de lijst staat onder
 *    Instellingen, bij Privacy en groepen (`Blokkades`, QS8-232).
 *
 * ⚠️ **Wat dit níet doet:** laten zien of iemand al geblokkeerd is. `zoek_mensen()` laat sinds 0449 alleen je
 *    eigen blokkade weg (QS8-1084), dus op een zoekkaart staat nooit iemand die jij al blokkeerde. Wie jou
 *    blokkeerde staat er wel, met deze knop, zodat je kunt terug blokkeren. Daarom zegt de bevestiging sinds
 *    QS8-1094 dat je vindbaar blijft voor wie je blokkeert. Een profiel dat je opnieuw opent, toont de knop gewoon
 *    weer; nog een keer blokkeren is een `on conflict do nothing`.
 */
export function BlokkeerKnop({ userId, naam }: { readonly userId: string; readonly naam: string }) {
  const [stand, setStand] = useState<'dicht' | 'open' | 'klaar'>('dicht');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bevestig() {
    setBezig(true);
    setFout(null);
    const uitkomst = await blokkeer(userId);
    setBezig(false);
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }
    setStand('klaar');
  }

  if (stand === 'klaar') return <Caption accessibilityLiveRegion="polite">{t('melden.blokkeer_klaar')}</Caption>;

  if (stand === 'open') {
    return (
      <Bevestiging
        tekst={bevestigingen().persoonBlokkeren}
        bezig={bezig}
        fout={fout}
        onBevestig={() => void bevestig()}
        onAnnuleer={() => {
          setFout(null);
          setStand('dicht');
        }}
      />
    );
  }

  return (
    <Button
      variant="stil"
      accessibilityLabel={t('melden.blokkeer_kort_label', { naam })}
      onPress={() => setStand('open')}
    >
      {t('melden.blokkeer_kort')}
    </Button>
  );
}
