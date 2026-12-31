import { router } from 'expo-router';
import { useState } from 'react';

import {
  herstelstand,
  stelNieuwWachtwoordIn,
  useSession,
  VERGETEN_PAD,
  type Herstelstand,
  useHerstelsignaal,
} from '@/modules/auth';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { AsyncView, Body, Button, Caption, Card, Field, Knoppenrij, Screen } from '@/shared/ui';

/**
 * Een nieuw wachtwoord instellen, na de link uit de herstelmail — QS8-1059.
 *
 * ⚠️ **Wat dit scherm toont, beslist `herstelstand()` en niet dit bestand.** Een
 *    verlopen link, geen link en een sessie zonder herstelsignaal zijn drie
 *    gevallen, en alleen het herstelsignaal mét een sessie opent het formulier.
 *    Er is geen renderer in dit project; puur is de beslissing wel te toetsen.
 *
 * ⚠️ Publiek via `PUBLIEKE_WORTELS`: de link levert een sessie op, en de routewacht
 *    mag die niet naar `/` of de onboarding sturen vóór het wachtwoord staat.
 */
/** De kop en tekst per lege stand; `elders` is een link die in een andere browser is aangevraagd (QS8-1099). */
const LEGE_STAND = {
  verlopen: { kop: 'auth.herstel.verlopen_kop', tekst: 'auth.herstel.verlopen_tekst' },
  elders: { kop: 'auth.herstel.elders_kop', tekst: 'auth.herstel.elders_tekst' },
  geen_link: { kop: 'auth.herstel.geen_link_kop', tekst: 'auth.herstel.geen_link_tekst' },
} as const satisfies Record<Exclude<Herstelstand, 'laden' | 'formulier'>, { kop: string; tekst: string }>;

export default function WachtwoordNieuw() {
  useVolgTaal();
  const { session, loading } = useSession();
  // ⚠️ Een hook en geen `useState`: `PASSWORD_RECOVERY` kan komen nadat dit scherm er al staat (QS8-1099).
  const signaal = useHerstelsignaal();
  const stand = herstelstand({ laadt: loading, heeftSessie: session !== null, signaal });

  return (
    <Screen title={t('auth.herstel.nieuw_titel')} eyebrow={t('aanmelden.eyebrow')} terug={{ naar: '/aanmelden' }}>
      <AsyncView<Herstelstand>
        loading={stand === 'laden'}
        error={null}
        data={stand === 'laden' ? undefined : stand}
        isEmpty={(s) => s !== 'formulier'}
        empty={{
          symbool: 'onbekend',
          title: t(LEGE_STAND[stand === 'formulier' || stand === 'laden' ? 'geen_link' : stand].kop),
          body: t(LEGE_STAND[stand === 'formulier' || stand === 'laden' ? 'geen_link' : stand].tekst),
          action: { symbool: 'send', label: t('auth.herstel.nieuwe_link'), onPress: () => router.replace(VERGETEN_PAD) },
        }}
      >
        {() => <Formulier email={session?.user.email ?? null} />}
      </AsyncView>
    </Screen>
  );
}

/**
 * ⚠️ Het adres van de sessie staat erboven (security-review QS8-1059): een link met de
 *    tokens van een ánder account neemt via `detectSessionInUrl` stil die sessie over, en
 *    dan zie je hier tenminste in wiens account je een wachtwoord zet.
 */
function Formulier({ email }: { readonly email: string | null }) {
  const [wachtwoord, setWachtwoord] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<{ melding: string; veld?: 'email' | 'wachtwoord' } | null>(null);
  const [gelukt, setGelukt] = useState(false);

  async function bewaar() {
    setBezig(true);
    setFout(null);
    const uitkomst = await stelNieuwWachtwoordIn(wachtwoord);
    if (uitkomst.ok) setGelukt(true);
    else setFout({ melding: uitkomst.melding, ...(uitkomst.veld === undefined ? {} : { veld: uitkomst.veld }) });
    setBezig(false);
  }

  if (gelukt) {
    return (
      <Card>
        <Body>{t('auth.herstel.gelukt')}</Body>
        <Knoppenrij>
          <Button symbool="arrow-right" variant="primair" onPress={() => router.replace('/')}>
            {t('auth.herstel.naar_app')}
          </Button>
        </Knoppenrij>
      </Card>
    );
  }

  return (
    <Card>
      <Body muted>{t('auth.herstel.nieuw_uitleg')}</Body>
      {email === null ? null : <Caption>{t('auth.herstel.voor_account', { email })}</Caption>}
      <Field
        label={t('auth.herstel.nieuw_label')}
        hint={t('aanmelden.wachtwoord_hint')}
        value={wachtwoord}
        onChangeText={setWachtwoord}
        wachtwoord
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        {...(fout?.veld === 'wachtwoord' ? { error: fout.melding } : {})}
      />
      {fout && fout.veld !== 'wachtwoord' ? <Caption danger>{fout.melding}</Caption> : null}
      <Knoppenrij>
        <Button symbool="content-save-outline" variant="primair" busy={bezig} onPress={() => void bewaar()}>
          {t('auth.herstel.nieuw_knop')}
        </Button>
      </Knoppenrij>
    </Card>
  );
}
