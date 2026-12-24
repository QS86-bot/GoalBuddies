import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ALLOWLIST,
  ApiStatusFout,
  beoordeel,
  draai,
  normaliseer,
} from '../../scripts/adviseur-controle.mjs';

/**
 * `adviseur:controle` legt Supabase' eigen linter naast een allowlist — QS8-235.
 *
 * ⚠️ **Waarom dit bestand bestaat.** Op 24-08 bleek `tekst:controle`
 *    maandenlang nul te melden terwijl er zeven onvertaalde zinnen in één scherm
 *    stonden. De heuristieken waren niet slecht; ze waren nooit tegen een bekend
 *    geval gelegd. Sinds QS8-115 heeft elk script dat een regel bewaakt daarom
 *    een geëxporteerde functie en een test die hem élke vorm los aanbiedt — de
 *    vormen die hij moet vinden én de vormen die hij met rust moet laten.
 *
 * ⚠️ **Die tweede helft is even belangrijk.** Een controle die alles meldt,
 *    leert je hem te negeren, en dan is hij erger dan geen controle.
 */

/** Eén bevinding zoals de linter hem teruggeeft. */
function bevinding(over: Partial<Record<string, unknown>> = {}) {
  return {
    name: 'rls_enabled_no_policy',
    level: 'INFO',
    detail: 'Table `public.iets` has RLS enabled, but no policies exist',
    cache_key: 'rls_enabled_no_policy_public_iets',
    ...over,
  };
}

/**
 * De bevindingen die met een eigen sleutel op de lijst staan.
 *
 * ⚠️⚠️ **Deze lijst is op 24-09-2026 bijgewerkt en dat is een meting, geen
 *    reparatie.** 📏 De audit van die dag haalde de adviseur op via de MCP:
 *    `public.mijn_doelvelden` (0236) en `public.dagtellers` (0233/0234) landden
 *    op **17-09** en stonden er een week later nog niet op, terwijl de linter ze
 *    allebei meldde. Niets werd daar rood van, want `adviseur:controle` vraagt
 *    een token en draait niet in CI. `adviseurdrift:controle` (QS8-597) dekt die
 *    twee klassen sindsdien vanuit de migratiemap.
 */
const BEKENDE_SLEUTELS = [
  'security_definer_view_public_mijn_profiel',
  'security_definer_view_public_group_visible_streaks',
  'security_definer_view_public_mijn_doelvelden',
  'rls_enabled_no_policy_public_invite_events',
  'rls_enabled_no_policy_public_invite_preview_limits',
  'rls_enabled_no_policy_public_dagtellers',
  // Uit 0396 (QS8-952); de adviseur meldt hem pas na de uitrol.
  'rls_enabled_no_policy_public_proefplannen',
];

/**
 * De gemeten stand van 23-12-2026: alles verklaard, niets te ruim.
 *
 * 📏 Drie oningelogde definer-functies (`invite_preview`, en `bewaar_proefplan` en
 *    `wis_proefplan` uit 0396) en **143** die `authenticated` mag aanroepen —
 *    gemeten op productie op 23-12-2026 om 16:39 UTC, na de uitrol van 0367–0418
 *    (QS8-1046). Per naam vergeleken met de 109 van 10-12: precies de 34 van
 *    `ERBIJ_SINDS_10_12` erbij, geen weg; zie
 *    `docs/decisions/2026-12-23-het-plafond-van-de-definer-ratel-staat-op-143.md`.
 *
 * 📏 Daarvóór: zes bevindingen met een eigen sleutel, één oningelogde definer-functie
 *    (`invite_preview`) en **109** die `authenticated` mag aanroepen — gemeten met
 *    `get_advisors` op productie (op 0348) op 10-12-2026 om 14:06 UTC. Per naam
 *    vergeleken met de 107 van 06-12: precies `zet_weekpas_achteraf_in(uuid, date)`
 *    en `open_weekpasvensters()` erbij, uit 0346, en geen weg; zie
 *    `docs/decisions/2026-12-06-het-plafond-van-de-definer-ratel-staat-op-109.md`.
 *
 * 📏 Daarvóór **107**, gemeten met `get_advisors` op productie (op 0343) op
 *    06-12-2026. Op 22-11-2026 waren het er 105 (op
 *    0337); per naam vergeleken kwamen er precies twee bij, uit 0338 en 0343, zie
 *    `docs/decisions/2026-12-06-het-plafond-van-de-definer-ratel-staat-op-107.md`.
 *    Op 18-11-2026 waren het er 81; de 24 daarna komen uit 0309 t/m 0336, zie
 *    `docs/decisions/2026-11-22-het-plafond-van-de-definer-ratel-staat-op-105.md`.
 *    De toets "noemt elke functie die er sinds 18-11 bij kwam" hieronder houdt
 *    al die namen in de reden.
 *
 * ⚠️ `auth_leaked_password_protection` staat er niet meer in: de adviseur meldt
 *    hem sinds 18-11 niet meer, en een rij die niets aanwijst is per ontwerp rood.
 *    *Niet meer gemeld* is niet hetzelfde als *gerepareerd* (QS8-411) — de
 *    schakelaar zelf kan hier niemand lezen, en dat staat op QS8-141. Komt de
 *    bevinding terug, dan is hij nieuw en wordt hij rood: zie de toets hieronder.
 */
function gemetenStand() {
  const rijen = BEKENDE_SLEUTELS.map((cache_key) => bevinding({ cache_key }));
  rijen.push(
    bevinding({
      name: 'anon_security_definer_function_executable',
      cache_key: 'anon_security_definer_function_executable_public_invite_preview_code text',
    }),
  );
  for (const sleutel of [
    'bewaar_proefplan_p_doel text, p_dagen integer, p_drukte text, p_ervaring text',
    'wis_proefplan_p_sleutel text',
  ]) {
    rijen.push(
      bevinding({
        name: 'anon_security_definer_function_executable',
        cache_key: `anon_security_definer_function_executable_public_${sleutel}`,
      }),
    );
  }
  for (let i = 0; i < 166; i += 1) {
    rijen.push(
      bevinding({
        name: 'authenticated_security_definer_function_executable',
        cache_key: `authenticated_security_definer_function_executable_public_f${i}_`,
      }),
    );
  }
  return rijen;
}

describe('normaliseer', () => {
  it('kent de vorm van de Management API', () => {
    expect(normaliseer({ lints: [bevinding()] })).toHaveLength(1);
  });

  it('kent de vorm van de MCP-tool', () => {
    expect(normaliseer({ result: { lints: [bevinding()] } })).toHaveLength(1);
  });

  it('kent een kale array', () => {
    expect(normaliseer([bevinding()])).toHaveLength(1);
  });

  it.each([
    ['null', null],
    ['een string', 'kapot'],
    ['een leeg object', {}],
    ['een foutantwoord', { error: 'unauthorized' }],
    ['lints dat geen array is', { lints: 'nee' }],
  ])('werpt bij %s in plaats van nul bevindingen te melden', (_naam, invoer) => {
    // ⚠️ Dit is de belangrijkste toets van dit blok. "Nul bevindingen" is groen
    //    en "ik snapte het antwoord niet" mag dat nooit worden. Een controle die
    //    stilvalt bij een gewijzigd antwoordformaat, meldt jarenlang niets en
    //    ziet eruit alsof alles klopt.
    expect(() => normaliseer(invoer)).toThrow();
  });
});

describe('beoordeel — wat er met rust gelaten moet worden', () => {
  it('meldt niets bij de gemeten stand van 23-12-2026', () => {
    const { onverwacht, verouderd } = beoordeel(gemetenStand(), ALLOWLIST);
    expect(onverwacht).toEqual([]);
    expect(verouderd).toEqual([]);
  });

  it('laat een bevinding met een eigen sleutel door, ongeacht zijn niveau', () => {
    const rijen = gemetenStand().map((r) =>
      r.cache_key === 'security_definer_view_public_mijn_profiel' ? { ...r, level: 'ERROR' } : r,
    );
    expect(beoordeel(rijen, ALLOWLIST).onverwacht).toEqual([]);
  });
});

describe('beoordeel — wat er gevonden moet worden', () => {
  it('meldt een bevinding die op geen enkele regel past', () => {
    const rijen = [
      ...gemetenStand(),
      bevinding({
        name: 'policy_exists_rls_disabled',
        level: 'ERROR',
        cache_key: 'policy_exists_rls_disabled_public_nieuw',
        detail: 'Table `public.nieuw` has policies but RLS is not enabled',
      }),
    ];
    const { onverwacht } = beoordeel(rijen, ALLOWLIST);
    expect(onverwacht).toHaveLength(1);
    expect(onverwacht.at(0)?.sleutel).toBe('policy_exists_rls_disabled_public_nieuw');
  });

  it('meldt een nieuwe tabel met RLS zonder policy, ook al staat die regel al op de lijst', () => {
    // ⚠️ De regel `rls_enabled_no_policy` staat twee keer op de lijst — met een
    //    éígen sleutel per tabel, niet als groep. Een dérde tabel is dus een
    //    nieuw besluit en geen herhaling. Dit is de reden dat die vorm bestaat
    //    naast `hoogstens`.
    const rijen = [
      ...gemetenStand(),
      bevinding({ cache_key: 'rls_enabled_no_policy_public_nog_een_tabel' }),
    ];
    expect(beoordeel(rijen, ALLOWLIST).onverwacht).toHaveLength(1);
  });

  it('meldt een vierde oningelogde functie — de ratel op hoogstens 3', () => {
    const rijen = [
      ...gemetenStand(),
      bevinding({
        name: 'anon_security_definer_function_executable',
        cache_key: 'anon_security_definer_function_executable_public_iets_anders_',
      }),
    ];
    const { onverwacht } = beoordeel(rijen, ALLOWLIST);
    expect(onverwacht).toHaveLength(1);
    expect(onverwacht.at(0)?.niveau).toBe('RATEL');
    expect(onverwacht.at(0)?.detail).toContain('hoogstens 3');
  });

  it('meldt een 167e definer-functie — het plafond staat op 166', () => {
    const rijen = [
      ...gemetenStand(),
      bevinding({
        name: 'authenticated_security_definer_function_executable',
        cache_key: 'authenticated_security_definer_function_executable_public_f999_',
      }),
    ];
    const { onverwacht } = beoordeel(rijen, ALLOWLIST);
    expect(onverwacht).toHaveLength(1);
    expect(onverwacht.at(0)?.niveau).toBe('RATEL');
    expect(onverwacht.at(0)?.detail).toContain('hoogstens 166');
    expect(onverwacht.at(0)?.detail).toContain('167 keer');
  });
});

describe('de reden van het definer-plafond — elke functie bij naam', () => {
  /**
   * De 24 die er tussen 18-11-2026 (81) en 22-11-2026 (105) bij kwamen, met de
   * handtekening zoals `get_advisors` hem op 22-11 meldde, en de 2 die er tussen
   * 22-11-2026 en 06-12-2026 (107) bij kwamen — die per naam vergeleken — en de 2
   * uit 0346 (109, afgeleid en lokaal per naam vergeleken, niet op productie).
   *
   * ⚠️ De ratel telt aantallen en geen namen (ER-rij van PR #742). Deze toets
   *    maakt dat niet goed — hij leest de reden, niet productie — maar hij houdt
   *    vast dat elke functie waar het plafond voor omhoog ging in de reden staat,
   *    zodat het getal en zijn verantwoording niet uit elkaar lopen.
   */
  const ERBIJ_SINDS_18_11 = [
    'deel_prestatie(p_group_id uuid, p_badge text)',
    'weekbelofte_begunstigde_bekend(p_groep uuid, p_getuige uuid)',
    'is_organisatielid(p_organization_id uuid)',
    'maak_organisatie(p_naam text)',
    'organisatie_uitnodigcode(p_organization_id uuid)',
    'organisatieleden(p_organization_id uuid, p_limit integer, p_na_user_id uuid)',
    'verlaat_organisatie(p_organization_id uuid)',
    'vernieuw_organisatiecode(p_organization_id uuid, p_intrekken boolean)',
    'word_organisatielid(p_code text)',
    'zet_organisatielid_uit(p_organization_id uuid, p_user_id uuid)',
    'maak_teamgroep(p_organization_id uuid, p_naam text, p_huddledag smallint, p_tz text, p_zichtbaarheid text)',
    'benoem_organisatiebeheerder(p_organization_id uuid, p_user_id uuid)',
    'treed_terug_als_organisatiebeheerder(p_organization_id uuid)',
    'maak_teamdoel(p_group_id uuid, p_titel text, p_streefdatum date, p_beschrijving text)',
    'neem_aandeel(p_team_goal_id uuid, p_titel text)',
    'teambalk(p_team_goal_id uuid)',
    'aandeel_wacht_op_teamgenoot(g uuid)',
    'is_aandeel_van_een_ander(g uuid)',
    'organisatieteams(p_organization_id uuid, p_limit integer, p_na_id uuid)',
    'straf_teamband_klopt_voor_mij(p_goal_id uuid)',
    'keur_teamdoel_goed(p_team_goal_id uuid)',
    'vraag_teamdoel_afronding(p_team_goal_id uuid)',
    'lid_van_levende_groep(gid uuid)',
    'zet_groepsklassement(p_group_id uuid, p_aan boolean, p_bevestigd boolean)',
  ];

  const ERBIJ_SINDS_22_11 = [
    'mijn_klassementen(p_limit integer, p_offset integer)',
    'straf_groepsband_klopt_voor_mij(p_goal_id uuid, p_group_id uuid)',
  ];

  /**
   * 📏 Uit 0346. Op productie gemeten op 10-12-2026 (op 0348) en per naam
   *    vergeleken met de 107 van 06-12: precies deze twee erbij, geen weg.
   */
  const ERBIJ_SINDS_06_12 = [
    'zet_weekpas_achteraf_in(p_goal_id uuid, p_cycle_start_date date)',
    'open_weekpasvensters()',
  ];

  /**
   * 📏 Uit 0357 t/m 0398. Op productie gemeten op 23-12-2026 (na de uitrol van
   *    0367–0418) en per naam vergeleken met de 109 van 10-12: precies deze 34
   *    erbij, geen weg. Elk met een expliciete grant in zijn migratie (QS8-1046).
   */
  const ERBIJ_SINDS_10_12 = [
    'open_adempauzeroutes()',
    'teamdoel_afrondstand(p_team_goal_id uuid)',
    'trek_teamdoel_afronding_in(p_team_goal_id uuid)',
    'archiveer_organisatie(p_organization_id uuid, p_bevestigd boolean)',
    'mijn_aandeel_is_los(p_goal_id uuid)',
    'teamdoelen_wachtend(p_team_goal_ids uuid[])',
    'bevestig_delen(p_goal_id uuid, p_group_id uuid, p_zichtbaarheid text, p_bevestigd boolean)',
    'houd_straf(p_commitment_id uuid, p_bevestigd boolean)',
    'mijn_groepstoestemmingen(p_group_id uuid)',
    'zet_groepstoestemming(p_group_id uuid, p_antwoord text, p_tekstversie integer, p_herkomst text)',
    'groep_dagzetten(p_group_id uuid, p_na uuid, p_limiet integer)',
    'trek_dagzet_terug(p_dagzet_id uuid)',
    'zet_dagzet_voorkeur(p_group_id uuid)',
    'profiel_weekdoelen_van_lid(p_user uuid)',
    'groep_deze_week(p_group_id uuid, p_period_start date)',
    'groep_pauzes(p_group_id uuid)',
    'groep_xp(p_group_id uuid, p_limit integer, p_offset integer)',
    'por(p_group_id uuid, p_ontvanger uuid)',
    'porbare_leden(p_group_id uuid)',
    'mijn_porren()',
    'porren_gezien(p_ids uuid[])',
    'porren_uit()',
    'zet_porren_uit(p_uit boolean)',
    'applaus_bij(p_completion_ids uuid[])',
    'geef_applaus(p_completion_id uuid, p_group_id uuid, p_soort text)',
    'vraag_todo_voorstel(p_tekst text, p_toestemming text)',
    'neem_todo_voorstel(p_job_id uuid)',
    'zet_groepsgoedkeuring(p_group_id uuid, p_aan boolean, p_bevestigd boolean)',
    'mijn_proefplan(p_sleutel text)',
    'wis_mijn_proefplan()',
    'groepsuitdaging(p_group_id uuid)',
    'start_groepsuitdaging(p_group_id uuid, p_start date, p_weken integer, p_regels text, p_bevestigd boolean)',
    'stop_groepsuitdaging(p_group_id uuid, p_bevestigd boolean)',
    'meld_uitdaging(p_group_id uuid, p_uitdaging_id uuid, p_reden text, p_toelichting text)',
  ];

  /**
   * 📏 Uit 0419 t/m 0431 (ronde 2). Op productie gemeten op 23-12-2026 na de uitrol van 20:18 UTC en per naam
   *    vergeleken met de 143 hierboven: precies deze tien erbij, geen weg. Negen nieuw, en `mag_bewijsfoto_lezen`
   *    ging in 0419 van invoker naar definer.
   */
  const ERBIJ_SINDS_23_12 = [
    'voltooiing_bewijs(p_completion_id uuid)',
    'mag_bewijsfoto_lezen(pad text)',
    'mag_open_week_zien(p_weekly_goal_id uuid)',
    'mijn_voltooiingsmomenten(p_vanaf timestamptz)',
    'gedeeld_in_groep(p_group_id uuid, p_limit integer, p_voor timestamptz, p_voor_id uuid)',
    'mijn_weekdelingen(p_weekly_goal_id uuid)',
    'zet_weekdeling(p_weekly_goal_id uuid, p_group_id uuid, p_notitie boolean, p_foto boolean, p_completion_id uuid)',
    'aanvragers_van_groep(p_group_id uuid)',
    'trek_lidmaatschapsaanvraag_in(p_group_id uuid)',
    'mijn_weken_zonder_termijn(p_weekly_goal_ids uuid[])',
  ];

  /**
   * 📏 Gemeten op 24-12-2026 om 08:20 UTC op productie (alleen lezen), na de uitrol van ronde 3 (0432–0438): 156,
   *    per naam gelijk aan een lokale opbouw t/m 0438. Twee nieuw, en `profiel_doelen_van_lid` ging in 0436 van invoker
   *    naar definer.
   */
  const ERBIJ_SINDS_24_12 = [
    'groepsgenoot_zichtbare_weekdoelen()',
    'koppeling_leesbaar(p_goal uuid, p_group uuid)',
    'profiel_doelen_van_lid(p_user uuid, p_limit integer, p_offset integer)',
  ];

  /**
   * 📏 Gemeten op 24-12-2026 om 21:50 UTC op productie (alleen lezen), na de uitrol van batch R4b (0439–0447): 166,
   *    precies deze tien erbij en geen weg.
   */
  const ERBIJ_SINDS_R4B = [
    'bevestigingen_van_mijn_weken(p_weekly_goal_ids uuid[])',
    'stuur_feedback(p_tekst text)',
    'feedback_voor_beheerder(p_limit integer, p_na_at timestamp with time zone, p_na_id uuid)',
    'groepskaart_signalen(p_group_ids uuid[])',
    'uitnodigbare_groepen_voor(p_ontvanger uuid)',
    'nodig_uit_voor_groep(p_ontvanger uuid, p_group_id uuid, p_bevestigd boolean)',
    'mijn_groepsuitnodigingen()',
    'beantwoord_groepsuitnodiging(p_id uuid, p_ja boolean)',
    'beantwoord_por(p_id uuid, p_antwoord text)',
    'mijn_porantwoorden()',
  ];

  const rij = ALLOWLIST.find(
    (r) => r.regel === 'authenticated_security_definer_function_executable',
  );

  it('telt 24 + 2 + 2 + 34 + 10 + 3 + 10 functies, het verschil tussen 81 en 166', () => {
    expect(new Set(ERBIJ_SINDS_18_11).size).toBe(24);
    expect(new Set(ERBIJ_SINDS_22_11).size).toBe(2);
    expect(new Set(ERBIJ_SINDS_06_12).size).toBe(2);
    expect(new Set(ERBIJ_SINDS_10_12).size).toBe(34);
    expect(new Set(ERBIJ_SINDS_23_12).size).toBe(10);
    expect(new Set(ERBIJ_SINDS_24_12).size).toBe(3);
    expect(new Set(ERBIJ_SINDS_R4B).size).toBe(10);
    expect(rij?.hoogstens).toBe(
      81 +
        ERBIJ_SINDS_18_11.length +
        ERBIJ_SINDS_22_11.length +
        ERBIJ_SINDS_06_12.length +
        ERBIJ_SINDS_10_12.length +
        ERBIJ_SINDS_23_12.length +
        ERBIJ_SINDS_24_12.length +
        ERBIJ_SINDS_R4B.length,
    );
  });

  it('noemt de productiemetingen van 166, 156, 153 en 143', () => {
    expect(rij?.reden).toContain('Gemeten op 24-12-2026');
    expect(rij?.reden).toContain('**166**');
    for (const naam of ERBIJ_SINDS_R4B) expect(rij?.reden).toContain(naam);
    expect(rij?.reden).toContain('**156**');
    for (const naam of ERBIJ_SINDS_24_12) expect(rij?.reden).toContain(naam.split('(')[0] + '(');
    expect(rij?.reden).toContain('gemeten op 23-12-2026 om 20:27');
    expect(rij?.reden).toContain('**153**');
    expect(rij?.reden).toContain('**143**');
    for (const naam of ERBIJ_SINDS_23_12) expect(rij?.reden).toContain(naam.split('(')[0] + '(');
  });

  it('noemt de productiemeting van 109, en niet meer de afleiding', () => {
    // ⚠️ Tot 10-12 hield deze toets de zin "afgeleid uit 0346, nog niet gemeten
    //    op productie" vast; die is nu vervangen door de meting. Komt de oude
    //    zin terug, dan zegt de reden iets wat niet meer waar is.
    expect(rij?.reden).toContain('gemeten op 10-12-2026');
    expect(rij?.reden).toContain('**109**');
    expect(rij?.reden).not.toContain('nog niet gemeten op');
  });

  it.each([...ERBIJ_SINDS_18_11, ...ERBIJ_SINDS_22_11, ...ERBIJ_SINDS_06_12, ...ERBIJ_SINDS_10_12])(
    'noemt %s in de reden',
    (handtekening) => {
      expect(rij?.reden).toContain(handtekening);
    },
  );

  const anon = ALLOWLIST.find((r) => r.regel === 'anon_security_definer_function_executable');

  it.each([
    'invite_preview(code text)',
    'bewaar_proefplan(p_doel text, p_dagen integer, p_drukte text, p_ervaring text)',
    'wis_proefplan(p_sleutel text)',
  ])('noemt de oningelogde %s in de reden', (handtekening) => {
    expect(anon?.hoogstens).toBe(3);
    expect(anon?.reden).toContain(handtekening);
  });
});

describe('beoordeel — de lijst rot ook de andere kant op', () => {
  it('meldt een uitzondering die niets meer aanwijst', () => {
    const rijen = gemetenStand().filter(
      (r) => r.cache_key !== 'security_definer_view_public_mijn_profiel',
    );
    const { onverwacht, verouderd } = beoordeel(rijen, ALLOWLIST);
    expect(onverwacht).toEqual([]);
    expect(verouderd).toEqual([
      expect.objectContaining({ soort: 'ongebruikt', sleutel: 'security_definer_view_public_mijn_profiel' }),
    ]);
  });

  it('meldt een daling van 166 naar 165 — het plafond moet mee omlaag', () => {
    // ⚠️ De ratel slaat twee kanten op: 166 mag, 167 niet (hierboven), en 165 is
    //    "te ruim" zodat de vrijgekomen plek niet stil door de volgende
    //    definer-functie wordt opgevuld.
    const rijen = gemetenStand().slice(0, -1);
    const { onverwacht, verouderd } = beoordeel(rijen, ALLOWLIST);
    expect(onverwacht).toEqual([]);
    expect(verouderd).toEqual([
      expect.objectContaining({
        soort: 'te-ruim',
        sleutel: 'authenticated_security_definer_function_executable',
        reden: expect.stringContaining('hoogstens 166 en komt nog 165 keer voor'),
      }),
    ]);
  });

  it('meldt auth_leaked_password_protection als hij terugkomt — de rij is bewust weg', () => {
    // ⚠️ Zonder de rij is een terugkeer van de bevinding nieuw werk en dus rood.
    //    Met de rij erbij zou hij onzichtbaar meeliften op een oordeel van vóór
    //    de schakelaar.
    expect(ALLOWLIST.some((r) => r.sleutel === 'auth_leaked_password_protection')).toBe(false);
    const rijen = [...gemetenStand(), bevinding({ cache_key: 'auth_leaked_password_protection' })];
    expect(beoordeel(rijen, ALLOWLIST).onverwacht).toEqual([
      expect.objectContaining({ sleutel: 'auth_leaked_password_protection' }),
    ]);
  });

  it('meldt een ratel die te ruim staat', () => {
    // ⚠️ Zakt het aantal definer-functies, dan hoort het getal mee te zakken.
    //    Zonder deze helft is `hoogstens` geen ratel maar een plafond waar je
    //    onder kunt blijven zitten — en dan legt niemand ooit meer vast wat de
    //    stand is.
    const rijen = gemetenStand().filter(
      (r, i) => r.name !== 'authenticated_security_definer_function_executable' || i % 2 === 0,
    );
    const { verouderd } = beoordeel(rijen, ALLOWLIST);
    expect(verouderd).toEqual([
      expect.objectContaining({
        soort: 'te-ruim',
        sleutel: 'authenticated_security_definer_function_executable',
      }),
    ]);
  });
});

describe('de allowlist zelf', () => {
  it('geeft elke regel een reden die iets zegt', () => {
    for (const regel of ALLOWLIST) {
      // Een lege reden is geen reden — dat staat ook in de foutmelding van het
      // script, en hier staat het onder test.
      expect(regel.reden.length, JSON.stringify(regel)).toBeGreaterThan(40);
    }
  });

  it('gebruikt óf een sleutel óf een regel met een maximum, nooit allebei', () => {
    for (const regel of ALLOWLIST) {
      const heeftSleutel = typeof regel.sleutel === 'string';
      const heeftRegel = typeof regel.regel === 'string';
      expect(heeftSleutel !== heeftRegel, JSON.stringify(regel)).toBe(true);
      if (heeftRegel) expect(typeof regel.hoogstens).toBe('number');
    }
  });
});

/**
 * De exitcode op de naad — QS8-684.
 *
 * ⚠️ **De belofte is: dezelfde uitslag en dezelfde exitcode op Linux en Windows,
 *    en het proces sluit zichzelf niet af.** `draai()` geeft de code terug; de
 *    Windows-crash zelf (`async.c`, exit -1073740791) is hier niet te zien en is
 *    een meting voor Quinten. Wat wél te toetsen is dat elke uitslag een getal
 *    is dat de ingang in `process.exitCode` zet — zonder netwerk, met een
 *    geïnjecteerde `haalOp`.
 */
describe('draai: de exitcode zonder netwerk', () => {
  afterEach(() => vi.restoreAllMocks());

  const stil = () => ({
    log: vi.spyOn(console, 'log').mockImplementation(() => undefined),
    error: vi.spyOn(console, 'error').mockImplementation(() => undefined),
  });

  /** Precies de bevindingen die de allowlist verwacht: verklaard, niets te ruim. */
  function verklaard() {
    return ALLOWLIST.flatMap((regel) =>
      regel.sleutel
        ? [{ name: 'x', level: 'INFO', detail: '', cache_key: regel.sleutel }]
        : Array.from({ length: regel.hoogstens ?? 0 }, () => ({
            name: regel.regel,
            level: 'WARN',
            detail: '',
            cache_key: '',
          })),
    );
  }

  it('alles verklaard geeft 0', async () => {
    const uit = stil();
    const haalOp = vi.fn().mockResolvedValue(verklaard());
    await expect(draai({ token: 't', streng: false }, haalOp)).resolves.toBe(0);
    expect(haalOp).toHaveBeenCalledWith({ token: 't' });
    expect(uit.log.mock.calls.join('\n')).toContain('allemaal verklaard');
  });

  it('een onverwachte bevinding geeft 1 en noemt hem', async () => {
    const uit = stil();
    const haalOp = vi.fn().mockResolvedValue([
      ...verklaard(),
      { name: 'nieuw_ding', level: 'ERROR', detail: 'iets nieuws', cache_key: 'nieuw_ding_x' },
    ]);
    await expect(draai({ token: 't', streng: false }, haalOp)).resolves.toBe(1);
    expect(uit.error.mock.calls.join('\n')).toContain('nieuw_ding');
  });

  it('een verouderde regel (de ratel naar beneden) geeft 1', async () => {
    const uit = stil();
    const haalOp = vi.fn().mockResolvedValue(verklaard().slice(1));
    await expect(draai({ token: 't', streng: false }, haalOp)).resolves.toBe(1);
    expect(uit.error.mock.calls.join('\n')).toContain('verouderd');
  });

  it('zonder token: overgeslagen is 0, streng is 1, en er wordt niets opgehaald', async () => {
    const uit = stil();
    const haalOp = vi.fn();
    await expect(draai({ token: undefined, streng: false }, haalOp)).resolves.toBe(0);
    expect(uit.error.mock.calls.join('\n')).toContain('OVERGESLAGEN');
    await expect(draai({ token: undefined, streng: true }, haalOp)).resolves.toBe(1);
    expect(haalOp).not.toHaveBeenCalled();
  });

  it('een API-statusfout geeft 1 met de statuscode', async () => {
    const uit = stil();
    const haalOp = vi.fn().mockRejectedValue(new ApiStatusFout(401));
    await expect(draai({ token: 't', streng: false }, haalOp)).resolves.toBe(1);
    const tekst = uit.error.mock.calls.join('\n');
    expect(tekst).toContain('✗ adviseur-controle: de API gaf 401.');
    expect(tekst).not.toContain('ophalen mislukt');
  });

  it('een netwerkfout en een onbegrepen antwoord geven allebei 1', async () => {
    const uit = stil();
    const stuk = vi.fn().mockRejectedValue(new Error('fetch failed'));
    await expect(draai({ token: 't', streng: false }, stuk)).resolves.toBe(1);
    const raar = vi.fn().mockResolvedValue({ iets: 'anders' });
    await expect(draai({ token: 't', streng: false }, raar)).resolves.toBe(1);
    expect(uit.error.mock.calls.join('\n')).toContain('ophalen mislukt');
  });
});
