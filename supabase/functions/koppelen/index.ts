import { createClient } from 'jsr:@supabase/supabase-js@2';

// ⚠️ Rechtstreeks uit zoned.ts en niet via index.ts — dezelfde reden als in
//    `rollover/index.ts`: die index re-exporteert clock.ts, en dat bestand leest
//    `process.env` om `freezeNow()` in productie te weigeren. Op Deno is dat een
//    valkuil die je pas merkt als de job 's nachts stilvalt.
import { localDateIn } from '../_shared/time/zoned.ts';
import { meld } from '../_shared/melden.ts';
import { metCors } from '../_shared/cors.ts';
import { metTermijn, pauzebesluit, slotUit, toegangVan, type Slot } from '../_shared/aanroeper/index.ts';
import { sluitVenster } from '../_shared/uurvenster/index.ts';

/**
 * De koppelpas — QS8-233, migraties 0299 en 0300.
 *
 * Laat verlopen wachtopdrachten verlopen en vormt daarna groepen van drie tot
 * vijf uit de wachtrij: mensen met dezelfde doelcategorie, dezelfde periodeband
 * en **dezelfde week-startdag**.
 *
 * ⚠️⚠️ **Waarom een Edge Function en geen trigger op de wachtrij.** Een trigger
 *    op de insert zou draaien in de transactie van de gebruiker die net
 *    instapte, én onder diens autorisatie — terwijl de handeling rijen van
 *    *anderen* aanmaakt: lidmaatschappen, koppelingen, een groep. Dat is precies
 *    wat `verwijder_lid()` en `zet_groepszichtbaarheid()` niet doen. En wie als
 *    derde in de bak stapt, zou de groepsvorming van vijf mensen betalen in zijn
 *    eigen verzoek — onwrikbare regel 8 in zijn algemene vorm.
 *
 * ⚠️ **Autorisatie.** `verify_jwt` staat aan, dus het platform controleert de
 *    handtekening. Daar bovenop moet de rol `service_role` zijn: deze functie
 *    zet mensen bij elkaar in een groep, en een gewone ingelogde gebruiker heeft
 *    ook een geldig JWT. `vorm_buddygroepen()` draagt geen `grant execute to
 *    authenticated`, dus de database weigert hem óók — dit is de tweede grendel
 *    en niet de enige.
 *
 * ⚠️ **Idempotent, en op drie niveaus.** `vorm_buddygroepen()` neemt een
 *    advisory lock, leest kandidaten met `for update skip locked`, en de
 *    partiële unieke index op `goal_match_queue` laat hoogstens één wachtende
 *    rij per doel bestaan. Twee runs tegelijk vormen dus geen twee groepen uit
 *    dezelfde mensen; een overgeslagen uur wordt bij de volgende run ingehaald.
 */

/**
 * Hoeveel groepen één ronde maximaal vormt.
 *
 * ⚠️ Onwrikbare regel 10 in de vorm die hier telt: een job zonder scherm die
 *    ongelimiteerd doorwerkt, valt om op de dag dat het uitmaakt. Twintig
 *    groepen per uur is 480 groepen per dag — ruim boven wat deze
 *    gebruikersbasis kan produceren. Raakt hij de grens, dan blijven de rijen
 *    `wachtend` en pakt de volgende ronde ze op; er gaat niets verloren.
 *
 * ⚠️⚠️ **Gevormde groepen, niet bekeken bakken** — QS8-832, migratie 0347. Tot
 *    daar telde de grens bakken, en een bak die drie mensen telt maar niets
 *    vormt (een blokkade, iemand met tien groepen) hield een plek bezet.
 *    Eenentwintig van zulke bakken lieten een vormbare bak verhongeren. Het
 *    aantal bakken dat een ronde bekijkt is nu begrensd door de sleutelruimte
 *    (336), niet door dit getal.
 */
const GROEPEN_PER_RONDE = 20;

/**
 * De peildatum waartegen de periodeband gemeten wordt.
 *
 * ⚠️⚠️ **Eén gedeelde peildag voor de hele run, en dat is het ontwerp en geen
 *    compromis.** De band is een vergelijking *tussen* gebruikers: zitten deze
 *    twee doelen ongeveer in dezelfde periode? Zou elke gebruiker tegen zijn
 *    eigen "vandaag" gebandeerd worden, dan is de indeling niet meer coherent —
 *    twee mensen met dezelfde streefdatum konden dan in verschillende bakken
 *    vallen omdat de een net over middernacht is.
 *
 *    Domeinregel 2 eist "vandaag in de tijdzone van de gebruiker" voor wat over
 *    díe gebruiker gaat: zijn cyclus, zijn week, zijn streak. Een
 *    sorteersleutel die mensen onderling vergelijkt is iets anders, en die hoort
 *    één nulpunt te hebben.
 *
 * ⚠️ De dag komt uit `_shared/time` en niet uit `toISOString().slice(0, 10)`.
 *    Dat laatste is dezelfde berekening met de hand, op de plek waar
 *    correctheidsregel 7 zegt dat die niet hoort.
 */
const PEILZONE = 'UTC';

/**
 * De systeemclient, met het type dat de aanroep zélf oplevert.
 *
 * ⚠️ Een functie en geen `ReturnType<typeof createClient>` — QS8-424. Die vorm
 *    instantieert de generieken met hun defaults (`unknown` en `never`), en die
 *    zijn niet toewijsbaar aan wat de echte aanroep oplevert.
 */
function maakClient(sleutel: string) {
  // ⚠️ De sleutel komt uit `toegangVan()` (QS8-835): die uit de omgeving, of bij
  //    een service-role-aanroep zonder omgevingssleutel diens eigen Bearer. Een
  //    cron-aanroep valt nooit terug op zijn Bearer, want dat is de anon-key.
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', sleutel, { auth: { persistSession: false } });
}

interface Vormuitkomst {
  readonly bakken?: number;
  readonly gevormd?: number;
  readonly leden?: number;
  /**
   * De matcher stopte op zijn tijdsbudget (QS8-854, #880) en liet bakken liggen.
   * Ontbreekt de sleutel (vóór #880), dan telt hij als `false`.
   */
  readonly tijd_op?: boolean;
}

// ⚠️ `metCors` ook hier, terwijl deze functie server-side wordt aangeroepen en
//    dus nooit een preflight krijgt — QS8-195, punt 3. Zonder `Origin` doet
//    `metCors` niets; mét een `Origin` bespaart hij de volgende die hem vanaf het
//    web probeert twee minuten zoeken.
Deno.serve(metCors(async (req: Request) => {
  const toegang = toegangVan(req.headers, {
    // ⚠️⚠️ **Sinds QS8-839 opent het cron-geheim ook deze deur** (migratie 0351).
    //    De security-review van QS8-835 (punt 4) hield hem dicht zolang de pas
    //    niet op `pg_cron` stond; nu wel, en dus komt het geheim er in dezelfde
    //    wijziging bij als de planning. Wat het hier extra opent ten opzichte van
    //    rollover: vaker draaien maakt kleinere groepen (`vorm_buddygroepen()`
    //    vormt bij drie). Daarom is het slot van deze job een minimumpauze van
    //    50 minuten, en sluit een slot dat niet te nemen is de cron-weg (`pauzebesluit()`).
    //    Uitleg in `docs/decisions/2026-12-06-koppelen-loopt-op-pg-cron-met-een-minimumpauze.md`.
    cronGeheim: Deno.env.get('CRON_SECRET'),
    serviceRoleKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  });
  if (!toegang.toegang) {
    return new Response(JSON.stringify({ error: toegang.code }), {
      status: toegang.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ⚠️⚠️ **Eén run per 50 minuten en per UTC-uur, wie er ook aanroept** (QS8-839,
  //    0351, bovenop het uurvenster van 0349). `pg_cron` op :45, het reservenet van
  //    GitHub en een handmatige run delen het slot. Een overgeslagen run antwoordt
  //    `ok: true`, want de pas die al liep deed het werk.
  const besluit = pauzebesluit(toegang.aanroeper, await neemSlot(toegang.sleutel));
  if (!besluit.draai) {
    const body = besluit.status === 200 ? { ok: true, overgeslagen: besluit.overgeslagen } : { error: besluit.code };
    return new Response(JSON.stringify(body), {
      status: besluit.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ⚠️ De hele run in een vangnet, en `await` vóór het antwoord. Supabase kan
  //    een Edge Function bevriezen zodra het antwoord verstuurd is; een
  //    niet-afgewachte melding komt dan nooit aan. Eerst melden, dan antwoorden.
  try {
    return await draaiKoppelpas(toegang.sleutel);
  } catch (fout) {
    await meld(fout, 'koppelen', { code: 'koppelen_onverwacht_gestopt' });
    return new Response(JSON.stringify({ error: 'koppelen_onverwacht_gestopt' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}));

/**
 * Neemt het slot van de koppelpas (`neem_uurjob_slot`, 0349 en 0351), met de
 * termijn en de indeling van `slotUit()` (QS8-842). Wat ermee gebeurt, beslist
 * `pauzebesluit()`: voor de cron-weg is alles behalve `vrij` dicht.
 */
async function neemSlot(sleutel: string): Promise<Slot> {
  const slotAntwoord = await metTermijn(maakClient(sleutel).rpc('neem_uurjob_slot', { p_job: 'koppelen' }));
  const slot = slotUit(slotAntwoord);
  if (slot === 'zonder_slot') await meld(slotAntwoord.error, 'koppelen', { code: 'koppelen_slot_onbekend' });
  if (slot === 'fout') await meld(slotAntwoord.error, 'koppelen', { code: 'koppelen_slot_fout' });
  return slot;
}

async function draaiKoppelpas(sleutel: string): Promise<Response> {
  const db = maakClient(sleutel);
  const nu = new Date();
  const vandaag = localDateIn(PEILZONE, nu);

  // ⚠️ **Verlopen eerst, en die volgorde is bindend.** Een wachtopdracht die
  //    vandaag verloopt, hoort niet in de bak van deze ronde te belanden: dan
  //    krijgt iemand een groep op de dag dat de app besloot te stoppen met
  //    zoeken. Eén functie, één ding — daarom twee aanroepen en niet één.
  const verlopen = await db.rpc('verloop_buddyzoekopdrachten', { p_nu: nu.toISOString() });

  if (verlopen.error) {
    await meld(verlopen.error, 'koppelen', { code: 'verloop_mislukt' });
    return antwoord({ ok: false, stap: 'verloop' }, 500);
  }

  const gevormd = await db.rpc('vorm_buddygroepen', {
    p_vandaag: vandaag,
    p_max_groepen: GROEPEN_PER_RONDE,
  });

  if (gevormd.error) {
    await meld(gevormd.error, 'koppelen', { code: 'vormen_mislukt' });
    return antwoord({ ok: false, stap: 'vormen' }, 500);
  }

  const uit = (gevormd.data ?? {}) as Vormuitkomst;

  // ⚠️⚠️ **`tijd_op` gaat niet verloren** (QS8-865). Stopte de matcher op zijn
  //    tijdsbudget, dan liggen er bakken achter die niet aan de beurt kwamen. Staan
  //    er vooraan meer onvormbare bakken dan in het budget passen, dan gebeurt dat
  //    elke run, en verhongeren de bakken erachter terwijl elke run `ok: true,
  //    gevormd: 0` zegt. Daarom drie dingen, en geen ervan mag weg:
  //    1. het antwoord zegt `tijd_op: true` én `volledig: false`;
  //    2. `oogst_uurjob_antwoorden()` (0345) telt een antwoord met `"volledig":false`
  //       als mislukt, dus de hartslag ziet het, en `uurjobs:controle` wordt rood
  //       zodra het vaker gebeurt dan de frequentiegrens toelaat (zie
  //       `MIN_GESLAAGD_PER_24U` en `MAX_LEEFTIJD_PG_CRON_UUR`);
  //    3. een melding (`koppelen_tijd_op`), met alleen tellingen.
  const tijdOp = uit.tijd_op === true;
  if (tijdOp) {
    await meld(new Error('koppelen_tijd_op'), 'koppelen', {
      code: 'koppelen_tijd_op',
      bakken: uit.bakken ?? 0,
      gevormd: uit.gevormd ?? 0,
    });
  }

  // ⚠️⚠️ **Het uurvenster sluiten, en pas hier** (QS8-839, 0349 en 0351). Een
  //    koppelpas die beide stappen zonder fout haalde én niet op het tijdsbudget
  //    stopte, is volledig en sluit zijn uur. Stopte hij op het budget (QS8-865),
  //    dan blijft het uur open, zoals bij een afgekapte rollover; de huur van 50
  //    minuten houdt een tweede start in dit uur toch tegen, en wat bleef liggen
  //    staat nog `wachtend` voor het volgende uur. Een stap die faalde, laat het
  //    uur ook open.
  //
  // ⚠️ **Het budget moet onder de `statement_timeout` van PostgREST liggen.**
  //    📏 Een service_role-RPC krijgt de 8 s van `authenticator` (QS8-862). Loopt
  //    de matcher daar overheen, dan is dat een `57014` en dus een fout hierboven
  //    (`vormen_mislukt`, 500).
  //
  //    Een fout bij het sluiten breekt de run niet; zie `_shared/uurvenster`.
  await sluitVenster(db, 'koppelen', !tijdOp, async (fout, code) => {
    await meld(fout, 'koppelen', { code });
  });

  return antwoord({
    ok: true,
    peildag: vandaag,
    verlopen: typeof verlopen.data === 'number' ? verlopen.data : 0,
    bakken: uit.bakken ?? 0,
    gevormd: uit.gevormd ?? 0,
    leden: uit.leden ?? 0,
    tijd_op: tijdOp,
    volledig: !tijdOp,
  });
}

/**
 * ⚠️ Alleen tellingen, nooit een naam of een id. Het logboek van een Edge
 *    Function is geen groepszichtbaar oppervlak, maar het is wél een plek waar
 *    gegevens blijven staan — en "wie is er met wie gekoppeld" is precies wat
 *    domeinregel 7 beschermt.
 */
function antwoord(lichaam: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(lichaam), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
