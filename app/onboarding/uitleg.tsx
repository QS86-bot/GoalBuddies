import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLinksignaal, useSession } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { radius, space, useTheme } from '@/shared/theme';
import { Body, Button, Card, FloorCeiling, Screen, Subheading, knoppenrij } from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * De uitleg vóór het eerste doel — QS8-26.
 *
 * Vier schermen, altijd over te slaan. Wie doorklikt heeft binnen twee minuten
 * een doel; wie leest snapt de vloer.
 *
 * ⚠️ Scherm 3 is de reden dat deze uitleg bestaat. Vloer en plafond zijn het
 *    minst voor de hand liggende idee in de app, en het enige dat je echt moet
 *    uitleggen. Daarom staat er een échte component en geen plaatje: je ziet
 *    meteen wat je straks te zien krijgt.
 */

interface Stap {
  readonly kop: string;
  readonly tekst: readonly string[];
}

/**
 * De vier stappen.
 *
 * ⚠️ **Een functie en geen constante**, en dat is de eerste valkuil van QS8-115.
 *    Een module-constante met `t()` erin wordt één keer opgebouwd bij het
 *    ímporteren van deze module — vóórdat het profiel geladen is en dus vóórdat
 *    de taal bekend is. Iemand met Engels ingesteld kreeg dan een Nederlandse
 *    onboarding tot hij de app herstartte, zonder dat er iets aan te zien is.
 */
function stappen(): readonly Stap[] {
  return [
    {
      kop: t('onboarding.stap1.kop'),
      tekst: [t('onboarding.stap1.a'), t('onboarding.stap1.b')],
    },
    {
      kop: t('onboarding.stap2.kop'),
      tekst: [t('onboarding.stap2.a'), t('onboarding.stap2.b')],
    },
    {
      kop: t('onboarding.stap3.kop'),
      tekst: [t('onboarding.stap3.a'), t('onboarding.stap3.b'), t('onboarding.stap3.c')],
    },
    {
      kop: t('onboarding.stap4.kop'),
      tekst: [t('onboarding.stap4.a'), t('onboarding.stap4.b')],
    },
  ];
}

export default function Uitleg() {
  useVolgTaal();
  const router = useRouter();
  const theme = useTheme();
  const [stap, setStap] = useState(0);
  // ⚠️ QS8-1070: een verse aanmelding landt na de bevestigingslink altijd hier (de routewacht).
  // ⚠️ **Met het adres van de sessie, en alleen mét een sessie** (security-review QS8-1070). De tekst gaat af op wat
  //    er in de link stond. Stuurt iemand je een link met de tokens van zijn eigen verse account, dan neemt auth-js
  //    die sessie stil over; een kale "je adres is bevestigd" zei dan "klopt" op het moment dat je je doelen begint
  //    in te vullen. Met het adres erbij zie je dat het niet het jouwe is. Zelfde reden als het adres op
  //    `/wachtwoord-nieuw` (QS8-1059); de rij in `docs/ENGINEER-REVIEW.md` over de login-CSRF.
  const linkBevestigd = useLinksignaal('bevestigd');
  const email = useSession().session?.user.email;
  const bevestigd = linkBevestigd && email !== undefined && email !== '' ? email : null;

  // ⚠️ Bij elke render opnieuw opgebouwd, en dat is geen verspilling maar de
  //    hele reden dat `stappen()` een functie is: zo volgt de tekst de taal.
  const alle = stappen();
  const huidig = alle[stap];
  const laatste = stap === alle.length - 1;

  function verder() {
    if (laatste) router.replace('/onboarding/profiel');
    else setStap((n) => n + 1);
  }

  /**
   * Een stap terug — QS8-438.
   *
   * ⚠️ **Raakt alleen `stap` en niets anders**, en dat is de vorm die
   *    criterium 3 van dat issue vraagt: teruggaan mag nooit weggooien wat je
   *    al ingevuld had. Hier is niets in te vullen, maar de vorm is dezelfde
   *    als in `vragenlijst.tsx` — en die is de maat, want dáár staan wél
   *    antwoorden in een eigen state waar de stapovergang niet aan komt.
   */
  function vorige() {
    setStap((n) => Math.max(0, n - 1));
  }

  return (
    <Screen
      title={huidig?.kop ?? ''}
      eyebrow={t('onboarding.stap_van', { nu: stap + 1, totaal: alle.length })}
    >
      <View style={styles.balk} accessibilityRole="progressbar">
        {alle.map((_, i) => (
          <View
            key={i}
            style={[
              styles.segment,
              { backgroundColor: i <= stap ? theme.colors.accent : theme.colors.panelDark },
            ]}
          />
        ))}
      </View>

      {bevestigd === null ? null : (
        <Card nested>
          <Body>{t('auth.link.bevestigd', { email: bevestigd })}</Body>
        </Card>
      )}

      <Card>
        {(huidig?.tekst ?? []).map((regel) => (
          <Body key={regel} muted>
            {regel}
          </Body>
        ))}

        {stap === 2 ? (
          <View style={styles.voorbeeld}>
            <Subheading>{t('onboarding.zo_ziet_eruit')}</Subheading>
            <FloorCeiling
              title={t('onboarding.voorbeeld_titel')}
              floorText={t('onboarding.voorbeeld_vloer')}
              ceilingText={t('onboarding.voorbeeld_plafond')}
              status="approved"
              achieved="floor"
              viewer="owner"
            />
          </View>
        ) : null}
      </Card>

      <View style={styles.knoppen}>
        <Button variant="primair" onPress={verder}>
          {laatste ? t('onboarding.aan_de_slag') : t('onboarding.verder')}
        </Button>

        {/*
          ⚠️ Op stap 0 is er geen vorige, en dan staat de knop uit en niet weg (QS8-1024, MC 2a van Quinten): een
             pijl aan de rand blijft staan, zodat "Overslaan" op elke stap op dezelfde plek staat. Tot dat issue
             stond hier dat een knop die niets doet erger is dan geen knop.
        */}
        <Button symbool="arrow-left" variant="stil" disabled={stap === 0} onPress={vorige}>
          {t('onboarding.vorige')}
        </Button>

        {/*
          ⚠️ Niet op de laatste stap (QS8-1061, punt 12): daar doet "Aan de slag" precies hetzelfde, en twee knoppen
             met één uitkomst laten de gebruiker raden wat het verschil is.
        */}
        {laatste ? null : (
          <Button variant="stil" onPress={() => router.replace('/onboarding/profiel')}>
            {t('onboarding.overslaan')}
          </Button>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  balk: { flexDirection: 'row', gap: 5 },
  segment: { flex: 1, height: 3, borderRadius: radius.sm },
  voorbeeld: { gap: 7, paddingTop: space.blokGap - 4 },
  // ⚠️ Gestapeld sinds QS8-438 en niet meer op een rij: er staan nu drie
  //    knoppen, en drie tekstlabels naast elkaar passen niet op een smalle
  //    telefoon. Zelfde vorm als `vragenlijst.tsx`, dat de maat is.
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
});
