import { useEffect, useState } from 'react';

import { bevestigWachttijd, opnieuwVersturen } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { Body, Button, Caption, Card, Knoppenrij, Screen } from '@/shared/ui';

/**
 * "Check je inbox." — QS8-1063 (K13 A). Staat in plaats van het formulier zolang de bevestigingslink niet
 * geopend is.
 *
 * ⚠️ De beslissing wat een antwoord van de server betekent staat in `opnieuwVersturen()` en niet hier.
 */
function useOpnieuwVersturen(email: string) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [gedaan, setGedaan] = useState(false);
  const [opSlot, setOpSlot] = useState(() => bevestigWachttijd() > 0);

  useEffect(() => {
    if (!opSlot) return undefined;
    const klok = setTimeout(() => setOpSlot(false), bevestigWachttijd());
    return () => clearTimeout(klok);
  }, [opSlot]);

  async function verstuur() {
    setBezig(true);
    setFout(null);
    setGedaan(false);
    const uitkomst = await opnieuwVersturen(email);
    if (uitkomst.ok) {
      setGedaan(true);
      setOpSlot(true);
    } else {
      setFout(uitkomst.melding);
    }
    setBezig(false);
  }

  return { bezig, fout, gedaan, opSlot, verstuur };
}

export function Inboxstand({ email, onAnderAdres }: { readonly email: string; readonly onAnderAdres: () => void }) {
  const { bezig, fout, gedaan, opSlot, verstuur } = useOpnieuwVersturen(email);

  return (
    <Screen title={t('auth.inbox.kop')} eyebrow={t('aanmelden.eyebrow')} terug={{ naar: '/welkom' }}>
      <Card>
        <Body>{t('auth.inbox.tekst', { email })}</Body>

        {fout === null ? null : <Caption danger>{fout}</Caption>}
        {gedaan ? <Caption muted={false}>{t('auth.inbox.opnieuw_gedaan')}</Caption> : null}

        <Knoppenrij>
          <Button variant="secundair" busy={bezig} disabled={opSlot} onPress={() => void verstuur()}>
            {t('auth.inbox.opnieuw')}
          </Button>
          <Button variant="stil" onPress={onAnderAdres}>
            {t('auth.inbox.ander_adres')}
          </Button>
        </Knoppenrij>
      </Card>
    </Screen>
  );
}
