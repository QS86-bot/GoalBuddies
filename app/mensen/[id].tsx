import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/modules/auth';
import {
  fetchProfielDoelen,
  fetchProfielGroepen,
  fetchProfielVanLid,
  fetchProfielWeekdoelen,
  isEigenTab,
  profielTabs,
  type GedeeldeGroep,
  type LidProfiel,
  type ProfielDoel,
  type ProfielTab,
  type ProfielWeekdoel,
} from '@/modules/buddies';
import { BlokkeerKnop, DezeWeek } from '@/schermen/profiel';
import { NodigUit } from '@/schermen/uitnodigen';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import {
  AsyncView,
  Avatar,
  Button,
  Caption,
  Card,
  Choice,
  MilestoneProgress,
  Screen,
  Regel,
  Regellijst,
  Subheading,
  useAsync,
  Kopregel,
  Toelichting,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Het profiel van een groepsgenoot, met tabs — QS8-750, migratie 0308.
 *
 * ⚠️⚠️ **Dit scherm beslist niets over wie wat mag zien.** De drie RPC's geven
 *    nul rijen aan wie geen groep met de persoon deelt, en nooit meer kolommen
 *    dan de tabs tonen. `ikZelf` bepaalt alleen welke tabs er zijn.
 *
 * ⚠️ **Statistieken en prestaties bestaan voor een ander niet** — `profielTabs(false)`
 *    bevat ze niet, ze zijn dus geen verborgen tab maar afwezig. Voor jezelf
 *    openen ze de eigen schermen; die lezen de sessie en negeren parameters.
 *
 * ⚠️ Bij een doel staan titel, vloer en plafond van de lopende week, alleen van wie ja zei (QS8-960, 0373). Staat er niets,
 *    dan zegt het scherm daar ook niets over: "geen weekdoel" zou verraden wie nee zei.
 *
 * ⚠️ Geen reeks, punten, datums of weekstatus op dit scherm, ook in een open
 *    groep: een lijst met een gat is een gemiste week (domeinregel 7).
 */
export default function LidProfielScherm() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useSession();
  const ikZelf = id !== undefined && id === userId;
  const [tab, setTab] = useState<ProfielTab>('voltooiingen');

  const kop = useAsync(id ? () => fetchProfielVanLid(id) : null, [id]);
  const tabs = profielTabs(ikZelf);
  const actief = tabs.includes(tab) ? tab : 'voltooiingen';

  return (
    <Screen
      title={ikZelf ? t('profiel_ander.titel_zelf') : t('profiel_ander.titel')}
      eyebrow={ikZelf ? t('profiel_ander.eyebrow_zelf') : t('profiel_ander.eyebrow')}
      terug={{ naar: '/' }}
    >
      <AsyncView
        loading={kop.loading}
        error={kop.error}
        data={kop.data ?? undefined}
        isEmpty={() => kop.data === null}
        onRetry={kop.herlaad}
        empty={{
          symbool: 'onbekend', title: t('profiel_ander.niet_beschikbaar_titel'),
          body: t('profiel_ander.niet_beschikbaar_tekst'),
        }}
      >
        {(profiel) => (
          <View style={styles.lijst}>
            <Kop profiel={profiel} ikZelf={ikZelf} />
            <Choice
              label={t('profiel_ander.tabs_label')}
              opties={tabs.map((w) => ({ waarde: w, label: t(`profiel_ander.tab_${w}`) }))}
              waarde={actief}
              onKies={setTab}
              subtiel
              altijdKnoppen
            />
            {id === undefined ? null : <TabInhoud tab={actief} id={id} />}
          </View>
        )}
      </AsyncView>
      {/* Buiten de staat hierboven: wie je via Zoeken vond, deelt nog geen groep en heeft geen profiel. */}
      {id && userId && !ikZelf ? <NodigUit key={id} ontvanger={id} /> : null}
    </Screen>
  );
}

function Kop({ profiel, ikZelf }: { readonly profiel: LidProfiel; readonly ikZelf: boolean }) {
  return (
    <Card>
      <View style={styles.kop}>
        <Avatar name={profiel.naam} url={profiel.avatarUrl} size={48} />
        <Subheading>{profiel.naam}</Subheading>
      </View>
      <Toelichting
        onderwerp={profiel.naam}
        tekst={ikZelf ? t('profiel_ander.uitleg_zelf') : t('profiel_ander.uitleg_ander')}
      />
      {/* QS8-1075: blokkeren vanaf het profiel van een groepsgenoot. Nooit op je eigen profiel; de RPC weigert dat ook (`self`). */}
      {ikZelf ? null : <BlokkeerKnop userId={profiel.userId} naam={profiel.naam} />}
    </Card>
  );
}

function TabInhoud({ tab, id }: { readonly tab: ProfielTab; readonly id: string }) {
  if (isEigenTab(tab)) return <EigenTab tab={tab} />;
  return tab === 'groepen' ? <GroepenTab id={id} /> : <VoltooiingenTab id={id} />;
}

function EigenTab({ tab }: { readonly tab: ProfielTab }) {
  const router = useRouter();
  return (
    <Card>
      <Kopregel acties={<Button symbool="arrow-right" onPress={() => router.push(tab === 'statistieken' ? '/statistiek' : '/prestaties')}>{t('profiel_ander.eigen_tab_open')}</Button>}>
        <Caption>{t('profiel_ander.eigen_tab_uitleg')}</Caption>
      </Kopregel>
    </Card>
  );
}

function VoltooiingenTab({ id }: { readonly id: string }) {
  const { data, loading, error, herlaad } = useAsync(
    async () => {
      const [doelen, weekdoelen] = await Promise.all([fetchProfielDoelen(id), fetchProfielWeekdoelen(id)]);
      return { rijen: doelen.rijen, weekdoelen };
    },
    [id],
  );
  return (
    <AsyncView
      loading={loading}
      error={error}
      data={data?.rijen}
      isEmpty={(rijen) => rijen.length === 0}
      onRetry={herlaad}
      empty={{
        symbool: 'doelen', title: t('profiel_ander.leeg_doelen_titel'),
        body: t('profiel_ander.leeg_doelen_tekst'),
      }}
    >
      {(rijen) => (
        <View style={styles.lijst}>
          <Card>
            <Regellijst>
              {rijen.map((doel) => (
                <DoelRegel
                  key={doel.goalId}
                  doel={doel}
                  weekdoelen={data?.weekdoelen.filter((w) => w.goalId === doel.goalId) ?? []}
                />
              ))}
            </Regellijst>
          </Card>
        </View>
      )}
    </AsyncView>
  );
}

function DoelRegel({ doel, weekdoelen }: {
  readonly doel: ProfielDoel;
  readonly weekdoelen: readonly ProfielWeekdoel[];
}) {
  return (
    <Regel
      markering={{ soort: 'leeg' }}
      titel={doel.titel}
      meta={doel.voltooid ? <Caption muted={false}>{t('profiel_ander.voltooid')}</Caption> : undefined}
    >
      <MilestoneProgress
        done={doel.voltooid ? doel.mijlpalenTotaal : doel.mijlpalenKlaar}
        total={doel.mijlpalenTotaal}
      />
      <DezeWeek weekdoelen={weekdoelen} />
    </Regel>
  );
}

function GroepenTab({ id }: { readonly id: string }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchProfielGroepen(id), [id]);
  return (
    <AsyncView
      loading={loading}
      error={error}
      data={data}
      isEmpty={(rijen: readonly GedeeldeGroep[]) => rijen.length === 0}
      onRetry={herlaad}
      empty={{
        symbool: 'mensen', title: t('profiel_ander.leeg_groepen_titel'),
        body: t('profiel_ander.leeg_groepen_tekst'),
      }}
    >
      {(rijen) => (
        <View style={styles.lijst}>
          <Card>
            <Regellijst>
              {rijen.map((g) => (
                <Regel key={g.groupId} markering={{ soort: 'leeg' }} titel={g.naam} />
              ))}
            </Regellijst>
          </Card>
        </View>
      )}
    </AsyncView>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  kop: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap },
});
