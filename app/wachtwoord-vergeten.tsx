import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { herstelWachttijd, vraagHerstelAan } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Body, Button, Caption, Card, Field, Knoppenrij, Screen } from '@/shared/ui';

/**
 * Een herstelmail aanvragen — QS8-1059. De ingang is de link "Wachtwoord vergeten?"
 * op het inlogscherm.
 *
 * ⚠️ **De bevestiging is altijd dezelfde, en dat is de belofte van dit scherm.** Of
 *    het adres een account heeft, mag hier op geen enkele manier uit af te leiden
 *    zijn: niet uit de tekst, niet uit een fout. De beslissing daarover staat in
 *    `vraagHerstelAan()` en niet hier; dit scherm toont alleen wat die teruggeeft.
 *
 * ⚠️ De knop gaat na een aanvraag zestig seconden op slot (`herstelWachttijd()`),
 *    en de rem leeft in de module, zodat terug en opnieuw openen hem niet opheft.
 */
/** De stand van het formulier, los van het scherm zodat beide onder de vijftig regels blijven (regel 15). */
function useHerstelAanvraag() {
  const [email, setEmail] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<{ melding: string; veld?: 'email' | 'wachtwoord' } | null>(null);
  const [verstuurd, setVerstuurd] = useState(false);
  const [opSlot, setOpSlot] = useState(() => herstelWachttijd() > 0);

  useEffect(() => {
    if (!opSlot) return undefined;
    const klok = setTimeout(() => setOpSlot(false), herstelWachttijd());
    return () => clearTimeout(klok);
  }, [opSlot]);

  async function verzend() {
    setBezig(true);
    setFout(null);
    const uitkomst = await vraagHerstelAan(email);
    if (uitkomst.ok) {
      setVerstuurd(true);
      setOpSlot(true);
    } else {
      setFout({ melding: uitkomst.melding, ...(uitkomst.veld === undefined ? {} : { veld: uitkomst.veld }) });
    }
    setBezig(false);
  }

  return { email, setEmail, bezig, fout, verstuurd, opSlot, verzend };
}

export default function WachtwoordVergeten() {
  useVolgTaal();
  const { email, setEmail, bezig, fout, verstuurd, opSlot, verzend } = useHerstelAanvraag();

  return (
    <Screen title={t('auth.herstel.titel')} eyebrow={t('aanmelden.eyebrow')} terug={{ naar: '/aanmelden' }}>
      <Body muted>{t('auth.herstel.uitleg')}</Body>

      <Card>
        <Field
          label={t('aanmelden.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          textContentType="emailAddress"
          placeholder={t('aanmelden.email_hint')}
          {...(fout?.veld === 'email' ? { error: fout.melding } : {})}
        />

        {fout && fout.veld === undefined ? <Caption danger>{fout.melding}</Caption> : null}
        {verstuurd ? (
          <>
            <Caption muted={false}>{t('auth.herstel.bevestiging')}</Caption>
            <Caption>{t('auth.herstel.geen_mail')}</Caption>
          </>
        ) : null}

        <Knoppenrij>
          <Button symbool="send" variant="primair" busy={bezig} disabled={opSlot} onPress={() => void verzend()}>
            {t('auth.herstel.knop')}
          </Button>
          <Button variant="stil" onPress={() => router.replace('/aanmelden')}>
            {t('auth.herstel.terug_inloggen')}
          </Button>
        </Knoppenrij>
      </Card>
    </Screen>
  );
}
