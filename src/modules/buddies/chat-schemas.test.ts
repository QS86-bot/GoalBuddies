import { describe, expect, it } from 'vitest';

import {
  soortBijlage,
  BERICHT_MAX,
  BERICHTEN_PER_PAGINA,
  berichtSchema,
  beperkVoorCache,
  CACHE_MAX,
  cursorVan,
  CACHE_VERSIE,
  isCacheGeldig,
  isSysteembericht,
  SYSTEEM_GEBEURTENISSEN,
  VERBODEN_GEBEURTENISSEN,
  voegSamen,
  type ChatBericht,
} from './chat-schemas';

/**
 * QS8-69 en QS8-74.
 *
 * De helft van dit bestand test ordening en de andere helft test domeinregel 7.
 * Die tweede helft is de belangrijkste: hij is er om rood te worden op de dag dat
 * iemand een nieuw type systeembericht toevoegt zonder zich af te vragen of de
 * groep het mag zien.
 */

function bericht(over: Partial<ChatBericht> & { id: string; created_at: string }): ChatBericht {
  return {
    sender_id: 'u1',
    sender_name: 'Sanne',
    sender_avatar: null,
    body: 'iets',
    type: 'text',
    attachment_url: null,
    attachment_name: null,
    system_event: null,
    getallen: null,
    prestatie: null,
    subject_name: null,
    actor_name: null,
    subject_id: null,
    completion_id: null,
    aantal: null,
    ...over,
  };
}

describe('de grenzen van een bericht', () => {
  it('houdt dezelfde bovengrens aan als chat_messages_body_len uit migratie 0001', () => {
    // ⚠️ Loopt deze test stuk, dan is één van beide veranderd zonder de ander.
    //    Ruimer hier betekent een bericht typen dat de database weigert; krapper
    //    betekent een geldig bericht weigeren voordat de server het ziet.
    expect(BERICHT_MAX).toBe(4000);
  });

  it('vraagt niet meer dan de database per pagina teruggeeft', () => {
    // `groepschat()` klemt zijn limiet op 50 (migratie 0024).
    expect(BERICHTEN_PER_PAGINA).toBeLessThanOrEqual(50);
  });

  it('weigert een leeg bericht en een bericht van alleen spaties', () => {
    expect(berichtSchema.safeParse({ body: '' }).success).toBe(false);
    expect(berichtSchema.safeParse({ body: '   \n  ' }).success).toBe(false);
  });

  it('haalt witruimte aan de randen weg', () => {
    const uitkomst = berichtSchema.safeParse({ body: '  hoi  ' });
    expect(uitkomst.success && uitkomst.data.body).toBe('hoi');
  });

  it('weigert een bericht dat één teken over de grens gaat', () => {
    expect(berichtSchema.safeParse({ body: 'x'.repeat(BERICHT_MAX) }).success).toBe(true);
    expect(berichtSchema.safeParse({ body: 'x'.repeat(BERICHT_MAX + 1) }).success).toBe(false);
  });
});

describe('een systeembericht herkennen', () => {
  it('kijkt naar het type én naar de afzender', () => {
    expect(isSysteembericht(bericht({ id: 'a', created_at: 't', type: 'system' }))).toBe(true);
    expect(isSysteembericht(bericht({ id: 'b', created_at: 't', sender_id: null }))).toBe(true);
    expect(isSysteembericht(bericht({ id: 'c', created_at: 't' }))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Domeinregel 7 — QS8-74
// ---------------------------------------------------------------------------

describe('domeinregel 7: falen is nooit publiek', () => {
  it('kent geen gebeurtenis die tegenslag van iemand anders aankondigt', () => {
    // ⚠️ Dit is de test die 7.6 vraagt: "een test die faalt als een nieuw type
    //    feed-item deze regel schendt". Hij vergelijkt de allowlist met een lijst
    //    van namen die per definitie over een tegenvaller gaan. Voegt iemand er
    //    één van toe, dan wordt dit rood vóór het in de groep staat.
    for (const verboden of VERBODEN_GEBEURTENISSEN) {
      expect(SYSTEEM_GEBEURTENISSEN as readonly string[]).not.toContain(verboden);
    }
  });

  it('bevat uitsluitend de veertien gebeurtenissen van 0025, 0032, 0070, 0076, 0112, 0144 en 0208', () => {
    // ⚠️ Een exacte lijst en geen `toContain`-reeks. Zo is een tóevoeging óók een
    //    rode test, en niet alleen een verkeerde toevoeging. Wie hier een naam
    //    bijzet, komt eerst langs de vraag: kan hieruit iemands gemiste week
    //    worden afgeleid, en kan iemand dat met één API-verzoek uitlezen?
    //
    // ⚠️ En dat werkte deze keer niet. Migratie 0032 zette `deadline_requested`
    //    op de CHECK in de database en deze lijst bleef op acht staan — waarmee
    //    de test gewoon groen bleef, want hij toetste de oude toestand tegen
    //    zichzelf. Het slot viel niet. De test in `tests/rls/epic7.test.ts`
    //    controleert daarom sinds die bevinding beide richtingen: de app mag
    //    niets kennen dat de database verbiedt, én de database niets toestaan
    //    dat de app niet kent.
    expect([...SYSTEEM_GEBEURTENISSEN]).toEqual([
      'group_sleeping',
      'member_joined',
      'completion_pending',
      'completion_approved',
      'milestone_done',
      'goal_completed',
      'commitment_unlocked',
      'commitment_due',
      'deadline_requested',
      'chain_milestone',
      // ⚠️ Besluit A41 (migratie 0076). Ze gaan over de gróép — de
      //    zichtbaarheidskeuze is omgezet — en niet over een persoon die iets
      //    niet gehaald heeft. Zónder deze twee zou het omzetten stilzwijgend
      //    zijn, en dat is precies wat grens 3 van het besluit verbiedt.
      'group_opened',
      'group_protected',
      // ⚠️ QS8-231 (migratie 0144). Gaat over de gróép — hij is vindbaar
      //    geworden — en noemt geen mislukking. Er is met opzet géén tegenhanger
      //    voor het wéér verbergen: dat is geen nieuws, want er verandert niets
      //    aan wat een lid ziet, en dus wordt de afwezigheid ervan ook geen
      //    signaal. En er komt niets over een aanvraag of een afwijzing: "X
      //    wilde erbij en mocht niet" is een uitspraak over een ander die niets
      //    positiefs draagt. Het spoor staat in `group_events`.
      'group_discoverable',
      // ⚠️ QS8-79 (migratie 0112). De seizoensrecap gaat over de gróép en noemt
      //    geen enkele persoon — de drie cijfers erin zijn groepstotalen die
      //    alleen omhoog gaan, dezelfde vorm als `chain_milestone`.
      //
      //    Twee dingen die daarbij horen en die de volgende lezer moet weten:
      //    er komt géén recap als alle drie de cijfers nul zijn (een stille
      //    groep krijgt geen bericht dat het stil was), en er staat geen
      //    ranglijst in — die zou ook een lijst zijn van wie onderaan staat.
      'season_recap',
      // ⚠️ QS8-360 (migratie 0208). Gaat over de gróép — de huddledag is verzet —
      //    en noemt geen mislukking en geen aantallen. Dat laatste is hier de
      //    scherpe rand: `zet_huddledag()` weet hoeveel afsluitingen er mee zijn
      //    verhuisd, en uit dat getal is af te leiden wie er nog niet had
      //    afgesloten. Het bericht draagt het daarom niet.
      'huddle_day_changed',
      // QS8-736 (0309): een prestatie die iemand zelf deelt; nooit een titel, niveau of XP.
      'prestatie_gedeeld',
      // ⚠️ QS8-656 (migratie 0323). Over het teamdoel en niet over een persoon:
      //    geen naam en geen titel. Er is met opzet geen bericht over een aandeel.
      'team_goal_created',
      'team_goal_completed',
      // ⚠️ QS8-666 (migratie 0333, A57). Over de groep en niet over een persoon.
      'leaderboard_enabled',
      'leaderboard_disabled',
      // ⚠️ QS8-880 (migratie 0364, V5). De beheerder en de gebeurtenis; geen naam van de organisatie, geen aantal.
      'organisatie_gearchiveerd',
      // ⚠️ QS8-926 (migratie 0387, B66). De beheerder en de gebeurtenis; geen titel, geen week, geen lid.
      'approval_required_on',
      'approval_required_off',
      // ⚠️ QS8-1048 (migratie 0438, besluit A). De persoon en de gebeurtenis; geen regel, geen getal, geen week.
      'approval_rule_changed',
    ]);
  });

  it('kondigt een ketting-mijlpaal aan zonder een reeks of een voltallige week', () => {
    // ⚠️ De vorm van de mijlpaal is zelf een domeinregel-7-beslissing, en die
    //    hoort niet alleen in een SQL-commentaar te staan.
    //
    //    "Voltallig deze week" en "N weken op rij" zijn conditionele signalen:
    //    blijft het bericht uit, dan weet de groep dat iemand ontbrak. Een
    //    cumulatieve teller kent die toestand niet — hij stijgt of hij staat
    //    stil, en stilstaan heeft te veel oorzaken om iets te bewijzen.
    //
    //    Deze test houdt de keuze vast door de twee namen te verbieden die de
    //    conditionele variant zouden dragen. Wie ze ooit toevoegt, komt eerst
    //    langs de redenering in migratie 0070.
    expect(SYSTEEM_GEBEURTENISSEN as readonly string[]).toContain('chain_milestone');
    expect(SYSTEEM_GEBEURTENISSEN as readonly string[]).not.toContain('chain_complete');
    expect(SYSTEEM_GEBEURTENISSEN as readonly string[]).not.toContain('chain_streak');
  });

  it('kent geen gebeurtenis voor "vertel me meer"', () => {
    // Een vraag over iemands week is geen gebeurtenis voor de groep. Publiek
    // gemaakt wordt hij een openbare twijfel, en dan stelt niemand hem nog —
    // waarmee EPIC 6 de knop die hij gelijkwaardig maakte weer duurder maakt.
    expect(SYSTEEM_GEBEURTENISSEN as readonly string[]).not.toContain('completion_more_info');
  });
});

// ---------------------------------------------------------------------------
// Ordenen
// ---------------------------------------------------------------------------

describe('berichten samenvoegen', () => {
  it('sorteert oplopend op tijd', () => {
    const samen = voegSamen(
      [bericht({ id: 'b', created_at: '2026-08-18T10:00:00Z' })],
      [bericht({ id: 'a', created_at: '2026-08-18T09:00:00Z' })],
    );

    expect(samen.map((b) => b.id)).toEqual(['a', 'b']);
  });

  it('gebruikt het id als tweede sleutel bij een gelijke tijd', () => {
    // ⚠️ Dit is het geval dat echt voorkomt: `stamp_chat_message()` zet
    //    `created_at` op de tijd van de transactie, dus een systeembericht en de
    //    gebeurtenis die het aankondigt dragen exact dezelfde tijd. Zonder deze
    //    tweede sleutel springen die twee bij elke sortering van plaats en
    //    verschuift de chat onder je vinger.
    const tijd = '2026-08-18T10:00:00Z';
    const samen = voegSamen(
      [bericht({ id: 'zz', created_at: tijd })],
      [bericht({ id: 'aa', created_at: tijd })],
    );

    expect(samen.map((b) => b.id)).toEqual(['aa', 'zz']);
  });

  it('levert elk bericht één keer op, ook als het in beide lijsten staat', () => {
    const oud = bericht({ id: 'a', created_at: '2026-08-18T09:00:00Z', body: 'oude tekst' });
    const nieuw = bericht({ id: 'a', created_at: '2026-08-18T09:00:00Z', body: 'nieuwe tekst' });

    const samen = voegSamen([oud], [nieuw]);

    expect(samen).toHaveLength(1);
    // De serverversie wint: de oude kan een bijgewerkte tekst missen.
    expect(samen[0]?.body).toBe('nieuwe tekst');
  });

  it('laat een lege kant met rust', () => {
    const enige = bericht({ id: 'a', created_at: '2026-08-18T09:00:00Z' });
    expect(voegSamen([], [enige])).toHaveLength(1);
    expect(voegSamen([enige], [])).toHaveLength(1);
    expect(voegSamen([], [])).toHaveLength(0);
  });
});

describe('de cursor voor "ouder laden"', () => {
  it('wijst het oudste bericht aan, want dat is waar terugbladeren begint', () => {
    const cursor = cursorVan([
      bericht({ id: 'a', created_at: '2026-08-18T09:00:00Z' }),
      bericht({ id: 'b', created_at: '2026-08-18T10:00:00Z' }),
    ]);

    expect(cursor).toEqual({ at: '2026-08-18T09:00:00Z', id: 'a' });
  });

  it('geeft null bij een leeg gesprek', () => {
    expect(cursorVan([])).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// De cache
// ---------------------------------------------------------------------------

describe('de cache van de lopende periode', () => {
  it('is ongeldig zodra de groepsperiode gerold is', () => {
    // ⚠️ Een chat van vorige week tonen als "de groep nu" is erger dan een leeg
    //    scherm: dan denk je dat er niets gebeurd is.
    const cache = { periodStart: '2026-08-09', berichten: [], versie: CACHE_VERSIE };
    expect(isCacheGeldig(cache, '2026-08-09')).toBe(true);
    expect(isCacheGeldig(cache, '2026-08-16')).toBe(false);
    expect(isCacheGeldig(null, '2026-08-16')).toBe(false);
  });

  it('gooit een cache weg die van vóór een vormwijziging komt', () => {
    // ⚠️ De cache bewaart `ChatBericht` als kale JSON en leest hem terug met een
    //    cast — er is geen schema dat hem controleert. Sinds migratie 0059 rendert
    //    het scherm een systeembericht uit `subject_name` in plaats van uit
    //    `body`, en een bericht dat vóór die upgrade bewaard is, heeft dat veld
    //    niet. Zonder deze controle staat er een paar seconden "Een oud-lid doet
    //    mee" waar een naam hoort — geen storing, wel onwaar.
    expect(isCacheGeldig({ periodStart: '2026-08-09', berichten: [] }, '2026-08-09')).toBe(false);
    expect(
      isCacheGeldig({ periodStart: '2026-08-09', berichten: [], versie: 1 }, '2026-08-09'),
    ).toBe(false);
  });

  it('bewaart de níeuwste berichten en niet de oudste', () => {
    const veel = Array.from({ length: CACHE_MAX + 5 }, (_, i) =>
      bericht({ id: `b${i}`, created_at: `2026-08-18T10:${String(i).padStart(2, '0')}:00Z` }),
    );

    const beperkt = beperkVoorCache(veel);

    expect(beperkt).toHaveLength(CACHE_MAX);
    expect(beperkt.at(-1)?.id).toBe(`b${CACHE_MAX + 4}`);
  });

  it('laat een korte lijst ongemoeid', () => {
    const drie = [
      bericht({ id: 'a', created_at: '2026-08-18T09:00:00Z' }),
      bericht({ id: 'b', created_at: '2026-08-18T10:00:00Z' }),
      bericht({ id: 'c', created_at: '2026-08-18T11:00:00Z' }),
    ];

    expect(beperkVoorCache(drie)).toHaveLength(3);
  });

  // ⚠️ **De naad tussen de privébucket en de cache** — migratie 0126. Sinds de
  //    avatar-bucket privé is, draagt `sender_avatar` in een geladen bericht een
  //    signed URL die na een uur verloopt; deze cache leeft tot het einde van de
  //    groepsperiode. Bewaren we hem, dan toont het scherm na een uur geen avatar
  //    maar een *kápotte* avatar.
  //
  //    Elk onderdeel klopt hier op zichzelf: het tekenen is goed, de cache is
  //    goed. Het is de combinatie die lekt, en dat is precies de vorm uit
  //    CLAUDE.md regel 18.
  it('bewaart geen avatar — een ondertekende URL overleeft de cache niet', () => {
    const met = [
      bericht({
        id: 'a',
        created_at: '2026-08-18T09:00:00Z',
        sender_avatar: 'https://project.supabase.co/storage/v1/object/sign/avatars/u1/x.jpg?token=…',
      }),
    ];

    expect(beperkVoorCache(met)[0]?.sender_avatar).toBeNull();
  });

  it('laat de rest van het bericht ongemoeid bij het weghalen van de avatar', () => {
    const met = [
      bericht({ id: 'a', created_at: '2026-08-18T09:00:00Z', sender_avatar: 'https://x/y.jpg' }),
    ];

    expect(beperkVoorCache(met)[0]).toEqual({ ...met[0], sender_avatar: null });
  });

  it('haalt de avatar ook weg uit de berichten die de afkapping overleven', () => {
    const veel = Array.from({ length: CACHE_MAX + 5 }, (_, i) =>
      bericht({
        id: `b${i}`,
        created_at: `2026-08-18T10:${String(i).padStart(2, '0')}:00Z`,
        sender_avatar: 'https://x/y.jpg',
      }),
    );

    expect(beperkVoorCache(veel).every((b) => b.sender_avatar === null)).toBe(true);
  });
});

describe('soortBijlage', () => {
  /**
   * ⚠️ **De belofte: een tekstbericht toont nooit een bijlageblok.** 📏 Dat ging
   *    mis omdat `attachment_url` twee dingen betekent — "geen bijlage" en
   *    "bijlage die niet getekend kon worden" — en het scherm die twee niet uit
   *    elkaar kon houden. Onder élke tekstbubbel stond "Deze foto is niet meer
   *    beschikbaar".
   *
   * ⚠️ Deze suite heette tot 10-09-2026 `heeftBijlage`, en die functie is met
   *    QS8-72 weggehaald: hij was `soortBijlage(...) !== null` en had na de
   *    tweede soort geen aanroeper meer. De gevallen blijven, want de belofte
   *    blijft — alleen antwoordt hij nu met de emmer in plaats van met ja of nee.
   */
  it('zegt niets voor een tekstbericht, ook als de bijlage null is', () => {
    expect(soortBijlage({ type: 'text' })).toBeNull();
  });

  it('zegt niets voor een systeembericht', () => {
    expect(soortBijlage({ type: 'system' })).toBeNull();
  });

  it('wijst een fotobericht naar de foto-emmer', () => {
    // ⚠️ Ook als het tekenen mislukte — dán moet het scherm juist iets zeggen.
    expect(soortBijlage({ type: 'photo' })).toBe('foto');
  });

  it('wijst een documentbericht naar de document-emmer', () => {
    // ⚠️⚠️ Het pad draagt de emmer níet: `<groep>/<afzender>/<naam>.<ext>` is
    //    voor allebei gelijk. Deze functie is de enige plek waar de emmer wordt
    //    afgeleid, en migratie 0242 is wat de soort aan de extensie gepaard
    //    houdt.
    expect(soortBijlage({ type: 'doc' })).toBe('doc');
  });
});
