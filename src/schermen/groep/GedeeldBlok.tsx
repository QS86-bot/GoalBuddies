import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useProfiel } from '@/modules/auth';
import { fetchGedeeld, zetWeekdeling, type GedeeldePagina, type GedeeldItem } from '@/modules/completions';
import { t, taal } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { toonKlokDatum } from '@/shared/time';
import { AsyncView, Avatar, Body, Button, Caption, Card, Foto, Sectie, useAsync } from '@/shared/ui';

/**
 * Wat leden zelf deelden: een notitie of foto van een goedgekeurde week — QS8-962.
 *
 * ⚠️ Er staat nooit wie níets deelde, en er is geen aantal. De database beslist wat hierin staat (`gedeeld_in_groep()`).
 */
export function GedeeldBlok({ groupId, userId }: { readonly groupId: string; readonly userId: string }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchGedeeld(groupId), [groupId]);
  return (
    <Card>
      <Sectie symbool="gesprek" kop={t('delen.blok_kop')} hulp={t('delen.blok_uitleg')}>
        <AsyncView
          loading={loading}
          error={error}
          data={data}
          isEmpty={() => false}
          onRetry={herlaad}
          empty={{ title: t('delen.blok_kop'), body: t('delen.blok_leeg') }}
        >
          {(eerste) => (
            <Lijst
              key={eerste.items.map((i) => i.weeklyGoalId).join()}
              eerste={eerste}
              groupId={groupId}
              userId={userId}
            />
          )}
        </AsyncView>
      </Sectie>
    </Card>
  );
}

/** De eerste pagina plus wat erbij geladen is. Een ingetrokken item gaat hier weg, ook als het op een latere pagina stond. */
function Lijst({
  eerste,
  groupId,
  userId,
}: {
  readonly eerste: GedeeldePagina;
  readonly groupId: string;
  readonly userId: string;
}) {
  const [{ items, meer }, setStand] = useState(eerste);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(false);

  async function laadMeer() {
    setBezig(true);
    try {
      const volgende = await fetchGedeeld(groupId, items[items.length - 1] ?? null);
      setStand({ items: [...items, ...volgende.items], meer: volgende.meer });
      setFout(false);
    } catch {
      // `fetchGedeeld()` heeft de fout al gemeld; hier alleen de zin erbij.
      setFout(true);
    }
    setBezig(false);
  }

  function haalWeg(id: string) {
    setStand((s) => ({ ...s, items: s.items.filter((i) => i.weeklyGoalId !== id) }));
  }

  if (items.length === 0) return <Caption>{t('delen.blok_leeg')}</Caption>;
  return (
    <View style={styles.lijst}>
      {items.map((i) => (
        <Item key={i.weeklyGoalId} item={i} groupId={groupId} vanMij={i.userId === userId} onWeg={() => haalWeg(i.weeklyGoalId)} />
      ))}
      {fout ? <Caption danger>{t('delen.blok_mislukt')}</Caption> : null}
      {meer ? (
        <Button symbool="chevron-down" variant="secundair" busy={bezig} onPress={() => void laadMeer()}>
          {t('delen.meer_laden')}
        </Button>
      ) : null}
    </View>
  );
}

function Item({
  item,
  groupId,
  vanMij,
  onWeg,
}: {
  readonly item: GedeeldItem;
  readonly groupId: string;
  readonly vanMij: boolean;
  readonly onWeg: () => void;
}) {
  const { profiel } = useProfiel();
  return (
    <View style={styles.item}>
      <View style={styles.kop}>
        <Avatar name={item.naam} url={item.avatarUrl} />
        <View style={styles.naam}>
          <Body>{item.naam}</Body>
          <Caption>{item.titel}</Caption>
          {profiel ? <Caption>{toonKlokDatum(item.gedeeldOp, profiel.tz, taal())}</Caption> : null}
        </View>
      </View>
      {item.notitie === null ? null : (
        <Card nested>
          <Body muted>&ldquo;{item.notitie}&rdquo;</Body>
        </Card>
      )}
      {item.heeftFoto ? (
        <Foto
          url={item.fotoUrl}
          beschrijving={t('delen.foto_beeld', { naam: item.naam })}
          laadtekst={t('delen.foto_laden')}
          afwezigtekst={t('delen.foto_weg')}
        />
      ) : null}
      {vanMij ? <StopDelen item={item} groupId={groupId} onWeg={onWeg} /> : null}
    </View>
  );
}

function StopDelen({ item, groupId, onWeg }: { readonly item: GedeeldItem; readonly groupId: string; readonly onWeg: () => void }) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function stop() {
    setBezig(true);
    const uit = await zetWeekdeling(item.weeklyGoalId, groupId, { notitie: false, foto: false });
    setBezig(false);
    setFout(uit.ok ? null : uit.melding);
    if (uit.ok) onWeg();
  }

  return (
    <View style={styles.kop}>
      <Button
        variant="stil"
        busy={bezig}
        accessibilityLabel={t('delen.stop_label', { titel: item.titel })}
        onPress={() => void stop()}
      >
        {t('delen.stop')}
      </Button>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </View>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  item: { gap: space.blokGap - 4 },
  kop: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap - 3 },
  naam: { flex: 1 },
});
