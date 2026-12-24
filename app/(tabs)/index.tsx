import { useRouter } from 'expo-router';

import { useSession } from '@/modules/auth';
import { useTeBeoordelen } from '@/modules/completions';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonDatum } from '@/shared/time';
import { Foutbundel, Foutbundelmelding, Opkomst, Paginakop, Screen, TeBeoordelenKaart } from '@/shared/ui';
import {
  BadgeBlok,
  DagzetBlok,
  DuwtjeRegel,
  GetuigenisBlok,
  HeldBlok,
  heldPlek,
  HuddleBlok,
  KaartenLijst,
  MeerZone,
  Meldingen,
  NachtuilKaart,
  NaIndienenKaart,
  OpenstaandBlok,
  Promotiekaart,
  VandaagStandBlok,
  TellersBlok,
  ToevoegKnoppen,
  useVandaag,
  vandaagKop,
  WachtendBlok,
  WeekstrookBlok,
  Zone,
} from '@/schermen/vandaag';
import { doelMetAdempauze } from '@/schermen/doel';
import { PorKaart } from '@/schermen/porren/PorKaart';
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
 *    in `useVandaag()`, de onderdelen in `src/schermen/vandaag/`. Sinds QS8-1062
 *    drie zones: Nu doen (hoofdkolom), Jouw week en Meer (zijkolom).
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
    // K28: de bundel omvat ook de zijkolom (weekstrook, tellers), en de melding staat bovenaan de hoofdkolom.
    <Foutbundel zin={t('vandaag.deel_mislukt')} losseMelding>
    <Screen
      title={t('vandaag.titel')}
      eyebrow={eyebrow}
      kop={<Paginakop titel={t('vandaag.titel')} eyebrow={eyebrow} {...kop} />}
      zijkolom={<Zijzones v={v} />}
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
      <Foutbundelmelding />
      <TeBeoordelenKaart stand={teBeoordelen} onOpen={() => router.push('/beoordelen')} />

      <PorKaart />

      <MetProfiel>
        <Meldingen v={v} />

        <NachtuilKaart v={v} />

        <NaIndienenKaart v={v} />

        <HeldBlok plek="boven" verschijning={v.verschijning ?? null} vandaag={v.vandaagLokaal} tz={v.profiel?.tz ?? null} />

        <Promotiekaart />

        <NuDoen v={v} />
      </MetProfiel>
    </Screen>
    </Foutbundel>
  );
}

/** De hoofdkolom: wat je nu kunt doen (QS8-1062, K03). */
function NuDoen({ v }: { readonly v: ReturnType<typeof useVandaag> }) {
  const router = useRouter();

  return (
    <Zone kop={t('vandaag.zone_nu')}>
      <HuddleBlok userId={v.userId} ronde={v.focusRonde} />

      <DuwtjeRegel v={v} />

      <KaartenLijst v={v} />

      <WachtendBlok v={v} onNaarDoel={(goalId) => router.push(`/doel/${goalId}`)} />

      <DagzetBlok userId={v.userId ?? ''} localDate={v.vandaagLokaal} zetten={v.dagzetten} onKlaar={v.herlaad} />

      <ToevoegKnoppen onWeekdoel={() => router.push('/doelen')} onOverzicht={() => router.push('/overzicht')} />

      <OpenstaandBlok weekdoelen={v.openstaand} klok={v.klok} onKlaar={v.herlaad} />
    </Zone>
  );
}

/** Jouw week en Meer: breed naast de hoofdkolom, smal eronder (QS8-1062, K62). */
function Zijzones({ v }: { readonly v: ReturnType<typeof useVandaag> }) {
  const router = useRouter();
  // Zonder profiel zegt de hoofdkolom al wat er aan de hand is (`MetProfiel`).
  if (v.profiel === null) return null;

  const held = { verschijning: v.verschijning ?? null, vandaag: v.vandaagLokaal, tz: v.profiel.tz };
  const badges = v.badges ?? [];
  const getuigenissen = v.getuigenissen ?? [];
  const meerLeeg =
    badges.length === 0 && getuigenissen.length === 0 && heldPlek(held.verschijning, held.vandaag, held.tz) !== 'meer';

  return (
    <>
      <Zone kop={t('vandaag.zone_week')}>
        <WeekstrookBlok v={v} />

        <TellersBlok v={v} />

        <VandaagStandBlok v={v} onAdempauzeAchteraf={(id, week) => router.push(doelMetAdempauze(id, week))} />
      </Zone>

      <MeerZone leeg={meerLeeg}>
        <HeldBlok plek="meer" {...held} />

        <BadgeBlok badges={badges} />

        <GetuigenisBlok getuigenissen={getuigenissen} />
      </MeerZone>
    </>
  );
}

// ⚠️ QS8-705: een renderfout op dit tabblad is een foutstaat met herstelknop en
//    geen wit scherm. Zie `src/shared/ui/TabFout.tsx`.
export { TabFout as ErrorBoundary } from '@/shared/ui';
