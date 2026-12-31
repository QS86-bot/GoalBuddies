import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import {
  andereModus,
  beginModus,
  oauthProviders,
  signInWithEmail,
  signInWithOAuth,
  signUpWithEmail,
  type Aanmeldmodus,
  type OAuthProvider,
  useLinksignaal,
  VERGETEN_PAD,
} from '@/modules/auth';
import { clientEnv } from '@/lib/env';
import { proefplanSleutel } from '@/modules/goals';
import { useGroepVanUitnodiging } from '@/schermen/uitnodiging';
import { t } from '@/shared/i18n';
import { Body, Button, Caption, Card, Field, Screen, Subheading, Sectie, knoppenrij, Knoppenrij } from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';
import { Inboxstand, Werkingang } from '@/schermen/aanmelden';

/**
 * Aanmelden en inloggen. Eén scherm, want twee schermen betekent dat iemand op
 * het verkeerde begint en terug moet.
 *
 * ⚠️ De foutmelding bij een verkeerde combinatie is bewust één melding voor
 *    "onbekend adres" en "verkeerd wachtwoord" (zie `modules/auth/api.ts`). Twee
 *    aparte meldingen vertellen een aanvaller welke adressen een account hebben.
 *
 * ⚠️ **Waar dit scherm op opent, staat niet hier maar in `aanmeldmodus.ts`**
 *    (QS8-248). Er is geen renderer in dit project, dus een beslissing die in een
 *    `useState` blijft zitten is niet te toetsen — zelfde reden als
 *    `routewacht.ts`. Zet hier dus nooit een modus met de hand neer; dan gaat de
 *    grendel in `tests/beloftes/aanmeldscherm.test.ts` rood, en terecht.
 */
export default function Aanmelden() {
  useVolgTaal();
  const parameters = useLocalSearchParams();
  const [modus, setModus] = useState<Aanmeldmodus>(() => beginModus(parameters));

  // Eén afgeleide, zodat de rest van dit scherm leest zoals het altijd las.
  const nieuw = modus === 'aanmelden';
  // QS8-1066, K10: kom je via een uitnodiging, dan zegt de kop bij welke groep je zo binnen bent.
  const groep = useGroepVanUitnodiging();

  const [email, setEmail] = useState('');
  const [wachtwoord, setWachtwoord] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<{ melding: string; veld?: 'email' | 'wachtwoord' } | null>(null);
  // Het adres waar de bevestigingslink heen ging; dan staat de inboxstand er in plaats van het formulier.
  const [inbox, setInbox] = useState<string | null>(null);
  // ⚠️ QS8-1070: wie hier via een link uit een mail binnenkomt die niet meer werkt, hoort dat te lezen. "Bevestigd"
  //    staat hier met opzet niet: na een geslaagde link is er een sessie en kom je hier niet; zonder sessie zou het
  //    alleen nog op gezag van een (vervalste) link gelden (security-review QS8-1070).
  const linkMislukt = useLinksignaal('mislukt');
  const linkElders = useLinksignaal('elders');
  // Leeg zolang de Google-provider uitstaat (QS8-25): zie `oauth-aanbod.ts`.
  const providers = oauthProviders(clientEnv().oauthGoogle);

  async function verzend() {
    setBezig(true);
    setFout(null);

    const uitkomst = nieuw
      ? await signUpWithEmail({ email, wachtwoord }, proefplanSleutel())
      : await signInWithEmail({ email, wachtwoord });

    if (!uitkomst.ok) {
      setFout({
        melding: uitkomst.melding,
        ...(uitkomst.veld === undefined ? {} : { veld: uitkomst.veld }),
      });
    } else if ('bevestigen' in uitkomst && uitkomst.bevestigen) {
      // Staat e-mailbevestiging aan, dan is er nog geen sessie en gebeurt er
      // zichtbaar niets. Dat moet je zeggen, anders lijkt de knop stuk.
      setInbox(email.trim());
    }

    setBezig(false);
  }

  async function metProvider(provider: OAuthProvider) {
    setFout(null);
    const uitkomst = await signInWithOAuth(provider);
    if (!uitkomst.ok) setFout({ melding: uitkomst.melding });
  }

  if (inbox !== null) return <Inboxstand email={inbox} onAnderAdres={() => setInbox(null)} />;

  return (
    <Screen
      title={nieuw ? t('aanmelden.titel_nieuw') : t('aanmelden.titel_terug')}
      eyebrow={t('aanmelden.eyebrow')}
      terug={{ naar: '/welkom' }}
    >
      {linkMislukt || linkElders ? (
        <Card nested>
          <Body>{t(linkMislukt ? 'auth.link.mislukt' : 'auth.link.elders')}</Body>
        </Card>
      ) : null}

      {groep !== null ? (
        <Body>{t('aanmelden.nog_een_stap', { groep })}</Body>
      ) : proefplanSleutel() === null ? (
        <Body muted>{t('aanmelden.positionering')}</Body>
      ) : (
        <Card nested>
          <Sectie kop={t('proefplan.aanmelden_kop')}>
            <Body muted>{t('proefplan.aanmelden_tekst')}</Body>
          </Sectie>
        </Card>
      )}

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

        <Field
          label={t('aanmelden.wachtwoord')}
          {...(nieuw ? { hint: t('aanmelden.wachtwoord_hint') } : {})}
          value={wachtwoord}
          onChangeText={setWachtwoord}
          wachtwoord
          autoCapitalize="none"
          autoComplete={nieuw ? 'new-password' : 'current-password'}
          textContentType={nieuw ? 'newPassword' : 'password'}
          {...(fout?.veld === 'wachtwoord' ? { error: fout.melding } : {})}
        />

        {fout && fout.veld === undefined ? <Caption danger>{fout.melding}</Caption> : null}

        <Knoppenrij>
          <Button symbool={nieuw ? 'account-outline' : 'arrow-right'} variant="primair" busy={bezig} onPress={() => void verzend()}>
            {nieuw ? t('aanmelden.knop_nieuw') : t('aanmelden.knop_inloggen')}
          </Button>

          {nieuw ? null : (
            // QS8-1059: alleen in de inlogmodus, want wie een account maakt heeft nog geen wachtwoord om te vergeten.
            <Button variant="stil" onPress={() => router.push(VERGETEN_PAD)}>
              {t('auth.herstel.vergeten_link')}
            </Button>
          )}

          <Button
            variant="stil"
            onPress={() => {
              setModus(andereModus);
              setFout(null);
            }}
          >
            {nieuw ? t('aanmelden.heb_al_account') : t('aanmelden.ben_nieuw')}
          </Button>
        </Knoppenrij>
      </Card>

      <Button variant="stil" block onPress={() => router.push('/proefplan')}>
        {t('aanmelden.proef_ingang')}
      </Button>

      <Werkingang />

      {providers.length === 0 ? null : (
        <Card nested>
          <Subheading>{t('aanmelden.bestaand_account')}</Subheading>
          {Platform.OS === 'web' ? (
            <View style={styles.providers}>
              {providers.map((provider) => (
                <Button key={provider} onPress={() => void metProvider(provider)}>
                  Google
                </Button>
              ))}
            </View>
          ) : (
            // Eerlijk zijn is hier beter dan een knop die niets doet: op native
            // heeft dit expo-web-browser nodig (QS8-197).
            <Body muted>{t('aanmelden.alleen_browser')}</Body>
          )}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  providers: knoppenrij,
});
