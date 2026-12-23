import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fetchDeelkeuzes, zetWeekdeling, type Deelkeuze } from '@/modules/completions';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Body, Button, Caption, Card, Pictogramknop, Schakelregel, Subheading, useAsync } from '@/shared/ui';

/**
 * Zelf kiezen of een groep je notitie of foto van deze week ziet — QS8-962.
 *
 * ⚠️ Alles staat uit tot de gebruiker iets aanzet, per groep en per soort. Er is geen "alles delen" en er wordt niets
 *    onthouden voor de volgende week.
 */
type Wat = { readonly notitie: boolean; readonly foto: boolean };
const NIETS: Wat = { notitie: false, foto: false };

/** De keuze in het afrondformulier: blijft op het toestel tot de week is ingediend. */
export function useDeelVooraf(weeklyGoalId: string, open: boolean) {
  const { data, error, herlaad } = useAsync(open ? () => fetchDeelkeuzes(weeklyGoalId) : null, [open, weeklyGoalId]);
  const [gekozen, setGekozen] = useState<Readonly<Record<string, Wat>>>({});

  function kies(groupId: string, wat: Partial<Wat>) {
    setGekozen((oud) => ({ ...oud, [groupId]: { ...NIETS, ...oud[groupId], ...wat } }));
  }

  /** Na het indienen. Geeft een melding als het delen mislukte, anders `null`. */
  async function legVast(er: Wat): Promise<string | null> {
    const delen = Object.entries(gekozen)
      .map(([groupId, w]) => ({ groupId, wat: { notitie: w.notitie && er.notitie, foto: w.foto && er.foto } }))
      .filter(({ wat }) => wat.notitie || wat.foto);
    setGekozen({});
    const uitkomsten = await Promise.all(delen.map((d) => zetWeekdeling(weeklyGoalId, d.groupId, d.wat)));
    return uitkomsten.some((u) => !u.ok) ? t('delen.vooraf_mislukt') : null;
  }

  return { groepen: data, fout: error !== null, herlaad, gekozen, kies, legVast };
}

export function DeelVooraf({
  delen,
  notitie,
  foto,
}: {
  readonly delen: ReturnType<typeof useDeelVooraf>;
  readonly notitie: boolean;
  readonly foto: boolean;
}) {
  if (delen.fout) return <Laadfout opnieuw={delen.herlaad} />;
  // Geen groep waarmee je kunt delen: dan is er in het formulier ook geen vraag.
  if (delen.groepen === null || delen.groepen === undefined || delen.groepen.length === 0) return null;

  return (
    <Card nested>
      <Subheading>{t('delen.kop')}</Subheading>
      <Caption>{t('delen.uitleg')}</Caption>
      <GevoeligeZin groepen={delen.groepen} />
      {delen.groepen.map((g) => (
        <GroepKeuze
          key={g.groupId}
          groep={g}
          zinStaatErAl={toontGevoeligeZin(delen.groepen ?? [])}
          wat={delen.gekozen[g.groupId] ?? NIETS}
          kan={{ notitie, foto }}
          onKies={(wat) => delen.kies(g.groupId, wat)}
        />
      ))}
      {notitie || foto || !delen.groepen.some((g) => g.magDelen) ? null : <Caption>{t('delen.eerst')}</Caption>}
    </Card>
  );
}

/** Achteraf, bij een ingediende week. Laadt pas na de tik: Vandaag toont alle weekdoelen, en dit is per week een verzoek. */
export function DeelLater({ weeklyGoalId }: { readonly weeklyGoalId: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <View style={styles.knop}>
        <Button variant="stil" onPress={() => setOpen(true)}>
          {t('delen.open')}
        </Button>
      </View>
    );
  }
  return <DeelPaneel weeklyGoalId={weeklyGoalId} onDicht={() => setOpen(false)} />;
}

function DeelPaneel({ weeklyGoalId, onDicht }: { readonly weeklyGoalId: string; readonly onDicht: () => void }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchDeelkeuzes(weeklyGoalId), [weeklyGoalId]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  // ⚠️ Geen optimistische stand: "uit" tonen terwijl het intrekken mislukte, is liegen over wie wat ziet.
  async function zet(groep: Deelkeuze, wat: Partial<Wat>) {
    setBezig(true);
    const uit = await zetWeekdeling(weeklyGoalId, groep.groupId, wat, groep.completionId);
    setBezig(false);
    setFout(uit.ok ? null : uit.melding);
    // Ook na een weigering: dan liep dit paneel achter.
    herlaad();
  }

  return (
    <Card nested>
      <Subheading>{t('delen.kop')}</Subheading>
      <Caption>{t('delen.uitleg')}</Caption>
      <GevoeligeZin groepen={data ?? []} />
      {error === null ? null : <Laadfout opnieuw={herlaad} />}
      {loading && !data ? <Caption>{t('algemeen.laden')}</Caption> : null}
      {data?.length === 0 ? <Caption>{t('delen.geen_groep')}</Caption> : null}
      {(data ?? []).map((g) => (
        <GroepKeuze
          key={g.groupId}
          groep={g}
          zinStaatErAl={toontGevoeligeZin(data ?? [])}
          wat={g}
          kan={{ notitie: g.heeftNotitie, foto: g.heeftFoto }}
          bezig={bezig}
          onKies={(wat) => void zet(g, wat)}
        />
      ))}
      {data?.some((g) => g.magDelen && !g.heeftNotitie && !g.heeftFoto) ? <Caption>{t('delen.niets')}</Caption> : null}
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <Caption>{t('delen.terug')}</Caption>
      <View style={styles.knop}>
        <Button variant="stil" onPress={onDicht}>
          {t('delen.dicht')}
        </Button>
      </View>
    </Card>
  );
}

function GroepKeuze({
  groep,
  zinStaatErAl,
  wat,
  kan,
  bezig = false,
  onKies,
}: {
  readonly groep: Deelkeuze;
  /** Staat de gezondheidszin al boven in het blok, dan niet nog een keer (besluit Quinten 23-12-2026, QS8-962). */
  readonly zinStaatErAl: boolean;
  readonly wat: Wat;
  readonly kan: Wat;
  readonly bezig?: boolean;
  /** Alleen de schakelaar die is aangeraakt. */
  readonly onKies: (wat: Partial<Wat>) => void;
}) {
  if (!groep.magDelen) return <Caption>{t('delen.geen_ja', { groep: groep.groepsnaam })}</Caption>;
  if (!groep.bevestigd) {
    const naam = { groep: groep.groepsnaam };
    return <Caption>{zinStaatErAl ? t('delen.niet_bevestigd', naam) : t('delen.niet_bevestigd_met_reden', naam)}</Caption>;
  }
  const nu: Wat = { notitie: wat.notitie && kan.notitie, foto: wat.foto && kan.foto };

  return (
    <View>
      <Body>{t('delen.met', { groep: groep.groepsnaam })}</Body>
      {(['notitie', 'foto'] as const).map((soort) => (
        <Schakelregel
          key={soort}
          aan={nu[soort]}
          disabled={bezig || !kan[soort]}
          label={t(`delen.${soort}_label`, { groep: groep.groepsnaam })}
          onPress={() => onKies({ [soort]: !nu[soort] })}
          eersteRegel="body"
        >
          <Body muted>{t(`delen.${soort}`)}</Body>
        </Schakelregel>
      ))}
    </View>
  );
}

/** Alleen als de eigenaar zelf zei dat dit doel over gezondheid of een verslaving gaat, en er ook iets te delen valt. */
function GevoeligeZin({ groepen }: { readonly groepen: readonly Deelkeuze[] }) {
  return toontGevoeligeZin(groepen) ? <Body>{t('delen.gevoelig')}</Body> : null;
}

function toontGevoeligeZin(groepen: readonly Deelkeuze[]): boolean {
  return groepen.some((g) => g.gevoelig && g.magDelen && g.bevestigd);
}

function Laadfout({ opnieuw }: { readonly opnieuw: () => void }) {
  return (
    <View style={styles.knop}>
      <Caption danger>{t('delen.laden_mislukt')}</Caption>
      <Pictogramknop glyph="refresh" accessibilityLabel={t('delen.opnieuw')} onPress={opnieuw} />
    </View>
  );
}

const styles = StyleSheet.create({
  knop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.blokGap },
});
