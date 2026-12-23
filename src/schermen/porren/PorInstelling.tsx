import { useState } from 'react';

import { fetchPorrenUit, zetPorrenUit } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { AsyncView, Caption, Card, Schakelregel, Sectie, useAsync } from '@/shared/ui';

/**
 * "Niet porren" — QS8-928, besluit Quinten 22-12-2026. Voor iedereen, los van blokkeren en van je ja.
 *
 * ⚠️ Geen optimistic update: "niemand kan je porren" tonen terwijl opslaan mislukte, is een belofte die niet geldt.
 */
export function PorInstelling() {
  const { data, loading, error, herlaad } = useAsync(() => fetchPorrenUit(), []);

  return (
    <Card>
      <Sectie kop={t('porren.instelling_titel')} hulp={t('porren.instelling_uitleg')} hulpNormaal>
        <AsyncView
          loading={loading}
          error={error}
          data={data}
          isEmpty={() => false}
          onRetry={herlaad}
          empty={{ title: t('porren.instelling_titel'), body: t('porren.instelling_laden_mislukt') }}
        >
          {(uit) => <Keuze beginstand={uit} />}
        </AsyncView>
      </Sectie>
    </Card>
  );
}

function Keuze({ beginstand }: { readonly beginstand: boolean }) {
  const [uit, setUit] = useState(beginstand);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function wissel() {
    setBezig(true);
    setFout(null);
    try {
      await zetPorrenUit(!uit);
      setUit(!uit);
    } catch (e) {
      setFout(e instanceof Error ? e.message : t('porren.mislukt'));
    } finally {
      setBezig(false);
    }
  }

  return (
    <>
      {/* QS8-1030 (batch M): de schakelaar staat rechts, op de regel van de stand. */}
      <Schakelregel
        aan={uit}
        disabled={bezig}
        label={t('porren.instelling_schakel')}
        onPress={() => void wissel()}
        eersteRegel="caption"
      >
        <Caption>{t(uit ? 'porren.instelling_aan' : 'porren.instelling_uit')}</Caption>
      </Schakelregel>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </>
  );
}
