import { StyleSheet, View } from 'react-native';

import { t, tAantal } from '../i18n';
import { knoppenrij } from './Knoppenrij';
import { Pictogramknop } from './Pictogramknop';
import { Regel, Regellijst } from './Regel';
import { Sectie } from './Sectie';
import { Toelichting } from './Toelichting';
import { Caption } from './Text';

/**
 * Het weekplan onder een doel — QS8-203, migratie 0138.
 *
 * "Deze week, daarna, daarna." Wat hier staat is nog géén weekdoel: het telt
 * niet mee in het puntenplafond, levert geen punten op en kan geen minpunt
 * kosten. Elke cyclus schuift de rollover de bovenste stap in.
 *
 * ⚠️ **Dit component is privé en hoort nooit in een groepsscherm.** Zelfde
 *    strekking als bij `Weekpas`: een weekplan is een vooruitblik op je eigen
 *    werk, en wie ziet dat er al twee weken niets ingeschoven is, weet iets over
 *    andermans weken (domeinregel 7). De policies in 0138 zijn eigenaar-only
 *    zonder tak voor groepsgenoten — ook in een open groep (A41) — maar leun
 *    daar niet op: geef dit component geen `viewer`-prop in de hoop dat het dan
 *    wel goedkomt.
 *
 * ⚠️ **De copy moet zeggen dat een geplande stap niets kost.** Zonder die zin
 *    leest een lijst van zes stappen als zes weekdoelen, en dan lijkt het alsof
 *    de gebruiker zes weken achterstand heeft opgelopen zodra hij er één haalt.
 *    Dat is precies de verwarring die dit hele ontwerp moet voorkomen.
 *
 * ⚠️ Presentatie en geen gegevens: dit component haalt niets op en schrijft
 *    niets. De aanroeper doet dat, want die kent de klok van de gebruiker en dit
 *    component hoort geen cyclus te kennen (correctheidsregel 7).
 */

/** Precies zoveel van een geplande stap als dit component nodig heeft. */
export interface WeekplanRegel {
  readonly id: string;
  readonly title: string;
  readonly floor_text: string | null;
  readonly ceiling_text: string | null;
  readonly floor_days: number | null;
  readonly ceiling_days: number | null;
}

interface Props {
  readonly stappen: readonly WeekplanRegel[];
  /** De stap waar nu een handeling op loopt; alle knoppen gaan dan op slot. */
  readonly bezig?: string | null;
  readonly onStartNu: (id: string) => void;
  /**
   * ⚠️ Bijstellen en niet alleen weghalen (QS8-301). Zonder deze knop moet een
   *    tikfout in een geplande stap via verwijderen-en-opnieuw-typen, en dan is
   *    de volgorde ook nog kwijt. `stelWeekplanstapBij()` bestond al; er zat
   *    alleen geen knop aan.
   */
  readonly onBewerk: (id: string) => void;
  readonly onVerwijder: (id: string) => void;
  readonly onSchuif: (id: string, richting: 'omhoog' | 'omlaag') => void;
}

export function Weekplanblok({
  stappen,
  bezig = null,
  onStartNu,
  onBewerk,
  onVerwijder,
  onSchuif,
}: Props) {
  // ⚠️ QS8-898: de kop, de uitleg en de lege staat staan op één ingesprongen x (`Sectie`), en elke stap is een
  //    `Regel` met een open ring in het vak links: een geplande stap is nog geen weekdoel en heeft geen stand.
  //    ⚠️ Onwrikbare regel 16: een lege staat en geen leeg vlak. En hij legt uit wat een plan ís, want dit is het
  //    enige scherm waar dat begrip voorkomt.
  return (
    <Sectie symbool="weekplan" kop={t('weekplan.kop')} hulp={stappen.length === 0 ? t('weekplan.leeg') : undefined}
      toelichting={stappen.length === 0 ? undefined : t('weekplan.uitleg')}
    >
      {stappen.length === 0 ? null : (
        <>
          <Stappenlijst
            stappen={stappen}
            bezig={bezig !== null}
            onStartNu={onStartNu}
            onBewerk={onBewerk}
            onVerwijder={onVerwijder}
            onSchuif={onSchuif}
          />

          {/*
            ⚠️ Deze zin is de kern van het ontwerp en niet een geruststelling.
               Een gebruiker die denkt dat dit zes weekdoelen zijn, denkt ook dat
               hij er vijf gaat missen.
          */}
          <Toelichting onderwerp={t('weekplan.kop')} tekst={t('weekplan.kost_niets')} />
        </>
      )}
    </Sectie>
  );
}

/** De geplande stappen: elke stap is een `Regel` met een open ring in het vak links. */
function Stappenlijst({
  stappen,
  bezig,
  onStartNu,
  onBewerk,
  onVerwijder,
  onSchuif,
}: {
  readonly stappen: readonly WeekplanRegel[];
  readonly bezig: boolean;
  readonly onStartNu: (id: string) => void;
  readonly onBewerk: (id: string) => void;
  readonly onVerwijder: (id: string) => void;
  readonly onSchuif: (id: string, richting: 'omhoog' | 'omlaag') => void;
}) {
  return (
    <Regellijst>
      {stappen.map((stap, i) => (
        <Regel
          key={stap.id}
          markering={{ soort: 'stip', toon: 'neutral', vorm: 'ring' }}
          titel={stap.title}
          meta={<Stapmeta stap={stap} volgnummer={i} />}
          acties={
            <Stapknoppen
              stap={stap}
              eerste={i === 0}
              laatste={i === stappen.length - 1}
              bezig={bezig}
              onStartNu={onStartNu}
              onBewerk={onBewerk}
              onVerwijder={onVerwijder}
              onSchuif={onSchuif}
            />
          }
        />
      ))}
    </Regellijst>
  );
}

/** De gedempte regels onder een stap: wanneer, en de vloer en het plafond als die er zijn. */
function Stapmeta({ stap, volgnummer }: { readonly stap: WeekplanRegel; readonly volgnummer: number }) {
  const dagen = dagenregel(stap.ceiling_days, stap.floor_days);

  return (
    <>
      <Caption>
        {volgnummer === 0 ? t('weekplan.eerstvolgende') : tAantal('weekplan.over_weken', volgnummer, { weken: volgnummer })}
      </Caption>
      {stap.floor_text === null ? null : <Caption>{t('weekdoel.vloer_regel', { tekst: stap.floor_text })}</Caption>}
      {stap.ceiling_text === null ? null : (
        <Caption>{t('weekdoel.plafond_regel', { tekst: stap.ceiling_text })}</Caption>
      )}
      {dagen === null ? null : <Caption>{dagen}</Caption>}
    </>
  );
}

/** Hoeveel dagen deze geplande week telt (QS8-990). `null` op een doel dat naar de week kijkt. */
function dagenregel(plafond: number | null, vloer: number | null): string | null {
  if (plafond === null) return vloer === null ? null : t('weekplan.dagen_regel_zonder_plafond', { vloer: tAantal('eenheid.dag', vloer) });
  return vloer === null
    ? t('weekplan.dagen_regel_zonder_vloer', { plafond: tAantal('eenheid.dag', plafond) })
    : t('weekplan.dagen_regel', { plafond: tAantal('eenheid.dag', plafond), vloer: tAantal('eenheid.dag', vloer) });
}

const styles = StyleSheet.create({
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
});

/**
 * De knoppen bij één geplande stap.
 *
 * ⚠️ Een eigen component en geen blok in `Weekplanblok`, sinds er een vierde
 *    knop bij kwam (QS8-301). Coderegel 15: `src/shared/ui` staat op zijn
 *    plafond, en een rij van vier knoppen met twee voorwaarden erin is precies
 *    het soort blok dat je apart wilt kunnen lezen.
 */
function Stapknoppen({
  stap,
  eerste,
  laatste,
  bezig,
  onStartNu,
  onBewerk,
  onVerwijder,
  onSchuif,
}: {
  readonly stap: WeekplanRegel;
  readonly eerste: boolean;
  readonly laatste: boolean;
  readonly bezig: boolean;
  readonly onStartNu: (id: string) => void;
  readonly onBewerk: (id: string) => void;
  readonly onVerwijder: (id: string) => void;
  readonly onSchuif: (id: string, richting: 'omhoog' | 'omlaag') => void;
}) {
  return (
      <View style={styles.knoppen}>
        {/*
          ⚠️ "Start deze nu" op elke stap en niet alleen op de bovenste.
             Het plan is een voorstel van de coach, geen dienstregeling —
             wie deze week zin heeft in stap 4, hoort daar niet drie weken
             op te hoeven wachten. De rest schuift niet op; alleen deze
             rij is verbruikt.
        */}
        <Pictogramknop
          glyph="play"
          disabled={bezig}
          accessibilityLabel={t('weekplan.start_nu_label', { titel: stap.title })}
          onPress={() => onStartNu(stap.id)}
        />

        {/* ⚠️ Aan de rand uit en niet weg (QS8-1024, MC 2a): anders staan potlood en kruis per stap elders. */}
        <Pictogramknop
          glyph="arrow-up"
          disabled={bezig || eerste}
          accessibilityLabel={t('weekplan.omhoog_label', { titel: stap.title })}
          onPress={() => onSchuif(stap.id, 'omhoog')}
        />

        <Pictogramknop
          glyph="arrow-down"
          disabled={bezig || laatste}
          accessibilityLabel={t('weekplan.omlaag_label', { titel: stap.title })}
          onPress={() => onSchuif(stap.id, 'omlaag')}
        />

        <Pictogramknop
          glyph="pencil-outline"
          disabled={bezig}
          accessibilityLabel={t('weekplan.bijstellen_label', { titel: stap.title })}
          onPress={() => onBewerk(stap.id)}
        />

        <Pictogramknop
          glyph="close"
          disabled={bezig}
          accessibilityLabel={t('weekplan.verwijder_label', { titel: stap.title })}
          onPress={() => onVerwijder(stap.id)}
        />
      </View>
  );
}
