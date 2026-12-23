import { reportError } from '@/lib/observability';

/**
 * Het aanbod van de browser om de app te installeren — QS8-915.
 *
 * ⚠️ **Een bron met een eigen doel en geen luisteraar in een component.** `beforeinstallprompt` vuurt één keer,
 *    vroeg, en een component dat pas luistert als je Instellingen opent, mist hem. `RootLayout` start de bron bij
 *    het opstarten; de schermen lezen alleen. Het `doel` is injecteerbaar, zodat de toetsing een gewoon
 *    `EventTarget` voedt en geen browser nodig heeft.
 *
 * ⚠️ **`prompt()` mag maar één keer per event.** Na een keuze (aanvaard of afgewezen) is het event verbruikt en
 *    verdwijnt de knop; de browser doet zelf een nieuw aanbod als hij dat wil. Een knop die blijft staan, doet bij
 *    de tweede tik niets.
 */

/** Het deel van `BeforeInstallPromptEvent` dat we gebruiken (het staat niet in lib.dom). */
export interface Installatieaanbod extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>;
}

export type Installatieuitkomst = 'geaccepteerd' | 'afgebroken' | 'geen-aanbod' | 'mislukt';

export interface Installatiemomentopname {
  readonly aanbod: boolean;
  readonly geinstalleerd: boolean;
}

type Luisteraar = () => void;

export interface Installatiebron {
  /** Begint te luisteren; geeft de functie die ermee ophoudt. Dubbel starten is veilig. */
  readonly start: () => () => void;
  readonly momentopname: () => Installatiemomentopname;
  readonly abonneer: (l: Luisteraar) => () => void;
  readonly installeer: () => Promise<Installatieuitkomst>;
}

export function maakInstallatiebron(doel: EventTarget): Installatiebron {
  let aanbod: Installatieaanbod | null = null;
  let geinstalleerd = false;
  let stand: Installatiemomentopname = { aanbod: false, geinstalleerd: false };
  const luisteraars = new Set<Luisteraar>();

  // Een nieuw object alleen bij verandering: `useSyncExternalStore` vergelijkt op identiteit.
  function ververs() {
    const nieuw = { aanbod: aanbod !== null, geinstalleerd };
    if (nieuw.aanbod === stand.aanbod && nieuw.geinstalleerd === stand.geinstalleerd) return;
    stand = nieuw;
    luisteraars.forEach((l) => l());
  }

  const bijAanbod = (e: Event) => {
    // Zonder preventDefault toont Chrome zijn eigen minibalk en is `prompt()` niet meer aan ons.
    e.preventDefault();
    aanbod = e as Installatieaanbod;
    ververs();
  };
  const bijGeinstalleerd = () => {
    aanbod = null;
    geinstalleerd = true;
    ververs();
  };

  return {
    // Dubbel starten is veilig: `addEventListener` met dezelfde functie voegt niets toe.
    start: () => luisterNaar(doel, bijAanbod, bijGeinstalleerd),
    momentopname: () => stand,
    abonneer: (l) => {
      luisteraars.add(l);
      return () => void luisteraars.delete(l);
    },
    async installeer() {
      const huidig = aanbod;
      if (huidig === null) return 'geen-aanbod';
      // Verbruikt, wat de keuze ook wordt.
      aanbod = null;
      ververs();
      const uitkomst = await vraagInstallatie(huidig);
      if (uitkomst === 'geaccepteerd') {
        geinstalleerd = true;
        ververs();
      }
      return uitkomst;
    },
  };
}

/** Toont het dialoogvenster van de browser en leest de keuze. */
async function vraagInstallatie(aanbod: Installatieaanbod): Promise<Installatieuitkomst> {
  try {
    await aanbod.prompt();
    const keuze = await aanbod.userChoice;
    return keuze.outcome === 'accepted' ? 'geaccepteerd' : 'afgebroken';
  } catch (fout) {
    // Meestal `NotAllowedError`: geen gebruikersgebaar of een al verbruikt event. De gebruiker leest "mislukt"; wij willen weten waarom.
    reportError(fout, 'pwa.installeren');
    return 'mislukt';
  }
}

function luisterNaar(doel: EventTarget, bijAanbod: (e: Event) => void, bijGeinstalleerd: () => void): () => void {
  doel.addEventListener('beforeinstallprompt', bijAanbod);
  doel.addEventListener('appinstalled', bijGeinstalleerd);
  return () => {
    doel.removeEventListener('beforeinstallprompt', bijAanbod);
    doel.removeEventListener('appinstalled', bijGeinstalleerd);
  };
}
