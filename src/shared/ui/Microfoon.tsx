import { Sectie } from './Sectie';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { space } from '../theme';

import { Button } from './Button';
import { Card } from './Card';
import { Knoppenrij } from './Knoppenrij';
import { magSpraak, microfoonSleutel, voegAan, type Veldvorm } from './spraakveld';
import { Pictogramknop } from './Pictogramknop';
import { Caption } from './Text';
import { useSpraak } from './useSpraak';
import { useSpraakUitlegGezien } from './voorkeuren';

/**
 * De microfoon naast een vrijetekstveld — QS8-250.
 *
 * ⚠️ **De uitleg is een blok in het scherm en geen `Alert`.** Zelfde reden als
 *    bij `Bevestiging`: een `Alert` gedraagt zich op web anders dan op native,
 *    en dit blok is met een schermlezer gewoon te lezen.
 *
 * ⚠️ **Dit component bedénkt niets.** Het besluit óf hij past, maar de regel
 *    waarop dat besluit rust staat in `spraakveld.ts` — `magSpraak()`,
 *    `voegAan()` en `spraakfoutSleutel()` zijn daar puur en dus te voeden en te
 *    ijken. Hier staat wat er getekend wordt en waar de knip zit; geen enkele
 *    grens wordt hier zelf uitgerekend.
 *
 * ⚠️ **Geen goud op lopende tekst.** `theme/contrast.test.ts` legt vast dat goud
 *    een accent is en geen tekstkleur; de luisterstand is daarom gewone tekst en
 *    geen gekleurde. Dat hij er *staat* is het signaal.
 */

/**
 * De eenmalige mededeling over waar de stem heen gaat.
 *
 * ⚠️ Een eigen component, en niet omdat het mooier staat: `Microfoon` kwam er
 *    anders boven de vijftig regels uit en `regel15:controle` werd daar terecht
 *    rood van. Splitsen is hier bovendien de juiste knip — dit blok heeft zijn
 *    eigen reden van bestaan (beslisdocument §3) en zijn eigen twee knoppen.
 */
function SpraakUitleg({ opAkkoord, opAnnuleer }: {
  readonly opAkkoord: () => void;
  readonly opAnnuleer: () => void;
}) {
  return (
    <Card nested>
      <Sectie kop={t('spraak.uitleg_titel')} hulp={t('spraak.uitleg_body')} hulpNormaal>

        <Knoppenrij>
          <Button variant="secundair" onPress={opAkkoord}>
            {t('spraak.uitleg_akkoord')}
          </Button>
          <Button variant="stil" onPress={opAnnuleer}>
            {t('spraak.uitleg_annuleren')}
          </Button>
        </Knoppenrij>
      </Sectie>
    </Card>
  );
}

interface Props {
  /**
   * De invoerprops van het veld zelf.
   *
   * ⚠️ **Dit component beslist zélf of het van toepassing is**, en dat is een
   *    knip die er eerst niet zat: `Field` deed het, en kwam daarmee boven de
   *    vijftig regels uit. Hier hoort hij ook beter — wie de microfoon kent,
   *    hoort te weten wanneer hij niet past.
   */
  readonly veld: Veldvorm & {
    readonly value?: string | undefined;
    readonly onChangeText?: ((tekst: string) => void) | undefined;
  };
  /** Het label van het veld, zodat een schermlezer weet waar de knop bij hoort. */
  readonly veldlabel: string;
  /** Het invoerveld zelf. De microfoon staat er rechts naast, in één rij (QS8-1042). */
  readonly invoer: React.ReactNode;
  /** Wat direct onder het veld hoort, vóór de knoppen: een teller of een fout. */
  readonly onder?: React.ReactNode;
  /**
   * De knoppen van dit veld, zoals opslaan en annuleren (QS8-1024). Ze staan in een eigen `Knoppenrij` onder het
   * veld; de microfoon staat daar niet meer in, maar naast het veld (QS8-1042).
   */
  readonly knoppen?: React.ReactNode;
}

/**
 * De stand van de microfoon: of hij past, wat er gebeurt bij een druk, en of de uitleg open staat.
 *
 * ⚠️ Een eigen hook voor regel 15: het component tekent, dit beslist.
 */
function useMicrofoon(veld: Props['veld']) {
  // ⚠️ **Aanvullen en niet overschrijven.** `voegAan()` plakt het herkende
  //    fragment achter wat er al staat, zodat wie halverwege een zin de knop
  //    pakt zijn eerste helft terugziet.
  const spraak = useSpraak((herkend) => veld.onChangeText?.(voegAan(veld.value ?? '', herkend)));

  // ⚠️ Geen knop die niets doet: bij een wachtwoord-, e-mail- of getalveld, op
  //    een browser zonder herkenner en op native hoort hier niets te staan.
  const past = magSpraak(veld) && spraak.beschikbaar;

  // ⚠️ `past` gaat mee naar binnen zodat de opslag niet gelezen wordt voor een
  //    knop die er toch niet komt — zie de kop van `useSpraakUitlegGezien`.
  const uitleg = useSpraakUitlegGezien(past);
  const [uitlegOpen, setUitlegOpen] = useState(false);

  function drukken() {
    if (spraak.luistert) {
      spraak.stop();
      return;
    }
    // ⚠️ De uitleg staat vóór de eerste opname, niet erna. Zie
    //    `useSpraakUitlegGezien` voor waarom dit geen privacyverklaring is.
    if (uitleg.gezien) spraak.start();
    else setUitlegOpen(true);
  }

  function akkoord() {
    setUitlegOpen(false);
    uitleg.onthoud();
    spraak.start();
  }

  // ⚠️ En zolang de voorkeur nog laadt ook geen microfoon — anders knippert de uitleg een
  //    frame lang voorbij bij wie hem allang gezien heeft.
  return { toon: past && uitleg.geladen, spraak, uitlegOpen, drukken, akkoord, sluit: () => setUitlegOpen(false) };
}

/**
 * Een veld met de microfoon rechts ernaast — QS8-1042, verzoek van Quinten op 23-12-2026: "dan wil ik de button met
 * microfoontje rechts naast de tekstbalk, dus niet eronder."
 *
 * ⚠️ **De microfoon hoort bij het veld en niet bij de actierij.** Tot dit issue stond hij vooraan in de
 *    `Knoppenrij` onder het veld (QS8-1024), naast Opslaan. Nu staat hij in één rij met het veld, bovenaan uitgelijnd
 *    (gelijk met de eerste regel van een veld van meerdere regels), als losse symboolknop even hoog als een veld van
 *    één regel. De knoppen van het veld staan in hun eigen rij eronder, ook als er maar één is.
 *    `tests/render/microfoon-naast-veld-qs8-1042.test.ts` wordt rood als de microfoon weer onder het veld belandt.
 */
export function Microfoon({ veld, veldlabel, invoer, onder, knoppen }: Props) {
  const m = useMicrofoon(veld);

  return (
    <View style={styles.blok}>
      <View testID="veld-met-microfoon" style={styles.rij}>
        <View style={styles.invoer}>{invoer}</View>
        {!m.toon ? null : (
          <Pictogramknop
            glyph={m.spraak.luistert ? 'stop-circle-outline' : 'microphone'}
            onPress={m.drukken}
            accessibilityLabel={`${t(microfoonSleutel(m.spraak.luistert))}: ${veldlabel}`}
            // ⚠️ Op web een wisselknop (`aria-pressed`) en geen `aria-busy`: dat laatste stelt bij sommige
            //    schermlezers het voorlezen uit, en juist nu wisselt het label. Niet gemeten in een echte
            //    schermlezer. (QS8-803, besluit orchestrator optie A; de knop is sinds QS8-912 een Pictogramknop.)
            // Op native blijft de stand `busy` (QS8-803) en komt `selected` er niet bij; `aria-pressed` is alleen web.
            gekozen={Platform.OS === 'web' ? m.spraak.luistert : undefined}
            bezig={m.spraak.luistert}
            naastVeld
          />
        )}
      </View>

      {onder}
      {!m.toon || !m.spraak.luistert ? null : <Caption>{t('spraak.luistert')}</Caption>}
      {!m.toon || m.spraak.fout === null ? null : <Caption danger>{t(m.spraak.fout)}</Caption>}
      {!m.toon || !m.uitlegOpen ? null : <SpraakUitleg opAkkoord={m.akkoord} opAnnuleer={m.sluit} />}

      {knoppen === undefined ? null : <Knoppenrij>{knoppen}</Knoppenrij>}
    </View>
  );
}

const styles = StyleSheet.create({
  // Dezelfde tussenruimte als in `Field`: dit blok is het onderste deel ervan.
  blok: { alignSelf: 'stretch', gap: 5 },
  // Bovenaan uitgelijnd: bij een veld van meerdere regels staat de microfoon gelijk met de eerste regel, en hij
  // schuift niet mee als het veld groeit.
  rij: { flexDirection: 'row', alignItems: 'flex-start', gap: space.blokGap - 3 },
  invoer: { flex: 1, minWidth: 0 },
});
