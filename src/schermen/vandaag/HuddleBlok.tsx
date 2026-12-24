import { useRouter } from 'expo-router';

import { fetchMijnGroepen } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { now } from '@/shared/time';
import { Body, Button, Card, Sectie, useAsyncMetTerugval } from '@/shared/ui';

import { huddledagKaarten, type Huddlegroep } from './huddle-vorm';

const GEEN_GROEPEN: readonly Huddlegroep[] = [];

/** Je levende groepen, met alleen wat de huddlekaart mag weten. Eén begrensd verzoek (regel 10 en 12). */
async function fetchHuddlegroepen(): Promise<readonly Huddlegroep[]> {
  const groepen = await fetchMijnGroepen();
  return groepen
    .filter((g) => g.status === 'active')
    .map((g) => ({ id: g.id, naam: g.name, huddle_day: g.huddle_day, tz: g.tz }));
}

/**
 * Op de huddledag van je groep: de weg naar de weekafsluiting — QS8-1062 (K20).
 *
 * ⚠️ Lukt het laden niet, dan is er geen kaart: de fout is gemeld en Vandaag hoort hier niet op te wachten.
 */
export function HuddleBlok({ userId, ronde }: { readonly userId: string | null; readonly ronde: number }) {
  const router = useRouter();
  const groepen = useAsyncMetTerugval(userId ? fetchHuddlegroepen : null, GEEN_GROEPEN, [userId, ronde]);

  return (
    <>
      {huddledagKaarten(groepen, now()).map((g) => (
        <Card key={g.id}>
          <Sectie kop={t('vandaag.huddle_kop', { groep: g.naam })}>
            <Body muted>{t('vandaag.huddle_zin')}</Body>
            <Button symbool="calendar-check" variant="primair" block onPress={() => router.push(`/groep/weekafsluiting/${g.id}`)}>
              {t('vandaag.huddle_knop')}
            </Button>
          </Sectie>
        </Card>
      ))}
    </>
  );
}
