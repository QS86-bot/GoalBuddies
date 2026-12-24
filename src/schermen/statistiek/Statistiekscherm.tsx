import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { opmaaktaal, t, tAantal } from '@/shared/i18n';
import { radius, space, useTheme } from '@/shared/theme';
import { toonDatumLang } from '@/shared/time';
import { Arcering, AsyncView, Body, Caption, Card, Choice, Sectie, Toelichting } from '@/shared/ui';

import { PERIODES, type Periode } from './periode-vorm';
import type { Weekcel } from './weekkalender-vorm';
import { DAGDELEN, type Dagdeelstand } from './tijdstip-vorm';
import { standVoor, useStatistiek, type Statistiek } from './useStatistiek';

/**
 * Je statistieken — QS8-749. Alleen voor jezelf (patroon V7): geen groep, geen percentage,
 * geen punten, geen Dagzet. Een week zonder voltooiing is een open, rustige vorm en geen
 * verwijt (domeinregel 7); wat het scherm toont leest alleen jouw eigen rijen.
 */
export function Statistiekscherm() {
  const [periode, setPeriode] = useState<Periode>('30');
  const { afstand } = useTheme();
  const router = useRouter();
  const { herlaad, ...ruw } = useStatistiek(periode);
  const { data, loading, error } = standVoor(periode, ruw);

  return (
    <View style={{ gap: afstand.l }}>
      <Card>
        <Choice
          label={t('statistiek.periode_kop')}
          opties={PERIODES.map((waarde) => ({ waarde, label: t(`statistiek.periode_${waarde}`) }))}
          waarde={periode}
          onKies={setPeriode}
        />
      </Card>
      <AsyncView
        loading={loading}
        error={error}
        data={data}
        isEmpty={(s) => !s.weken.some((w) => w.staat === 'actief')}
        onRetry={herlaad}
        empty={{
          symbool: 'statistiek', title: t('statistiek.leeg_titel'),
          body: t('statistiek.leeg_tekst'),
          action: { symbool: 'arrow-right', label: t('statistiek.leeg_actie'), onPress: () => router.push('/') },
        }}
      >
        {(s) => <Inhoud s={s} />}
      </AsyncView>
    </View>
  );
}

function Inhoud({ s }: { readonly s: Statistiek }) {
  return (
    <>
      <Card>
        <Sectie kop={t('statistiek.weken_kop')} toelichting={t('statistiek.weken_uitleg')}>
          <Weekkalender weken={s.weken} />
          <Legenda />
        </Sectie>
      </Card>
      <Card>
        <Sectie kop={t('statistiek.tijdstip_kop')} toelichting={t('statistiek.tijdstip_uitleg')}>
          <Tijdstippen stand={s.tijdstippen} />
        </Sectie>
      </Card>
      {s.afgekapt ? <Toelichting onderwerp={t('statistiek.tijdstip_kop')} tekst={t('statistiek.afgekapt')} /> : null}
      <Caption>{t('statistiek.privacy')}</Caption>
    </>
  );
}

function Weekkalender({ weken }: { readonly weken: readonly Weekcel[] }) {
  return (
    <View style={styles.raster} accessibilityRole="list" accessibilityLabel={t('statistiek.weken_kop')}>
      {weken.map((week) => (
        <Week key={week.start} week={week} />
      ))}
    </View>
  );
}

/** De zin per staat. Een expliciete tabel: de sleutel van een beschermde week heet niet `_beschermd`, want die naam is voor groepszichtbaarheid. */
const WEEKSTAAT_TEKST = {
  actief: 'statistiek.week_actief',
  beschermd: 'statistiek.week_met_pauze',
  rustig: 'statistiek.week_rustig',
} as const;

function Week({ week }: { readonly week: Weekcel }) {
  const datum = toonDatumLang(week.start, opmaaktaal());
  const label = weekLabel(week, datum, t(WEEKSTAAT_TEKST[week.staat]));

  // ⚠️ Vorm en niet alleen kleur: actief is een gevuld vlak, beschermd een vierkant met lijnen, rustig een kleine
  //    open cirkel. De huidige week heeft in elke staat een dikke rand.
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label} style={styles.cel}>
      <Tegel week={week} />
    </View>
  );
}

function Tegel({ week }: { readonly week: Weekcel }) {
  const theme = useTheme();
  const rand = {
    borderColor: week.isHuidig ? theme.colors.accent : week.staat === 'beschermd' ? theme.roles.beschermd : theme.colors.border,
    borderWidth: week.isHuidig ? 3 : 1.5,
  };
  if (week.staat === 'beschermd') {
    return (
      <View style={[styles.gevuld, styles.beschermd, rand]}>
        <Arcering maat={TEGEL} kleur={theme.roles.beschermd} />
      </View>
    );
  }
  const actief = week.staat === 'actief';
  return (
    <View style={[actief ? styles.gevuld : styles.open, rand, { backgroundColor: actief ? theme.roles.progress : 'transparent' }]} />
  );
}

function weekLabel(week: Weekcel, datum: string, staat: string): string {
  if (!week.isHuidig) return t('statistiek.week', { datum, staat });
  return week.staat === 'rustig' ? t('statistiek.week_loopt', { datum }) : t('statistiek.week_huidig', { datum, staat });
}

function Legenda() {
  return (
    <View style={styles.legenda}>
      <Toelichting onderwerp={t('statistiek.weken_kop')} tekst={t('statistiek.legenda_actief')} />
      <Caption>{t('statistiek.legenda_pauze')}</Caption>
      <Caption>{t('statistiek.legenda_rustig')}</Caption>
    </View>
  );
}

function Tijdstippen({ stand }: { readonly stand: readonly Dagdeelstand[] }) {
  const theme = useTheme();
  const meeste = Math.max(1, ...stand.map((d) => d.aantal));
  return (
    <View style={styles.tijdstippen}>
      {DAGDELEN.map((dagdeel) => {
        const aantal = stand.find((d) => d.dagdeel === dagdeel)?.aantal ?? 0; // vast: vier dagdelen
        const naam = t(`statistiek.dagdeel_${dagdeel}`);
        return (
          <View
            key={dagdeel}
            accessible
            accessibilityRole="text"
            accessibilityLabel={tAantal('statistiek.dagdeel_regel', aantal, { naam })}
            style={styles.tijdRegel}
          >
            <Body>{naam}</Body>
            <View style={styles.balkSpoor}>
              <View style={{ flex: aantal, height: 10, borderRadius: radius.pill, backgroundColor: theme.roles.progress }} />
              <View style={{ flex: meeste - aantal }} />
            </View>
            <Caption>{String(aantal)}</Caption>
          </View>
        );
      })}
    </View>
  );
}

/** De zijde van een tegel in px; de arcering vult hem en een rand komt erbuiten. */
const TEGEL = 20;

const styles = StyleSheet.create({
  raster: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cel: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  gevuld: { width: TEGEL, height: TEGEL, borderRadius: radius.sm },
  beschermd: { overflow: 'hidden', backgroundColor: 'transparent' },
  open: { width: 10, height: 10, borderRadius: radius.pill },
  legenda: { gap: 2 },
  tijdstippen: { gap: space.blokGap - 4 },
  tijdRegel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balkSpoor: { flex: 1, flexDirection: 'row' },
});
