import { useRouter } from 'expo-router';
import { useState } from 'react';

import { clientEnv } from '@/lib/env';
import { useProfiel } from '@/modules/auth';
import { deelbaarBericht, fetchGroep, fetchGroepenVanDoel, fetchMijnGroepen, isTeamgroep } from '@/modules/buddies';
import { useMeldingenstand } from '@/schermen/instellingen/useMeldingenstand';
import { t } from '@/shared/i18n';
import { toestelopslag } from '@/shared/pwa';
import { Body, Button, Caption, Card, Deelknop, Sectie, useAsync } from '@/shared/ui';

import { gezieneKaarten, naIndienenKaart, onthoudKaartGezien, type NaIndienenSoort } from './naIndienen';
import type { useVandaag } from './useVandaag';

type Gegevens = Pick<
  ReturnType<typeof useVandaag>,
  'userId' | 'loading' | 'error' | 'weekdoelen' | 'zonderBeoordelaar' | 'wachtend' | 'standen' | 'standenStatus'
>;

interface Feiten {
  readonly heeftIngediend: boolean;
  readonly zonderBuddy: boolean | null;
  /** Het doel waar de kaart over gaat als er niemand kan goedkeuren. */
  readonly doelZonderBuddy: string | null;
  /** Het doel van de eerste goedgekeurde week, of `null`. */
  readonly eersteWeekDoel: string | null;
}

/**
 * Wat Vandaag al weet, zonder nieuwe query (QS8-1065).
 *
 * ⚠️ **"Eerste" week is voorzichtig gelezen:** geen doel heeft ooit een reeks langer dan één week gehad. Wie de app al
 *    lang gebruikt, krijgt "je eerste week staat" dus niet te zien.
 */
function feitenVan(v: Gegevens): Feiten {
  const ingediend = v.weekdoelen.filter((w) => w.status === 'pending' || w.status === 'approved');
  const wachtend = v.weekdoelen.filter((w) => w.status === 'pending');
  const doelZonderBuddy =
    wachtend.find((w) => v.zonderBeoordelaar?.has(w.goal_id))?.goal_id ??
    v.wachtend.weken.find((w) => v.wachtend.zonderBeoordelaar.has(w.goal_id))?.goal_id ??
    null;
  const onbekend = wachtend.length > 0 && v.zonderBeoordelaar === undefined;
  const eerste = v.standenStatus === 'klaar' && [...v.standen.values()].every((s) => s.besteReeks <= 1);

  return {
    heeftIngediend: ingediend.length > 0 || v.wachtend.weken.length > 0,
    zonderBuddy: doelZonderBuddy !== null ? true : onbekend ? null : false,
    doelZonderBuddy,
    eersteWeekDoel: eerste ? (ingediend.find((w) => w.status === 'approved')?.goal_id ?? null) : null,
  };
}

/**
 * De eenmalige kaarten na het indienen — QS8-1065 (K19 en K29).
 *
 * Geen kaart zolang de week niet geladen is: het laden, de fout en de lege staat van de week staan in `KaartenLijst`.
 */
export function NaIndienenKaart({ v }: { readonly v: Gegevens }) {
  if (v.loading || v.error || v.userId === null) return null;
  const feiten = feitenVan(v);
  if (!feiten.heeftIngediend) return null;

  return <Kiezer userId={v.userId} feiten={feiten} />;
}

function Kiezer({ userId, feiten }: { readonly userId: string; readonly feiten: Feiten }) {
  const meldingen = useMeldingenstand(userId, clientEnv().vapidPublicKey);
  const [gezien] = useState(() => gezieneKaarten(toestelopslag()));
  const [weg, setWeg] = useState(false);
  const [aangezet, setAangezet] = useState(false);

  const gekozen = naIndienenKaart({
    heeftIngediend: feiten.heeftIngediend,
    zonderBuddy: feiten.zonderBuddy,
    meldingenUit: meldingen.stand === 'uit',
    eersteWeek: feiten.eersteWeekDoel !== null,
    gezien,
  });
  // Wie net op "aanzetten" drukte, krijgt niet meteen de volgende kaart in de plaats.
  const soort = aangezet && gekozen !== 'meldingen' ? null : gekozen;
  if (weg || soort === null) return null;

  const onthoud = (s: NaIndienenSoort) => onthoudKaartGezien(toestelopslag(), s);
  const nietNu = () => {
    onthoud(soort);
    setWeg(true);
  };

  if (soort === 'geen_buddy' && feiten.doelZonderBuddy !== null) {
    return <GeenBuddy goalId={feiten.doelZonderBuddy} onGekozen={() => onthoud('geen_buddy')} onNietNu={nietNu} />;
  }
  if (soort === 'eerste_week' && feiten.eersteWeekDoel !== null) {
    return <EersteWeek goalId={feiten.eersteWeekDoel} onNietNu={nietNu} />;
  }
  return (
    <MeldingenKaart
      meldingen={meldingen}
      onGekozen={() => {
        setAangezet(true);
        onthoud('meldingen');
      }}
      onNietNu={nietNu}
    />
  );
}

function NietNu({ onPress }: { readonly onPress: () => void }) {
  return (
    <Button variant="stil" onPress={onPress}>
      {t('naindienen.niet_nu')}
    </Button>
  );
}

function MeldingenKaart({
  meldingen,
  onGekozen,
  onNietNu,
}: {
  readonly meldingen: ReturnType<typeof useMeldingenstand>;
  readonly onGekozen: () => void;
  readonly onNietNu: () => void;
}) {
  return (
    <Card nested>
      <Sectie kop={t('naindienen.meldingen_kop')}>
        <Body muted>{t('naindienen.meldingen_tekst')}</Body>
        {meldingen.fout === null ? null : <Caption danger>{meldingen.fout}</Caption>}
        <Button
          disabled={meldingen.bezig}
          onPress={() => {
            // ⚠️ Eerst `zetAan()`: niets mag vóór de toestemmingsvraag staan dat de klik kan verbreken (QS8-117).
            void meldingen.zetAan();
            onGekozen();
          }}
        >
          {t('naindienen.meldingen_aanzetten')}
        </Button>
        <NietNu onPress={onNietNu} />
      </Sectie>
    </Card>
  );
}

/** Zonder groep meteen een groep maken; anders (ook zolang dat niet bekend is) naar "samen", dat beide gevallen kent. */
function useUitnodigen(goalId: string, groeploos: boolean) {
  const router = useRouter();
  const doel = encodeURIComponent(goalId);
  return () => router.push(groeploos ? `/groep/nieuw?doel=${doel}` : `/doel/samen?doel=${doel}`);
}

function GeenBuddy({
  goalId,
  onGekozen,
  onNietNu,
}: {
  readonly goalId: string;
  readonly onGekozen: () => void;
  readonly onNietNu: () => void;
}) {
  const { data: groepen } = useAsync(() => fetchMijnGroepen(), [goalId]);
  const uitnodigen = useUitnodigen(goalId, groepen !== undefined && groepen.length === 0);

  return (
    <Card nested>
      <Body>{t('naindienen.geen_buddy_tekst')}</Body>
      <Button
        onPress={() => {
          onGekozen();
          uitnodigen();
        }}
      >
        {t('naindienen.uitnodigen')}
      </Button>
      <NietNu onPress={onNietNu} />
    </Card>
  );
}

/** De groep van het doel, of `null` als het doel niet gedeeld is of de groep gearchiveerd is. */
/**
 * ⚠️ Nooit een teamgroep: die link hoort bij het werk en niet in een bericht aan een vriend (security-review 24-12).
 *    Hangt het doel alleen aan teamgroepen, dan is de knop de gewone weg via "samen".
 */
async function groepVanDoel(goalId: string) {
  const eerste = (await fetchGroepenVanDoel(goalId)).find((g) => !isTeamgroep(g));
  if (eerste === undefined) return null;
  const groep = await fetchGroep(eerste.group_id);
  return groep === null || groep.status === 'archived' ? null : groep;
}

function EersteWeek({ goalId, onNietNu }: { readonly goalId: string; readonly onNietNu: () => void }) {
  return (
    <Card nested>
      <Body>{t('naindienen.eerste_week_tekst')}</Body>
      <UitnodigingDelen goalId={goalId} />
      <NietNu onPress={onNietNu} />
    </Card>
  );
}

/**
 * ⚠️ Het bericht komt van `deelbaarBericht()` en draagt alleen de naam, de groepsnaam en de link: nooit een week of een
 *    weekstatus (domeinregel 7). Lukt het ophalen niet of is er geen link, dan is de knop de gewone weg via "samen".
 */
function UitnodigingDelen({ goalId }: { readonly goalId: string }) {
  const { profiel } = useProfiel();
  const { data: groep, loading } = useAsync(() => groepVanDoel(goalId), [goalId]);
  const uitnodigen = useUitnodigen(goalId, false);

  if (loading && groep === undefined) return <Caption>{t('naindienen.link_laden')}</Caption>;

  const bericht = groep ? deelbaarBericht(groep, clientEnv().appUrl, profiel?.display_name) : null;
  if (bericht === null) return <Button onPress={uitnodigen}>{t('naindienen.uitnodigen')}</Button>;

  return <Deelknop tekst={bericht.tekst} titel={bericht.onderwerp} label={t('naindienen.uitnodigen')} />;
}
