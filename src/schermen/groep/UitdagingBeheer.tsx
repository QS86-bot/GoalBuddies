import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  fetchUitdaging,
  startUitdaging,
  stopUitdaging,
  uitdagingseinde,
  UITDAGING_REGELS_MAX,
  uitdagingsstarten,
  type Uitdaging,
} from '@/modules/buddies';
import { opmaaktaal, t } from '@/shared/i18n';
import { schoneVrijeTekst, telTekens } from '@/shared/tekst';
import { space } from '@/shared/theme';
import { now, toonDatum } from '@/shared/time';
import {
  Bevestiging,
  bevestigingen,
  Body,
  Button,
  Caption,
  Card,
  Choice,
  Field,
  Sectie,
  useAsync,
} from '@/shared/ui';

import { useBevestigdeWissel } from './useBevestigdeWissel';

/**
 * Een uitdaging starten of stoppen, in Groepsbeheer — QS8-935.
 *
 * ⚠️ **De knop start niets.** Hij opent het bevestigingsblad; pas "Ja" roept de database aan, en die weigert zonder
 *    `p_bevestigd` (domeinregel 5). De uitdaging raakt álle leden.
 *
 * ⚠️ De poort hieronder is een weergavehint: `start_groepsuitdaging()` (0397) weigert een teamgroep, een automatische
 *    groep en een archief zelf.
 */
interface Groep {
  readonly id: string;
  readonly huddle_day: number;
  readonly tz: string;
  readonly status: string;
  readonly automatisch: boolean;
  readonly organization_id: string | null;
}

/** De lengtes die het scherm aanbiedt; de database staat elke lengte van 4 tot en met 13 weken toe. */
const LENGTES = [4, 6, 8, 10, 13] as const;

export function UitdagingBeheer({ groep }: { readonly groep: Groep }) {
  const mag = groep.organization_id === null && !groep.automatisch && groep.status !== 'archived';
  return mag ? <Inhoud groep={groep} /> : null;
}

function Inhoud({ groep }: { readonly groep: Groep }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchUitdaging(groep.id), [groep.id]);
  // ⚠️ Hier en niet in de twee delen eronder: na een geslaagde start wisselt het formulier voor de stopkaart, en dan
  //    zou de melding met het formulier verdwijnen.
  const wissel = useBevestigdeWissel();

  return (
    <Card>
      <Sectie kop={t('uitdaging.kop')} hulp={t('uitdaging.beheer_uitleg')}>
        {error !== undefined && error !== null ? (
          <>
            <Caption danger>{t('uitdaging.laden_mislukt')}</Caption>
            <Button variant="stil" onPress={herlaad}>
              {t('klassement.opnieuw')}
            </Button>
          </>
        ) : data === undefined ? (
          loading ? <Caption muted>{t('uitdaging.laden')}</Caption> : null
        ) : data.actief === null ? (
          <Starten groep={groep} wissel={wissel} onKlaar={herlaad} />
        ) : (
          <Stoppen groupId={groep.id} actief={data.actief} wissel={wissel} onKlaar={herlaad} />
        )}
        {wissel.melding === null ? null : <Caption>{wissel.melding}</Caption>}
      </Sectie>
    </Card>
  );
}

type Wissel = ReturnType<typeof useBevestigdeWissel>;

const alsDatum = (iso: string) => toonDatum(iso, opmaaktaal());

function useStartkeuze(groep: Groep) {
  const [wanneer, setWanneer] = useState<'lopend' | 'volgend'>('volgend');
  const [weken, setWeken] = useState<number>(6);
  const [regels, setRegels] = useState('');
  // ⚠️ De groepsklok, uit `shared/time` (correctheidsregel 7); de database toetst dezelfde datum opnieuw.
  const starten = uitdagingsstarten(groep, now());
  return { wanneer, setWanneer, weken, setWeken, regels, setRegels, starten, start: starten[wanneer] };
}

type Keuze = ReturnType<typeof useStartkeuze>;

function Starten({ groep, wissel, onKlaar }: { groep: Groep; wissel: Wissel; onKlaar: () => void }) {
  const keuze = useStartkeuze(groep);
  const { start, weken, regels } = keuze;
  const teLang = telTekens(schoneVrijeTekst(regels)) > UITDAGING_REGELS_MAX;

  async function zet() {
    const gelukt = await wissel.bevestig(
      () => startUitdaging(groep.id, { start, weken, regels }, true),
      () => t('uitdaging.gestart'),
    );
    if (gelukt !== null) onKlaar();
  }

  return (
    <View style={styles.blok}>
      <Velden keuze={keuze} vast={wissel.vraag} />
      <Body muted>{t('uitdaging.van_tot', { van: alsDatum(start), tot: alsDatum(uitdagingseinde(start, weken)) })}</Body>
      {wissel.vraag ? (
        <Bevestiging
          tekst={bevestigingen().uitdagingStarten}
          bezig={wissel.bezig}
          fout={wissel.fout}
          onBevestig={() => void zet()}
          onAnnuleer={wissel.annuleer}
        />
      ) : (
        <Button variant="secundair" block disabled={teLang} onPress={wissel.open}>
          {t('uitdaging.start_knop')}
        </Button>
      )}
    </View>
  );
}

/** ⚠️ `vast`: zolang het bevestigingsblad openstaat verandert er niets onder de gebruiker wat hij bevestigt. */
function Velden({ keuze, vast }: { readonly keuze: Keuze; readonly vast: boolean }) {
  const tekens = telTekens(schoneVrijeTekst(keuze.regels));
  return (
    <View style={styles.blok}>
      <Choice
        label={t('uitdaging.wanneer')}
        opties={[
          { waarde: 'volgend', label: t('uitdaging.volgende_week', { datum: alsDatum(keuze.starten.volgend) }) },
          { waarde: 'lopend', label: t('uitdaging.deze_week', { datum: alsDatum(keuze.starten.lopend) }) },
        ]}
        waarde={keuze.wanneer}
        onKies={keuze.setWanneer}
        disabled={vast}
      />
      <Choice
        label={t('uitdaging.hoe_lang')}
        opties={LENGTES.map((n) => ({ waarde: n, label: t('uitdaging.n_weken', { n }) }))}
        waarde={keuze.weken}
        onKies={keuze.setWeken}
        disabled={vast}
      />
      <Field
        label={t('uitdaging.regels_label')}
        hint={t('uitdaging.regels_hint')}
        value={keuze.regels}
        onChangeText={keuze.setRegels}
        editable={!vast}
        multiline
      />
      <Caption danger={tekens > UITDAGING_REGELS_MAX}>{`${tekens}/${UITDAGING_REGELS_MAX}`}</Caption>
      <Caption muted>{t('uitdaging.vaste_zin')}</Caption>
    </View>
  );
}

function Stoppen({
  groupId,
  actief,
  wissel,
  onKlaar,
}: {
  groupId: string;
  actief: Uitdaging;
  wissel: Wissel;
  onKlaar: () => void;
}) {
  async function zet() {
    const gelukt = await wissel.bevestig(
      () => stopUitdaging(groupId, true),
      () => t('uitdaging.gestopt'),
    );
    if (gelukt !== null) onKlaar();
  }

  return (
    <View style={styles.blok}>
      <Body>{t('uitdaging.van_tot', { van: alsDatum(actief.starts_on), tot: alsDatum(actief.ends_on) })}</Body>
      {actief.regels === null ? null : <Body muted>{actief.regels}</Body>}
      <Caption muted>{t('uitdaging.staat_vast')}</Caption>
      {wissel.vraag ? (
        <Bevestiging
          tekst={bevestigingen().uitdagingStoppen}
          bezig={wissel.bezig}
          fout={wissel.fout}
          onBevestig={() => void zet()}
          onAnnuleer={wissel.annuleer}
        />
      ) : (
        <Button variant="secundair" block onPress={wissel.open}>
          {t('uitdaging.stop_knop')}
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ blok: { gap: space.blokGap } });
