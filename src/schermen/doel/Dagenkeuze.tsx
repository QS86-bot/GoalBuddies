import { useState } from 'react';

import {
  dagenOntbreken,
  dagenUitKeuze,
  dagopties,
  GEEN_DAGEN,
  GEEN_PLAFOND,
  vloerOntbreekt,
  type Dagvelden,
  type Ritme,
} from '@/modules/goals';
import { aantalDagen, t } from '@/shared/i18n';
import { Caption, Choice } from '@/shared/ui';

/**
 * Op hoeveel dagen, en hoeveel op je slechtste week — QS8-260 en QS8-990.
 *
 * Eén component voor drie plekken: een weekdoel toevoegen, het plan van de coach overnemen en een planstap bijstellen.
 *
 * ⚠️ Bij `daily` staat het plafond vast op zeven en is het geen vraag. Bij `weekly` telt de week geen dagen en is hier
 *    niets te zien.
 */

/** De keuze zoals hij in het formulier staat: strings, want een keuzelijst kent geen lege keuze. */
interface Keuze {
  readonly plafond: string;
  readonly vloer: string;
}

interface Props {
  readonly ritme: Ritme;
  readonly keuze: Keuze;
  readonly onKies: (keuze: Keuze) => void;
  /** Eronder, in rood. Alleen nadat iemand probeerde op te slaan. */
  readonly fout?: string | null;
}

export function Dagenkeuze({ ritme, keuze, onKies, fout = null }: Props) {
  const { floor_days: vloer, ceiling_days: plafond } = dagenUitKeuze(ritme, keuze.plafond, keuze.vloer);
  const zonderPlafond = ritme === 'times_per_week' && keuze.plafond === GEEN_PLAFOND;

  return (
    <>
      {ritme === 'times_per_week' ? (
        <Choice
          label={t('weekdoelform.plafond_dagen')}
          hint={t('weekdoelform.plafond_dagen_hint')}
          opties={[...dagenlijst(), { waarde: GEEN_PLAFOND, label: t('weekdoelform.geen_plafond') }]}
          waarde={keuze.plafond}
          onKies={(gekozen) => onKies({ ...keuze, plafond: gekozen })}
        />
      ) : null}

      {/*
        ⚠️ **De vloer wordt pas gevraagd als het plafond gekozen is**, ook als dat "Geen plafond" is (QS8-991). Naast
           een plafond is hij optioneel en aangemoedigd (domeinregel 8); zonder plafond is hij het enige dat telt, en
           dan is er geen "Geen vloer" te kiezen.
      */}
      {plafond === null && !zonderPlafond ? null : (
        <>
          <Choice
            label={zonderPlafond ? t('weekdoelform.vloer_dagen_minstens') : t('weekdoelform.vloer_dagen')}
            {...(zonderPlafond ? {} : { hint: t('weekdoelform.vloer_dagen_hint') })}
            opties={
              plafond === null
                ? dagenlijst()
                : dagenlijst({ tot: plafond, metGeen: true, geenLabel: t('weekdoelform.geen_vloer') })
            }
            waarde={keuze.vloer}
            onKies={(gekozen) => onKies({ ...keuze, vloer: gekozen })}
          />
          <Gevolg vloer={vloer} plafond={plafond} />
        </>
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </>
  );
}

const dagenlijst = (opties?: Parameters<typeof dagopties>[1]) =>
  dagopties((aantal) => t('weekdoelform.dagen_aantal', { aantal }), opties);

/** Wat deze keuze kost en oplevert. Zonder plafond en zonder vloer valt er nog niets te zeggen. */
function Gevolg({ vloer, plafond }: { readonly vloer: number | null; readonly plafond: number | null }) {
  if (plafond === null) {
    return vloer === null ? null : (
      <Caption>{t('weekdoelform.dagen_zonder_plafond', { vloer: aantalDagen(vloer) })}</Caption>
    );
  }
  return (
    <Caption>
      {vloer === null
        ? t('weekdoelform.dagen_zonder_vloer', { plafond })
        : t('weekdoelform.dagen_met_vloer', { vloer, plafond })}
    </Caption>
  );
}

/** De beginstand: nog niets gekozen. */
export const NIETS_GEKOZEN: Keuze = { plafond: GEEN_DAGEN, vloer: GEEN_DAGEN };

const ZONDER_DAGEN: Dagvelden = { floor_days: null, ceiling_days: null };

const alsKeuze = (aantal: number | null): string => String(aantal ?? GEEN_DAGEN);

/** ⚠️ Een stap met alleen een vloer komt terug als "Geen plafond", en niet als "nog niets gekozen" (QS8-991). */
const plafondkeuze = ({ floor_days, ceiling_days }: Dagvelden): string =>
  ceiling_days === null && floor_days !== null ? GEEN_PLAFOND : alsKeuze(ceiling_days);

/** De melding als er iets mist, of `null`. Voor het formulier waar dagen niet verplicht zijn, telt alleen de vloer. */
export function meldingBijKeuze(ritme: Ritme, keuze: Keuze, dagenVerplicht: boolean): string | null {
  const dagen = dagenUitKeuze(ritme, keuze.plafond, keuze.vloer);
  if (vloerOntbreekt(ritme, keuze.plafond, dagen)) return t('weekdoelform.vloer_dagen_nodig');
  return dagenVerplicht && dagenOntbreken(ritme, dagen) ? t('weekplan.dagen_nodig') : null;
}

/**
 * De dagen van een ritme-doel, die er moeten zijn voordat er iets bewaard wordt — QS8-990.
 *
 * `eis()` geeft de dagen terug, of `null` en dan staat de melding bij de keuze. `plek` is de knop die erom vroeg:
 * op een lang scherm staat de keuze buiten beeld, en dan hoort de melding ook onder díé knop (`foutBij()`).
 *
 * ⚠️ Op een doel dat naar de week kijkt is er niets te kiezen en gaat `begin` ongewijzigd door. Leegmaken zou een
 *    titelcorrectie de dagen laten wissen die er al stonden.
 */
export function useVerplichteDagen(ritme: Ritme, begin: Dagvelden = ZONDER_DAGEN) {
  const [keuze, setKeuze] = useState<Keuze>({
    plafond: plafondkeuze(begin),
    vloer: alsKeuze(begin.floor_days),
  });
  const [gevraagd, setGevraagd] = useState<number | null>(null);

  const dagen = ritme === 'weekly' ? begin : dagenUitKeuze(ritme, keuze.plafond, keuze.vloer);
  const watMist = meldingBijKeuze(ritme, keuze, true);
  const melding = gevraagd === null ? null : watMist;

  return {
    velden: { ritme, keuze, onKies: setKeuze, fout: melding },
    foutBij: (plek: number): string | null => (plek === gevraagd ? melding : null),
    eis: (plek = 0): Dagvelden | null => {
      setGevraagd(plek);
      return watMist === null ? dagen : null;
    },
  };
}
