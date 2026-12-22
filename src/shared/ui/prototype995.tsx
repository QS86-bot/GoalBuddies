/**
 * PROTOTYPE QS8-995: alleen voor de afdrukken, landt niet. De tabellen zoeken op de zichtbare Nederlandse tekst;
 * de echte bouw geeft symbool en toon mee als prop en als sleutel.
 */
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { metDekking, useTheme } from '../theme';
import { pictogramkleurenDonker, pictogramkleurenLicht } from '../theme/pictogramkleuren';
import { luminantie995 } from './prototype995-licht';

export type Glyph = ComponentProps<typeof MaterialCommunityIcons>['name'];
export type Toon = 'merk' | 'groen' | 'blauw' | 'oranje' | 'grijs';

const KOPPEN: Record<string, [Glyph, Toon]> = {
  'Zodat de app je kent': ['comment-question-outline', 'merk'],
  'Je stand': ['chart-line', 'merk'],
  'Wat je tot nu toe gedaan hebt': ['medal-outline', 'merk'],
  'De Dagzet': ['notebook-outline', 'blauw'],
  'De Ketting': ['link-variant', 'merk'],
  'Meldingen': ['bell-outline', 'blauw'],
  'Je statistieken': ['chart-line', 'merk'],
  Prestaties: ['medal-outline', 'merk'],
  'Je prestaties': ['medal-outline', 'merk'],
  'Zo ziet je groep je': ['eye-outline', 'blauw'],
  Organisaties: ['office-building-outline', 'grijs'],
  Uitloggen: ['logout', 'grijs'],
  'Jouw reeks': ['fire', 'merk'],
  'Jouw groep': ['account-group-outline', 'merk'],
  'Wie er meedoen': ['account-multiple-outline', 'merk'],
  'Het klassement': ['trophy-outline', 'merk'],
  'Welke held er langskwam': ['shield-star-outline', 'blauw'],
  'Het gesprek': ['chat-outline', 'blauw'],
  'Je doel delen met deze groep': ['share-variant-outline', 'merk'],
  'Groep dempen': ['bell-off-outline', 'grijs'],
  'Deze groep verlaten': ['logout', 'grijs'],
  'Gedeeld met': ['account-group-outline', 'merk'],
  'Ook delen met': ['account-multiple-plus-outline', 'merk'],
  Deadline: ['calendar-clock', 'blauw'],
  Mijlpalen: ['flag-checkered', 'groen'],
  'Je weekplan': ['calendar-week', 'blauw'],
  Adempauze: ['pause-circle-outline', 'blauw'],
  Afronden: ['check-circle-outline', 'groen'],
  Beloning: ['gift-outline', 'merk'],
  Straf: ['scale-balance', 'grijs'],
  Archiveren: ['archive-outline', 'grijs'],
};

const MENU: Record<string, [Glyph, Toon]> = {
  'tab.vandaag': ['white-balance-sunny', 'merk'],
  'tab.doelen': ['bullseye-arrow', 'groen'],
  'tab.groep': ['account-group-outline', 'blauw'],
  'tab.lijst': ['format-list-checks', 'blauw'],
  'tab.profiel': ['account-circle-outline', 'merk'],
  'tab.instellingen': ['cog-outline', 'grijs'],
};

/** Knoppen die alleen een symbool worden. Wat hier niet staat, houdt zijn tekst. */
const KNOPPEN: Record<string, Glyph> = {
  Afronden: 'check',
  'Bekijk je overzicht': 'view-dashboard-outline',
  'Vragen beantwoorden': 'arrow-right',
  'Niet nu': 'close',
  'Liever zelf invullen': 'pencil-outline',
  'Groep dempen': 'bell-off-outline',
  'Alle klassementen': 'trophy-outline',
  'De weekafsluiting': 'calendar-check',
  'Naar mijn groepen': 'arrow-left',
  'Vraag om te verzetten': 'calendar-edit',
  'Toch niet gehaald': 'undo',
  Gehaald: 'check',
  Weekstappen: 'calendar-week',
  'Adempauze inplannen': 'pause',
  Vastleggen: 'content-save-outline',
  'Klaar, naar mijn overzicht': 'arrow-right',
  'Nieuw doel': 'plus',
  'Een nieuw doel': 'plus',
};

export const knopGlyph = (tekst: unknown): Glyph | undefined => (typeof tekst === 'string' ? KNOPPEN[tekst] : undefined);
export const kopRondje = (kop: unknown) => (typeof kop === 'string' ? KOPPEN[kop] : undefined);
export const menuRondje = (sleutel: string) => MENU[sleutel];

function useToon(toon: Toon): string {
  const theme = useTheme();
  const c = theme.colors;
  const vast = luminantie995(c.bg) > 0.4 ? pictogramkleurenLicht : pictogramkleurenDonker;
  return { merk: c.knop, groen: c.green, blauw: vast.blauwRand, oranje: c.orange, grijs: c.grey }[toon];
}

export function Rondje({ glyph, toon, maat = 30 }: { readonly glyph: Glyph; readonly toon: Toon; readonly maat?: 30 | 44 }) {
  const kleur = useToon(toon);
  return (
    <View aria-hidden style={[styles.rond, { width: maat, height: maat, borderRadius: maat / 2, backgroundColor: metDekking(kleur, 0.16) }]}>
      <MaterialCommunityIcons name={glyph} size={maat === 44 ? 24 : 18} color={kleur} />
    </View>
  );
}

export function MetRondje({ kop, children }: { readonly kop: string; readonly children: ReactNode }) {
  const r = kopRondje(kop);
  return (
    <View style={styles.rij}>
      {r === undefined ? null : <Rondje glyph={r[0]} toon={r[1]} />}
      {children}
    </View>
  );
}

export function Ring({ deel, label }: { readonly deel: number; readonly label: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const r = 21.5;
  const om = 2 * Math.PI * r;
  const procent = Math.floor(deel * 100);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={styles.ring}>
      <Svg width={48} height={48} viewBox="0 0 48 48" style={StyleSheet.absoluteFill}>
        <Circle cx={24} cy={24} r={r} fill="none" stroke={metDekking(c.green, 0.22)} strokeWidth={5} />
        {procent === 0 ? null : (
          <Circle cx={24} cy={24} r={r} fill="none" stroke={c.green} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${om * (procent / 100)} ${om}`} transform="rotate(-90 24 24)" />
        )}
      </Svg>
      <Text style={{ color: c.text, fontSize: 12, fontWeight: '700' }}>{`${procent}%`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rond: { alignItems: 'center', justifyContent: 'center' },
  rij: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ring: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
