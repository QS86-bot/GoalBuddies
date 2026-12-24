import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { zetWeekpasAchterafIn, type AdempauzeRoutes, type DoelStand, type WeekpasVensters } from '@/modules/goals';
import { t, vergelijkTekst } from '@/shared/i18n';
import {
  Body,
  Caption,
  Card,
  DoelStandKaart,
  DoelWeekpas,
  Kaartkop,
  puntenUitleg,
  Sectie,
  weekpasAanbod,
  weekpasUitleg,
  type AdempauzeRouteProps,
  type WeekpasAanbod,
  type WeekpasWeigering,
} from '@/shared/ui';

import { styles } from './stijlen';
import type { useVandaag } from './useVandaag';

type Rij = { readonly stand: DoelStand; readonly titel: string };

/**
 * Je stand: reeks, punten en weekpassen per doel — QS8-75 en QS8-81.
 *
 * ⚠️ **Alles hier is privé en dat is een domeinregel, geen voorkeur.** Punten
 *    zijn alleen voor de eigenaar (domeinregel 10) omdat een dalend totaal
 *    zichtbaar bewijs is van een gemiste week, en een verbruikte weekpas is dat
 *    net zo goed. Dit blok hoort daarom op dít scherm en op geen enkel
 *    groepsscherm. Kopieer het niet naar `groep/[id]`.
 *
 * ⚠️ Rendert niets zolang er geen enkel doel is. Een leeg kader met "0 punten"
 *    is de eerste indruk van iemand die net begint, en dat is precies de
 *    verkeerde: er is nog niets gemist, er is nog niets te tellen.
 */
export function StandBlok({
  standen,
  titels,
  afgeslotenCyclus,
  loading,
  ...aanbod
}: {
  readonly standen: ReadonlyMap<string, DoelStand>;
  readonly titels: ReadonlyMap<string, string>;
  readonly afgeslotenCyclus: string | null;
  readonly loading: boolean;
} & AanbodHulp) {
  const rijen = rijenMetTitel(standen, titels);
  const weigeringen = useWeigeringen();

  if (loading || rijen.length === 0) return null;

  if (nogNietsTeTellen(rijen)) {
    return (
      <Card nested>
        <Kaartkop symbool="stand">{t('vandaag.stand')}</Kaartkop>
        <Body muted>{t('vandaag.stand_leeg')}</Body>
      </Card>
    );
  }

  return (
    <StandKaarten
      rijen={rijen}
      afgeslotenCyclus={afgeslotenCyclus}
      {...aanbod}
      weigeringen={weigeringen.lijst}
      onWeigering={weigeringen.zet}
    />
  );
}

/**
 * De definitieve weigeringen per doel — QS8-850.
 *
 * ⚠️ **Een niveau boven het aanbod, en boven de `loading`-tak.** Na een definitieve weigering laadt het scherm opnieuw,
 *    en dan geeft `open_weekpasvensters()` het venster niet meer terug: het aanbod verdwijnt, en met hem de melding
 *    in zijn eigen state. Hier overleeft ze de herlading. Ze verdwijnt als het scherm opnieuw focus krijgt, want dan
 *    zet `VandaagStandBlok` een nieuwe `key` (zie `useVandaag`).
 */
function useWeigeringen() {
  const [lijst, setLijst] = useState<ReadonlyMap<string, WeekpasWeigering>>(new Map());
  const zet = useCallback(
    (goalId: string, weigering: WeekpasWeigering) => setLijst((oud) => new Map(oud).set(goalId, weigering)),
    [],
  );
  return { lijst, zet };
}

/** Wat het aanbod "weekpas achteraf" van buiten nodig heeft. */
interface AanbodHulp {
  readonly vensters: WeekpasVensters;
  /** De routes naar een adempauze achteraf per doel — QS8-874, `open_adempauzeroutes()`. */
  readonly routes: AdempauzeRoutes;
  /** De tijdzone van de gebruiker; `null` zolang het profiel er niet is, en dan is er geen aanbod. */
  readonly tz: string | null;
  readonly onKlaar: () => void;
  /**
   * Naar het adempauzeformulier van het doel, ingevuld voor de gemiste week — QS8-849. De week gaat mee; zonder week
   * stond er een leeg formulier met vandaag als voorbeeld, en dat zet een pauze op de verkeerde week.
   */
  readonly onAdempauzeAchteraf: (goalId: string, week: string) => void;
}

/** Wat `StandKaarten` er voor de weigeringen bij krijgt (QS8-850). */
interface Weigeringen {
  readonly weigeringen: ReadonlyMap<string, WeekpasWeigering>;
  readonly onWeigering: (goalId: string, weigering: WeekpasWeigering) => void;
}

/**
 * Het aanbod om een weekpas achteraf in te zetten voor één doel — QS8-827.
 *
 * ⚠️ De vier voorwaarden staan in `weekpasAanbod()`; hier komt alleen bij wat het component nodig heeft. Geen
 *    aanbod zonder tijdzone: het moment waarop het venster sluit zonder zone is een verkeerd uur.
 */
function aanbodVoor(stand: DoelStand, hulp: AanbodHulp & Weigeringen): WeekpasAanbod | null {
  const venster = weekpasAanbod(stand.weekpas, hulp.vensters.get(stand.goalId), stand.huidigeReeks);
  if (venster === null || hulp.tz === null) return null;

  const adempauze = () => hulp.onAdempauzeAchteraf(stand.goalId, venster.cycleStart);

  return {
    tot: venster.tot,
    tz: hulp.tz,
    reeks: stand.huidigeReeks,
    zetIn: async () => {
      const uitkomst = await zetWeekpasAchterafIn(stand.goalId, venster.cycleStart);
      if (uitkomst.ok) return null;
      if (uitkomst.definitief) {
        hulp.onWeigering(stand.goalId, {
          tekst: uitkomst.melding,
          onAdempauze: uitkomst.adempauzeKan ? adempauze : null,
        });
      }
      return { tekst: uitkomst.melding, definitief: uitkomst.definitief, adempauzeKan: uitkomst.adempauzeKan };
    },
    onKlaar: hulp.onKlaar,
    onOpenDoel: adempauze,
  };
}

/**
 * De route naar een adempauze achteraf voor één doel — QS8-874.
 *
 * ⚠️ **Eén knop naar het formulier, niet twee.** Staat er een aanbod, dan noemt dat de adempauze al; staat er een
 *    weigering mét adempauzeknop, dan ook. Alleen anders komt de route erbij. Welke week, en óf het nog kan, beslist
 *    `open_adempauzeroutes()` (0357); hier wordt niets gerekend.
 */
export function routeVoor(
  goalId: string,
  routes: AdempauzeRoutes,
  aanbod: WeekpasAanbod | null,
  weigering: WeekpasWeigering | null,
  onOpen: (goalId: string, week: string) => void,
): AdempauzeRouteProps | null {
  const route = routes.get(goalId);
  if (route === undefined || aanbod !== null || weigering?.onAdempauze) return null;
  return { pasTerug: route.pasTerug, onOpen: () => onOpen(goalId, route.cycleStart) };
}

function rijenMetTitel(
  standen: ReadonlyMap<string, DoelStand>,
  titels: ReadonlyMap<string, string>,
): readonly Rij[] {
  // ⚠️ Alleen doelen waarvan we de titel kennen. Een stand zonder titel is een
  //    gearchiveerd of net verwijderd doel; die hoort niet op het dashboard van
  //    vandaag, en "Onbekend doel" is geen tekst die iemand vertrouwen geeft.
  return [...standen.values()]
    .map((stand) => ({ stand, titel: titels.get(stand.goalId) }))
    .filter((r): r is Rij => r.titel !== undefined)
    .sort((a, b) => vergelijkTekst(a.titel, b.titel));
}

// ⚠️ Dag één is een eigen geval, en het pijnlijke geval is niet "nul doelen"
//    maar "het eerste doel". Zonder deze tak krijgt iemand die net begonnen is
//    vier keer nul te lezen ("Nog geen reeks", "Punten 0", "Nog geen weekpas")
//    plus een uitleg over gemiste weken en minpunten — voordat hij één week
//    gedaan heeft. Dat is geen stand maar een waarschuwing vooraf.
function nogNietsTeTellen(rijen: readonly Rij[]): boolean {
  return rijen.every(
    ({ stand }) =>
      stand.huidigeReeks === 0 &&
      stand.besteReeks === 0 &&
      stand.punten === 0 &&
      (stand.weekpas?.voltooideCycli ?? 0) === 0,
  );
}

function StandKaarten({
  rijen,
  afgeslotenCyclus,
  ...aanbod
}: {
  readonly rijen: readonly Rij[];
  readonly afgeslotenCyclus: string | null;
} & AanbodHulp &
  Weigeringen) {
  return (
    <Card nested>
      {/*
        ⚠️ De puntenlegenda staat één keer, achter de i (QS8-1062, K21), en niet per doel. Het aanbod "weekpas
           achteraf" en de uitleg over de weekpassen hieronder blijven in beeld: dat zijn gevolgen (domeinregel 5).
      */}
      <Sectie symbool="stand" kop={t('vandaag.stand')} toelichting={puntenUitleg()}>
        {/*
          ⚠️ Niet meer "een week telt zodra je vloer gehaald is". Dat gebruikt
             "vloer" als bekend woord, en het klopte bovendien niet voor een
             weekdoel zónder vloer — daar telt gewoon het plafond.
        */}
        <Body muted>{t('vandaag.reeks_telt_weken')}</Body>

        <View style={styles.standen}>
          {rijen.map(({ stand, titel }) => (
            <DoelStandKaart
              key={stand.goalId}
              titel={titel}
              huidigeReeks={stand.huidigeReeks}
              besteReeks={stand.besteReeks}
              punten={stand.punten}
            />
          ))}
        </View>

        <Weekpassen rijen={rijen} afgeslotenCyclus={afgeslotenCyclus} {...aanbod} />
      </Sectie>
    </Card>
  );
}

/** De weekpassen van alle doelen, onderaan het blok — QS8-1062. */
function Weekpassen({
  rijen,
  afgeslotenCyclus,
  ...aanbod
}: {
  readonly rijen: readonly Rij[];
  readonly afgeslotenCyclus: string | null;
} & AanbodHulp &
  Weigeringen) {
  return (
    <View style={styles.standen}>
      {rijen.map(({ stand, titel }) => {
        const doelAanbod = aanbodVoor(stand, aanbod);
        const weigering = aanbod.weigeringen.get(stand.goalId) ?? null;
        return (
          <DoelWeekpas
            key={stand.goalId}
            titel={rijen.length > 1 ? titel : null}
            huidigeReeks={stand.huidigeReeks}
            weekpas={stand.weekpas}
            afgeslotenCyclus={afgeslotenCyclus}
            aanbod={doelAanbod}
            weigering={weigering}
            route={routeVoor(stand.goalId, aanbod.routes, doelAanbod, weigering, aanbod.onAdempauzeAchteraf)}
          />
        );
      })}

      {/*
        ⚠️ Eén keer onderaan, en niet bij elk doel. Bij vijf doelen stond deze
           tekst vijf keer onder elkaar en dan leest niemand hem meer — ook niet
           de ene keer dat het uitmaakt.
      */}
      {rijen.some(({ stand }) => stand.weekpas !== null) ? <Caption>{weekpasUitleg()}</Caption> : null}
    </View>
  );
}

/**
 * `StandBlok` met wat `useVandaag()` levert — QS8-827. Eén regel op het scherm in plaats van acht, want
 * `app/(tabs)/index.tsx` zit tegen de ratel van `regel15:controle` aan.
 */
export function VandaagStandBlok({
  v,
  onAdempauzeAchteraf,
}: {
  readonly v: ReturnType<typeof useVandaag>;
  readonly onAdempauzeAchteraf: (goalId: string, week: string) => void;
}) {
  return (
    <StandBlok
      key={v.focusRonde}
      standen={v.standen}
      titels={v.doeltitels}
      afgeslotenCyclus={v.geslotenStart}
      loading={v.loading}
      vensters={v.vensters}
      routes={v.adempauzeRoutes}
      tz={v.klok?.tz ?? null}
      onKlaar={v.herlaad}
      // ⚠️ Het vertrek via het aanbod markeren, zodat Vandaag bij terugkomst herlaadt (besluit Quinten 08-12-2026).
      onAdempauzeAchteraf={(goalId, week) => {
        v.markeerVertrek();
        onAdempauzeAchteraf(goalId, week);
      }}
    />
  );
}
