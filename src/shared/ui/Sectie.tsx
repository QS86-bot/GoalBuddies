import { StyleSheet, View } from 'react-native';

import { inspringing, space } from '../theme';

import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Kopregel } from './Kopregel';
import type { Kaartsymbool } from './kaartsymbolen';
import { MetSymbool } from './Symboolrondje';
import { Body, Caption, Sectiekop } from './Text';
import { Toelichting } from './Toelichting';

/**
 * Een sectie in een detailscherm. De hulptekst, de fout, de actie en de lege staat staan op de x van de kop.
 *
 * ⚠️ **Zonder rondje springt de kop niet in** (QS8-1034, besluit Quinten 23-12-2026, optie (a)). Tot dan sprong hij 19
 *    in (36 op een aanraakscherm), zoals `.sectie-titel` in de Status Tracker (QS8-898), terwijl de tekst eronder op de
 *    kaartrand stond: de kop stond dan niet gelijk met zijn eigen tekst. Nu staan kop, hulptekst en tekst op één x.
 *    **Met een rondje** staat het rondje op die x en de kop 36 verder (QS8-996). `tests/browser/kaartkop.test.ts`
 *    meet beide in een browser.
 *
 * ⚠️ De regels eronder springen niet mee: die staan op hun eigen x (`Regel.tsx`), net als in de tracker.
 * ⚠️ Is `leeg` gezet, dan worden `children` niet gerenderd: een sectie is leeg of vol, niet allebei.
 */
interface Props {
  readonly kop: string;
  /**
   * Het rondje links van de kop (QS8-996), op de x van de tekst eronder; de kop en de hulptekst staan 36 verder.
   * Zonder rondje springt niets in (QS8-1034).
   */
  readonly symbool?: Kaartsymbool | undefined;
  readonly hulp?: string | undefined;
  /**
   * De hulptekst op normale grootte (`Body`) in plaats van als bijschrift (`Caption`). Voor een tekst die een
   * consequentie uitlegt voordat de gebruiker bevestigt (domeinregel 5): die wordt nooit kleiner of grijzer
   * (besluit Quinten 14-12, QS8-913). Springt precies zo in als de gewone hulptekst.
   */
  readonly hulpNormaal?: boolean | undefined;
  /**
   * Uitleg achter een i naast de kop (`Toelichting`, QS8-920) in plaats van als hulptekst eronder. ⚠️ Nooit een tekst
   * met een gevolg, en nooit samen met `hulpNormaal`: `tests/beloftes/toelichting.test.ts` bewaakt beide.
   */
  readonly toelichting?: string | undefined;
  /** Een stap bij de hulptekst, op dezelfde x (de coachknop bij een lege lijst mijlpalen). */
  readonly actie?: { readonly label: string; readonly onPress: () => void } | undefined;
  /** Een foutmelding van de sectie zelf (rood, een formulierfout), op dezelfde x als de kop. */
  readonly fout?: string | undefined;
  readonly leeg?:
    | {
        readonly title: string;
        readonly body: string;
        readonly action?: { readonly label: string; readonly onPress: () => void } | undefined;
      }
    | null
    | undefined;
  /** Losse symboolknoppen van deze kaart, rechts in de kop (QS8-1000, keuze 10). */
  readonly acties?: React.ReactNode;
  readonly children?: React.ReactNode;
}

function Kop({ kop, symbool }: Pick<Props, 'kop' | 'symbool'>) {
  if (symbool === undefined) return <Sectiekop>{kop}</Sectiekop>;
  return (
    <MetSymbool symbool={symbool}>
      <Sectiekop>{kop}</Sectiekop>
    </MetSymbool>
  );
}

export function Sectie({ kop, symbool, hulp, hulpNormaal = false, toelichting, fout, actie, leeg, acties, children }: Props) {
  const inspring = symbool === undefined ? 0 : inspringing.grof;
  return (
    <View testID="sectie" style={styles.sectie}>
      {toelichting === undefined ? (
        <View testID="sectie-kop">
          <Kopregel acties={acties}>
            <Kop kop={kop} symbool={symbool} />
          </Kopregel>
        </View>
      ) : (
        <Toelichting
          onderwerp={kop}
          tekst={toelichting}
          kop={<Kop kop={kop} symbool={symbool} />}
          inspring={inspring}
          kopInspring={0}
          acties={acties}
        />
      )}
      {hulp === undefined ? null : (
        <View testID="sectie-hulp" style={{ paddingLeft: inspring }}>
          {hulpNormaal ? <Body>{hulp}</Body> : <Caption>{hulp}</Caption>}
        </View>
      )}
      {fout === undefined ? null : (
        <View testID="sectie-fout" style={{ paddingLeft: inspring }}>
          <Caption danger>{fout}</Caption>
        </View>
      )}
      {actie === undefined ? null : (
        <View testID="sectie-actie" style={[{ paddingLeft: inspring }, styles.actie]}>
          <Button variant="link" onPress={actie.onPress}>
            {actie.label}
          </Button>
        </View>
      )}
      {leeg === null || leeg === undefined ? (
        children
      ) : (
        <View testID="sectie-leeg" style={{ paddingLeft: inspring }}>
          <EmptyState title={leeg.title} body={leeg.body} action={leeg.action} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectie: { gap: space.rij.paddingVertical },
  actie: { alignItems: 'flex-start' },
});
