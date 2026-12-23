import { useState } from 'react';

import { fetchGroepstoestemmingen, zetGroepstoestemming, type Toestemmingsantwoord } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Button, Caption, Card, Knoppenrij, Pictogramknop, Sectie, useAsync } from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

import { ToestemmingUitleg } from './ToestemmingUitleg';

/**
 * De eenmalige vraag per groep — QS8-925 (q2 en q3: elk lid van een bestaande groep, beschermd of open, één keer).
 *
 * ⚠️ Ja en nee wegen even zwaar en niets is voorgekozen: allebei `secundair`. Geen antwoord is geen ja; de kaart blijft
 *    dan staan en de groep ziet niets extra.
 *
 * ⚠️ Een laadfout hier mag het groepsscherm niet leegmaken: alleen deze kaart zegt het.
 */
export function ToestemmingVraag({ groupId }: { readonly groupId: string }) {
  useVolgTaal();
  const { data, error, herlaad } = useAsync(() => fetchGroepstoestemmingen(groupId), [groupId]);
  const { bezig, fout, antwoord } = useAntwoorden(groupId, herlaad);

  if (error !== null) {
    return (
      <Card>
        <Caption danger>{t('toestemming.laden_mislukt')}</Caption>
        <Pictogramknop glyph="refresh" accessibilityLabel={t('toestemming.opnieuw')} onPress={herlaad} />
      </Card>
    );
  }

  const stand = data?.find((r) => r.groupId === groupId);
  if (stand === undefined || !stand.kanVragen || stand.antwoord !== null) return null;

  return (
    <Card>
      <Sectie kop={t('toestemming.titel')}>
        <ToestemmingUitleg altijdInKlassement={stand.altijdInKlassement} />
        <Caption>{t('toestemming.vraag_uitleg')}</Caption>
        {/* Besluit Quinten 23-12-2026: ja en nee staan onder elkaar, als keuzelijst (uitzondering in knoppenrij:controle). */}
        <Button variant="secundair" block busy={bezig === 'ja'} disabled={bezig !== null} onPress={() => void antwoord('ja')}>
          {t('toestemming.ja')}
        </Button>
        <Button variant="secundair" block busy={bezig === 'nee'} disabled={bezig !== null} onPress={() => void antwoord('nee')}>
          {t('toestemming.nee')}
        </Button>
        {fout === null ? null : <Caption danger>{fout}</Caption>}
      </Sectie>
    </Card>
  );
}

function useAntwoorden(groupId: string, klaar: () => void) {
  const [bezig, setBezig] = useState<Toestemmingsantwoord | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  async function antwoord(wat: Toestemmingsantwoord) {
    setBezig(wat);
    setFout(null);
    const uit = await zetGroepstoestemming(groupId, wat, 'vraag');
    setBezig(null);
    if (!uit.ok) {
      setFout(uit.melding);
      return;
    }
    klaar();
  }

  return { bezig, fout, antwoord };
}
