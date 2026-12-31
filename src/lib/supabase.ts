import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import type { Database } from './database.types.correcties';
import { clientEnv } from './env';
import { vergeetbareOpslag, wisSessieLokaal, type VergeetbareOpslag } from './sessieopslag';

/** De client met het schema erin: elke query is getypeerd tegen de database. */
export type Db = SupabaseClient<Database>;

/**
 * De gedeelde Supabase-client voor web én native.
 *
 * Sessies worden op native in AsyncStorage bewaard en op web in localStorage,
 * dat de client zelf regelt. `detectSessionInUrl` staat alleen op web aan, omdat
 * OAuth-callbacks daar via de URL binnenkomen.
 *
 * ⚠️⚠️ **PKCE en niet implicit — QS8-1099 (H2 van QS8-25, login-CSRF van QS8-1059).**
 *    Onder implicit stonden de tokens in het terugkeeradres (`#access_token=…`), en nam
 *    de client elke zulke link over: ook een onderschepte, en ook een met de tokens van
 *    een ánder account. Onder PKCE komt er een `?code=` terug die alleen inwisselbaar is
 *    met de code-verifier uit de opslag van de browser die de flow startte. 📏 Gemeten in
 *    auth-js 2.112.3 (`_getSessionFromURL`): met `pkce` wordt een `#access_token` niet
 *    meer overgenomen ("Not a valid PKCE flow url"). De prijs: een link uit een mail werkt
 *    alleen in de browser waarin je hem aanvroeg; zie `linksignaal.ts`.
 *
 *    ⚠️ PKCE maakt een eigen schema (`goalbuddies://`) op de terugkeerlijst niet veilig:
 *    wie de flow start, kiest ook de verifier (security-review QS8-1097, M1).
 *
 * ⚠️ Deze client gebruikt uitsluitend de anon-key en draait dus volledig onder
 *    RLS. Elke autorisatie zit in de database, nooit hier.
 */

/**
 * Elke externe call heeft een timeout (CLAUDE.md, coderegel 14).
 *
 * ⚠️ Hier en niet per aanroep. Zonder deze regel hangt een verzoek dat nooit
 *    terugkomt oneindig, en dan staat er een scherm zonder spinner, zonder fout
 *    en zonder knop — de ergste van de drie staten, want hij is niet te
 *    onderscheiden van "het duurt even".
 *
 * ⚠️ Vijftien seconden: ruim boven wat een trage mobiele verbinding nodig heeft,
 *    ruim onder wat iemand accepteert voordat hij de app weggooit.
 */
const TIMEOUT_MS = 15_000;

/**
 * ⚠️ **Een Edge Function krijgt meer tijd, en dat is geen ruimhartigheid maar
 *    rekenwerk.** De Doelcoach doet een Anthropic-call; `doelcoach/index.ts`
 *    geeft die zelf 30 seconden, en de kop van `app/doel/coach/[id].tsx` zegt
 *    dat hij er gemeten twintig nodig heeft. Met de vijftien hierboven brak de
 *    client dus élke AI-call af vóórdat hij klaar kón zijn — de job liep door,
 *    kwam op `done` en de gebruiker kreeg "Het lukte niet".
 *
 * ⚠️ Vijfendertig en niet dertig: de functie mag zijn eigen dertig volmaken en
 *    daarna nog antwoorden. Een client-timeout die gelijkloopt met de
 *    server-timeout wint soms en verliest soms, en dat is de vervelendste soort
 *    fout om terug te vinden.
 */
const FUNCTIE_TIMEOUT_MS = 35_000;

/**
 * Een verlopen timeout heet hier `AbortError` — QS8-950.
 *
 * ⚠️ postgrest-js ziet alleen `AbortError` als definitief. Een verlopen timeout heette
 *    anders, en elke GET die bleef hangen ging daardoor drie keer opnieuw: 4 × 15 s plus
 *    1, 2 en 4 s wachten is 67 seconden spinner in plaats van 15. Een verbroken
 *    verbinding wordt nog wel herhaald, en dat is de bedoeling.
 *
 * ⚠️ **De toets kijkt naar het signaal en niet naar de naam van de fout.** Op web heet die
 *    `TimeoutError`, maar op iOS en Android vervangt Expo `fetch`, en daar komt een gewone
 *    fout terug ("canceled") die de reden niet meedraagt (`expo/src/winter/fetch`).
 */
export async function fetchMetTimeout(invoer: RequestInfo | URL, opties?: RequestInit): Promise<Response> {
  const adres = typeof invoer === 'string' ? invoer : invoer instanceof URL ? invoer.href : invoer.url;
  const signal = AbortSignal.timeout(adres.includes('/functions/v1/') ? FUNCTIE_TIMEOUT_MS : TIMEOUT_MS);
  try {
    return await fetch(invoer, { ...opties, signal });
  } catch (fout: unknown) {
    if (!signal.aborted) throw fout;
    const melding = fout instanceof Error ? fout.message : String(fout);
    throw Object.assign(new Error(melding, { cause: fout }), { name: 'AbortError' });
  }
}

let cached: Db | undefined;

/** De sessieopslag van de client; zie `sessieopslag.ts` (QS8-1076). */
let opslag: VergeetbareOpslag | undefined;

export function supabase(): Db {
  if (cached) return cached;

  const env = clientEnv();
  const isWeb = Platform.OS === 'web';
  opslag = vergeetbareOpslag(isWeb ? undefined : AsyncStorage);

  cached = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      storage: opslag,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: isWeb,
      flowType: 'pkce',
    },
    global: { fetch: fetchMetTimeout },
  });

  return cached;
}

/**
 * De sessie op dit apparaat wissen zonder `POST /auth/v1/logout` — alleen voor na het verwijderen van je account,
 * als de server de gebruiker niet meer kent (QS8-1076). Gewoon uitloggen gaat via `auth.signOut()`.
 */
export async function wisSessieLokaalNaVerwijdering(): Promise<void> {
  const client = supabase();
  if (opslag) await wisSessieLokaal(client, opslag);
}
