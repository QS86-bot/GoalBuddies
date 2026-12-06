import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { opmaaktaal, t } from '../i18n';
import { space, useTheme } from '../theme';
import { toonMoment } from '../time';

import { Bevestiging } from './Bevestiging';
import { Button } from './Button';
import { Body, Caption } from './Text';

/**
 * Het aanbod om een weekpas achteraf in te zetten — QS8-827, besluit ⚑6/7 van QS8-756.
 *
 * ⚠️ **Privé, net als `Weekpas`.** Dit aanbod bestaat alleen na een gemiste week, dus het verraadt die week. Het hoort
 *    in het weekpasblok van de eigenaar en nergens anders; er is geen groepsvariant. De bevestiging zegt dat ook met
 *    zoveel woorden ("Je groep ziet hier niets van"), want het is wat iemand zich op dat moment afvraagt.
 *
 * ⚠️ **Dit component weet niets van de database.** `shared/ui` importeert geen modules: het scherm geeft `zetIn` mee
 *    en die geeft `null` terug bij succes of de melding van de database. Het component beslist alleen over de vorm:
 *    aanbod, bevestigen (in het scherm, geen dialoogvenster), bezig, en de fout onder de knop.
 *
 * ⚠️ **De toon is rustig.** Geen rood en geen alarm: er staat wat er gebeurt, wat het kost ("het punt blijft eraf",
 *    domeinregel 10) en tot wanneer het kan. De tweede knop verwijst naar de adempauze achteraf, want die zet het punt
 *    wél terug, en wie er even niet was heeft daar meer aan.
 */

export interface WeekpasAanbod {
  /** `venster_tot` als tijdstempel. */
  readonly tot: string;
  /** De tijdzone van de gebruiker, voor het moment waarop het venster sluit. */
  readonly tz: string;
  /** De reeks die de pas beschermt, in weken. Nul laat een zin zonder getal zien. */
  readonly reeks: number;
  /** `null` bij succes, anders de melding die onder de bevestiging komt. */
  readonly zetIn: () => Promise<string | null>;
  /** Na een geslaagde inzet: het scherm laadt opnieuw. */
  readonly onKlaar: () => void;
  /** Naar het doel, waar de adempauze achteraf staat. */
  readonly onOpenDoel: () => void;
}

interface Props {
  readonly aanbod: WeekpasAanbod;
  /** De voorraad vóór het inzetten; de bevestiging zegt wat er daarna over is. */
  readonly voorraad: number;
}

function aanbodTekst(reeks: number): string {
  if (reeks <= 0) return t('weekpas.achteraf_zonder_reeks');
  return reeks === 1 ? t('weekpas.achteraf_reeks_een') : t('weekpas.achteraf_reeks_meer', { n: reeks });
}

function bevestigTekst(reeks: number, voorraad: number) {
  const over = voorraad - 1;
  const na =
    over <= 0
      ? t('weekpas.achteraf_na_nul')
      : t('weekpas.achteraf_na_over', { wat: over === 1 ? t('weekpas.een') : t('weekpas.meer', { n: over }) });
  const reekszin = reeks > 0 ? t('weekpas.achteraf_bevestig_reeks') : t('weekpas.achteraf_bevestig_zonder_reeks');
  return {
    titel: t('weekpas.achteraf_bevestig_titel'),
    uitleg: `${reekszin} ${t('weekpas.achteraf_punt_eraf')} ${na}`,
    bevestig: t('weekpas.achteraf_bevestig_knop'),
  };
}

/**
 * Het inzetten zelf: bezig, fout en de vlag die het aanbod na een geslaagde inzet verbergt.
 *
 * ⚠️ Na een geslaagde inzet is het aanbod weg tot de herlading er is; anders blijft de knop even staan en kan hij een
 *    tweede keer worden aangeraakt.
 */
function useInzetten(aanbod: WeekpasAanbod) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [ingezet, setIngezet] = useState(false);

  async function zetIn() {
    setBezig(true);
    setFout(null);
    try {
      const melding = await aanbod.zetIn();
      if (melding !== null) {
        setFout(melding);
        return;
      }
      setIngezet(true);
      aanbod.onKlaar();
    } catch {
      setFout(t('weekpas.achteraf_mislukt'));
    } finally {
      setBezig(false);
    }
  }

  return { bezig, fout, ingezet, zetIn, wisFout: () => setFout(null) };
}

function Aanbod({ aanbod, onZetIn }: { readonly aanbod: WeekpasAanbod; readonly onZetIn: () => void }) {
  const theme = useTheme();

  return (
    <View style={[styles.blok, styles.aanbod, { borderColor: theme.roles.brand }]}>
      <Body>{aanbodTekst(aanbod.reeks)}</Body>
      <Caption>
        {t('weekpas.achteraf_punt_eraf')}{' '}
        {t('weekpas.achteraf_tot', { moment: toonMoment(aanbod.tot, aanbod.tz, opmaaktaal()) })}
      </Caption>
      <View style={styles.knoppen}>
        <Button variant="secundair" onPress={onZetIn}>
          {t('weekpas.achteraf_knop')}
        </Button>
      </View>
      <Caption>{t('weekpas.achteraf_adempauze_uitleg')}</Caption>
      <View style={styles.knoppen}>
        <Button variant="stil" onPress={aanbod.onOpenDoel}>
          {t('weekpas.achteraf_adempauze_knop')}
        </Button>
      </View>
    </View>
  );
}

export function WeekpasAchteraf({ aanbod, voorraad }: Props) {
  const [bevestigen, setBevestigen] = useState(false);
  const inzetten = useInzetten(aanbod);

  if (inzetten.ingezet) return null;

  if (!bevestigen) return <Aanbod aanbod={aanbod} onZetIn={() => setBevestigen(true)} />;

  return (
    <View style={styles.blok}>
      <Bevestiging
        tekst={bevestigTekst(aanbod.reeks, voorraad)}
        bezig={inzetten.bezig}
        fout={inzetten.fout}
        onBevestig={() => void inzetten.zetIn()}
        onAnnuleer={() => {
          inzetten.wisFout();
          setBevestigen(false);
        }}
      />
      <Caption>{t('weekpas.achteraf_groep_ziet_niets')}</Caption>
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.blokGap - 3 },
  aanbod: { borderLeftWidth: 3, paddingLeft: 10 },
  knoppen: { flexDirection: 'row', alignItems: 'center' },
});
