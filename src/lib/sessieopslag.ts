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
 *    als die er is en beschrijfbaar is, en anders een opslag in het geheugen (`kiesWebOpslag()`). Deze laag doet hetzelfde, zodat een bestaande sessie na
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

/**
 * Dezelfde keuze als `supportsLocalStorage()` in auth-js: alleen in een browser, alleen als `localStorage` een object
 * is, en alleen als er echt in geschreven kan worden. Anders het geheugen. 📏 Zonder de schrijftest kon een browser
 * met een volle of afgeschermde opslag niet meer inloggen, waar auth-js daar een sessie in het geheugen houdt
 * (securityreview QS8-1076).
 */
export function kiesWebOpslag(omgeving: { window?: unknown; document?: unknown; localStorage?: unknown } = globalThis): Sessieopslag {
  if (omgeving.window !== undefined && omgeving.document !== undefined) {
    try {
      const ls = omgeving.localStorage as Storage | undefined;
      if (typeof ls === 'object' && ls !== null) {
        const proef = `lswt-${Math.random()}`;
        ls.setItem(proef, proef);
        ls.removeItem(proef);
        return ls;
      }
    } catch {
      // Een browser die localStorage afschermt of vol heeft, gooit hier; auth-js valt dan ook terug op het geheugen.
    }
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
  const bron = (): Sessieopslag => (echt ??= kiesWebOpslag());
  let vergeten = false;
  return {
    // Alleen de sessiesleutel zelf (`sb-<ref>-auth-token`) wordt vergeten. De rest blijft leesbaar, zodat auth-js bij
    // het wissen ook de PKCE-sloten vindt die hij via een index opzoekt.
    getItem: (k) => (vergeten && k.endsWith('-auth-token') ? null : bron().getItem(k)),
    setItem: (k, v) => bron().setItem(k, v),
    removeItem: (k) => bron().removeItem(k),
    vergeet: (aan) => {
      vergeten = aan;
    },
  };
}

/**
 * Wist de sessie op dit apparaat zonder aanroep naar de server.
 *
 * ⚠️ Kan gooien als de opslag zelf faalt bij het wissen; de aanroeper vangt dat (`verwijderMijnAccount()`).
 */
export async function wisSessieLokaal(client: Pick<SupabaseClient, 'auth'>, opslag: VergeetbareOpslag): Promise<void> {
  opslag.vergeet(true);
  try {
    await client.auth.signOut({ scope: 'local' });
  } finally {
    opslag.vergeet(false);
  }
}
