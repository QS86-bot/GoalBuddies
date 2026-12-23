import { useState } from 'react';

import {
  dagenOntbreken,
  dagenUitKeuze,
  dagopties,
  GEEN_DAGEN,
  type Dagvelden,
  type Ritme,
} from '@/modules/goals';
import { t } from '@/shared/i18n';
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

  return (
    <>
      {ritme === 'times_per_week' ? (
        <Choice
          label={t('weekdoelform.plafond_dagen')}
          hint={t('weekdoelform.plafond_dagen_hint')}
          opties={dagopties((aantal) => t('weekdoelform.dagen_aantal', { aantal }))}
          waarde={keuze.plafond}
          onKies={(gekozen) => onKies({ ...keuze, plafond: gekozen })}
        />
      ) : null}

      {/*
        ⚠️ **De vloer in dagen is optioneel en wordt actief aangemoedigd**, net
           als de vloer in tekst — domeinregel 8. Hij verschijnt pas zodra er een
           plafond is: een vloer zonder plafond bestaat niet, en een veld tonen
           dat de database gaat weigeren, is een formulier dat je laat falen.
      */}
      {plafond === null ? null : (
        <>
          <Choice
            label={t('weekdoelform.vloer_dagen')}
            hint={t('weekdoelform.vloer_dagen_hint')}
            opties={dagopties((aantal) => t('weekdoelform.dagen_aantal', { aantal }), {
              tot: plafond,
              metGeen: true,
              geenLabel: t('weekdoelform.geen_vloer'),
            })}
            waarde={keuze.vloer}
            onKies={(gekozen) => onKies({ ...keuze, vloer: gekozen })}
          />
          <Caption>
            {vloer === null
              ? t('weekdoelform.dagen_zonder_vloer', { plafond })
              : t('weekdoelform.dagen_met_vloer', { vloer, plafond })}
          </Caption>
        </>
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </>
  );
}

/** De beginstand: nog niets gekozen. */
export const NIETS_GEKOZEN: Keuze = { plafond: GEEN_DAGEN, vloer: GEEN_DAGEN };

const ZONDER_DAGEN: Dagvelden = { floor_days: null, ceiling_days: null };

const alsKeuze = (aantal: number | null): string => String(aantal ?? GEEN_DAGEN);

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
    plafond: alsKeuze(begin.ceiling_days),
    vloer: alsKeuze(begin.floor_days),
  });
  const [gevraagd, setGevraagd] = useState<number | null>(null);

  const dagen = ritme === 'weekly' ? begin : dagenUitKeuze(ritme, keuze.plafond, keuze.vloer);
  const ontbreekt = dagenOntbreken(ritme, dagen);
  const melding = gevraagd !== null && ontbreekt ? t('weekplan.dagen_nodig') : null;

  return {
    velden: { ritme, keuze, onKies: setKeuze, fout: melding },
    foutBij: (plek: number): string | null => (plek === gevraagd ? melding : null),
    eis: (plek = 0): Dagvelden | null => {
      setGevraagd(plek);
      return ontbreekt ? null : dagen;
    },
  };
}
