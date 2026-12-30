import { useProfiel, useSession } from '@/modules/auth';
import { Naamkaart } from '@/schermen/instellingen';
import { AccountIngang } from '@/schermen/onboarding';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { AsyncView, Body, Screen } from '@/shared/ui';

/**
 * De naamstap voor wie de onboarding al had maar geen naam heeft — QS8-1074.
 *
 * ⚠️ **Wie hier komt.** Migratie 0447 maakte elke naam leeg die precies het lokale deel van het
 *    mailadres was: die naam had niemand zelf gekozen, en een onbekende in een automatisch gevormde
 *    groep zag hem. De routewacht stuurt zo iemand bij de volgende inlog hierheen
 *    (`bestemmingVoor()`), en weer weg zodra er een naam staat.
 *
 * ⚠️ **Alleen de naam, en niet het onboardingprofiel opnieuw.** `/onboarding/profiel` schrijft ook
 *    de week-startdag, de tijdzone en `onboarded_at`, en dat zijn instellingen die deze gebruiker
 *    al heeft (domeinregel 1). Daarom hetzelfde blok als in de instellingen, `Naamkaart`, met de
 *    regels van `profielSchema` en de CHECKs in de database.
 */
export default function OnboardingNaam() {
  useVolgTaal();
  const { userId } = useSession();
  const { profiel, loading, error, herlaad, zetProfiel } = useProfiel();

  return (
    <Screen title={t('onboarding.naam_opnieuw_titel')}>
      <AsyncView
        loading={loading}
        error={error}
        data={profiel ?? undefined}
        isEmpty={() => userId === null}
        onRetry={herlaad}
        empty={{ symbool: 'onbekend', title: t('onboarding.profiel_leeg_titel'), body: t('onboarding.profiel_leeg_tekst') }}
      >
        {(p) => (
          <>
            <Body>{t('onboarding.naam_opnieuw_uitleg')}</Body>
            <Naamkaart naam={p.display_name ?? ''} userId={p.id} onOpgeslagen={zetProfiel} />
          </>
        )}
      </AsyncView>

      <AccountIngang />
    </Screen>
  );
}
