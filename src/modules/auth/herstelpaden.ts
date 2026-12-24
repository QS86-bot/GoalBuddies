/**
 * De twee routes van wachtwoordherstel — QS8-1059.
 *
 * ⚠️ Een eigen bestand zonder imports, zodat `linksignaal.ts` het pad kan kennen
 *    zonder de Supabase-client mee te laden (die trekt `react-native` binnen, en
 *    dan is de pure lezer niet meer in node te toetsen).
 */

/** De route waar de link uit de herstelmail op uitkomt. */
export const HERSTEL_PAD = '/wachtwoord-nieuw' as const;

/** Het aanvraagscherm, voor de link op het inlogscherm. */
export const VERGETEN_PAD = '/wachtwoord-vergeten' as const;
