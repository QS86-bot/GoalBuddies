import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { reportError } from '@/lib/observability';
import {
  fetchGroep,
  goedkeuringPoort,
  leesGoedkeuringVerplicht,
  zetGroepsgoedkeuring,
  type GoedkeuringGroep,
  type GoedkeuringPoort,
} from '@/modules/buddies';
import { t, type Sleutel } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { bevestigingen, Bevestiging, Caption, Card, Schakelaar, Sectie } from '@/shared/ui';

import { useBevestigdeWissel } from './useBevestigdeWissel';

/**
 * De schakelaar "goedkeuring door een buddy" in Groepsbeheer — QS8-926 (B66), migratie 0367.
 *
 * ⚠️ **De schakelaar springt niet zelf om**, om dezelfde reden als bij `KlassementSchakelaar`: een tik opent het
 *    bevestigingsblad en roept niets aan. Uitzetten verandert voor álle leden wanneer een week telt (domeinregel 5 en 10),
 *    dus de uitleg wordt gelezen vóór de handeling. De database weigert zonder `p_bevestigd` en is de grens.
 *
 * ⚠️ **Geen optimistische update.** Na een geslaagde wissel leest dit onderdeel de groep terug en toont wat de database
 *    nu heeft; het antwoord van de RPC is alleen de terugval als dat teruglezen mislukt.
 *
 * ⚠️ Een teamgroep, een automatisch gevormde groep en een vindbare groep vragen altijd goedkeuring (CHECK's van 0367). De
 *    schakelaar staat daar uitgeschakeld mét de reden, en een gewoon lid ziet niets: de poort is `goedkeuringPoort()`.
 */
interface Props {
  readonly groep: GoedkeuringGroep & { readonly id: string };
  /** Is de kijker actief beheerder van déze groep? Een weergavehint; de database beslist. */
  readonly beheerder: boolean;
}

const VASTE_REDEN: Readonly<Record<Exclude<GoedkeuringPoort, 'verborgen' | 'schakelbaar'>, Sleutel>> = {
  team: 'goedkeuring.teamgroep',
  automatisch: 'goedkeuring.automatisch',
  vindbaar: 'goedkeuring.vindbaar',
};

export function GoedkeuringSchakelaar({ groep, beheerder }: Props) {
  const wissel = useBevestigdeWissel();
  const [stand, setStand] = useState(() => leesGoedkeuringVerplicht(groep));
  const poort = goedkeuringPoort(groep, beheerder);

  if (poort === 'verborgen') return null;

  const vast = poort !== 'schakelbaar';

  async function zet() {
    const nieuw = await wissel.bevestig(
      () => zetGroepsgoedkeuring(groep.id, !stand, true),
      (waarde) => (waarde ? t('goedkeuring.melding_aan') : t('goedkeuring.melding_uit')),
    );
    // Slaagt of mislukt de wissel (`unchanged`: een andere beheerder was je voor): in beide gevallen is de database de
    // bron en niet het antwoord dat we net kregen.
    await leesGoedkeuringTerug(groep.id, setStand, nieuw);
  }

  const teksten = bevestigingen();
  const tekst = stand ? teksten.goedkeuringUitzetten : teksten.goedkeuringAanzetten;

  return (
    <Card>
      <View style={styles.rij}>
        <View style={styles.tekst}>
          <Sectie
            kop={t('goedkeuring.beheer_titel')}
            hulp={vast ? t(VASTE_REDEN[poort]) : stand ? t('goedkeuring.beheer_aan') : t('goedkeuring.beheer_uit')}
          />
        </View>
        <Schakelaar
          aan={stand}
          label={t('goedkeuring.beheer_label')}
          disabled={vast || wissel.bezig}
          onPress={wissel.open}
        />
      </View>

      {wissel.vraag ? (
        <Bevestiging
          tekst={tekst}
          bezig={wissel.bezig}
          fout={wissel.fout}
          onBevestig={() => void zet()}
          onAnnuleer={wissel.annuleer}
        />
      ) : null}

      {!wissel.vraag && wissel.fout !== null ? <Caption danger>{wissel.fout}</Caption> : null}
      {wissel.melding === null ? null : <Caption>{wissel.melding}</Caption>}
    </Card>
  );
}

const styles = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap },
  tekst: { flex: 1, minWidth: 0, gap: 4 },
});

/**
 * Leest de stand van goedkeuring terug uit de database.
 *
 * ⚠️ `terugval` is wat de RPC antwoordde, of `null` bij een mislukte wissel. Lukt het teruglezen niet, dan blijft de
 *    schakelaar op zijn stand staan (of op het antwoord van de RPC); een fout hier gaat naar `reportError` en niet naar
 *    de gebruiker, want de wissel zelf is dan al beslist.
 */
async function leesGoedkeuringTerug(
  groupId: string,
  zetStand: (verplicht: boolean) => void,
  terugval: boolean | null,
): Promise<void> {
  try {
    const groep = await fetchGroep(groupId);
    if (groep !== null) {
      zetStand(leesGoedkeuringVerplicht(groep));
      return;
    }
  } catch (e: unknown) {
    reportError(e, 'groep.beheer.goedkeuring_terug');
  }
  if (terugval !== null) zetStand(terugval);
}
