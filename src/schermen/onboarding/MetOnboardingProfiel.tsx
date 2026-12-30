import type { ReactNode } from 'react';

import { useProfiel } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { Foutmelding, Laadstaat, Screen } from '@/shared/ui';

/**
 * De wacht van het onboardingscherm op het profiel — QS8-1078 (K28-nazorg).
 *
 * ⚠️ **Geen profiel is hier altijd een fout en nooit een lege staat.** Het profiel ontstaat met het account, in
 *    `handle_new_user()` (migratie 0002, een trigger op `auth.users`), dus een account in de onboarding heeft er altijd
 *    een. Staat er geen, dan kon het niet geladen worden. Hier stond een `AsyncView` met een lege staat die de tekst
 *    van `MetProfiel` leende: "je doelen en je groepen staan er nog", voor iemand die net begint en er nog geen heeft.
 *    Nu is het de gedeelde foutvorm, met een eigen zin en "Opnieuw proberen".
 *
 * ⚠️ **Is er een profiel, dan blijft het formulier staan**, ook als een herlaadronde mislukt (zoals in `MetProfiel`).
 *    Een fout over iets wat er al staat, mag geen half ingevuld formulier weghalen; de `AsyncView` deed dat wel.
 *
 * ⚠️ Een buitenste component en geen `if` in het formulier: alleen zo mónteren de `useState`-initialisatoren van
 *    `app/onboarding/profiel.tsx` pas als het profiel er is. Zie de kop van dat scherm.
 */
export function MetOnboardingProfiel({ children }: { readonly children: ReactNode }) {
  const { profiel, loading, herlaad } = useProfiel();
  if (profiel !== null) return <>{children}</>;
  if (loading) return <Laadstaat />;
  // ⚠️ In een `Screen`, met de titel en de terugknop van het formulier: los stond de foutvorm zonder marge tegen de rand.
  return (
    <Screen title={t('onboarding.profiel_titel')} terug={{ naar: '/onboarding/uitleg' }}>
      <Foutmelding kop={t('onboarding.profiel_leeg_titel')} uitleg={t('onboarding.profiel_fout_tekst')} onOpnieuw={herlaad} />
    </Screen>
  );
}
