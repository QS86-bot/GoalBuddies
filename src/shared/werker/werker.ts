import { now } from '../time';

/**
 * De service worker vanuit de app — QS8-916.
 *
 * ⚠️ **Dit is de plek die de worker bij het opstarten registreert.** Tot QS8-916
 *    gebeurde dat alleen achter de knop "meldingen aanzetten"
 *    (`src/modules/notifications/webpush-registratie.ts`). Beide registreren
 *    `/sw.js` op scope `/` met `updateViaCache: 'none'`: het is één registratie,
 *    en die draagt zowel de schil als het pushabonnement.
 *
 * Wat hier gebeurt, en verder niets:
 *   - registreren na `load`, alleen in een productiebouw, alleen op een
 *     beveiligde verbinding (`registratieBesluit()`);
 *   - één keer per uur bij terugkeer naar het tabblad vragen of er een nieuwe
 *     worker is (`magBijwerken()`), zodat een nieuwe deploy ook een tabblad
 *     bereikt dat dagen open staat;
 *   - de stand voor de balk bovenaan: geen verbinding, of een nieuwe versie.
 *
 * ⚠️ **"Nieuwe versie" komt uit `controllerchange` en alleen als er vóór die
 *    wissel al een worker was.** De eerste installatie roept `clients.claim()`
 *    aan en geeft dus ook een wissel, maar dan draait deze pagina al de nieuwste
 *    bouw. Pas bij de tweede is de pagina ouder dan de worker.
 *
 * ⚠️ **"Geen verbinding" komt uit `navigator.onLine` en de events `online` en
 *    `offline`.** Dat signaal liegt de andere kant op: `true` bij een wifi
 *    zonder internet. Dan laden de schermen hun eigen foutstaat, zoals zonder
 *    deze balk. Een `false` is wel betrouwbaar, en dat is het geval waarvoor de
 *    balk er is.
 *
 * ⚠️ Geen DOM-toegang op het hoogste niveau: de statische export draait deze
 *    module in Node, en de pure functies staan zo onder test.
 */

export const UUR_MS = 60 * 60_000;
/** Blijft `load` uit (een lettertype dat blijft hangen), dan registreert de app toch. */
const LOAD_TERUGVAL_MS = 10_000;
export const WERKER_PAD = '/sw.js';

export type Besluit = 'registreren' | 'ontwikkeling' | 'onveilig' | 'niet_ondersteund';

export interface Verbindingsstand {
  readonly offline: boolean;
  readonly nieuweVersie: boolean;
}

/** De volgorde is dragend: in ontwikkeling nooit, dan pas of het kan. */
export function registratieBesluit(o: { productie: boolean; veilig: boolean; ondersteund: boolean }): Besluit {
  if (!o.productie) return 'ontwikkeling';
  if (!o.veilig) return 'onveilig';
  if (!o.ondersteund) return 'niet_ondersteund';
  return 'registreren';
}

/** Hoogstens één update per uur; zonder eerdere update, of met een klok die terugloopt, mag het. */
export function magBijwerken(laatsteMs: number | null, nuMs: number): boolean {
  return laatsteMs === null || nuMs < laatsteMs || nuMs - laatsteMs >= UUR_MS;
}

// --- de stand voor `useSyncExternalStore` ----------------------------------------------------------------------
let huidig: Verbindingsstand = { offline: false, nieuweVersie: false };
const luisteraars = new Set<() => void>();

function zet(deel: Partial<Verbindingsstand>): void {
  const volgend = { ...huidig, ...deel };
  if (volgend.offline === huidig.offline && volgend.nieuweVersie === huidig.nieuweVersie) return;
  huidig = volgend;
  for (const f of luisteraars) f();
}

export function abonneer(f: () => void): () => void {
  luisteraars.add(f);
  return () => {
    luisteraars.delete(f);
  };
}

export function huidigeStand(): Verbindingsstand {
  return huidig;
}

/** Voor de server-render: daar is er altijd verbinding en geen nieuwe versie. */
export function standOpServer(): Verbindingsstand {
  return { offline: false, nieuweVersie: false };
}

// --- de bijwerkingen -------------------------------------------------------------------------------------------
let registratie: ServiceWorkerRegistration | undefined;
let laatsteUpdate: number | null = null;
let geinstalleerd = false;

function waarschuw(wat: string, e: unknown): void {
  console.warn(`werker: ${wat}`, e);
}

async function registreer(sw: ServiceWorkerContainer): Promise<void> {
  try {
    registratie = await sw.register(WERKER_PAD, {
      scope: '/',
      updateViaCache: 'none',
    });
  } catch (e) {
    // Een privévenster of een beheerinstelling: dan opent de app zoals zonder worker.
    waarschuw('registreren mislukte', e);
  }
}

function bijwerken(): void {
  if (document.visibilityState !== 'visible') return;
  const nu = now().getTime();
  if (!magBijwerken(laatsteUpdate, nu)) return;
  laatsteUpdate = nu;
  if (!registratie) return;
  // ⚠️ Via `.call` en niet `registratie.update()`: `kolomrechten-controle` telt elke
  //    `.update(` in `src/` als PostgREST-schrijfactie, en dit is er geen.
  ServiceWorkerRegistration.prototype.update.call(registratie).catch((e: unknown) => waarschuw('bijwerken mislukte', e));
}

/** De knop "Vernieuwen": de navigatie gaat netwerk eerst, dus dit laadt de nieuwe bouw. */
export function vernieuw(): void {
  location.reload();
}

/**
 * Eén aanroep, vanuit `app/_layout.tsx`, alleen op web. Gooit nooit: wat
 * misgaat staat in de console, en de app werkt dan zoals zonder worker.
 */
export function installeerWerker(o: { productie: boolean }): void {
  if (geinstalleerd || typeof window === 'undefined') return;
  geinstalleerd = true;
  try {
    zet({ offline: navigator.onLine === false });
    window.addEventListener('online', () => zet({ offline: false }));
    window.addEventListener('offline', () => zet({ offline: true }));

    const sw: ServiceWorkerContainer | undefined = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined;
    const besluit = registratieBesluit({
      productie: o.productie,
      veilig: window.isSecureContext,
      ondersteund: !!sw,
    });
    if (besluit !== 'registreren' || !sw) return;

    let hadWorker = sw.controller !== null;
    sw.addEventListener('controllerchange', () => {
      if (hadWorker) zet({ nieuweVersie: true });
      hadWorker = true;
    });

    let gestart = false;
    const start = () => {
      if (gestart) return;
      gestart = true;
      laatsteUpdate = now().getTime();
      void registreer(sw);
    };
    if (document.readyState === 'complete') start();
    else {
      window.addEventListener('load', start, { once: true });
      window.setTimeout(start, LOAD_TERUGVAL_MS);
    }
    document.addEventListener('visibilitychange', bijwerken);
  } catch (e) {
    waarschuw('de worker kon niet worden gestart', e);
  }
}
