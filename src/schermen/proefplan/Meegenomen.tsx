import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { useProfiel, useSession, userClock, type Profiel } from '@/modules/auth';
import {
  categorieKeuzegroepen,
  fetchMijnProefplan,
  maakDoelVanProefplan,
  maakProefplan,
  naEenNieuwDoel,
  PROEFPLAN_WEKEN,
  wisMijnProefplan,
  type Categorie,
  type WachtendProefplan,
} from '@/modules/goals';
import { t } from '@/shared/i18n';
import { addDays, localDateIn, now, type IsoDate, type Weekday } from '@/shared/time';
import { AsyncView, Body, Button, Caption, Card, DatumKeuze, GegroepeerdeKeuze, Knoppenrij, useAsync } from '@/shared/ui';

import { Weken } from './Weken';

/** Het meegenomen proefplan bekijken, en er een doel van maken of het weggooien — QS8-952. */
export function Meegenomen() {
  const router = useRouter();
  const { userId } = useSession();
  const { profiel } = useProfiel();
  const { data, loading, error, herlaad } = useAsync(userId ? fetchMijnProefplan : null, [userId]);

  return (
    <AsyncView
      loading={loading}
      error={error}
      data={data}
      isEmpty={(plan) => plan === null}
      empty={{
        symbool: 'onbekend',
        title: t('proefplan.wacht_leeg_titel'),
        body: t('proefplan.wacht_leeg_tekst'),
        action: { symbool: 'arrow-right', label: t('proefplan.wacht_leeg_knop'), onPress: () => router.replace('/doel/plan') },
      }}
      onRetry={herlaad}
    >
      {(plan) => (plan === null || !profiel || !userId ? null : <Keuze plan={plan} profiel={profiel} userId={userId} />)}
    </AsyncView>
  );
}

function Keuze({ plan, profiel, userId }: { plan: WachtendProefplan; profiel: Profiel; userId: string }) {
  const router = useRouter();
  const vandaag = localDateIn(profiel.tz, now());
  const [datum, setDatum] = useState<string>(addDays(vandaag, PROEFPLAN_WEKEN * 7));
  const [categorie, setCategorie] = useState<Categorie>('other');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  // ⚠️ Een slot en geen state: twee tikken in dezelfde render maakten anders twee doelen.
  const slot = useRef(false);

  async function doe(actie: () => Promise<string | null>) {
    if (slot.current) return;
    slot.current = true;
    setBezig(true);
    setFout(await actie());
    setBezig(false);
    slot.current = false;
  }

  const maak = () =>
    doe(async () => {
      const uitkomst = await maakDoelVanProefplan(userId, plan.invoer, { categorie, datum }, userClock(profiel));
      if (!uitkomst.ok) return uitkomst.melding;
      // Het doel staat er; lukt het wissen niet, dan één keer opnieuw. Anders nodigt de kaart uit tot een tweede doel.
      if (!(await wisMijnProefplan()).ok) await wisMijnProefplan();
      router.replace(naEenNieuwDoel(uitkomst.waarde.goalId, uitkomst.waarde.volledig));
      return null;
    });

  const gooiWeg = () =>
    doe(async () => {
      const uitkomst = await wisMijnProefplan();
      if (!uitkomst.ok) return uitkomst.melding;
      router.replace('/');
      return null;
    });

  return (
    <>
      <Body muted>{t('proefplan.over_uitleg')}</Body>
      <Weken kop={t('proefplan.plan_kop', { doel: plan.invoer.doel })} weken={maakProefplan(plan.invoer).weken} />
      <Card>
        <Doelvelden profiel={profiel} vandaag={vandaag} datum={datum} onDatum={setDatum} categorie={categorie} onCategorie={setCategorie} />
      </Card>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <Knoppenrij>
        <Button symbool="bullseye-arrow" variant="primair" busy={bezig} onPress={() => void maak()}>
          {t('proefplan.over_maak')}
        </Button>
        <Button variant="stil" disabled={bezig} onPress={() => void gooiWeg()}>
          {t('proefplan.over_weg')}
        </Button>
      </Knoppenrij>
    </>
  );
}

/** Wat een doel nodig heeft en de proeftool niet vroeg: een streefdatum en een categorie. */
function Doelvelden(p: {
  readonly profiel: Profiel;
  readonly vandaag: IsoDate;
  readonly datum: string;
  readonly onDatum: (datum: string) => void;
  readonly categorie: Categorie;
  readonly onCategorie: (categorie: Categorie) => void;
}) {
  return (
    <>
      <DatumKeuze
        label={t('nieuwdoel.streefdatum')}
        hint={t('nieuwdoel.streefdatum_hint')}
        waarde={p.datum}
        onKies={p.onDatum}
        startDag={p.profiel.week_start_day as Weekday}
        vandaag={p.vandaag}
        min={addDays(p.vandaag, 1)}
      />
      <GegroepeerdeKeuze
        label={t('nieuwdoel.categorie')}
        hint={t('nieuwdoel.categorie_hint')}
        groepen={categorieKeuzegroepen()}
        waarde={p.categorie}
        onKies={p.onCategorie}
      />
    </>
  );
}
