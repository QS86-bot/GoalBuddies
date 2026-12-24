import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * De opslag van de sessie, met één extra stand: vergeten — QS8-1076.
 *
 * ⚠️ **Waarom dit bestaat.** Na het verwijderen van je account moet de sessie op dit apparaat weg, zónder aanroep
 *    naar de server: die kent de gebruiker niet meer en geeft op `POST /auth/v1/logout` een 403 `user_not_found`.
 *    📏 In `@supabase/auth-js` 2.112 stuurt `signOut()` die aanroep **ook met `scope: 'local'`**: hij doet het zodra
 *    er een token in de opslag staat (`_signOut` in `GoTrueClient`). `_removeSession()` doet wat we willen, maar is
 *    privé.
 *
 *    Daarom de omweg langs een publiek gedrag: auth-js leest de sessie bij elke aanroep opnieuw uit de opslag. Zolang
 *    deze opslag "vergeet", ziet `signOut()` geen token, slaat hij de server over, en wist hij daarna de sleutels in
 *    de echte opslag en meldt hij `SIGNED_OUT`. `verwijder-account.test.ts` legt dat vast met een echte client: een
 *    nieuwe versie van auth-js die dit anders doet, maakt die test rood.
 *
 * ⚠️ **Op het web dezelfde opslag als zonder deze laag.** auth-js kiest zonder eigen opslag `globalThis.localStorage`
 *    als die er is, en anders een opslag in het geheugen. Deze laag doet hetzelfde, zodat een bestaande sessie na
 *    deze wijziging gewoon blijft staan: de sleutel is dezelfde en de plek ook.
 */
export interface Sessieopslag {
  getItem(sleutel: string): string | null | Promise<string | null>;
  setItem(sleutel: string, waarde: string): void | Promise<void>;
  removeItem(sleutel: string): void | Promise<void>;
}

export interface VergeetbareOpslag extends Sessieopslag {
  vergeet(aan: boolean): void;
}

function webOpslag(): Sessieopslag {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (ls) return ls;
  } catch {
    // Een browser die localStorage afschermt (privémodus, een sandbox-iframe) gooit bij het lezen; auth-js valt dan
    // ook terug op het geheugen.
  }
  const kast = new Map<string, string>();
  return {
    getItem: (k) => kast.get(k) ?? null,
    setItem: (k, v) => void kast.set(k, v),
    removeItem: (k) => void kast.delete(k),
  };
}

/** `onderliggend` weglaten betekent: het web, met dezelfde keuze die auth-js zelf maakt. */
export function vergeetbareOpslag(onderliggend?: Sessieopslag): VergeetbareOpslag {
  let echt: Sessieopslag | undefined = onderliggend;
  const bron = (): Sessieopslag => (echt ??= webOpslag());
  let vergeten = false;
  return {
    getItem: (k) => (vergeten ? null : bron().getItem(k)),
    setItem: (k, v) => bron().setItem(k, v),
    removeItem: (k) => bron().removeItem(k),
    vergeet: (aan) => {
      vergeten = aan;
    },
  };
}

/** Wist de sessie op dit apparaat zonder aanroep naar de server. Gooit niet. */
export async function wisSessieLokaal(client: Pick<SupabaseClient, 'auth'>, opslag: VergeetbareOpslag): Promise<void> {
  opslag.vergeet(true);
  try {
    await client.auth.signOut({ scope: 'local' });
  } finally {
    opslag.vergeet(false);
  }
}
