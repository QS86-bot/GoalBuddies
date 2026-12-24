import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings; TypeScript leest de JSDoc ernaast.
import { beoordeel, CENSUS, ontleed } from '../../scripts/groepskolommen-controle.mjs';

/**
 * QS8-457 — een nieuwe kolom op een tabel met een tabelbrede SELECT-grant.
 *
 * ⚠️ **Deze tests bestaan omdat de controle een database nodig heeft.** Zonder
 *    database slaat hij zichzelf over, en een controle die je nooit rood ziet
 *    worden is een aanname. De vier database-kanten zijn met de hand geijkt
 *    tegen de lokale stack; de twee registerkanten staan hier, want die zijn
 *    alleen te voeden.
 *
 * ⚠️⚠️ **Eén ijking liep mis en dat staat hier omdat de les breder is.** 📏 Bij
 *    het ijken van de "nieuwe kolom"-grendel werd de controle rood op een
 *    **andere** bevinding: een `zz_probe_ids`-tabel die een parallel draaiende
 *    review-agent op datzelfde moment in dezelfde database aanmaakte. Had ik
 *    alleen naar de exitcode gekeken, dan had ik een groene grendel voor
 *    geijkt aangezien. CLAUDE.md bij regel 18: kijk wélke bevinding er rood
 *    wordt, en meet "ervoor" ook echt.
 */

const CENSUSRIJ = { groepszichtbaar: true, kolommen: 'id, user_id, status' };

describe('beoordeel — de vijf kanten', () => {
  it('meldt niets als de database gelijk is aan de census', () => {
    const uitslag = beoordeel([{ tabel: 'weekly_goals', kolommen: 'id, user_id, status' }], {
      weekly_goals: CENSUSRIJ,
    });

    expect(uitslag.nieuweTabellen).toEqual([]);
    expect(uitslag.verdwenenTabellen).toEqual([]);
    expect(uitslag.kolomverschillen).toEqual([]);
  });

  it('meldt een kolom die erbij is gekomen', () => {
    const uitslag = beoordeel(
      [{ tabel: 'weekly_goals', kolommen: 'id, user_id, status, notitie' }],
      { weekly_goals: CENSUSRIJ },
    );

    expect(uitslag.kolomverschillen).toHaveLength(1);
    expect(uitslag.kolomverschillen[0]).toMatchObject({
      tabel: 'weekly_goals',
      groeps: true,
      erbij: ['notitie'],
      eraf: [],
    });
  });

  it('meldt een kolom die uit de census verdwenen is', () => {
    // ⚠️ De andere kant van de ratel. Een registerrij die naar een kolom wijst
    //    die er niet meer is, dekt ooit stilletjes een nieuwe kolom met
    //    dezelfde naam.
    const uitslag = beoordeel([{ tabel: 'weekly_goals', kolommen: 'id, user_id' }], {
      weekly_goals: CENSUSRIJ,
    });

    expect(uitslag.kolomverschillen[0]).toMatchObject({ erbij: [], eraf: ['status'] });
  });

  it('meldt een tabel die niet in de census staat', () => {
    const uitslag = beoordeel([{ tabel: 'zz_nieuw', kolommen: 'id' }], {});

    expect(uitslag.nieuweTabellen).toEqual(['zz_nieuw']);
  });

  it('meldt een censusrij waarvan de tabel de grant kwijt is', () => {
    const uitslag = beoordeel([], { weekly_goals: CENSUSRIJ });

    expect(uitslag.verdwenenTabellen).toEqual(['weekly_goals']);
  });

  it('draagt de groepszichtbaarheid mee in de melding', () => {
    // De meldtekst verschilt: bij een groepszichtbare tabel komt de verplichte
    // vraag uit CLAUDE.md erbij, bij een andere niet.
    const uitslag = beoordeel([{ tabel: 't', kolommen: 'id, x' }], {
      t: { groepszichtbaar: false, kolommen: 'id' },
    });

    expect(uitslag.kolomverschillen[0]).toMatchObject({ groeps: false, erbij: ['x'] });
  });
});

describe('beoordeel — systeemkolommen (QS8-1014)', () => {
  const open = (rij: object, groepszichtbaar = true) =>
    beoordeel([{ tabel: 't', kolommen: 'id', soort: 'r', vorm: 'breed', ...rij }], {
      t: { groepszichtbaar, kolommen: 'id' },
    }).systeemkolommenOpen;

  it('meldt een groepszichtbare tabel die tabelbreed leest', () => {
    expect(open({})).toEqual(['t']);
  });

  it('meldt ook een materialized view, want die heeft systeemkolommen', () => {
    expect(open({ soort: 'm' })).toEqual(['t']);
  });

  it('meldt hem ook als de vraag geen vorm teruggeeft', () => {
    expect(open({ vorm: undefined, soort: undefined })).toEqual(['t']);
  });

  it('laat kolomrechten, een view en een eigenaar-only tabel met rust', () => {
    expect(open({ vorm: 'kolom' })).toEqual([]);
    expect(open({ soort: 'v' })).toEqual([]);
    expect(open({}, false)).toEqual([]);
  });
});

describe('ontleed', () => {
  it('splitst tabel, kolommen, soort en vorm', () => {
    expect(ontleed('weekly_goals|id, user_id|r|kolom\ngroups|id, name|r|breed\n')).toEqual([
      { tabel: 'weekly_goals', kolommen: 'id, user_id', soort: 'r', vorm: 'kolom' },
      { tabel: 'groups', kolommen: 'id, name', soort: 'r', vorm: 'breed' },
    ]);
  });

  it('geeft een lege lijst op lege uitvoer', () => {
    expect(ontleed('')).toEqual([]);
  });
});

describe('de census zelf', () => {
  it('draagt de achtenzestig relaties met een SELECT-grant', () => {
    // 📏 Gemeten op 14-09-2026 tegen een verse opbouw (269 migraties): 40
    //    tabellen én 4 views. Die views ontbraken tot de security-ronde —
    //    `relkind in ('r','p')` sloot ze uit terwijl `pg_default_acl` objtype
    //    `r` in Postgres tabellen én views dekt.
    // ⚠️ **43 sinds 0280, en dat was 44.** `commitments` is eruit: die tabel
    //    heeft geen tabelbrede SELECT meer. 0280 voegde er `tz` aan toe — de
    //    bevroren zone onder een straf — en `commitments_select` geeft de
    //    begunstigde groep leesrecht zodra een straf verschuldigd wordt. Met een
    //    tabelbrede grant had die groep de tijdzone van de eigenaar meegelezen,
    //    dus is het recht per kolom teruggegeven zónder `tz`. Een censusrij voor
    //    een tabel zonder tabelbrede grant dekt ooit stilletjes een tabel die hem
    //    wél heeft — de controle wordt daar zelf rood op.
    // ⚠️ **42 sinds 0298, en dat was 43.** `reports` is eruit, om precies
    //    dezelfde reden als `commitments` bij 0280 — en dat die reden zich
    //    herhaalt is het punt. QS8-586 beloofde dat `reporter_id` niet bij de
    //    beoordelaar terechtkomt; 0296 maakte daarvoor een RPC met een
    //    kolomlijst en liet de tabelbrede grant staan, dus 📏 was de melder in
    //    één verzoek op te vragen. 0298 geeft het recht per kolom terug, zonder
    //    `reporter_id` en zonder `afgehandeld_door`. Beoordelen loopt
    //    uitsluitend via `openstaande_meldingen()`.
    // ⚠️ **43 sinds 0299, en dat was 42.** `goal_match_queue` erbij — de
    //    wachtrij voor buddy's die je niet kent (QS8-233). Hier mag de
    //    tabelbrede grant juist wél, en dat is de omgekeerde afweging van de
    //    twee hierboven: er is geen kolom die de eigenaar niet mag zien, want
    //    het zijn zijn eigen velden. Wat over ánderen gaat komt niet uit de
    //    tabel maar uit `buddyzoek_stand()`, als één verzadigd getal.
    //    `goal_match_queue_select` is `user_id = (select auth.uid())` en de drie
    //    schrijfpolicies staan op `false`. Rij 41 in
    //    `docs/decisions/002-domeinregel7-oppervlakken.md`.
    // ⚠️ **44 sinds 0303, en dat was 43.** `gebruikersvoorkeuren` erbij (QS8-729): de
    //    eigen uiterlijkvoorkeur, tabelbreed leesbaar voor de eigenaar en voor niemand
    //    anders; rij 54 in `docs/decisions/002-domeinregel7-oppervlakken.md`.
    // ⚠️ **45 sinds 0304, en dat was 44.** `xp_grootboek` erbij (QS8-734): eigenaar-only,
    //    append-only; rij 55 in `docs/decisions/002-domeinregel7-oppervlakken.md`.
    // ⚠️ **46 sinds 0305, en dat was 45.** `groep_demping` erbij (QS8-752): de eigen demping,
    //    eigenaar-only; rij 56 in `docs/decisions/002-domeinregel7-oppervlakken.md`.
    // ⚠️ **47 sinds 0340, en dat was 46.** `klassement_uitnodiging_weg` erbij (QS8-784): de eigen wegklik van de
    //    klassementuitnodiging, eigenaar-only zoals `groep_demping`.
    // ⚠️ **48 sinds 0346, en dat was 47.** `weekpas_vensters` erbij (QS8-756): het achteraf-venster van de
    //    weekpas, eigenaar-only, want een open venster is een gemiste week.
    // ⚠️ **49 sinds 0367, en dat was 48.** `doel_gevoeligheid` erbij (QS8-955): eigenaar-only.
    // ⚠️ **50 sinds 0368, en dat was 49.** `doel_deelbevestiging` erbij (QS8-977): eigenaar-only.
    // ⚠️ **51 sinds 0369, en dat was 50.** `doel_strafvraag` erbij (QS8-982): eigenaar-only.
    // ⚠️ **53 sinds 0370, en dat was 51.** `groep_toestemming` en `groep_toestemming_events` erbij (QS8-925):
    //    eigenaar-only; rij 73 in `docs/decisions/002-domeinregel7-oppervlakken.md`.
    // ⚠️ **54 sinds 0372, en dat was 53.** `dagzet_voorkeur` erbij (QS8-956): eigenaar-only.
    // ⚠️ **55 sinds 0382, en dat was 54.** `completion_applause` erbij (QS8-932): alleen de gever leest de tabel
    //    rechtstreeks, de ontvanger via `applaus_bij()`; rij 83 in 002.
    // ⚠️ **Nog steeds 55 sinds 0383 (QS8-906), en dat is een wissel.** `todo_details` erbij, eigenaar-only. `todo_items`
    //    eraf: die heeft geen tabelbrede SELECT meer.
    // ⚠️ `todo_fotos` erbij (QS8-901, 0386): de foto's in To-do, eigenaar-only.
    // ⚠️ **55 na de batch van ronde 2, en dat was 56.** `completions` eruit (QS8-954): `note` en
    //    `attachment_url` zijn niet meer tabelbreed leesbaar.
    // ⚠️ **54 sinds 0420, en dat was 55.** `completion_approval_rules` eruit (QS8-969): `created_at` is het indienmoment.
    // ⚠️ **66 na ronde 2 (0421, QS8-1014).** De census telt sinds QS8-1014 ook leesrecht per kolom, dus wat er om die
    //    reden uit ging, is terug: `completions` (0419/0420), `completion_approval_rules` (0420), `todo_items` en `todo_omschrijvingen` (0383),
    //    en `goals`, `profiles`, `commitments`, `team_goals` en `organizations`.
    // ⚠️ **67 met `week_delingen` (QS8-962, 0423)**: eigenaar-only; rij 93 in 002.
    // ⚠️ **68 met `feedback` (QS8-1065, 0440)**: eigenaar-only, niet groepszichtbaar.
    expect(Object.keys(CENSUS)).toHaveLength(68);
  });

  it('heeft de vier views erin', () => {
    // ⚠️ Drie ervan staan op `security_invoker = false` en draaien als de
    //    eigenaar; daar is de `where` in de view de énige grens.
    for (const v of ['goal_dashboard', 'group_visible_streaks', 'mijn_doelvelden', 'mijn_profiel']) {
      expect(Object.keys(CENSUS), `${v} ontbreekt in de census`).toContain(v);
    }
  });

  it('merkt er zevenentwintig als groepszichtbaar', () => {
    // ⚠️ `groups` is makkelijk te missen: `groups_select` is
    //    `mag_groep_lezen(id)` en delegeert naar een functie.
    const groeps = Object.entries(CENSUS)
      .filter(([, t]) => t.groepszichtbaar)
      .map(([naam]) => naam);

    // ⚠️ 24 sinds 0280 en dat was 25 — `commitments` telde als groepszichtbaar
    //    en staat nu niet meer in de census. Hij ís nog steeds groepszichtbaar;
    //    wat verdween is de tabelbrede grant waar deze census over gaat.
    // ⚠️ 23 sinds 0298: `reports` stond als groepszichtbaar in de census en
    //    heeft geen tabelbrede grant meer. Zie de toets hierboven.
    // ⚠️ 22 sinds 0307: `breathers_select` is eigenaar-only (besluit 19-11-2026).
    // ⚠️ 21 sinds 0372: `daily_moves_select` is eigenaar-only (QS8-956).
    // ⚠️ 20 sinds 0383: `todo_items` is nog groepszichtbaar, maar per kolom (QS8-906). `todo_details` is van de eigenaar.
    // ⚠️ 19 na ronde 2: `completions` heeft geen tabelbrede grant meer (QS8-954).
    // ⚠️ 18 sinds 0420: `completion_approval_rules` heeft geen tabelbrede grant meer (QS8-969).
    // ⚠️ 27 sinds 0421 (QS8-1014): de census telt ook leesrecht per kolom. Weer erbij: `completions`,
    //    `completion_approval_rules`, `todo_items` en `todo_omschrijvingen`, en `goals`, `profiles`, `commitments`, `team_goals` en `organizations`.
    expect(groeps).toHaveLength(27);
    expect(groeps).not.toContain('todo_details');
    expect(groeps).not.toContain('todo_fotos');
    expect(groeps).not.toContain('breathers');
    expect(groeps).toContain('groups');
    expect(groeps).toContain('weekly_goals');
    expect(groeps).not.toContain('points_ledger');
  });

  it('merkt completion_approvals en approval_withdrawals als groepszichtbaar', () => {
    // ⚠️⚠️ 📏 Stonden op `false` tot de security-ronde. Hun policy noemt geen
    //    groep maar de persoon — `approver_id = auth.uid() or subject_id =
    //    auth.uid()` — en `CHECK (approver_id <> subject_id)` garandeert dat de
    //    lezer nooit het onderwerp is. De beoordelaar is per INSERT-policy een
    //    groepslid, dus een groepsgenoot leest hier aantoonbaar mee.
    expect(CENSUS.completion_approvals?.groepszichtbaar).toBe(true);
    expect(CENSUS.approval_withdrawals?.groepszichtbaar).toBe(true);
  });

  it('houdt de eigenaar-only views op false', () => {
    // `mijn_profiel` en `mijn_doelvelden` filteren op `auth.uid()`.
    expect(CENSUS.mijn_profiel?.groepszichtbaar).toBe(false);
    expect(CENSUS.mijn_doelvelden?.groepszichtbaar).toBe(false);
  });

  it('deelt nergens een wijzigingstijd met een groep, behalve op `todo_items`', () => {
    // ⚠️⚠️ QS8-1019: een `touch`-trigger zet hem bij élke schrijver, ook bij de rollover die een week als gemist
    //    sluit. Zo kreeg een gemiste week op `goals` een tijdstempel. Komt hier een relatie bij, zoek dan eerst op
    //    welke trigger of functie de rij nog meer bijwerkt. `todo_items` mag: alleen de eigenaar schrijft hem, en er
    //    hangt geen week aan.
    const metTijd = Object.entries(CENSUS)
      .filter(([, t]) => t.groepszichtbaar && /\b(updated|modified|changed|bijgewerkt|gewijzigd)_(at|op)\b/.test(t.kolommen))
      .map(([naam]) => naam);
    expect(metTijd).toEqual(['todo_items']);
  });

  it('heeft voor elke tabel een niet-lege kolomlijst', () => {
    for (const [naam, t] of Object.entries(CENSUS)) {
      expect(t.kolommen.length, `${naam} heeft een lege kolomlijst`).toBeGreaterThan(0);
    }
  });
});
