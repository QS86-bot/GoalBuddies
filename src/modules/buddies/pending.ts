import AsyncStorage from '@react-native-async-storage/async-storage';

import { reportError } from '../../lib/observability';
import { now, ouderDan } from '../../shared/time';

import { isCodeVorm, normaliseerCode } from './schemas';

/**
 * De uitnodiging die nog op je wacht — QS8-59.
 *
 * ⚠️ Waarom dit bestaat. Iemand tikt een uitnodigingslink aan, drukt op "account
 *    maken", krijgt een bevestigingsmail, tikt die aan — en landt in een verse
 *    app-sessie. Het scherm met de code is dan allang weg. Zonder deze opslag
 *    komt zo iemand níét in de groep terecht, terwijl de uitnodigingspagina hem
 *    letterlijk belooft dat dat wél gebeurt.
 *
 *    Dat is geen randgeval: met e-mailbevestiging aan is het het hoofdpad, en het
 *    is precies de kapotte uitnodigingslink die in de Habit Huddle-analyse stil
 *    elke uitnodiging doodde.
 *
 * ⚠️ Bewust dezelfde opslag als de sessie (AsyncStorage op native, localStorage
 *    op web) en geen nieuwe dependency: `@react-native-async-storage/async-storage`
 *    zit er al voor de Supabase-client.
 *
 * ⚠️ **Een bewaarde link maakt niemand lid — QS8-964.** Hij brengt je naar het
 *    uitnodigingsscherm, en lid word je door daar zelf te tikken. Tot 22-12-2026
 *    trad de app binnen 24 uur vanzelf toe, en de link was van het apparaat: opende
 *    A hem en logde B daarna in, dan stond B in een groep waar B nooit voor koos.
 */

const SLEUTEL = 'goalbuddies.openstaande-uitnodiging';

/** Hoe lang de groep van `bewaarToegetredenGroep()` telt. */
export const UITNODIGING_GELDIG_UREN = 24;

/** Wat er in de opslag staat. Oudere vormen: een kale code, en `{ code, op }`. */
interface Bewaard {
  readonly code: string;
  /** Het account dat de link opende, of `null`: er was nog niemand ingelogd. */
  readonly wie?: string | null;
}

export interface OpenstaandeUitnodiging {
  readonly code: string;
  /** Van wie de link is. `null`: nog niet ingelogd, of een opslagvorm die het niet weet. */
  readonly wie: string | null;
}

/**
 * Bewaren en vergeten gaan achter elkaar. Bewaren leest eerst en schrijft dan; liepen er twee
 * door elkaar, dan schreef de traagste "van niemand" over het account heen dat net inlogde.
 */
let beurt: Promise<void> = Promise.resolve();
function opBeurt(doe: () => Promise<void>): Promise<void> {
  beurt = beurt.then(doe);
  return beurt;
}

/**
 * Onthoud de code, en bij welk account hij hoort — QS8-964.
 *
 * ⚠️ **Dezelfde link houdt zijn eerste account.** Het scherm bewaart bij elke wissel van
 *    sessie. Wisselt A naar B terwijl het openstaat, dan kwam de link van A anders op naam
 *    van B. Opent B hem zelf, dan is dat hiervan niet te onderscheiden; B leest dan ook dat
 *    een ander account hem opende.
 *
 * @returns van wie de link nu is.
 */
export async function bewaarOpenstaandeUitnodiging(
  code: string,
  wie: string | null,
): Promise<string | null> {
  const schoon = normaliseerCode(code);
  if (!isCodeVorm(schoon)) return wie;

  let eigenaar = wie;
  await opBeurt(async () => {
    try {
      const bewaard = await openstaandeUitnodiging();
      if (bewaard?.code === schoon) eigenaar = bewaard.wie ?? wie;

      const inhoud: Bewaard = { code: schoon, wie: eigenaar };
      await AsyncStorage.setItem(SLEUTEL, JSON.stringify(inhoud));
    } catch (fout) {
      // Niet gooien: de uitnodiging kwijtraken is vervelend, maar het mag het
      // aanmelden zelf niet blokkeren.
      reportError(fout, 'invite.remember');
    }
  });
  return eigenaar;
}

/** De uitnodiging die nog wacht, of `null`. */
export async function openstaandeUitnodiging(): Promise<OpenstaandeUitnodiging | null> {
  try {
    const bewaard = await AsyncStorage.getItem(SLEUTEL);
    if (bewaard === null) return null;

    // De vorm van vóór A49: een kale code.
    if (isCodeVorm(bewaard)) return { code: bewaard, wie: null };

    const gelezen = JSON.parse(bewaard) as Bewaard;
    if (!isCodeVorm(gelezen.code)) return null;

    return { code: gelezen.code, wie: typeof gelezen.wie === 'string' ? gelezen.wie : null };
  } catch (fout) {
    reportError(fout, 'invite.recall');
    return null;
  }
}

/** Vergeet de code: na toetreden, na "Niet nu", als hij niet meer werkt, en als hij van een ander account was. */
export async function vergeetOpenstaandeUitnodiging(): Promise<void> {
  await opBeurt(async () => {
    try {
      await AsyncStorage.removeItem(SLEUTEL);
    } catch (fout) {
      reportError(fout, 'invite.forget');
    }
  });
}

/**
 * Waar een bewaarde uitnodiging naartoe leidt: altijd het scherm, nooit de groep — QS8-964.
 *
 * `van=ander` zegt dat de link door een ander account geopend is. Het scherm zegt dat
 * dan ook, en bewaart hem niet opnieuw op naam van wie nu kijkt.
 */
export function padVoorUitnodiging(wachtend: OpenstaandeUitnodiging, userId: string): string {
  return isVanAnder(wachtend, userId)
    ? `/uitnodiging/${wachtend.code}?van=ander`
    : `/uitnodiging/${wachtend.code}`;
}

export function isVanAnder(wachtend: OpenstaandeUitnodiging, userId: string): boolean {
  return wachtend.wie !== null && wachtend.wie !== userId;
}

/**
 * De groep waar iemand al in kwam vóór zijn onboarding af was — QS8-805.
 *
 * ⚠️ **Waarom dit bestaat.** Wie op het uitnodigingsscherm op Deelnemen tikt vóór zijn
 *    profiel af is, wordt lid en niet genavigeerd; de bewaarde code is dan gewist. 📏 Op
 *    de web-export landde zo iemand na Klaar op `/` (main) of op de vragenlijst
 *    (QS8-793), en nooit op de groep waar hij lid van was. Hier staat welke groep
 *    dat was; `Uitnodigingswacht` stuurt erheen zodra de onboarding af is.
 *
 * ⚠️ **De sleutel draagt de user-id, en de waarde ook.** Een
 *    tweede account op hetzelfde apparaat hoort niet op de groep van het eerste te
 *    landen.
 *
 * ⚠️ Verloopt na `UITNODIGING_GELDIG_UREN`: het pad waarvoor dit bestaat duurt minuten. Wie twee dagen later pas zijn
 *    profiel afmaakt, krijgt de gewone route.
 */
const SLEUTEL_GROEP = 'goalbuddies.toegetreden-groep';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface BewaardeGroep {
  readonly userId: string;
  readonly groupId: string;
  readonly op: string;
}

const groepSleutel = (userId: string) => `${SLEUTEL_GROEP}.${userId}`;

export async function bewaarToegetredenGroep(userId: string, groupId: string): Promise<void> {
  try {
    const inhoud: BewaardeGroep = { userId, groupId, op: now().toISOString() };
    await AsyncStorage.setItem(groepSleutel(userId), JSON.stringify(inhoud));
  } catch (fout) {
    reportError(fout, 'invite.remember_group');
  }
}

/** De groep, of `null` als er niets staat, het verlopen is of van een ander account is. */
export async function toegetredenGroep(userId: string): Promise<string | null> {
  try {
    const bewaard = await AsyncStorage.getItem(groepSleutel(userId));
    if (bewaard === null) return null;

    const gelezen = JSON.parse(bewaard) as Partial<BewaardeGroep>;
    if (gelezen.userId !== userId || typeof gelezen.groupId !== 'string') return null;
    // ⚠️ Alleen een uuid: de waarde gaat als padsegment in `/groep/<id>`, en de opslag is
    //    op het apparaat bewerkbaar (security-review QS8-805). Een pad als `x/../…` opent
    //    anders een willekeurig scherm.
    if (!UUID.test(gelezen.groupId)) return null;
    if (ouderDan(UITNODIGING_GELDIG_UREN, gelezen.op ?? null)) return null;
    return gelezen.groupId;
  } catch (fout) {
    reportError(fout, 'invite.recall_group');
    return null;
  }
}

export async function vergeetToegetredenGroep(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(groepSleutel(userId));
  } catch (fout) {
    reportError(fout, 'invite.forget_group');
  }
}
