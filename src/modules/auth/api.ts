import { Platform } from 'react-native';

import { t } from '../../shared/i18n';

import { clientEnv } from '../../lib/env';
import { reportError } from '../../lib/observability';
import { supabase, wisSessieLokaalNaVerwijdering } from '../../lib/supabase';
import { invoerfout } from '../../shared/api';

import { markeerAccountVerwijderd, neemAfscheid } from './afscheid';
import { onthoudBevestigmail } from './aanmeldbevestiging';
import { aanmeldRedirect } from './linksignaal';
import {
  aanmeldenSchema,
  inloggenSchema,
  type AanmeldenInvoer,
  type InloggenInvoer,
} from './schemas';

/**
 * Aanmelden, inloggen en uitloggen.
 *
 * ⚠️ Geen enkele functie hier gooit. Ze geven een `Uitkomst` terug met een
 *    Nederlandse melding. Reden: een onbehandelde fout in een inlogscherm is een
 *    wit scherm, en een wit scherm bij het inloggen is het einde van die
 *    gebruiker. Een formulier hoort te vertellen wat er mis is.
 */

export type Uitkomst = { ok: true } | { ok: false; melding: string; veld?: 'email' | 'wachtwoord' };

/** `bevestigen`: er is nog geen sessie, de gebruiker moet eerst de link uit de mail openen. */
export type AanmeldUitkomst = { ok: true; bevestigen: boolean } | Extract<Uitkomst, { ok: false }>;

/**
 * Supabase antwoordt in het Engels en soms met details die je niet wilt tonen.
 * Deze vertaling is dus geen cosmetica maar ook een filter.
 *
 * ⚠️ De onbekende gevallen krijgen bewust een vage melding. Een letterlijke
 *    doorgifte kan de waarde bevatten die een constraint brak — bij Postgres
 *    staat die in de tekst.
 */
function vertaal(melding: string): { melding: string; veld?: 'email' | 'wachtwoord' } {
  const m = melding.toLowerCase();

  if (m.includes('invalid login credentials')) {
    // ⚠️ Eén melding voor "onbekend adres" én "verkeerd wachtwoord". Twee aparte
    //    meldingen vertellen een aanvaller welke adressen een account hebben.
    return { melding: t('auth.fout.ongeldig') };
  }
  if (m.includes('already registered') || m.includes('already been registered')) {
    return { melding: t('auth.fout.bestaat_al'), veld: 'email' };
  }
  if (m.includes('email not confirmed')) {
    return { melding: t('auth.fout.niet_bevestigd'), veld: 'email' };
  }
  if (m.includes('rate limit') || m.includes('too many')) {
    return { melding: t('auth.fout.te_vaak') };
  }
  if (m.includes('longer than')) {
    // ⚠️ GoTrue's "Password cannot be longer than 72 characters" — QS8-672. Die
    //    tak hoort vóór de algemene wachtwoordtak: anders krijgt wie te láng
    //    zat "gebruik een langere zin", het omgekeerde advies. Het schema vangt
    //    dit normaal al af; dit is voor als client en server ooit anders tellen.
    return { melding: t('validatie.wachtwoord_lang'), veld: 'wachtwoord' };
  }
  if (m.includes('password')) {
    return { melding: t('auth.fout.zwak_wachtwoord'), veld: 'wachtwoord' };
  }
  if (m.includes('network') || m.includes('fetch')) {
    return { melding: t('auth.fout.geen_verbinding') };
  }
  return { melding: t('auth.fout.algemeen') };
}

/**
 * @param proefplanSleutel de sleutel van een meegenomen proefplan (QS8-952). Hij gaat mee in de aanmelding, zodat
 *    het plan ook aankomt als de bevestigingsmail op een ander toestel geopend wordt.
 */
export async function signUpWithEmail(
  invoer: AanmeldenInvoer,
  proefplanSleutel: string | null = null,
): Promise<AanmeldUitkomst> {
  const gevalideerd = aanmeldenSchema.safeParse(invoer);
  if (!gevalideerd.success) {
    const eerste = gevalideerd.error.issues[0];
    return {
      ok: false,
      melding: eerste?.message ?? t('auth.fout.invoer'),
      ...(eerste?.path[0] === 'email' ? { veld: 'email' as const } : {}),
      ...(eerste?.path[0] === 'wachtwoord' ? { veld: 'wachtwoord' as const } : {}),
    };
  }

  // ⚠️ `emailRedirectTo` draagt het label waaraan de onboarding na de code een bevestiging herkent: onder PKCE komt
  //    er geen `type=signup` meer terug (QS8-1099, `linksignaal.ts`).
  const { data, error } = await supabase().auth.signUp({
    email: gevalideerd.data.email,
    password: gevalideerd.data.wachtwoord,
    options: {
      emailRedirectTo: aanmeldRedirect(clientEnv().appUrl),
      ...(proefplanSleutel === null ? {} : { data: { proefplan: proefplanSleutel } }),
    },
  });

  if (error) {
    reportError(error, 'auth.signUp');
    return { ok: false, ...vertaal(error.message) };
  }

  // Het profiel wordt niet hier aangemaakt maar door de trigger
  // `handle_new_user` op `auth.users` (migratie 0002). Dat is met opzet: een
  // account zonder profiel mag niet kunnen bestaan, ook niet als de client
  // halverwege wegvalt.
  //
  // ⚠️ Alleen de sessie beslist. Nooit een tak op `data.user.identities`: die is leeg voor een adres dat al bestaat,
  //    en daarmee zou het scherm verraden welke adressen een account hebben.
  const bevestigen = data.session === null;
  if (bevestigen) onthoudBevestigmail();
  return { ok: true, bevestigen };
}

export async function signInWithEmail(invoer: InloggenInvoer): Promise<Uitkomst> {
  const gevalideerd = inloggenSchema.safeParse(invoer);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('auth.fout.invoer')) };
  }

  const { error } = await supabase().auth.signInWithPassword({
    email: gevalideerd.data.email,
    password: gevalideerd.data.wachtwoord,
  });

  if (error) {
    reportError(error, 'auth.signIn');
    return { ok: false, ...vertaal(error.message) };
  }

  return { ok: true };
}

export async function signOut(): Promise<Uitkomst> {
  const { error } = await supabase().auth.signOut();
  if (error) {
    reportError(error, 'auth.signOut');
    return { ok: false, melding: t('auth.fout.uitloggen') };
  }
  return { ok: true };
}

/**
 * ⚠️ **Een functie en geen constante** — QS8-115. Een `const` met `t()` erin
 *    wordt één keer bij het importeren opgebouwd, en dat is vóórdat het profiel
 *    geladen is. De taal staat dan vast op de apparaattaal, ook nadat de
 *    gebruiker een andere heeft gekozen. Zelfde val als bij `BEVESTIGING` in
 *    `shared/ui`, en de reden dat elke meldingentabel in dit project een functie
 *    hoort te zijn.
 */
function verwijderMelding(reden: string | undefined): string {
  const tabel: Readonly<Record<string, string>> = {
    not_signed_in: t('auth.verwijder.verlopen'),
    last_admin: t('auth.verwijder.enige_beheerder'),
  };

  return tabel[reden ?? ''] ?? t('auth.verwijder.mislukt_kort');
}

/**
 * Verwijdert het eigen account — Q-TODO A3, en een AVG-verplichting.
 *
 * ⚠️ Onomkeerbaar. De bevestiging hoort in het scherm, niet hier en niet in de
 *    database: alleen het scherm weet of de gebruiker begrepen heeft wat hij
 *    weggooit.
 *
 * ⚠️ Wat er gebeurt, volgens het besluit "cascade voor je eigen data, maar
 *    anonimiseren bij goedkeuringen" (migratie 0031):
 *
 *      * weg: je doelen, weekdoelen, voltooiingen, Dagzetten, punten, reeksen en
 *        lidmaatschappen;
 *      * ook weg (QS8-987, 0408): je weekafsluitingen met de reacties van anderen
 *        eronder, en je eigen reacties bij anderen;
 *      * blijft staan zonder je naam: goedkeuringen die jij aan een ander gaf,
 *        je kettingschakels en je chatberichten. Die zijn bewijs en gesprek voor iemand anders, en
 *        die raakt hij niet kwijt omdat jij vertrekt.
 *
 * ⚠️ Na afloop is de sessie waardeloos: het account bestaat niet meer. Uitloggen
 *    hoort er daarom direct achteraan, anders blijft het scherm hangen op een
 *    token dat overal een 401 oplevert.
 *
 * ⚠️ **Lokaal uitloggen, zonder aanroep naar de server — QS8-1076.** Een gewone
 *    `signOut()` stuurt `POST /auth/v1/logout` met de JWT van een gebruiker die
 *    niet meer bestaat, en dat geeft 403 `user_not_found`: een fout in de console
 *    en ruis in Sentry. De server heeft de sessies al weggegooid met het account;
 *    er valt daar niets meer af te melden. `wisSessieLokaalNaVerwijdering()` wist
 *    alleen de sessie op dit apparaat (`scope: 'local'` alleen doet dat in auth-js
 *    2.112 níet, zie `lib/sessieopslag.ts`). Getoetst met een echte client in
 *    `verwijder-account.test.ts`.
 */
export async function verwijderMijnAccount(): Promise<Uitkomst> {
  const { data, error } = await supabase().rpc('verwijder_mijn_account');

  if (error) {
    reportError(error, 'auth.deleteAccount');
    return { ok: false, melding: t('auth.verwijder.mislukt') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string };

  if (uitkomst.ok !== true) {
    return {
      ok: false,
      melding: verwijderMelding(uitkomst.reason),
    };
  }

  // ⚠️ De fout wordt hier bewust geslikt. Het account ís weg; melden dat
  //    uitloggen niet lukte, suggereert dat de verwijdering mislukt is.
  // ⚠️ De vlag staat vóór het wissen (de routewacht reageert op SIGNED_OUT), en gaat terug als het wissen faalt: anders
  //    leest de volgende op dit apparaat bij zijn eerste bezoek aan /welkom dat er een account weg is.
  markeerAccountVerwijderd();
  try {
    await wisSessieLokaalNaVerwijdering();
  } catch (fout) {
    neemAfscheid();
    reportError(fout, 'auth.deleteAccount.lokaalWissen');
  }

  return { ok: true };
}

/** Alleen Google — besluit A van 22-09-2026, Apple definitief weg in QS8-877. */
export type OAuthProvider = 'google';

/**
 * Inloggen met Google.
 *
 * ⚠️ Werkt op dit moment alleen op web, en alleen als de provider in het
 *    Supabase-dashboard aanstaat (QS8-25); het scherm tekent de knop pas dan, zie
 *    `oauth-aanbod.ts`. Op native heeft dit `expo-web-browser` en
 *    `expo-auth-session` nodig — dat zijn dependencies, en die keuze ligt bij
 *    Quinten (CLAUDE.md). Zie docs/Q-TODO.docx.
 *
 *    Het geeft daarom een nette melding terug in plaats van een halve
 *    inlogpoging die stilvalt op een leeg scherm.
 */
export async function signInWithOAuth(provider: OAuthProvider): Promise<Uitkomst> {
  if (Platform.OS !== 'web') {
    return {
      ok: false,
      melding: t('auth.oauth.alleen_browser'),
    };
  }

  const { error } = await supabase().auth.signInWithOAuth({ provider });

  if (error) {
    reportError(error, 'auth.oauth', { name: provider });
    return { ok: false, melding: t('auth.oauth.mislukt') };
  }

  return { ok: true };
}
