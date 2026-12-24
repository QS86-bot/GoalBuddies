import { normaliseerZone } from '../../shared/time';

/**
 * De regel achter `useTijdzoneSync()` — QS8-472.
 *
 * ⚠️⚠️ **Een eigen bestand, en dat is een meting en geen smaak.** De hook
 *    importeert `ProfielProvider`, die trekt `lib/supabase` mee, en die trekt
 *    react-native mee. 📏 Nagemeten: een test die `useTijdzoneSync.ts`
 *    importeert valt om met `RolldownError: Flow is not supported` op
 *    `node_modules/react-native/index.js` — `vitest` draait hier op
 *    `environment: 'node'`. Dat is dezelfde grens die `modules/auth/react.ts`
 *    sinds QS8-423 beschrijft, één laag dieper.
 *
 *    Zonder deze splitsing is het oordeel hieronder niet te testen, en dan is de
 *    enige grendel eronder het lezen van de code. Onwrikbare regel 18, vraag 3:
 *    een belofte die groen kan blijven terwijl ze breekt, bewaakt niets.
 */

/**
 * Moet de zone van het apparaat weggeschreven worden?
 *
 * ⚠️ **Apart van de hook omdat dit de énige logica hier is en een hook in deze
 *    suite niet te renderen valt** — `vitest` draait op `environment: 'node'` en
 *    er is geen testing-library. Zou dit oordeel in het effect blijven zitten,
 *    dan was het alleen met de hand te controleren, en dat is precies de vorm
 *    waar onwrikbare regel 18 vraag 3 over gaat: een belofte die groen kan
 *    blijven terwijl ze breekt.
 *
 * ⚠️ `geprobeerd` telt ook ná een mislukte poging mee. Een structureel falende
 *    schrijfactie is anders een oneindige lus tegen PostgREST, en
 *    `max_connections` is 60 voor de héle database.
 */
export function moetSynchroniseren({
  opgeslagen,
  apparaat,
  geprobeerd,
}: {
  /** Wat er nu in `profiles.tz` staat. Leeg betekent: nog nooit gezet. */
  readonly opgeslagen: string;
  /** Wat `apparaatTijdzone()` teruggaf — altijd een geldige zone. */
  readonly apparaat: string;
  /** De zone die we voor deze gebruiker al aangeboden hebben, of `null`. */
  readonly geprobeerd: string | null;
}): boolean {
  if (geprobeerd === apparaat) return false;
  if (opgeslagen === '') return true;

  // ⚠️ Vergelijken op de kanonieke vorm: `Intl` accepteert `europe/amsterdam`,
  //    en dan zou een profiel dat prima werkt bij elke start herschreven worden.
  return normaliseerZone(opgeslagen) !== apparaat;
}

/**
 * Welke zone deze gebruiker in deze sessie al aangeboden kreeg — QS8-1080.
 *
 * ⚠️⚠️ **Dit stond in een `useRef`, en die leeft één paginalading.** Op het web is elke
 *    volle lading (een herlaadknop, een gedeelde link, een nieuw tabblad op dezelfde sessie)
 *    een nieuwe React-boom, dus een lege ref. Zolang de database de zone overneemt maakt dat
 *    niets uit: de volgende lading leest de nieuwe zone en schrijft niet. Neemt hij haar níet
 *    over (een mislukte of afgebroken schrijfactie, een server die de spelling anders
 *    terugschrijft, een nagebootste Supabase), dan schreef elke lading opnieuw. 📏 Gemeten in
 *    de webexport met een netwerkteller: drie ladingen van Vandaag en Profiel tegen een server
 *    die de zone niet overneemt gaven drie keer `PATCH /rest/v1/profiles`; met dit geheugen één.
 *
 * ⚠️ **De sessie is de grens, niet de app.** Op het web is dat `sessionStorage` (per tabblad,
 *    weg bij sluiten), op native de levensduur van het proces. Een mislukte poging probeert
 *    het dus pas in een volgende sessie opnieuw; dat is de prijs van "hooguit één keer".
 *
 * ⚠️ **Per gebruiker**, om dezelfde reden als de ref het was (security-review QS8-472): op een
 *    gedeeld toestel mag de poging van A die van B niet overslaan.
 */
export interface SyncGeheugen {
  readonly lees: (userId: string) => string | null;
  readonly onthoud: (userId: string, zone: string) => void;
}

type Opslag = Pick<Storage, 'getItem' | 'setItem'>;

const SLEUTEL = 'goalbuddies.tz-sync.';

/** Een geheugen op `opslag`, en in het werkgeheugen als die er niet is of weigert. */
export function sessieGeheugen(opslag: Opslag | null): SyncGeheugen {
  const reserve = new Map<string, string>();
  return {
    lees: (userId) => {
      try {
        const waarde = opslag?.getItem(SLEUTEL + userId) ?? null;
        if (waarde !== null) return waarde;
      } catch {
        // Een geweigerde opslag (privémodus) valt terug op het werkgeheugen hieronder.
      }
      return reserve.get(userId) ?? null;
    },
    onthoud: (userId, zone) => {
      reserve.set(userId, zone);
      try {
        opslag?.setItem(SLEUTEL + userId, zone);
      } catch {
        // Idem: dan onthoudt alleen het werkgeheugen het, voor de duur van deze lading.
      }
    },
  };
}

/**
 * De zone die nu weggeschreven moet worden, of `null` — en als er een is, is hij onthouden.
 *
 * ⚠️ **Onthouden vóór het schrijven, en een mislukte poging telt mee**, om de reden die bij
 *    `moetSynchroniseren()` staat: anders is een structureel falende schrijfactie een lus.
 *
 * ⚠️ **Het profiel moet van déze gebruiker zijn.** `ProfielProvider` laat bij een accountwissel
 *    de oude rij staan tot de nieuwe binnen is; een besluit op `profiel.tz` van A in het venster
 *    waarin `userId` al B is, is een besluit over de verkeerde rij.
 */
export function teSchrijvenZone({
  userId,
  profiel,
  apparaat,
  geheugen,
}: {
  readonly userId: string;
  readonly profiel: { readonly id: string; readonly tz: string };
  readonly apparaat: string;
  readonly geheugen: SyncGeheugen;
}): string | null {
  if (profiel.id !== userId) return null;
  if (!moetSynchroniseren({ opgeslagen: profiel.tz, apparaat, geprobeerd: geheugen.lees(userId) })) {
    return null;
  }
  geheugen.onthoud(userId, apparaat);
  return apparaat;
}
