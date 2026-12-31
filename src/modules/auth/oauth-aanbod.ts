import type { OAuthProvider } from './api';

/**
 * Welke OAuth-knoppen het aanmeldscherm tekent — QS8-877.
 *
 * ⚠️ **Apple bestaat hier niet meer.** Besluit A van 22-09-2026 (QS8-25): alleen
 *    Google, en Apple's Developer Program wordt niet afgenomen. Quinten bevestigde
 *    op 09-12-2026 (V10) dat de Apple-knop definitief weg is. `OAuthProvider` kent
 *    Apple daarom niet; een terugkeer vraagt een nieuw besluit, geen schakelaar.
 *
 * ⚠️ **Google is verborgen tot de provider aanstaat, en dat is een schakelaar en
 *    geen verwijdering.** Een knop die altijd `auth.oauth.mislukt` geeft is slechter
 *    dan geen knop (de eigen regel van QS8-197). De knop komt terug zodra de
 *    **Google-provider in het Supabase-dashboard aanstaat (QS8-25)**: zet dan
 *    `EXPO_PUBLIC_OAUTH_GOOGLE=aan` in de omgeving van de build. Dat is een
 *    omgevingswaarde en geen codewijziging.
 *
 *    Zet de vlag **niet** vóór de provider aanstaat: dan staat de knop er weer en
 *    geeft hij weer een fout. De vlag meet de provider niet, hij vertrouwt erop.
 *
 * ⚠️ **Herbevestigd door Quinten op 30-12-2026 (QS8-197): de knoppen voor Apple en
 *    Google blijven verborgen tot ze werken; inloggen met e-mail blijft.** Dat was
 *    hier al zo, dus QS8-197 veranderde geen gedrag. Afdrukken van het aanmeld- en
 *    registratiescherm in `docs/afdrukken/qs8-197/`.
 *
 * ⚠️ **Sinds QS8-25 zet `.github/workflows/deploy-web.yml` de vlag op `aan`**, in
 *    de droge én de echte deploy. Die regel komt pas op `main` nadat Quinten de
 *    provider heeft aangezet (de PR blijft tot dan een draft). Gaat de provider
 *    ooit uit, haal dan die twee regels weg. `tests/beloftes/aanmeldscherm-oauth.test.ts`
 *    toetst dat de waarde in de workflow precies is wat deze functie als aan leest.
 */
export const OAUTH_GOOGLE_VLAG = 'aan';

export function oauthProviders(googleVlag: string | undefined): OAuthProvider[] {
  return (googleVlag ?? '').trim().toLowerCase() === OAUTH_GOOGLE_VLAG ? ['google'] : [];
}
