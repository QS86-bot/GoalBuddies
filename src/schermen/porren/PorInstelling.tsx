import { useState } from 'react';

import { fetchPorrenUit, zetPorrenUit } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { AsyncView, Caption, Card, Schakelregel, Sectie, useAsync } from '@/shared/ui';

/**
 * "Porren van groepsgenoten" — QS8-928, besluit Quinten 22-12-2026. Voor iedereen, los van blokkeren en van je ja.
 *
 * ⚠️ QS8-1066 (K41): de schakelaar zegt nu wat er aan staat, niet wat er uit staat. De opslag blijft `por_uit`
 *    (aan = porren mag = geen rij), dus de stand op het scherm is `!uit`. Gedrag en standaard veranderen niet.
 *
 * ⚠️ Geen optimistic update: "niemand kan je porren" tonen terwijl opslaan mislukte, is een belofte die niet geldt.
 */
export function PorInstelling() {
  const { data, loading, error, herlaad } = useAsync(() => fetchPorrenUit(), []);

  return (
    <Card>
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
      <Schakelregel
        aan={!uit}
        disabled={bezig}
        label={t('porren.instelling_schakel')}
        onPress={() => void wissel()}
        eersteRegel="sectiekop"
      >
        <Sectie kop={t('porren.instelling_titel')} hulp={t('porren.instelling_uitleg')} hulpNormaal />
        <Caption>{t(uit ? 'porren.instelling_aan' : 'porren.instelling_uit')}</Caption>
      </Schakelregel>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </>
  );
}
