// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/termijn, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

/**
 * Een termijn op een aanroep die anders onbegrensd kan wachten — QS8-871,
 * onwrikbare regel 14 (elke externe call een timeout).
 *
 * ⚠️⚠️ **Eén functie voor elke plek, en dat is waarom dit bestand bestaat.** Tot
 *    QS8-871 stond dezelfde race tegen een `setTimeout` drie keer in de code:
 *    `binnenTermijn()` in `src/modules/notifications/termijn.ts` (QS8-857),
 *    `metTermijn()` in `src/shared/aanroeper` (QS8-842) en `binnenTermijn()` in
 *    `src/shared/uurvenster` (QS8-846). Een fix in de ene had de andere twee
 *    gemist. Wat de aanroeper bij een verlopen termijn terugkrijgt, verschilt per
 *    plek; daarom is dat een argument (`terugval`) en geen vaste fout.
 *
 *    De meldingenmodule gebruikt hem sinds deel (a) van QS8-871. De aanroeper en
 *    het uurvenster zitten in de Edge Functions en verhuizen in deel (b), dat na de
 *    uitrol landt: hun kopie in `supabase/functions/_shared` verandert dan mee, en
 *    dat vraagt een Edge-deploy. Tot dan staan `metTermijn()` en de functie in het
 *    uurvenster er nog naast.
 *
 * ⚠️ **De klok wordt opgeruimd zodra de belofte wint.** Anders houdt elke geslaagde
 *    aanroep een timer van seconden open: in een Edge Function een instantie die
 *    niet stil kan vallen, en in een test een open handle.
 *
 * ⚠️ **Een terugval en geen fout.** Een belofte die zelf verwerpt, verwerpt hier ook;
 *    alleen het uitblijven van een antwoord wordt `terugval`.
 *
 * Puur en zonder Deno-API's, zodat vitest hem hier toetst.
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
