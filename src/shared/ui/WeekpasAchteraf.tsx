import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { opmaaktaal, t } from '../i18n';
import { space, useTheme } from '../theme';
import { ouderDan, toonMoment } from '../time';

import { Bevestiging } from './Bevestiging';
import { Button } from './Button';
import { Body, Caption } from './Text';
import { Toelichting } from './Toelichting';
import { knoppenrij } from './Knoppenrij';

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
 * ⚠️ **Twee gelijkwaardige routes, adempauze eerst (besluit Quinten, 06-12-2026 19:00 UTC, keuze a).** Beide knoppen zijn
 *    `secundair`; geen van beide is de aanbevolen.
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
  /** De reeks die de pas beschermt, in weken; het scherm toont geen aanbod bij 0. */
  readonly reeks: number;
  /**
   * `null` bij succes, anders de melding. `definitief` is een oordeel van de database over die week: opnieuw proberen
   * helpt niet, dus het aanbod verdwijnt. Anders (netwerk, niet ingelogd) blijft de bevestiging staan.
   */
  readonly zetIn: () => Promise<{
    readonly tekst: string;
    readonly definitief: boolean;
    /** Belooft de melding dat een adempauze nog kan? Dan staat de knop erbij. */
    readonly adempauzeKan?: boolean;
  } | null>;
  /** Na een geslaagde inzet of een definitieve weigering: het scherm laadt opnieuw. */
  readonly onKlaar: () => void;
  /** Naar het adempauzeformulier van het doel, ingevuld voor de gemiste week (QS8-849). */
  readonly onOpenDoel: () => void;
}

/**
 * Een definitieve weigering, met de adempauzeknop als de melding belooft dat een adempauze nog kan — QS8-850,
 * naadreview 08-12-2026. Gedeeld door het aanbod (meteen na de weigering) en `Weekpas` (na de herlading).
 */
export interface WeekpasWeigering {
  readonly tekst: string;
  readonly onAdempauze: (() => void) | null;
}

export function Weigering({ weigering }: { readonly weigering: WeekpasWeigering }) {
  return (
    <View style={styles.blok}>
      <Caption>{weigering.tekst}</Caption>
      {weigering.onAdempauze === null ? null : (
        <View style={styles.knoppen}>
          <Button symbool="pause" variant="secundair" onPress={weigering.onAdempauze}>
            {t('weekpas.achteraf_adempauze_knop')}
          </Button>
        </View>
      )}
    </View>
  );
}

interface Props {
  readonly aanbod: WeekpasAanbod;
  /** De voorraad vóór het inzetten; de bevestiging zegt wat er daarna over is. */
  readonly voorraad: number;
}

/**
 * De kopzin noemt beide routes, de adempauze eerst (besluit Quinten 08-12-2026, bij "twee gelijke routes").
 * De voorraad hoort bij de weekpas en staat daarom in de regel van de weekpas (`weekpasRegel()`).
 */
function aanbodTekst(reeks: number): string {
  return reeks === 1 ? t('weekpas.achteraf_reeks_een') : t('weekpas.achteraf_reeks_meer', { n: reeks });
}

/** Noemt de voorraad zoals hij is (QS8-850): "nog 3 weekpassen" en niet "een weekpas over" bij drie. */
function weekpasRegel(voorraad: number, tot: string, tz: string): string {
  const wat = voorraad === 1 ? t('weekpas.een') : t('weekpas.meer', { n: voorraad });
  return t('weekpas.achteraf_tot', { wat, moment: toonMoment(tot, tz, opmaaktaal()) });
}

function bevestigTekst(voorraad: number) {
  const over = voorraad - 1;
  const na =
    over <= 0
      ? t('weekpas.achteraf_na_nul')
      : t('weekpas.achteraf_na_over', { wat: over === 1 ? t('weekpas.een') : t('weekpas.meer', { n: over }) });
  return {
    titel: t('weekpas.achteraf_bevestig_titel'),
    // ⚠️ QS8-861: hier stond sinds QS8-848 "Kies je liever een adempauze, doe dat dan eerst." Sinds 0353 geeft een
    //    adempauze ná de pas die pas terug, dus de volgorde doet er niet meer toe, en de zin stuurde de gebruiker weg
    //    van een route die punt én pas oplevert (naadreview 08-12-2026, B1).
    uitleg: `${t('weekpas.achteraf_bevestig_reeks')} ${t('weekpas.achteraf_punt_eraf')} ${na} ${t('weekpas.achteraf_groep_ziet_niets')}`,
    bevestig: t('weekpas.achteraf_bevestig_knop'),
  };
}

/**
 * Het inzetten zelf: bezig, fout en de twee vlaggen die het aanbod verbergen.
 *
 * ⚠️ Na een geslaagde inzet is het aanbod weg tot de herlading er is; anders blijft de knop even staan en kan hij een
 *    tweede keer worden aangeraakt. Na een definitieve weigering verdwijnen bevestiging en knop ook, en staat er de
 *    neutrale tekst van de database-uitkomst; alleen een tijdelijke fout laat de bevestiging staan.
 */
function useInzetten(aanbod: WeekpasAanbod) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [ingezet, setIngezet] = useState(false);
  const [geweigerd, setGeweigerd] = useState<WeekpasWeigering | null>(null);

  async function zetIn() {
    setBezig(true);
    setFout(null);
    try {
      const melding = await aanbod.zetIn();
      if (melding === null) {
        setIngezet(true);
      } else if (melding.definitief) {
        setGeweigerd({ tekst: melding.tekst, onAdempauze: melding.adempauzeKan ? aanbod.onOpenDoel : null });
      } else {
        setFout(melding.tekst);
        return;
      }
      aanbod.onKlaar();
    } catch {
      setFout(t('weekpas.achteraf_mislukt'));
    } finally {
      setBezig(false);
    }
  }

  return { bezig, fout, ingezet, geweigerd, zetIn, wisFout: () => setFout(null) };
}

function Aanbod({
  aanbod,
  voorraad,
  onZetIn,
}: {
  readonly aanbod: WeekpasAanbod;
  readonly voorraad: number;
  readonly onZetIn: () => void;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.blok, styles.aanbod, { borderColor: theme.roles.brand }]}>
      <Body>{aanbodTekst(aanbod.reeks)}</Body>
      <Toelichting onderwerp={t('weekpas.achteraf_knop')} tekst={t('weekpas.achteraf_twee_routes')} />
      {/* ⚠️ De termijn noemt de weekpas (QS8-850): alleen die zit aan het venster vast. Een adempauze achteraf kan tot
             het einde van de lopende week (0330), en die termijn gold er onder beide knoppen voor. */}
      <Caption>{weekpasRegel(voorraad, aanbod.tot, aanbod.tz)}</Caption>
      <View style={styles.knoppen}>
        <Button symbool="pause" variant="secundair" onPress={aanbod.onOpenDoel}>
          {t('weekpas.achteraf_adempauze_knop')}
        </Button>
        <Button variant="secundair" onPress={onZetIn}>
          {t('weekpas.achteraf_knop')}
        </Button>
      </View>
    </View>
  );
}

export function WeekpasAchteraf({ aanbod, voorraad }: Props) {
  const [bevestigen, setBevestigen] = useState(false);
  const inzetten = useInzetten(aanbod);

  if (inzetten.ingezet) return null;
  if (inzetten.geweigerd !== null) return <Weigering weigering={inzetten.geweigerd} />;
  // Een venster dat al voorbij is, is geen aanbod meer; de database zou `buiten_venster` zeggen.
  if (ouderDan(0, aanbod.tot)) return null;

  if (!bevestigen) return <Aanbod aanbod={aanbod} voorraad={voorraad} onZetIn={() => setBevestigen(true)} />;

  return (
    <View style={styles.blok}>
      <Bevestiging
        tekst={bevestigTekst(voorraad)}
        bezig={inzetten.bezig}
        fout={inzetten.fout}
        onBevestig={() => void inzetten.zetIn()}
        onAnnuleer={() => {
          inzetten.wisFout();
          setBevestigen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.blokGap - 3 },
  aanbod: { borderLeftWidth: 3, paddingLeft: 10 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
});
