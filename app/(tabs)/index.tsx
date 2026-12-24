import { useRouter } from 'expo-router';

import { useSession } from '@/modules/auth';
import { useTeBeoordelen } from '@/modules/completions';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonDatum } from '@/shared/time';
import { Foutbundel, Opkomst, Paginakop, Screen, TeBeoordelenKaart } from '@/shared/ui';
import {
  BadgeBlok,
  Beginschermbanner,
  DagzetBlok,
  GetuigenisBlok,
  HeldBlok,
  KaartenLijst,
  Meldingen,
  NachtuilKaart,
  OpenstaandBlok,
  VandaagStandBlok,
  TellersBlok,
  ToevoegKnoppen,
  useVandaag,
  vandaagKop,
  Vragenlijstkaart,
  WachtendBlok,
  WeekstrookBlok,
} from '@/schermen/vandaag';
import { doelMetAdempauze } from '@/schermen/doel';
import { PorKaart } from '@/schermen/porren/PorKaart';
import { Proefplankaart } from '@/schermen/proefplan';
import { MetProfiel } from '@/schermen/profiel';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Vandaag — de huidige cyclus, de weekdoelen met vloer en plafond, de Dagzet.
 *
 * ⚠️ Dit scherm is de enige plek waar de coulanceperiode zichtbaar wordt
 *    (QS8-51). Zit je erin, dan sluit je nog de vórige week af, en dat moet er
 *    letterlijk staan — anders denkt iemand dat hij per ongeluk de verkeerde
 *    week aan het afronden is.
 *
 * ⚠️ **Dit bestand is alleen nog de samenstelling (QS8-748).** De gegevens staan
 *    in `useVandaag()`, de onderdelen in `src/schermen/vandaag/`. De plekken
 *    waar de weekstrook (QS8-746) en de drie tellers (QS8-747) komen, zijn de
 *    regels vóór `KaartenLijst`: een nieuw blok is hier één regel erbij en geen
 *    verlenging van een functie van 190 regels.
 */
export default function Vandaag() {
  useVolgTaal();
  // QS8-1002: de kaarten van dit scherm komen zacht op, en alleen hier.
  return (
    <Opkomst>
      <VandaagInhoud />
    </Opkomst>
  );
}

/** De regel boven de titel: de week die je nu kunt afsluiten. */
function weekregel(v: ReturnType<typeof useVandaag>): string {
  return v.afTeSluiten
    ? t('vandaag.eyebrow_week', { datum: toonDatum(v.afTeSluiten.startDate, opmaaktaal()) })
    : t('vandaag.eyebrow_deze');
}

function VandaagInhoud() {
  const router = useRouter();
  const { userId } = useSession();
  const teBeoordelen = useTeBeoordelen(userId);
  const v = useVandaag();

  const eyebrow = weekregel(v);
  const kop = vandaagKop(v, teBeoordelen, () => router.push('/beoordelen'));

  return (
    <Screen
      title={t('vandaag.titel')}
      eyebrow={eyebrow}
      kop={<Paginakop titel={t('vandaag.titel')} eyebrow={eyebrow} {...kop} />}
    >
      {/*
        ⚠️ **Bovenaan het hoofdscherm, en dat is de hele reparatie van QS8-148.**
           Deze kaart stond alleen op het gróepstabblad — een scherm dat je opent
           als je er iets te zoeken hebt. De peer-goedkeuring hing daarmee aan een
           pad dat niemand tegenkomt, en dat is de succesmetriek uit de PRD (≥80%
           binnen 48 uur) aan een verstopte knop.

        ⚠️ Vóór de eigen weekdoelen, want een oordeel dat iemand ánders ophoudt
           is dringender dan je eigen lijstje. En hij verdwijnt vanzelf als er
           niets wacht — zie `toonBeoordeelkaart()`; een kaart die permanent "0"
           meldt, leert mensen om er niet meer naar te kijken.

        ⚠️ Dit is geen tegenslag van een ander en botst dus niet met domeinregel
           7: het telt voltooiingen die iemand heeft ingediend — een afgeronde
           week — en nooit een gemiste.
      */}
      {/* K28 (QS8-1068): één foutmelding bovenaan in plaats van een rij rode kaarten; zie `Foutbundel`. */}
      <Foutbundel zin={t('vandaag.deel_mislukt')}>
      <TeBeoordelenKaart stand={teBeoordelen} onOpen={() => router.push('/beoordelen')} />

      <PorKaart />

      <MetProfiel>
        <Beginschermbanner />

        <WeekstrookBlok v={v} />

        <TellersBlok v={v} />

        <Proefplankaart />

        <Vragenlijstkaart />

        <Meldingen v={v} />

        <NachtuilKaart v={v} />

        <KaartenLijst v={v} />

        <WachtendBlok v={v} onNaarDoel={(goalId) => router.push(`/doel/${goalId}`)} />

        <ToevoegKnoppen
          onWeekdoel={() => router.push('/doelen')}
          onOverzicht={() => router.push('/overzicht')}
        />

        <OpenstaandBlok weekdoelen={v.openstaand} klok={v.klok} onKlaar={v.herlaad} />

        <VandaagStandBlok v={v} onAdempauzeAchteraf={(id, week) => router.push(doelMetAdempauze(id, week))} />

        <HeldBlok
          verschijning={v.verschijning ?? null}
          vandaag={v.vandaagLokaal}
          tz={v.profiel?.tz ?? null}
        />

        <GetuigenisBlok getuigenissen={v.getuigenissen ?? []} />

        <BadgeBlok badges={v.badges ?? []} />

        <DagzetBlok
          userId={v.userId ?? ''}
          localDate={v.vandaagLokaal}
          zetten={v.dagzetten}
          onKlaar={v.herlaad}
        />
      </MetProfiel>
      </Foutbundel>
    </Screen>
  );
}

// ⚠️ QS8-705: een renderfout op dit tabblad is een foutstaat met herstelknop en
//    geen wit scherm. Zie `src/shared/ui/TabFout.tsx`.
export { TabFout as ErrorBoundary } from '@/shared/ui';
