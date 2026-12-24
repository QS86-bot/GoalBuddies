import { useState } from 'react';
import { View } from 'react-native';

import {
  fetchPrivacystanden,
  PRIVACY_ZICHTBAAR,
  privacyregels,
  samenvattingVoor,
  type GroepPrivacy,
  type Privacystand,
} from '@/modules/buddies';
import { t, type Sleutel } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { AsyncView, Body, Button, Caption, Card, Sectie, useAsync } from '@/shared/ui';

/**
 * "Je groep ziet" en "Je groep ziet nooit" — QS8-1066, K09 (besluit Quinten 24-12-2026).
 *
 * ⚠️ Wat er staat, kiest `privacyregels()` uit de stand die de server geeft, en elke regel staat onder een RLS-toets
 *    (`tests/rls/privacyregels.test.ts`). Dit bestand tekent alleen. Een zin hier met de hand toevoegen is een bewering
 *    zonder toets.
 */
export function PrivacyLijst({ stand }: { readonly stand: Privacystand }) {
  const { ziet, nooit } = privacyregels(stand);
  return (
    <View style={{ gap: space.blokGap }} testID="privacy-lijst">
      <Lijst kop={t('privacy.kop_ziet')} regels={ziet} />
      <Lijst kop={t('privacy.kop_nooit')} regels={nooit} />
    </View>
  );
}

/** Eén lijst: hoogstens zes regels, de rest achter "Alles tonen". */
function Lijst({ kop, regels }: { readonly kop: string; readonly regels: readonly Sleutel[] }) {
  const [alles, setAlles] = useState(false);
  const teVeel = regels.length > PRIVACY_ZICHTBAAR;
  const getoond = alles || !teVeel ? regels : regels.slice(0, PRIVACY_ZICHTBAAR);
  return (
    <Sectie kop={kop}>
      {getoond.map((s) => (
        <Body key={s} muted>
          {t(s)}
        </Body>
      ))}
      {teVeel ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Button variant="link" onPress={() => setAlles((a) => !a)}>
            {alles ? t('privacy.minder_tonen') : t('privacy.alles_tonen')}
          </Button>
        </View>
      ) : null}
    </Sectie>
  );
}

/** De ene regel per groep, en de hele lijst achter "Wat ziet de groep precies?". */
function GroepRegel({ g, metNaam }: { readonly g: GroepPrivacy; readonly metNaam: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.blokGap - 8 }}>
      {metNaam ? <Body>{g.naam}</Body> : null}
      <Caption>{t(samenvattingVoor(g.stand))}</Caption>
      {open ? (
        <PrivacyLijst stand={g.stand} />
      ) : (
        <View style={{ alignItems: 'flex-start' }}>
          <Button variant="link" onPress={() => setOpen(true)} accessibilityLabel={`${t('uitnodiging.wat_ziet_de_groep')} ${g.naam}`}>
            {t('uitnodiging.wat_ziet_de_groep')}
          </Button>
        </View>
      )}
    </View>
  );
}

/**
 * Wat elke groep van je ziet, op de privacyinstellingen — QS8-1066, K09: één regel per groep.
 *
 * ⚠️ Met een laad-, fout- én lege staat (regel 16). Een storing toont geen lijst: "ziet nooit" beloven zonder de stand te
 *    kennen is erger dan niets tonen.
 */
export function PrivacyOverzicht({ groupId }: { readonly groupId?: string }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchPrivacystanden(groupId), [groupId]);
  const enkel = groupId !== undefined;
  return (
    <Card nested>
      <Sectie kop={enkel ? t('privacy.deze_groep_kop') : t('privacy.groepen_kop')}>
        <AsyncView
          loading={loading}
          error={error}
          data={data}
          isEmpty={(d) => d.length === 0}
          onRetry={herlaad}
          empty={{ symbool: 'mensen', title: t('privacy.groepen_kop'), body: t('privacy.groepen_leeg') }}
        >
          {(groepen) => (
            <View style={{ gap: space.blokGap }}>
              {groepen.map((g) => (
                <GroepRegel key={g.groupId} g={g} metNaam={!enkel} />
              ))}
            </View>
          )}
        </AsyncView>
      </Sectie>
    </Card>
  );
}
