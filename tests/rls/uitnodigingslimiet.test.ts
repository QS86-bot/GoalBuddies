import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  anonDb,
  createTestUser,
  onbekendeCode,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

/** Het plafond uit migratie 0131 en 0368: 60 per uur, anoniem per groep en ingelogd per gebruiker. */
const LIMIET = 60;

/**
 * `invite_preview()` heeft een teller per code — 0131, QS8-236.
 *
 * ⚠️ **Dit is het enige eindpunt van de app dat zonder sessie bereikbaar is**,
 *    en tot 0131 het enige van de vier die beveiligingsregel 5 raken zónder
 *    limiet. `join_group_with_code` telt elke poging (0008/0034), `create_group`
 *    heeft een dagteller (0016), AI-jobs hebben quota (0038).
 *
 * ⚠️ **De belofte hier is niet "de teller telt" maar "een oningelogde aanroeper
 *    kan hier niet onbeperkt werk neerleggen, en een échte genodigde merkt het
 *    verschil met een ingetrokken code".** Dat is regel 18 vraag 2. Een test die
 *    alleen `aantal` narekent, blijft groen als de functie de teller wél bijhoudt
 *    maar er nooit naar kijkt — en dat is precies de vorm die hier fout kan gaan.
 *
 * ⚠️ **Waarom die tweede helft van de belofte er staat.** `null` betekent hier
 *    sinds 0019 "ingetrokken, verlopen of nooit bestaan" — met opzet één antwoord
 *    voor drie gevallen, zodat de functie geen orakel is dat vertelt welke codes
 *    bestaan. Zou een bereikte limiet óók `null` geven, dan hoort een échte
 *    genodigde dat zijn uitnodiging niet meer geldt terwijl hij over een uur
 *    gewoon werkt. Die verwarring is stil: er komt geen foutmelding, en de
 *    uitnodiger ziet niets.
 *
 * ⚠️⚠️ **Sinds 0368 (QS8-975) is er een derde helft: niemand sluit een ander
 *    buiten.** De teller was per groep gedeeld, dus 61 anonieme aanroepen legden
 *    de uitnodiging een uur stil. Boven de limiet krijgt een oningelogde bezoeker
 *    nu een kaart zonder ledental; een ingelogde telt op zijn eigen teller.
 *
 * ⚠️ **En de tabel zelf is een belofte.** Een teller over andermans uitnodiging
 *    zegt hoe vaak die bekeken is. Dat is geen groepsoppervlak en geen
 *    eigenaarsgegeven — het is voor niemand behalve de functie. Domeinregel 7
 *    stelt bij elk nieuw ding de vraag of iemand het met één API-verzoek buiten
 *    de UI om kan uitlezen; hier is het antwoord nee, en dat staat hieronder
 *    onder test in plaats van in een migratiecommentaar.
 */
describe.skipIf(!rlsTestsConfigured)('invite_preview heeft een limiet (0131)', () => {
  let alice: TestUser;
  let groep: { id: string; code: string };

  /** Zet de teller op een bekende stand, zonder de functie te gebruiken. */
  async function zetTeller(aantal: number): Promise<void> {
    const { error } = await adminDb()
      .from('invite_preview_limits')
      .upsert({ group_id: groep.id, venster_start: new Date().toISOString(), aantal });
    if (error) throw new Error(`teller zetten: ${error.message}`);
  }

  async function leesTeller(): Promise<number | null> {
    const { data } = await adminDb()
      .from('invite_preview_limits')
      .select('aantal')
      .eq('group_id', groep.id)
      .maybeSingle();
    return data?.aantal ?? null;
  }

  async function bekijk(code: string): Promise<Record<string, unknown> | null> {
    const { data, error } = await anonDb().rpc('invite_preview', { code });
    if (error) throw new Error(`invite_preview (HTTP): ${error.message}`);
    return data as Record<string, unknown> | null;
  }

  async function bekijkAls(wie: TestUser, code: string): Promise<Record<string, unknown> | null> {
    const { data, error } = await wie.db.rpc('invite_preview', { code });
    if (error) throw new Error(`invite_preview als ${wie.id} (HTTP): ${error.message}`);
    return data as Record<string, unknown> | null;
  }

  /** De eigen teller van een ingelogde gebruiker; `aantal` zet hem, zonder argument leest hij alleen. */
  async function zetEigenTeller(wie: TestUser, aantal: number, start = new Date()): Promise<void> {
    const { error } = await adminDb().from('dagtellers').upsert({
      domein: 'uitnodigingskaart',
      soort: 'gebruiker',
      sleutel: wie.id,
      venster_start: start.toISOString(),
      aantal,
    });
    if (error) throw new Error(`eigen teller zetten: ${error.message}`);
  }

  async function leesEigenTeller(wie: TestUser): Promise<number | null> {
    const { data, error } = await adminDb()
      .from('dagtellers')
      .select('aantal')
      .eq('domein', 'uitnodigingskaart')
      .eq('soort', 'gebruiker')
      .eq('sleutel', wie.id)
      .maybeSingle();
    if (error) throw new Error(`eigen teller lezen: ${error.message}`);
    return data?.aantal ?? null;
  }

  beforeAll(async () => {
    alice = await createTestUser('limiet-alice');
    const { data, error } = await alice.db.rpc('create_group', { group_name: 'Limietproef' });
    if (error) throw new Error(`groep (HTTP): ${error.message}`);
    const g = (data ?? {}) as { ok?: boolean; group?: { id: string; invite_code: string } };
    if (g.ok !== true || !g.group) throw new Error(`groep: ${JSON.stringify(data)}`);
    groep = { id: g.group.id, code: g.group.invite_code };
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'telt elke aanroep van een oningelogde bezoeker',
    async () => {
      await zetTeller(0);
      for (let i = 0; i < 3; i += 1) await bekijk(groep.code);

      // ⚠️ Exact drie, niet "meer dan nul". Een teller die per aanroep twee keer
      //    opzou tellen, haalt het plafond op de helft en sluit echte genodigden
      //    buiten — en "meer dan nul" ziet dat niet.
      expect(await leesTeller()).toBe(3);
    },
    TEST_TIMEOUT,
  );

  it(
    'telt de leden tot en met de limiet en geeft daarna een kaart zonder ledental',
    async () => {
      await zetTeller(LIMIET - 1);

      const laatste = await bekijk(groep.code);
      expect(laatste?.member_count).toBe(1);

      const zuinig = await bekijk(groep.code);
      expect(zuinig, 'boven de limiet kwam er geen kaart').not.toBeNull();
      // Het dure deel is er niet; dat is wat er van de limiet overblijft.
      expect(zuinig).not.toHaveProperty('member_count');
      expect(zuinig?.members).toEqual([]);
      expect(zuinig?.detailed).toBe(false);
      // En hij is geen weigering: op `limiet_bereikt` toont de app een fout zonder knoppen.
      expect(zuinig).not.toHaveProperty('limiet_bereikt');

      // ⚠️ Op de sleutels en niet op een lijstje velden: komt er een veld bij op de gewone
      //    kaart (0367, `ruim_standaard` van QS8-925), dan wordt dit rood tot het hier ook staat.
      const { member_count: _aantal, ...zonderAantal } = laatste ?? {};
      expect(zuinig).toEqual(zonderAantal);
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft bij een bereikte limiet iets anders dan bij een code die niet bestaat',
    async () => {
      await zetEigenTeller(alice, LIMIET + 10);
      const geweigerd = await bekijkAls(alice, groep.code);
      const onbekend = await bekijkAls(alice, onbekendeCode());

      // ⚠️ **Eerst dat de limiet daadwerkelijk geraakt is.** Zonder deze regel
      //    blijft de rest van deze test groen terwijl de limiet er helemaal uit
      //    is: dan geeft `geweigerd` de gróép terug, `onbekend` blijft `null`,
      //    en "die twee verschillen" klopt nog steeds. Gemeten door de
      //    limietcontrole met de hand uit de functie te halen — deze test bleef
      //    staan en alleen zijn buurman viel om. Dat is regel 18 vraag 3, en de
      //    eerste versie hiervan bewaakte niets.
      expect(geweigerd?.limiet_bereikt).toBe(true);

      // Dit is de belofte, niet de vorm: die twee mogen nooit hetzelfde zijn.
      expect(onbekend).toBeNull();
      expect(geweigerd).not.toBeNull();
      expect(geweigerd).not.toEqual(onbekend);
    },
    TEST_TIMEOUT,
  );

  it(
    'laat de teller weer lopen zodra het venster verstreken is',
    async () => {
      const eenUurGeleden = new Date(Date.now() - 61 * 60 * 1000).toISOString();
      const { error } = await adminDb()
        .from('invite_preview_limits')
        .upsert({ group_id: groep.id, venster_start: eenUurGeleden, aantal: LIMIET + 10 });
      if (error) throw new Error(`venster terugzetten: ${error.message}`);

      const naVenster = await bekijk(groep.code);
      expect(naVenster?.member_count).toBe(1);
      expect(await leesTeller()).toBe(1);

      // En de eigen teller van een ingelogde schuift net zo mee.
      await zetEigenTeller(alice, LIMIET + 10, new Date(eenUurGeleden));
      expect((await bekijkAls(alice, groep.code))?.group_name).toBe('Limietproef');
      expect(await leesEigenTeller(alice)).toBe(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een genodigde binnen nadat een vreemde de link 61 keer zonder account opende',
    async () => {
      // ⚠️ Dit is de belofte van QS8-975, en daarom echte aanroepen en geen gezette teller:
      //    een gezette teller toetst alleen de kolom waarvan je al denkt dat hij telt.
      await zetTeller(0);
      const genodigde = await createTestUser('limiet-genodigde');
      for (let i = 0; i < LIMIET + 1; i += 1) await bekijk(groep.code);
      expect(await leesTeller(), 'de opstelling klopt niet: de teller is niet vol').toBe(LIMIET + 1);

      // De nieuwe bezoeker zonder account: genoeg om te weten waar hij ja tegen zegt.
      const bezoeker = await bekijk(groep.code);
      expect(bezoeker?.group_name).toBe('Limietproef');
      expect(bezoeker?.zichtbaarheid).toBe('beschermd');
      expect(bezoeker).not.toHaveProperty('limiet_bereikt');
      // Vol is vol: er wordt niet meer geschreven, dus bezoekers wachten niet op elkaars rijvergrendeling.
      expect(await leesTeller(), 'een volle teller werd nog bijgewerkt').toBe(LIMIET + 1);

      // Dezelfde genodigde mét account: volledige kaart, en hij komt erin.
      const kaart = await bekijkAls(genodigde, groep.code);
      expect(kaart?.group_id).toBe(groep.id);
      expect(kaart?.member_count).toBe(1);
      const toe = await genodigde.db.rpc('join_group_with_code', { code: groep.code });
      expect(toe.error).toBeNull();
      expect((toe.data as { ok?: boolean })?.ok).toBe(true);
      const weg = await adminDb()
        .from('group_members')
        .delete()
        .eq('group_id', groep.id)
        .eq('user_id', genodigde.id);
      if (weg.error) throw new Error(`opruimen: ${weg.error.message}`);
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een ingelogde alleen zichzelf buitensluiten',
    async () => {
      await zetTeller(0);
      const druk = await createTestUser('limiet-druk');
      const rustig = await createTestUser('limiet-rustig');
      await zetEigenTeller(druk, LIMIET - 1);

      expect((await bekijkAls(druk, groep.code))?.group_name).toBe('Limietproef');
      expect((await bekijkAls(druk, groep.code))?.limiet_bereikt).toBe(true);

      expect((await bekijkAls(rustig, groep.code))?.group_name).toBe('Limietproef');
      expect(await leesEigenTeller(rustig)).toBe(1);
      expect(await leesTeller(), 'een ingelogde raakte de teller van de groep').toBe(0);
    },
    TEST_TIMEOUT,
  );

  it(
    'houdt de grens van een ingelogde ook bij gelijktijdige aanroepen',
    async () => {
      const haast = await createTestUser('limiet-haast');
      await zetEigenTeller(haast, LIMIET - 5);
      const uit = await Promise.all(Array.from({ length: 10 }, () => bekijkAls(haast, groep.code)));

      expect(uit.filter((k) => k?.group_name === 'Limietproef')).toHaveLength(5);
      expect(uit.filter((k) => k?.limiet_bereikt === true)).toHaveLength(5);
    },
    TEST_TIMEOUT,
  );

  it(
    'schrijft geen rij voor een code die niet bestaat',
    async () => {
      // ⚠️⚠️ **Tellen op de eigen groep en niet op de hele tabel (QS8-348).**
      //    Hier stond een `count` zonder filter, en die is bij twee
      //    gelijktijdige suite-runs onbruikbaar: 📏 gemeten `expected 1 to be 2`,
      //    puur doordat de ándere run intussen een preview deed.
      //
      // ⚠️ **En de belofte blijft overeind, want de tabel kán geen rij voor een
      //    onbekende code dragen.** 📏 Nagemeten: `group_id` is de primaire
      //    sleutel, `not null`, met een foreign key naar `groups`. Zou
      //    `invite_preview()` zijn `insert` vóór de bestaanstoets doen, dan werpt
      //    hij op die `not null` — en dan valt de assertie hieronder op de
      //    foutmelding van `bekijk()`, niet op een teller.
      const voor = await adminDb()
        .from('invite_preview_limits')
        .select('group_id', { count: 'exact', head: true })
        .eq('group_id', groep.id);

      for (let i = 0; i < 5; i += 1) {
        expect(await bekijk(onbekendeCode()), 'een onbekende code geeft geen groep').toBeNull();
      }

      const na = await adminDb()
        .from('invite_preview_limits')
        .select('group_id', { count: 'exact', head: true })
        .eq('group_id', groep.id);

      // ⚠️ Dit is de groeivector en niet een netheidstoets. Een tabel die per
      //    aanroep een rij krijgt, is bij een oningelogd eindpunt de tweede helft
      //    van dezelfde aanval: je knijpt het rekenwerk af en geeft er onbegrensde
      //    groei voor terug. Vandaar één rij per groep en niet per gebeurtenis.
      expect(na.count).toBe(voor.count);
    },
    TEST_TIMEOUT,
  );

  it(
    'houdt de teller dicht voor iedere client — ingelogd of niet',
    async () => {
      for (const [wie, db] of [
        ['anon', anonDb()],
        ['ingelogd', alice.db],
      ] as const) {
        const { data, error } = await db.from('invite_preview_limits').select('aantal');

        // Deny-all mag zich als een lege lijst óf als een weigering voordoen;
        // beide zijn goed, data teruggeven is dat niet.
        const gelekt = error === null && (data?.length ?? 0) > 0;
        expect(gelekt, `${wie} kon de teller lezen`).toBe(false);
      }
    },
    TEST_TIMEOUT,
  );
});
