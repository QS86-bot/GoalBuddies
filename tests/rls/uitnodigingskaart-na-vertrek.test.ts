import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql } from './psql-stack';
import { datumOver } from './datums';

/**
 * De uitnodigingskaart na een vertrek — QS8-502, migratie 0277.
 *
 * ⚠️⚠️ **De naad: de schrijfkant was dicht en de leeskant niet.** 📏 Gemeten op
 *    de lokale stack: `join_group_with_code()` draagt allebei de toetsen die
 *    hier ontbraken — `blokkade_met_groep()` geeft `invalid`, een
 *    `inactive`-lidmaatschap geeft `removed` — dus terugkómen kon een
 *    weggestuurd lid al niet. Alleen de kaart erbóven bleef alles tonen: de
 *    volledige ledennamen en de **actuele** doeltitels van de groep die hem
 *    eruit had gezet, tot 60× per uur.
 *
 *    Dat is onwrikbare regel 18 vraag 1 in zijn zuiverste vorm. Twee correcte
 *    onderdelen, en geen test op de knoop ertussen. Dit bestand is die test.
 *
 * ⚠️ **De must-allow staat vooraan, en dat is niet decoratief.** Doeltitels op
 *    de uitnodigingskaart zijn een besluit: ze helpen iemand kiezen of hij
 *    meedoet, en acceptatiecriterium 2 zegt met zoveel woorden dat een gewone
 *    genodigde ze móét blijven zien. Een toets die alleen de weigering
 *    vastlegt, blijft groen bij een fix die de titels overal weghaalt — en dat
 *    is precies de richting die dit issue afwees.
 *
 * ⚠️ **De toetsen lezen `null` en niet een eigen foutcode.** 0019 maakte `null`
 *    één antwoord voor "ingetrokken, verlopen of nooit bestaan" zodat deze
 *    functie geen orakel is; 0277 hangt er een vierde geval aan. Zou een latere
 *    wijziging hier een eigen `reason` invoeren, dan wordt blokkeren — dat stil
 *    hoort te zijn (0145) — afleesbaar, en dan hoort deze toets om te vallen.
 *
 * ⚠️ De teller-toets hieronder is op 22-12-2026 vervangen (QS8-975, 0368): de groepsteller kan niemand
 *    meer buitensluiten, dus hij toetst nu dat wie eruit is in geen van beide tellers een spoor achterlaat.
 *    📏 Opnieuw geijkt: de wachttak ná de tellers geeft 1 rood, op "weggestuurd liet een spoor achter".
 *    De aantallen hieronder zijn van vóór die vervanging.
 *
 * IJKING — met de hand gedraaid op 16-09-2026, mutatie per grendel:
 *
 *   A  de hele wachttak uit `invite_preview()` gehaald
 *      → 3 rood: de weggestuurde, de geblokkeerde én de teller-toets. De twee
 *        must-allows blijven groen.
 *   B  alleen de `status = 'inactive'`-tak gehaald (de blokkadetak blijft staan)
 *      → **2** rood, en de geblokkeerde blijft groen. 📏 Hier stond eerst één,
 *        en dat was een voorspelling en geen meting: de weggestuurde kíjkt dan
 *        niet alleen weer naar binnen, hij stookt óók de teller weer vol. Dat
 *        die twee samen omvallen is precies waarom het twee toetsen zijn.
 *      📏 **En dit is de ijking die de richting bepaalt.** In deze opstelling
 *        geeft `blokkade_met_groep()` `f`, dus richting 2 uit het issue —
 *        *"`invite_preview()` toetst de blokkade"* — zou dit geval hebben laten
 *        staan, terwijl acceptatiecriterium 1 *weggestuurd óf geblokkeerd* zegt.
 *   C  de wachttak ná de teller gezet in plaats van ervóór
 *      → 1 rood: de teller-toets, en die valt om op zijn eigen belofte
 *        (*"een weggestuurd lid heeft de teller van de groep volgestookt"*) en
 *        niet op de weigering. De twee weigeringstoetsen blijven groen: de
 *        weigering zelf klopt dan nog steeds, alleen te laat.
 *   D  `not mag_groep_lezen(g.id)` uit de wachttak gehaald
 *      → 1 rood: de must-allow van een actief lid, op zijn eigen belofte. De
 *        andere vijf blijven groen — en dát is de reden dat die toets er is.
 *        ⚠⚠ De eerste versie van 0277 hád die voorwaarde niet, en geen van de
 *        ijkingen A–C vond dat: alle drie braken de wéigering en keken of die
 *        omviel, en geen ervan vroeg of de weigering te brééd was.
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 120_000;

interface Opstelling {
  eigenaar: TestUser;
  weggestuurd: TestUser;
  geblokkeerd: TestUser;
  genodigde: TestUser;
  groupId: string;
  code: string;
}

describe.skipIf(!rlsTestsConfigured)('de uitnodigingskaart na een vertrek', () => {
  let f: Opstelling;

  beforeAll(async () => {
    const eigenaar = await createTestUser('kaart-eigenaar');
    const weggestuurd = await createTestUser('kaart-weggestuurd');
    const geblokkeerd = await createTestUser('kaart-geblokkeerd');
    const genodigde = await createTestUser('kaart-genodigde');

    const groep = await eigenaar.db.rpc('create_group', {
      group_name: 'Kaart na vertrek',
      huddle_day: 1,
    });
    if (groep.error) throw new Error(`create_group: ${groep.error.message}`);
    const g = (groep.data ?? {}) as { ok?: boolean; group?: { id: string; invite_code: string } };
    if (g.ok !== true || !g.group) throw new Error(`create_group: ${JSON.stringify(groep.data)}`);
    const groupId = g.group.id;
    const code = g.group.invite_code;
    registreerGroep(groupId);

    // ⚠️ Een doel dat aan de groep hangt — zónder dat is `goal_title` altijd
    //    null en bewijst de must-allow niets.
    const doel = await adminDb()
      .from('goals')
      .insert({
        owner_id: eigenaar.id,
        title: 'Stoppen met drinken',
        status: 'active',
        target_date: datumOver(60),
      })
      .select('id')
      .single();
    if (doel.error) throw new Error(`doel aanmaken: ${doel.error.message}`);
    await adminDb()
      .from('goal_group_links')
      .insert({ goal_id: doel.data.id, group_id: groupId });

    // ⚠⚠ **Weggestuurd via de échte knop en niet met een `update` — dat is de
    //    naad.** Zou de opstelling `status = 'inactive'` met de hand zetten, dan
    //    toetst dit bestand een eigenschap van `invite_preview()` gégeven een
    //    zelfgemaakte toestand, en niet de belofte *"wie via de uitzetknop de
    //    groep uit is, kijkt niet meer naar binnen"* (regel 18, vraag 2 en 4).
    //
    //    📏 En dat is hier geen theorie: de twee vertrekroutes doen het
    //    vérschillend. `verwijder_lid()` doet `update … set status = 'inactive'`,
    //    `verlaat_groep()` doet `delete from group_members`. Beweegt de eerste
    //    ooit naar de tweede vorm, dan verdampt de fix — en met een handgezette
    //    rij zou geen enkele toets rood worden. Gevonden in de security-review.
    // ⚠️ Eerst toetreden langs de gewone weg, anders is er niets om weg te
    //    sturen — en dan doet `verwijder_lid()` niets en zegt er niets over.
    //    📏 Precies dat gebeurde bij de eerste versie van deze opstelling: de
    //    RPC gaf geen fout en liet géén rij achter. De controle erna ving het.
    const toegetreden = await weggestuurd.db.rpc('join_group_with_code', { code });
    if (toegetreden.error) throw new Error(`toetreden: ${toegetreden.error.message}`);
    expect(
      (toegetreden.data as { ok?: boolean })?.ok,
      `toetreden mislukte: ${JSON.stringify(toegetreden.data)}`,
    ).toBe(true);

    const eruit = await eigenaar.db.rpc('verwijder_lid', {
      p_group_id: groupId,
      p_user_id: weggestuurd.id,
      p_bevestigd: true,
    });
    if (eruit.error) throw new Error(`verwijder_lid: ${eruit.error.message}`);

    const stand = psql(
      `select status from group_members ` +
        `where group_id = '${groupId}' and user_id = '${weggestuurd.id}'`,
    ).trim();
    if (stand !== 'inactive') throw new Error(`verwijder_lid liet status = ${stand || 'geen rij'}`);

    // Geblokkeerd — en met opzet nooit lid geweest.
    const blok = await eigenaar.db.rpc('blokkeer', { p_user: geblokkeerd.id });
    if (blok.error) throw new Error(`blokkeer: ${blok.error.message}`);

    f = { eigenaar, weggestuurd, geblokkeerd, genodigde, groupId, code };
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  async function kaart(wie: TestUser | null): Promise<Record<string, unknown> | null> {
    const db = wie === null ? anonDb() : wie.db;
    const { data, error } = await db.rpc('invite_preview', { code: f.code });
    if (error) throw new Error(`invite_preview: ${error.message}`);
    return data as unknown as Record<string, unknown> | null;
  }

  describe('een gewone genodigde ziet de kaart waar hij voor bedoeld is', () => {
    it(
      'toont wie nog geen lid is alleen de groepsnaam en het aantal, een lid de namen en doeltitel (QS8-947)',
      async () => {
        const uit = await kaart(f.genodigde);

        expect(uit, 'de genodigde kreeg geen kaart').not.toBeNull();
        expect(uit?.detailed, 'een niet-lid krijgt de kale kaart').toBe(false);
        expect(uit?.members as unknown[]).toHaveLength(0);
        expect(Number(uit?.member_count)).toBeGreaterThan(0);
        expect(JSON.stringify(uit)).not.toContain('Stoppen met drinken');

        const lid = await kaart(f.eigenaar);
        const leden = lid?.members as { display_name?: string; goal_title?: string }[];
        expect(leden.length, 'de kaart noemt geen leden').toBeGreaterThan(0);
        expect(
          leden.some((m) => m.goal_title === 'Stoppen met drinken'),
          'een lid ziet de doeltitel niet meer',
        ).toBe(true);
      },
      TEST_TIMEOUT,
    );

    it(
      'toont een actief lid de kaart van zijn eigen groep, ook als een medelid hem blokkeert',
      async () => {
        /**
         * ⚠⚠ **Deze toets ontbrak, en dat is precies het gat waar de eerste
         *    versie van 0277 doorheen viel.** De twee andere must-allows gaan
         *    allebei over iemand die géén lid is — de genodigde en de anonieme
         *    bezoeker — en bleven dus groen terwijl de kaart voor élk actief lid
         *    van de groep verdwenen was. Gevonden in de security-review.
         *
         * 📏 Gemeten op de eerste versie: een actief admin met
         *    `mag_groep_lezen() = t` en `status = 'active'` kreeg `null` zodra
         *    een medelid haar blokkeerde. `blokkade_met_groep()` vraagt niet
         *    *"is deze persoon eruit gezet"* maar *"zit er ergens in deze groep
         *    een blokkade tussen deze persoon en een actief lid"*, en blokkeren
         *    beéindigt geen lidmaatschap.
         *
         * ⚠️ Het misbruikpad was hoofdgedrag: één lid blokkeert de andere elf
         *    (geen beheerdersrecht nodig, plafond 500 per dag) en niemand in de
         *    groep ziet zijn eigen uitnodigingskaart nog — stil, want blokkeren
         *    is stil, en alleen de blokkeerder kan het opheffen.
         */
        const blokkeerder = await createTestUser('kaart-medelid');
        const toe = await blokkeerder.db.rpc('join_group_with_code', { code: f.code });
        if (toe.error) throw new Error(`join_group_with_code: ${toe.error.message}`);
        expect((toe.data as { ok?: boolean })?.ok, 'het medelid kwam er niet in').toBe(true);

        const blok = await blokkeerder.db.rpc('blokkeer', { p_user: f.eigenaar.id });
        if (blok.error) throw new Error(`blokkeer: ${blok.error.message}`);

        // De eigenaar is nog gewoon actief lid — dat is de hele premisse.
        // ⚠️ Gelezen uit `group_members` en niet met `mag_groep_lezen()`: `psql()`
        //    draait als superuser zónder JWT, dus `auth.uid()` is daar null en die
        //    helper geeft altijd `f`. 📏 Dat gaf deze toets eerst een rood op zijn
        //    eigen opstelling — dezelfde vorm als de tellersleutel bij QS8-496.
        expect(
          psql(
            `select status from group_members ` +
              `where group_id = '${f.groupId}' and user_id = '${f.eigenaar.id}'`,
          ).trim(),
          'de opstelling klopt niet: de eigenaar is geen actief lid meer',
        ).toBe('active');

        const uit = await kaart(f.eigenaar);
        expect(uit, 'een actief lid ziet de kaart van zijn eigen groep niet meer').not.toBeNull();
        // Sinds 0367 bestaat er ook een kale kaart: een blokkade mag die niet afdwingen.
        expect(uit?.detailed, 'een blokkade maakt de kaart kaal').toBe(true);
        expect((uit?.members as unknown[]).length).toBeGreaterThan(0);
      },
      TEST_TIMEOUT,
    );

    it(
      'toont zonder account nog steeds de ongedetailleerde kaart',
      async () => {
        // ⚠️ De andere helft van de must-allow. 0277 raakt alleen een ingelogde
        //    aanroeper; wie niet inlogt kán niet weggestuurd of geblokkeerd zijn,
        //    en zijn kaart hoort onveranderd te blijven.
        const uit = await kaart(null);

        expect(uit, 'de anonieme kaart is weg').not.toBeNull();
        expect(uit?.detailed).toBe(false);
        // QS8-947 (0367): ook anon krijgt geen ledenlijst meer, alleen het aantal.
        expect((uit?.members as unknown[]).length).toBe(0);
        expect(Number(uit?.member_count)).toBeGreaterThan(0);
      },
      TEST_TIMEOUT,
    );
  });

  describe('maar wie eruit is, kijkt niet meer naar binnen', () => {
    it(
      'geeft een weggestuurd lid niets, ook zonder blokkade',
      async () => {
        // ⚠️⚠️ **Dit lid is met opzet níet geblokkeerd.** 📏 Gemeten:
        //    `blokkade_met_groep()` geeft hier `f`. Richting 2 uit het issue —
        //    alleen de blokkade toetsen — laat dit geval dus staan, terwijl
        //    acceptatiecriterium 1 *weggestuurd óf geblokkeerd* zegt.
        const geblokkeerd = psql(
          `select blokkade_met_groep('${f.groupId}', '${f.weggestuurd.id}')`,
        ).trim();
        expect(geblokkeerd, 'de opstelling klopt niet: dit lid is wél geblokkeerd').toBe('f');

        expect(await kaart(f.weggestuurd), 'een weggestuurd lid ziet de kaart nog').toBeNull();
      },
      TEST_TIMEOUT,
    );

    it(
      'geeft een geblokkeerde niets, ook zonder ooit lid te zijn geweest',
      async () => {
        const lid = psql(
          `select count(*) from group_members ` +
            `where group_id = '${f.groupId}' and user_id = '${f.geblokkeerd.id}'`,
        ).trim();
        expect(lid, 'de opstelling klopt niet: deze is wél lid geweest').toBe('0');

        expect(await kaart(f.geblokkeerd), 'een geblokkeerde ziet de kaart nog').toBeNull();
      },
      TEST_TIMEOUT,
    );

    it(
      'laat van iemand die eruit is in geen van beide tellers een spoor achter',
      async () => {
        /**
         * ⚠️⚠️ **De wachttak staat vóór allebei de tellers, en dit is waarom.** Een
         *    onbekende code laat geen tellerrij achter. Doet een geldige code dat wél
         *    voor wie uitgesloten is, dan is het verschil tussen "deze code bestaat
         *    niet" en "jij bent eruit" af te lezen aan wat er achterblijft: zijn eigen
         *    limiet zou eerder vollopen.
         *
         * ⚠️ Tot 0368 (QS8-975) toetste dit geval of een ánder nog een kaart kreeg na
         *    61 aanroepen. Dat kan sindsdien niet meer misgaan (ingelogd telt niet op
         *    de groep), dus die vorm zou altijd groen zijn en niets bewaken.
         */
        const teller = (wie: string) =>
          psql(
            `select count(*) from dagtellers where domein = 'uitnodigingskaart' ` +
              `and soort = 'gebruiker' and sleutel = '${wie}'`,
          ).trim();
        const groepsteller = () =>
          psql(
            `select coalesce(max(aantal), 0) from invite_preview_limits where group_id = '${f.groupId}'`,
          ).trim();
        const vooraf = groepsteller();

        await kaart(f.weggestuurd);
        await kaart(f.geblokkeerd);
        expect(teller(f.weggestuurd.id), 'weggestuurd liet een spoor achter').toBe('0');
        expect(teller(f.geblokkeerd.id), 'geblokkeerd liet een spoor achter').toBe('0');
        expect(groepsteller()).toBe(vooraf);

        // Tegenproef: wie wél mag kijken, telt wél. Anders is een teller die nergens telt hier groen.
        await kaart(f.genodigde);
        expect(teller(f.genodigde.id), 'de teller telt helemaal niet').toBe('1');
      },
      TEST_TIMEOUT,
    );
  });
});
