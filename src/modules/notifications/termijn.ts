/**
 * Een termijn op een browser- of netwerkaanroep — QS8-857, onwrikbare regel 14.
 *
 * ⚠️ **Een terugval en geen fout.** Elke aanroeper hier heeft al een betekenis voor
 *    "geen antwoord": `register()` die niets geeft is `mislukt`, `getRegistration()`
 *    die niets geeft is `uit`. Een termijn die gooit, zou die betekenis per aanroeper
 *    opnieuw laten uitvinden in een `catch`.
 *
 * ⚠️ De klok wordt opgeruimd zodra de belofte wint. Anders houdt elke geslaagde
 *    aanroep een timer van seconden open, en in een test een open handle.
 */
export async function binnenTermijn<T, U>(belofte: PromiseLike<T>, ms: number, terugval: U): Promise<T | U> {
  let klok: ReturnType<typeof setTimeout> | undefined;
  const verlopen = new Promise<U>((klaar) => {
    klok = setTimeout(() => klaar(terugval), ms);
  });
  try {
    return await Promise.race([belofte, verlopen]);
  } finally {
    clearTimeout(klok);
  }
}

/**
 * `register()` haalt bij een eerste klik `/sw.js` op, op mobiel vaak over een trage
 * verbinding. Ruim, maar eindig: daarna is de knop weer te gebruiken.
 */
export const REGISTREER_TERMIJN_MS = 15_000;

/** `subscribe()` praat met de pushdienst van de browser. */
export const ABONNEER_TERMIJN_MS = 15_000;

/** Alleen lezen: `getRegistration()`, `getSubscription()` en de eigen rij op de server. */
export const LEES_TERMIJN_MS = 5_000;
