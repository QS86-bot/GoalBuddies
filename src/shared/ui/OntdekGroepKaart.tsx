import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { telTekens } from '../tekst';
import { space } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { CategorieMerk } from './CategorieMerk';
import { Field } from './Field';
import { Knoppenrij } from './Knoppenrij';
import { Body, Caption, Subheading } from './Text';

/**
 * Wat de kaart van één vindbare groep toont, al vertaald.
 *
 * ⚠️ Plat en zonder moduletype, want `shared/ui` kent geen modules. De vertaling
 *    van een `OntdekteGroep` naar deze velden staat in `groepsKaartVan()` in
 *    `src/modules/buddies/ontdekken.ts`, op één plek voor beide schermen.
 */
export interface OntdekGroepKaartGegevens {
  readonly naam: string;
  readonly categorie: string;
  readonly categorieLabel: string;
  readonly omschrijving: string | null;
  readonly leden: number;
  readonly huddledag: string;
  /** Het label van de voertaal, of `null` als de groep er geen opgaf. */
  readonly voertaal: string | null;
}

interface Props {
  readonly groep: OntdekGroepKaartGegevens;
  readonly aangevraagd: boolean;
  /** De dagrem is op. De database weigert sowieso; dit voorkomt de weigering. */
  readonly geblokkeerd: boolean;
  /** Geeft `null` bij succes, anders de melding voor de gebruiker. */
  readonly onVraagAan: (bericht: string) => Promise<string | null>;
  /**
   * Je openstaande aanvraag intrekken (QS8-1028). Geeft `null` bij succes. Zonder deze prop staat er geen knop: het
   * buddyzoekscherm kent je aanvraag na een herstart niet.
   */
  readonly onTrekIn?: (() => Promise<string | null>) | undefined;
}

/**
 * Eén vindbare groep, met de aanvraag in twee stappen.
 *
 * ⚠️⚠️ **Twee stappen, en dat is de belofte van deze kaart** (QS8-643, code-review).
 *    Een aanvraag is niet in te trekken: er is geen RPC die hem terugneemt, en je
 *    naam ligt daarna bij de beheerder van een groep van onbekenden. Eén tik
 *    mag dat dus niet doen. "Vraag lidmaatschap aan" opent het formulier;
 *    "Versturen" verstuurt. Deze kaart stond in `app/groep/ontdek.tsx` en is
 *    hierheen gehaald omdat het buddyzoekscherm een kopie had gemaakt die met
 *    één tik verstuurde.
 *
 * ⚠️ De kaart toont precies de velden uit de kolomlijst van `ontdek_groepen()` en
 *    geen extra. Komt er ooit iets bij, dan begint dat in die functie.
 */
export function OntdekGroepKaart({ groep, aangevraagd, geblokkeerd, onVraagAan, onTrekIn }: Props) {
  const [open, setOpen] = useState(false);
  const [bericht, setBericht] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [klaar, setKlaar] = useState(false);
  const [ingetrokken, setIngetrokken] = useState(false);

  async function verstuur() {
    setBezig(true);
    setFout(null);
    const melding = await onVraagAan(bericht);
    setBezig(false);
    if (melding !== null) {
      setFout(melding);
      return;
    }
    setOpen(false);
    setKlaar(true);
    setIngetrokken(false);
  }

  return (
    <Card>
      <Groepsgegevens groep={groep} />

      {aangevraagd || klaar ? (
        <Verzonden onTrekIn={onTrekIn} onIngetrokken={() => (setKlaar(false), setIngetrokken(true))} />
      ) : open ? (
        <Formulier
          bericht={bericht}
          bezig={bezig}
          onBericht={setBericht}
          onVerstuur={() => void verstuur()}
          onAnnuleer={() => setOpen(false)}
        />
      ) : (
        <>
          {ingetrokken ? <Caption muted={false}>{t('ontdek.ingetrokken')}</Caption> : null}
          <Button variant="secundair" block disabled={geblokkeerd} onPress={() => setOpen(true)}>
            {t('ontdek.aanvragen')}
          </Button>
        </>
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

/** De velden uit de kolomlijst van `ontdek_groepen()`, en geen extra. */
function Groepsgegevens({ groep }: { readonly groep: OntdekGroepKaartGegevens }) {
  return (
    <>
        <Subheading>{groep.naam}</Subheading>

        <View style={styles.merken}>
          <CategorieMerk categorie={groep.categorie} label={groep.categorieLabel} />
        </View>

        {groep.omschrijving === null ? null : <Body>{groep.omschrijving}</Body>}

        <Caption>
          {groep.leden === 1 ? t('ontdek.leden_een') : t('ontdek.leden', { aantal: groep.leden })}
        </Caption>
        <Caption>{t('ontdek.huddledag', { dag: groep.huddledag })}</Caption>
        {groep.voertaal === null ? null : <Caption>{groep.voertaal}</Caption>}
    </>
  );
}

/** De aanvraag staat open; met `onTrekIn` ook de weg terug (QS8-1028). */
function Verzonden({
  onTrekIn,
  onIngetrokken,
}: {
  readonly onTrekIn: (() => Promise<string | null>) | undefined;
  readonly onIngetrokken: () => void;
}) {
  return (
    <>
      <Caption muted={false}>{t('ontdek.verzonden')}</Caption>
      {onTrekIn === undefined ? null : <Intrekken onTrekIn={onTrekIn} onIngetrokken={onIngetrokken} />}
    </>
  );
}

/**
 * Intrekken in twee stappen — QS8-1028 (besluit Quinten 23-12-2026).
 *
 * ⚠️ **Twee stappen, zoals het aanvragen.** Intrekken kost een aanvraag van de dagrem als je opnieuw wilt, dus één
 *    verkeerde tik mag het niet doen. De vraag zegt wat er gebeurt: de beheerder ziet je naam en bericht niet meer.
 */
function Intrekken({
  onTrekIn,
  onIngetrokken,
}: {
  readonly onTrekIn: () => Promise<string | null>;
  readonly onIngetrokken: () => void;
}) {
  const [vraag, setVraag] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function trekIn() {
    setBezig(true);
    setFout(null);
    const melding = await onTrekIn();
    setBezig(false);
    if (melding !== null) {
      setFout(melding);
      return;
    }
    onIngetrokken();
  }

  if (!vraag) {
    return (
      <Button variant="stil" onPress={() => setVraag(true)}>
        {t('ontdek.intrekken')}
      </Button>
    );
  }
  return (
    <>
      <Body>{t('ontdek.intrekken_vraag')}</Body>
      <Knoppenrij>
        <Button variant="secundair" busy={bezig} onPress={() => void trekIn()}>
          {t('ontdek.intrekken_ja')}
        </Button>
        <Button variant="stil" onPress={() => setVraag(false)}>
          {t('ontdek.annuleren')}
        </Button>
      </Knoppenrij>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </>
  );
}

/** De tweede stap: een optioneel bericht, en dan pas versturen. */
function Formulier({
  bericht,
  bezig,
  onBericht,
  onVerstuur,
  onAnnuleer,
}: {
  readonly bericht: string;
  readonly bezig: boolean;
  readonly onBericht: (tekst: string) => void;
  readonly onVerstuur: () => void;
  readonly onAnnuleer: () => void;
}) {
  return (
    <Field
      label={t('ontdek.bericht_label')}
      hint={t('ontdek.bericht_hint')}
      value={bericht}
      onChangeText={onBericht}
      multiline
      // ⚠️ Geteld met `telTekens()` en niet met `.length`: de database telt codepunten en een emoji kost er in UTF-16
      //    twee (CLAUDE.md).
      onderschrift={`${telTekens(bericht)}/280`}
      knoppen={
        <>
          <Button symbool="send" variant="primair" busy={bezig} disabled={telTekens(bericht) > 280} onPress={onVerstuur}>
            {t('ontdek.versturen')}
          </Button>
          <Button variant="stil" onPress={onAnnuleer}>
            {t('ontdek.annuleren')}
          </Button>
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  merken: { flexDirection: 'row', flexWrap: 'wrap', gap: space.blokGap },
});
