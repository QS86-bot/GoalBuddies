import { supabase } from './supabase';

/**
 * De enige plek waar de app een realtime-kanaal opent — QS8-940.
 *
 * ⚠️⚠️ **Twee keer dezelfde naam is bij supabase-js hetzelfde kanaal.**
 *    `channel('x')` geeft het bestaande kanaal terug als dat er al is, en
 *    `.on('postgres_changes')` gooit zodra dat kanaal al aangemeld is. Tabbladen
 *    blijven gemount, dus Vandaag en Groep vroegen allebei om `beoordelingen` en
 *    het tweede scherm viel om in de foutstaat. Pas na herladen, met één scherm
 *    gemount, werkte het weer.
 *
 * Elk kanaal krijgt daarom een eigen volgnummer. De naam betekent niets voor de
 * server: wat je krijgt bepalen de filters en RLS, niet het topic. ⚠️ Komen er
 * ooit private channels, dan moet een policy op `realtime.topic()` het
 * achtervoegsel `#n` kennen.
 *
 * ⚠️ `tests/beloftes/realtime-tegelijk.test.ts` houdt vast dat er nergens anders
 *    een `.channel(` staat, en draait beide abonnementen op de echte client.
 */
let volgnummer = 0;

export function eigenKanaal(naam: string): ReturnType<ReturnType<typeof supabase>['channel']> {
  volgnummer += 1;
  return supabase().channel(`${naam}#${volgnummer}`);
}

/** Van wie een abonnement is. `null` betekent: geen sessie, of nog niet bekend. */
export type Luisteraccount = string | null;

/**
 * Eén abonnement voor alle schermen van één account die naar hetzelfde luisteren.
 *
 * De eerste luisteraar opent het, de laatste die opzegt sluit het. Zo kost een
 * tweede tabblad geen tweede kanaal op de gratis tier.
 *
 * ⚠️⚠️ **Zonder account gaat er niets open, en een ander account krijgt een eigen
 *    kanaal.** Twee gemeten redenen (QS8-940):
 *    - Een scherm mount eerder dan de sessie bekend is. Het kanaal ging dan zonder
 *      gebruikerstoken naar de server, en supabase-js stuurde het token niet na: RLS
 *      zag een anonieme bezoeker en er kwam geen enkele melding binnen.
 *    - Tabbladen blijven gemount na uitloggen. Het kanaal van A stond dan nog open
 *      als B inlogde.
 *    Het account is daarom een verplicht argument: zo kan geen aanroeper het vergeten.
 *
 * ⚠️ Elke luisteraar krijgt een eigen sleutel en niet de functie zelf. Geven twee
 *    schermen dezelfde functie mee, dan zou het opzeggen van de een ook de ander
 *    weghalen. Twee keer opzeggen doet om dezelfde reden niets.
 *
 * ⚠️ **`open` roept `dicht()` aan als het kanaal gesloten is**, ook als de server
 *    dat deed. Anders haakt elk volgend scherm aan bij een dood kanaal, zolang er
 *    nog één tabblad gemount is (security-review QS8-940, L1). Het volgende scherm
 *    opent dan een nieuw kanaal, en dat bedient ook de schermen die er al stonden.
 *    Niet vanzelf heropenen: een server die blijft sluiten, gaf dan een lus.
 */
export function gedeeldAbonnement(
  open: (meld: () => void, dicht: () => void) => () => void,
): (account: Luisteraccount, opWijziging: () => void) => () => void {
  const perAccount = new Map<string, (opWijziging: () => void) => () => void>();

  return (account, opWijziging) => {
    if (account === null) return () => undefined;
    let volg = perAccount.get(account);
    if (volg === undefined) {
      volg = eenAbonnement(open);
      perAccount.set(account, volg);
    }
    return volg(opWijziging);
  };
}

function eenAbonnement(
  open: (meld: () => void, dicht: () => void) => () => void,
): (opWijziging: () => void) => () => void {
  const luisteraars = new Map<symbol, () => void>();
  let huidig: { sluit: () => void } | null = null;

  const meld = () => {
    for (const luisteraar of [...luisteraars.values()]) luisteraar();
  };
  const heropen = () => {
    // Alleen het huidige kanaal mag zichzelf afmelden; een late melding van een vorig kanaal doet niets.
    const dit = {
      sluit: open(meld, () => {
        if (huidig === dit) huidig = null;
      }),
    };
    huidig = dit;
  };

  return (opWijziging) => {
    const sleutel = Symbol('luisteraar');
    // Eerst openen: gooit dat, dan blijft er geen luisteraar achter zonder opzegfunctie.
    if (huidig === null) heropen();
    luisteraars.set(sleutel, opWijziging);

    return () => {
      if (!luisteraars.delete(sleutel) || luisteraars.size > 0) return;
      const laatste = huidig;
      huidig = null;
      laatste?.sluit();
    };
  };
}
