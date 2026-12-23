import { createClient } from 'jsr:@supabase/supabase-js@2';

// ⚠️ Rechtstreeks uit de bestanden en niet via een index. Zie de rollover: een
//    index re-exporteert ook `clock.ts`, dat `process.env` leest om `freezeNow()`
//    in productie te weigeren — op Deno is dat een valkuil die je pas merkt als
//    de job stilvalt.
import { localDateOf, partsIn } from '../_shared/time/zoned.ts';
import { previousCycle, userCycle } from '../_shared/time/cycle.ts';
import { GRACE_HOURS, type IsoDate, type Weekday } from '../_shared/time/types.ts';
import { dagberichtEtmaal, inStilteVenster, verschovenUur } from '../_shared/time/stilte.ts';
import { meld } from '../_shared/melden.ts';
import { sluitVenster } from '../_shared/uurvenster/index.ts';
import { metCors } from '../_shared/cors.ts';
import { neemUurjobSlot, slotAntwoord, toegangVan, type Slot } from '../_shared/aanroeper/index.ts';
import { verwerkBinnenBudget } from '../_shared/bladeren/index.ts';
import { nudgeBesluit } from '../_shared/notificaties/nudge-besluit.ts';
// ⚠️ De heldenstem — QS8-475. `kiesStem()` draagt de prioriteitsregel en
//    `magVerschijnen()` de dagregel; geen van beide wordt hier overgedaan.
import {
  kiesStem,
  magVerschijnen,
  type Stem,
  tegenslagtrigger,
} from '../_shared/helden/stem.ts';
import { heldregel } from '../_shared/helden/stemteksten.ts';
import { isHeldsleutel, type Heldsleutel, type Trigger } from '../_shared/helden/helden.ts';
import {
  applausIsAanDeBeurt,
  applausMeldUur,
  berichtVoor,
  porpushToegestaan,
  GROEPSDIGEST_UUR,
  meldingPoortReden,
  nudgeBericht,
  overzichtsuur,
  SAMENVATTING_UUR,
  samenvattingBericht,
  type Taalcode,
  uurUit,
  type Bericht,
  type Melding,
  type Meldingsvoorkeuren,
  stemmomentVoor,
  type Toon,
} from '../_shared/notificaties/regels.ts';
import {
  ALARM_VANAF,
  isWeg,
  MAX_WISSEN_PER_RUN,
  magWissen,
  nieuweOpruimlijst,
  noteerUitkomst,
  opruimbesluit,
  type Opruimlijst,
  verstuurWebPush,
  type VapidSleutels,
  vapidStaat,
  type WebPushDoel,
} from '../_shared/notificaties/webpush-verzenden.ts';

/**
 * Hoeveel profielen er per ronde opgehaald worden.
 *
 * ⚠️ Bewust klein, om dezelfde reden als in de rollover: deze functie doet per
 *    profiel nog meerdere query's, dus de grens is de looptijd van één Edge
 *    Function en niet het geheugen. Kleiner betekent meer ronden, niet meer werk.
 */
const PROFIELEN_PER_PAGINA = 200;

/**
 * Hoeveel profielen er tegelijk onderhanden zijn — QS8-688.
 *
 * ⚠️ **Zelfde getal en zelfde reden als in de rollover** (QS8-685). Binnen één
 *    profiel blijven de soorten ná elkaar. Eén stap vraagt twee dingen tegelijk
 *    (`laatsteActiviteitDatum()`, `Promise.all`), dus deze functie legt
 *    hoogstens **zestien** gelijktijdige verzoeken bij PostgREST neer, niet
 *    acht (security-review op QS8-688). `max_connections` is **60** voor de
 *    hele database, en PostgREST deelt zijn eigen pool. De rollover draait een
 *    half uur eerder of later (`notificaties.yml`), dus de twee jobs tellen niet
 *    op.
 *
 * ⚠️⚠️ **Parallel is hier veilig om een reden die je moet kennen voordat je dit
 *    getal of de volgorde in `meldEenProfiel()` aanraakt.** Elke melding gaat
 *    naar de eigenaar van het profiel dat onderhanden is, en de ontdubbeling is
 *    per gebruiker: de unieke indexen `notifications_sent_per_dag` en
 *    `notifications_sent_per_onderwerp` (0053, 📏 op productie nagelezen met
 *    `pg_indexes`, 17-11-2026), en de rij wordt **vóór** het versturen
 *    geschreven (`stuur()`). Twee profielen raken elkaars rijen dus nooit. Komt
 *    hetzelfde profiel twee keer langs — een tweede run die overlapt (binnen
 *    één run sinds QS8-691 niet meer: er wordt op sleutel gebladerd) — dan verliest de tweede insert op de index
 *    en wordt er niets verstuurd. Dat is de rem, en die staat onder test op de
 *    naad in `tests/beloftes/notificaties-binnen-de-wandklok.test.ts`.
 */
const PROFIELEN_TEGELIJK = 8;

/**
 * Hoe lang na de start er nog een nieuw profiel mag beginnen — QS8-688.
 *
 * ⚠️⚠️ **Dit getal is wat het antwoord binnen de wandklok houdt.** 📏 De functie
 *    deed op 17-11-2026 om 04:02 ≈ 194 s over 1.200× `push_tokens`, één profiel
 *    tegelijk, en kreeg om 04:05:15 `shutdown`; op 16-11 om 20:38:54 eindigde
 *    hij met `Http: connection closed before message completed`. De
 *    gedocumenteerde wandkloklimiet op de gratis tier is 150 s. Een afgekapte
 *    run geeft geen antwoord, dus ook geen telling en geen `ok` — van buiten is
 *    hij niet te onderscheiden van een run die niets deed.
 *
 *    Honderd seconden laat vijftig over voor de profielen die nog lopen. Een
 *    profiel met apparaten doet meer dan drie verzoeken, en Expo en de
 *    pushdienst van een browser hebben elk een timeout van 15 s (`stuurExpo`,
 *    `stuurWeb`); vijftig seconden dekt ook een profiel dat op twee daarvan
 *    wacht.
 *
 * ⚠️ Geen deadline maar een laatste starttijd: een profiel dat loopt, maakt al
 *    zijn soorten af (zes sinds 0293: ook `commitment_reverted`). Wat een profiel
 *    mist dat niet aan de beurt kwam, hangt van de soort af: goedkeuringen,
 *    getuigenissen en teruggedraaide straffen komen bij een volgende run aan
 *    bod (de startplek is willekeurig), maar de nudge en het cyclusoverzicht
 *    hangen aan het uur dat de gebruiker koos en vallen die dag weg. Daarom
 *    is `volledig: false` rood en geen waarschuwing.
 */
const PROFIELBUDGET_MS = 100_000;

/**
 * De meldingen-job — EPIC 11 (QS8-91) en de dagelijkse nudge (QS8-77).
 *
 * ⚠️ **`push_tokens` is vandaag leeg.** Deze functie draait dan gewoon, vindt geen
 *    ontvangers en stuurt niets. Voor web is de keten sinds 25-08-2026 compleet
 *    en wacht hij alleen nog op een VAPID-sleutelpaar in de omgeving; voor native
 *    wacht hij op een EAS-projectId (Q-TODO B4).
 *
 * ⚠️ **Twee bestemmingen, en maar één daarvan is sleutelloos.** De Expo-pushdienst
 *    accepteert een bericht op basis van het token zelf; FCM- en APNs-sleutels
 *    zitten in de build en niet in deze aanroep. Een browserabonnement wél: dat
 *    vraagt het VAPID-sleutelpaar (`EXPO_PUBLIC_VAPID_PUBLIC_KEY`,
 *    `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) in de omgeving van deze functie.
 *    Ontbreken ze, dan gaan native meldingen gewoon door en worden web-tokens
 *    overgeslagen met een melding in het log.
 *
 * ⚠️ Tot 25-08-2026 stond hier dat deze functie niets geheims hoefde te kennen,
 *    en dat klopte omdat het verzendpad voor web nooit gebouwd was. Zie de kop
 *    van `stuur()`.
 *
 * ⚠️ Elk uur, net als de rollover. Gevolg dat je moet weten: een
 *    goedkeuringsverzoek kan tot een uur oud zijn voordat de melding komt. Het
 *    alternatief is een trigger die `pg_net` gebruikt, en dan staat de
 *    service-role-key in de database — precies wat Quinten op 19-08 heeft
 *    afgewezen bij de rolloverplanning. Voor een app met een weekritme is een
 *    uur vertraging de goedkopere kant van die ruil.
 *
 * ⚠️ **Maar niet voor élke soort, en de grens is op 10-09-2026 aangescherpt
 *    (QS8-188).** Wat een uur verdraagt is een melding die *informeert over iets
 *    dat al gebeurd is*; wat het niet verdraagt is een melding waarop de
 *    ontvanger nog kán handelen vóór de gebeurtenis onherroepelijk is.
 *
 *    📏 Sectie 5 (`commitment_witness`) leek die grens te passeren — de
 *    dossierrij noemde *"een straf die verschuldigd wordt"* letterlijk als
 *    trigger — en doet dat bij nader inzien niet: de getuige is aangewezen om
 *    het te hóren, de straf ís al verschuldigd als de melding afgaat, en `due`
 *    hangt aan een streefdátum en niet aan een moment.
 *
 *    Komt er een soort bij waarop de ontvanger nog kan ingrijpen — een
 *    chatbericht, of een waarschuwing vóór een straf in plaats van erna — dan is
 *    de uurjob niet meer de goedkopere kant van die ruil. De volledige afweging
 *    staat in de rij van 21-08 in `docs/ENGINEER-REVIEW.md`.
 *
 * ⚠️ **Domeinregel 7.** Er zijn vijf soorten en vier ervan gaan over jezelf; de
 *    CHECK op `notifications_sent.kind` dwingt af dat er niet stil een zesde
 *    bijkomt. De vijfde — `commitment_witness` — is de énige die over een ander
 *    gaat, en dat kan op precies één grond: de uitzondering die domeinregel 7
 *    zelf noemt, *een straf die de gebruiker zelf vooraf heeft ingesteld en
 *    bevestigd*. Zie `_shared/notificaties/regels.ts` en migratie 0178 voor de
 *    onderbouwing, en sectie 5 hieronder voor de drie dingen die die grond
 *    dragen.
 */

interface Profiel {
  id: string;
  tz: string;
  week_start_day: number;
  reminder_enabled: boolean;
  reminder_time: string | null;
  reminder_tone: string | null;
  /** Een van de zes voorstellen uit de vragenlijst (0311), of `null`. Nooit de eigen omschrijving. */
  feeling: string | null;
  /** De taalkeuze van de ontvanger. `null` = nog niet gekozen (migratie 0061). */
  locale: string | null;
  /**
   * De schakelaars per meldingsoort (migratie 0237, QS8-92).
   *
   * ⚠️ `nudge` staat hier niet bij: die schakelaar ís `reminder_enabled`
   *    hierboven. De vertaling van soort naar veld staat op één plek,
   *    `VOORKEUR_PER_SOORT` in `_shared/notificaties/regels.ts`.
   */
  notify_approval_request: boolean;
  notify_approval_received: boolean;
  notify_cycle_summary: boolean;
  notify_commitment_witness: boolean;
  /** Opt-in groepsdagmelding (migratie 0310, QS8-755); standaard false. */
  notify_group_digest: boolean;
  /** Opt-in pushmelding bij een por (migratie 0380, QS8-976); standaard false. */
  notify_por: boolean;
  /** `direct` of `samenvatting` (migratie 0379). De porpush en de avondsamenvatting (QS8-938) lezen dit. */
  meldingsrust: string;
  /** Het stille venster in hele uren (migratie 0238, QS8-406). */
  quiet_from: number | null;
  quiet_to: number | null;
}

/**
 * Eén geregistreerd apparaat of browserabonnement.
 *
 * ⚠️ **Tot 25-08-2026 stond hier alleen `token`, en dát was het gat.** Voor een
 *    native toestel ís het token het adres en gaat het naar Expo. Voor een
 *    browser is `token` de endpoint-URL van de pushdienst, en zonder `p256dh` en
 *    `auth` kun je er niets versleuteld naartoe sturen. De kolommen bestaan sinds
 *    migratie 0062; ze werden alleen nooit gelezen.
 */
interface Token {
  token: string;
  platform: string;
  p256dh: string | null;
  auth: string | null;
}

const EXPO_ENDPOINT = 'https://exp.host/--/api/v2/push/send';


/**
 * De taal van de ontvanger — QS8-115.
 *
 * ⚠️ **Per ontvanger en niet per proces.** Deze job loopt over álle profielen;
 *    een procesbrede taal (zoals `shared/i18n` die voor de app bijhoudt) zou hier
 *    betekenen dat iedereen de taal krijgt van wie er toevallig als laatste is
 *    ingesteld. Die fout is onzichtbaar: er komt gewoon een melding aan, alleen
 *    in de verkeerde taal. Vandaar dat `regels.ts` een parameter neemt.
 *
 * ⚠️ `locale` is `null` zolang de gebruiker niets gekozen heeft. Dan wordt het de
 *    standaardtaal — de apparaattaal is hier niet bekend en hoort dat ook niet te
 *    zijn: een server weet niet op welk toestel dit geopend wordt.
 */
function taalVan(profiel: Profiel): Taalcode | null {
  return profiel.locale === 'en' ? 'en' : null;
}

// ⚠️ `metCors` ook hier, terwijl deze functie server-side wordt aangeroepen en
//    dus nooit een preflight krijgt — QS8-195, punt 3. Dat is niet gratis
//    plaksel: de volgende die hem vanaf het web aanroept, betaalt anders
//    dezelfde twee minuten die de Doelcoach gekost heeft. Zonder `Origin` doet
//    `metCors` niets.
Deno.serve(metCors(async (req: Request) => {
  const toegang = toegangVan(req.headers, {
    cronGeheim: Deno.env.get('CRON_SECRET'),
    serviceRoleKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  });
  // ⚠️ Twee wegen naar binnen sinds QS8-835: de service-role-JWT (GitHub, het
  //    reservenet) en het cron-geheim van `pg_cron`. Zie `_shared/aanroeper`.
  if (!toegang.toegang) {
    return new Response(JSON.stringify({ error: toegang.code }), {
      status: toegang.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ⚠️⚠️ **Eén run tegelijk** (QS8-835, migratie 0345). `pg_cron` en het reservenet
  //    van GitHub vuren los van elkaar, en `concurrency:` in de workflow ziet de
  //    cron-runs niet. Loopt er al een run, dan antwoordt deze met `ok: true` en
  //    doet niets: de lopende run doet het werk. Bestaat de RPC niet (vóór 0345),
  //    dan draait hij zoals vóór QS8-835 en meldt dat. Faalt de RPC, dan draait hij
  //    níet: een 503 en een melding (QS8-842, `slotUit()`).
  const slot = await neemSlot(toegang.sleutel);
  // ⚠️ De twee antwoorden staan sinds QS8-871 één keer, in `slotAntwoord()`.
  if (slot === 'bezet' || slot === 'fout') {
    const { status, body } = slotAntwoord(slot);
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }

  // ⚠️ **De hele run in een vangnet, en dat was een gat.** De zachte fouten per
  //    profiel melden zoals ze deden — die zijn verwacht en afgehandeld. Wat
  //    hier gevangen wordt is het ónverwachte: een afgewezen rpc, een
  //    platformhapering. Dat werd tot 26-08-2026 geruisloos een 500 zonder enig
  //    spoor, en dat is precies het geval waar QS8-24 voor bestaat.
  //
  // ⚠️ `await` en niet los laten lopen. Supabase kan een Edge Function bevriezen
  //    zodra het antwoord verstuurd is; een niet-afgewachte `fetch` wordt dan
  //    afgekapt en de melding komt nooit aan. Eerst melden, dan antwoorden.
  try {
    return await draaiNotificaties(toegang.sleutel);
  } catch (fout) {
    await meld(fout, 'notificaties', { code: 'notificaties_onverwacht_gestopt' });
    return new Response(JSON.stringify({ error: 'notificaties_onverwacht_gestopt' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}));

/** Sluit het uurvenster na een volledige run (QS8-846, 0349); zie `_shared/uurvenster`. */
function sluitHetUur(db: Db, volledig: boolean): Promise<unknown> {
  return sluitVenster(db, 'notificaties', volledig, async (fout, code) => {
    await meld(fout, 'notificaties', { code });
  });
}

async function draaiNotificaties(sleutel: string): Promise<Response> {
  // De sleutel komt uit `toegangVan()` (QS8-835); zie `_shared/aanroeper`.
  const db = maakClient(sleutel);

  const nu = new Date();
  const { telling, profielFout } = await meldAlleProfielen(db, nu, nu.getTime() + PROFIELBUDGET_MS);
  const { verstuurd, onderdrukt, overgeslagen, zonderToken, profielenGezien, volledig } = telling;

  // ⚠️ **De foutcontrole staat ná de lus, want daar wordt hij pas gezet.**
  //    Hij stond eerst vóór de query-definitie, en dan kan hij per constructie
  //    nooit vuren — de vorm van een grendel die er wel staat en niets bewaakt.
  if (profielFout !== null) {
    // ⚠️ **De cast staat hier om dezelfde reden als in de rollover (r.512).**
    //    TypeScript volgt geen toekenning die in een closure gebeurt, dus na de
    //    declaratie op `null` versmalt hij dit type tot `never` — en dan bestaat
    //    `.message` niet meer. Deno's typecheck is daar strenger in dan die van
    //    de app, en dít bestand valt buiten `tsconfig.json`: `npx tsc --noEmit`
    //    keek er dus nooit naar.
    // ⚠️ De cast is met QS8-424 vervallen, om dezelfde reden als in de rollover:
    //    `profielFout` komt nu als teruggave van `meldAlleProfielen()` binnen en
    //    draagt zijn type, in plaats van een `let` te zijn die TypeScript na de
    //    declaratie op `null` tot `never` versmalt.
    const fout = profielFout;
    // ⚠️ **Zie de rollover — en hier stond dezelfde onjuiste geruststelling
    //    (QS8-315).** De dossierrij van 04-09 noemde twee plekken in de
    //    rollover; dit is de derde, in een functie die de rij niet noemde.
    //    Zelfde vorm als QS8-206, waar de rij twee `console.error` telde en het
    //    er elf in twee functies bleken: de klasse is groter dan de aanleiding,
    //    en dáárom staat er nu een grendel onder (`meldtekst:controle`).
    console.error(`profielen ophalen mislukte: ${fout.message}`);
    await meld(new Error('profielen ophalen mislukte'), 'notificaties.profielen', {
      code: 'profielen_ophalen_mislukt',
      sqlstate: fout.code,
    });
    // ⚠️ Een slug en niet de melding, om dezelfde gemeten reden als in de
    //    rollover: `notificaties.yml` doet `cat` op deze body vóór de
    //    statuscontrole, en dat runlog staat publiek.
    return new Response(JSON.stringify({ error: 'profielen_ophalen_mislukt' }), { status: 500 });
  }

  // ⚠️ **Elke run, ook zonder één web-abonnement** (QS8-124). Zonder dit is de
  //    vraag "staan de VAPID-secrets goed" pas te beantwoorden als er een echt
  //    abonnement is én een melding faalt; met nul `push_tokens` zei het log
  //    niets. Wat erin staat is een stand en geen waarde: het runlog is publiek.
  const webpush = await vapidStaat(vapidUitOmgeving(), nu);
  if (webpush === 'onbruikbaar') {
    console.error('VAPID-sleutels onbruikbaar: het paar ondertekent niet wat de publieke sleutel belooft');
    // Het runlog wordt groen op `ok`; zonder melding ziet niemand dit tot er
    // klachten komen (security-review QS8-124).
    await meld(new Error('VAPID-sleutels onbruikbaar'), 'notificaties.vapid', { code: 'webpush_vapid_onbruikbaar' });
  }

  // ⚠️⚠️ **Het uurvenster sluiten, als laatste stap** (QS8-846, migratie 0349): een
  //    tweede run in dit UTC-uur stuurt anders dezelfde meldingen van het exacte
  //    lokale uur nog een keer. Alleen bij `volledig`; zie `_shared/uurvenster`.
  await sluitHetUur(db, volledig);

  return new Response(
    JSON.stringify({
      ok: true,
      // `aan`, `ontbreekt` of `onbruikbaar` — zie `vapidStaat()`.
      webpush,
      verstuurd,
      onderdrukt,
      overgeslagen,
      zonderToken,
      // ⚠️ **Sinds QS8-691 de profielen met minstens één token, niet alle
      //    profielen.** 📏 17-11-2026: 16 in plaats van 1.332. Niets leest dit
      //    veld behalve het runlog (`notificaties.yml` toetst `ok` en `volledig`).
      profielen: profielenGezien,
      // ⚠️ `notificaties.yml` wordt rood op `false` — QS8-688.
      volledig,
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
}

/** Wat één ronde over alle profielen aan de uitslag bijdraagt. */
interface Meldtelling {
  verstuurd: number;
  onderdrukt: number;
  overgeslagen: number;
  zonderToken: number;
  profielenGezien: number;
  /** `false` als het budget op was voordat elk profiel aan de beurt kwam. */
  volledig: boolean;
}

type Profielfout = { message: string; code?: string };

/**
 * Loopt alle profielen af en stuurt per profiel zijn meldingen.
 *
 * ⚠️ **Uit `draaiNotificaties` getild in QS8-424**, met de `profielFout` als
 *    teruggave en niet als worp — om dezelfde reden als in de rollover: de
 *    aanroeper meldt hem ná de lus, zodat de profielen die al afgehandeld zijn
 *    niet onvermeld blijven.
 *
 * ⚠️⚠️ **Sinds QS8-688 parallel en binnen een budget**, met `verwerkBinnenBudget()`
 *    uit `_shared/bladeren` — dezelfde lus als de rollover (QS8-685). Binnen één
 *    profiel blijft alles ná elkaar en in dezelfde volgorde (`meldEenProfiel()`
 *    is ongewijzigd); waarom profielen onderling parallel mogen, staat bij
 *    `PROFIELEN_TEGELIJK`.
 *
 * ⚠️ De tellers zijn gewone `+=`'en op één object. Dat is veilig: JavaScript
 *    draait op één draad, en elke `+=` staat ná zijn `await`.
 */
async function meldAlleProfielen(
  db: Db,
  nu: Date,
  stopNa: number,
): Promise<{ telling: Meldtelling; profielFout: Profielfout | null }> {
  const telling: Meldtelling = {
    verstuurd: 0, onderdrukt: 0, overgeslagen: 0, zonderToken: 0, profielenGezien: 0, volledig: false,
  };

  // ⚠️ **Vijf keer hetzelfde tweeregelige paar stond hier uitgeschreven** —
  //    QS8-422. Dat is niet alleen een kopie te veel: op het diepste punt in
  //    deze functie waren het precies de twee `if`s die coderegel 15
  //    overschreden, en een aanroep telt niet mee voor `max-depth` omdat een
  //    functie de teller terugzet. De telling zelf is woordelijk dezelfde.
  const tel = (stand: Verzendstand): void => {
    if (stand === 'verstuurd') telling.verstuurd += 1;
    if (stand === 'onderdrukt') telling.onderdrukt += 1;
  };

  const fout: { waarde: Profielfout | null } = { waarde: null };
  const opruim = nieuweOpruimlijst();

  const { volledig } = await verwerkBinnenBudget(
    profielenVanafWillekeurigePlek(db, fout),
    async (profiel) => {
      telling.profielenGezien += 1;
      const uitkomst = await meldEenProfiel(db, profiel, nu, tel, opruim);
      if (uitkomst === 'overgeslagen') telling.overgeslagen += 1;
      if (uitkomst === 'zonderToken') telling.zonderToken += 1;
    },
    { gelijktijdig: PROFIELEN_TEGELIJK, stopNa, klok: () => new Date().getTime() },
  );
  telling.volledig = volledig;
  if (!volledig) {
    await meld(new Error('profielbudget op'), 'notificaties.budget', {
      code: 'notificaties_profielbudget_op',
      count: telling.profielenGezien,
    });
  }
  // ⚠️ Ná de budgetmelding: dit draait buiten het budget, en wordt de functie
  //    hier gestopt, dan gaat er alleen opruimwerk verloren en geen melding.
  await ruimOngeldigeOp(db, opruim);

  return { telling, profielFout: fout.waarde };
}

/**
 * Alle profielen, één keer, te beginnen op een willekeurige plek — QS8-688.
 *
 * ⚠️⚠️ **Waarom niet vooraan beginnen.** Zodra het budget niet voor iedereen
 *    genoeg is, zijn het bij een vaste startplek elke run **dezelfde** profielen
 *    die achteraan blijven — en die krijgen dan nooit een herinnering, nooit een
 *    goedkeuringsverzoek. 📏 Zonder budget gebeurde dat al: de run van 17-11
 *    04:02 begon vooraan in `order('id')` en werd na ≈ 194 s afgekapt. Een
 *    willekeurig scharnier verdeelt die pech over iedereen: eerst
 *    `id >= scharnier`, dan `id < scharnier`, twee aaneengesloten bereiken die
 *    samen alles dekken. Woordelijk de vorm van de rollover (QS8-685).
 *
 * ⚠️ **In pagina's, en `order('id')` is de voorwaarde** — QS8-341. Zonder
 *    grens kapt een gezette `max-rows` in PostgREST de lijst stilzwijgend af.
 *    Sinds QS8-691 op sleutel en niet op offset; waarom staat bij
 *    `bladerOpSleutel()`.
 *
 * ⚠️ De `profielFout` gaat via `fout` naar buiten: de generator stopt dan, en
 *    de aanroeper beslist wat er gebeurt.
 */
async function* profielenVanafWillekeurigePlek(
  db: Db,
  fout: { waarde: Profielfout | null },
): AsyncGenerator<Profiel, void, undefined> {
  const scharnier = crypto.randomUUID();
  yield* bladerOpSleutel(db, fout, { vanaf: scharnier, tot: null });
  yield* bladerOpSleutel(db, fout, { vanaf: null, tot: scharnier });
}

/**
 * Eén aaneengesloten bereik van profielen met een token, bladerend op `id` en
 * niet op offset — QS8-691.
 *
 * ⚠️⚠️ **Op sleutel en niet met `range()`, en dat is sinds QS8-691 een
 *    correctheidseis** (security-review op QS8-691). De lijst is "profielen met
 *    een token", en die krimpt tíjdens de run: `stuurWeb()` wist een verlopen
 *    abonnement, een gebruiker logt uit, een token verhuist naar een ander
 *    account. Met een offset schuift de volgende pagina dan één plek op en slaat
 *    hij precies één profiel met een token over, terwijl de run `volledig: true`
 *    meldt. Met `gt('id', laatste)` hangt de volgende pagina niet af van wat er
 *    vóór de grens verdween: overslaan én dubbel tellen kunnen niet meer.
 *
 *    `rijen()` uit `_shared/bladeren` blijft op offset en is hier dus niet
 *    gebruikt. Voor de rollover was offset goed genoeg: de lijst van álle
 *    profielen verandert alleen als er een account verdwijnt.
 *
 * ⚠️ `vanaf` is inclusief (het scharnier zelf hoort bij de eerste helft), `tot`
 *    exclusief. Samen dekken de twee aanroepen elk id precies één keer.
 */
async function* bladerOpSleutel(
  db: Db,
  fout: { waarde: Profielfout | null },
  grens: { vanaf: string | null; tot: string | null },
): AsyncGenerator<Profiel, void, undefined> {
  let laatste: string | null = null;
  for (;;) {
    const pagina = await profielenPagina(db, grens, laatste);
    if (pagina.error !== null) {
      fout.waarde = pagina.error;
      return;
    }
    yield* pagina.rijen;
    if (pagina.rijen.length < PROFIELEN_PER_PAGINA) return;
    laatste = pagina.rijen[pagina.rijen.length - 1].id;
  }
}

/** Eén pagina van `bladerOpSleutel()`: de profielen ná `laatste`, binnen `grens`. */
async function profielenPagina(
  db: Db,
  grens: { vanaf: string | null; tot: string | null },
  laatste: string | null,
): Promise<{ rijen: readonly Profiel[]; error: Profielfout | null }> {
  let vraag = db
    .from('profiles')
    // ⚠️ **Eén string-literal en geen samenstelling.** supabase-js leidt de vorm
    //    van de rij af uit de lítterlijke tekst van deze selectie; een `+` maakt
    //    er een gewone `string` van en dan wordt `data` een `GenericStringError[]`.
    //    📏 `npm run edge:types:controle` viel er meteen over (TS2352) — dat is
    //    de enige typecheck die deze map ziet, want `tsconfig.json` sluit hem uit.
    //
    // ⚠️⚠️ **`push_tokens!inner(user_id)` is een filter en geen bron** — QS8-691.
    //    📏 Productie, 17-11-2026: 1.332 profielen, 16 met een token. Een
    //    profiel zonder token stopt in `meldEenProfiel()` na `apparatenVan()`,
    //    zonder iets te schrijven; daarvoor betaalde deze lus 1.316 verzoeken
    //    per run. `!inner` laat PostgREST alleen profielen teruggeven met minstens
    //    één token (via `push_tokens_user_id_fkey`, de enige foreign key naar
    //    `profiles`). De embed is één-op-veel, dus een gebruiker met zes tokens
    //    blijft één rij, en `order` en `limit` werken op de profielen.
    //
    //    De tokens zelf worden hier **niet** gebruikt. `apparatenVan()` leest
    //    ze per profiel vers, vlak voor het versturen. Een token kan van account
    //    wisselen (`registreer_push_token`, 0055), en een pagina kan tientallen
    //    seconden oud zijn als hij aan de beurt is. Dan gaat een melding naar
    //    een toestel dat inmiddels van iemand anders is (security-review op
    //    QS8-688, Laag 4: *wordt zwaarder als er tussen het lezen van de tokens
    //    en het versturen langer gewacht wordt*).
    // deno-fmt-ignore
    .select('id, tz, week_start_day, reminder_enabled, reminder_time, reminder_tone, feeling, locale, notify_approval_request, notify_approval_received, notify_cycle_summary, notify_commitment_witness, notify_group_digest, notify_por, meldingsrust, quiet_from, quiet_to, push_tokens!inner(user_id)');

  if (laatste !== null) vraag = vraag.gt('id', laatste);
  else if (grens.vanaf !== null) vraag = vraag.gte('id', grens.vanaf);
  if (grens.tot !== null) vraag = vraag.lt('id', grens.tot);

  // ⚠️ Gepagineerd met `limit` (onwrikbare regel 10): zonder grens kapt een
  //    gezette `max-rows` in PostgREST de lijst stil af.
  const { data, error } = await vraag.order('id', { ascending: true }).limit(PROFIELEN_PER_PAGINA);
  if (error) return { rijen: [], error };
  return { rijen: (data ?? []) as Profiel[], error: null };
}

/**
 * Stuurt de vijf soorten meldingen voor één profiel.
 *
 * Geeft terug waaróm er niets gestuurd is, zodat de aanroeper dat kan tellen:
 * `'overgeslagen'` bij een onbruikbare tijdzone, `'zonderToken'` als er geen
 * apparaat is, en `'gedaan'` als de vijf stappen gelopen hebben.
 *
 * ⚠️ Uit `meldAlleProfielen` getild in QS8-424. De twee `continue`s zijn
 *    `return` geworden; ze sloegen allebei de rest van dít profiel over en
 *    niet meer dan dat.
 */
async function meldEenProfiel(
  db: Db,
  profiel: Profiel,
  nu: Date,
  tel: (stand: Verzendstand) => void,
  opruim: Opruimlijst,
): Promise<'gedaan' | 'overgeslagen' | 'zonderToken'> {
  const tijd = await lokaleTijd(profiel, nu);
  if (tijd === null) {
    return 'overgeslagen';
  }
  const { lokaalUur, lokaleDatum } = tijd;

  // ⚠️ Eén keer per profiel uitgerekend en niet per melding: het antwoord
  //    hangt alleen van het lokale uur af, en de lus eronder doet vijf
  //    soorten.
  const inStilte = inStilteVenster(lokaalUur, profiel.quiet_from, profiel.quiet_to);

  const apparaten = await apparatenVan(db, profiel);

  if (apparaten.length === 0) {
    // ⚠️ **Sinds QS8-691 bijna altijd nul.** De lus ziet alleen profielen met
    //    een token (`push_tokens!inner`), dus hier komt alleen nog wie zijn
    //    laatste token kwijtraakte tussen het ophalen van de pagina en dit
    //    moment: uitgelogd, of het token ging naar een ander account. Daarom
    //    blijft deze controle staan, en blijft `zonderToken` in de uitvoer.
    return 'zonderToken';
  }

  const ronde: Meldronde = {
    db, profiel, apparaten, inStilte, nu, lokaleDatum, lokaalUur, tel, opruim,
  };

  await stuurNudge(ronde);

  await stuurGoedkeuringsverzoeken(ronde);

  await stuurOntvangenGoedkeuringen(ronde);

  await stuurCyclusoverzicht(ronde);

  await stuurGetuigenissen(ronde);
  await stuurTeruggedraaideStraffen(ronde);
  await stuurGroepsdigest(ronde);
  await stuurPorpush(ronde);
  await stuurGroepssamenvatting(ronde);
  await stuurApplaus(ronde);

  return 'gedaan';
}

/**
 * Het lokale uur en de lokale datum van dit profiel, of `null` als zijn
 * tijdzone onbruikbaar is.
 *
 * ⚠️ Uit `draaiNotificaties` getild in QS8-424. De `try` blijft hier, om
 *    dezelfde reden als in de rollover: `profiles.tz` is vrije tekst zonder
 *    CHECK, en zonder deze vangst legt één profiel de meldingen voor iedereen
 *    stil. De aanroeper telt de `null` als `overgeslagen`, net als hiervoor.
 */
async function lokaleTijd(
  profiel: Profiel,
  nu: Date,
): Promise<{ lokaalUur: number; lokaleDatum: string } | null> {
  // ⚠️ In een try, om dezelfde reden als in de rollover: `profiles.tz` is
  //    vrije tekst zonder controle en `Intl` gooit op een onbekende zone.
  //    Zonder dit legt één profiel met een typefout de meldingen voor iedereen
  //    stil. De echte reparatie is een CHECK op die kolom (Q-TODO A38).
  try {
    const p = partsIn(profiel.tz, nu);
    const lokaalUur = p.hour;
    const lokaleDatum = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
    return { lokaalUur, lokaleDatum };
  } catch (fout) {
    console.error(
      `tijdzone onbruikbaar (tz=${profiel.tz}): ${
        fout instanceof Error ? fout.message : String(fout)
      }`,
    );
    // ⚠️ De tijdzone gaat niet mee naar buiten: dicht genoeg bij een
    //    woonplaats om hem niet in een foutdashboard te willen hebben.
    await meld(fout, 'notificaties.tijdzone', { code: 'tz_onbruikbaar' });
    return null;
  }
}

/** De apparaten waar dit profiel meldingen op ontvangt. */
async function apparatenVan(db: Db, profiel: Profiel): Promise<Token[]> {
  const { data: tokens, error } = await db
    .from('push_tokens')
    .select('token, platform, p256dh, auth')
    .eq('user_id', profiel.id);

  // ⚠️ **Sinds QS8-691 gemeld en niet stil als "geen apparaat" geteld**
  //    (security-review op QS8-691). `zonderToken` hoort nu bijna altijd 0 te
  //    zijn, en dan ziet een storing er anders uit als een gewoon getal.
  if (error) {
    console.error(`push-tokens ophalen mislukte voor een gebruiker: ${error.message}`);
    await meld(new Error('push-tokens ophalen mislukte'), 'notificaties.apparaten', {
      code: 'pushtokens_ophalen_mislukt',
      sqlstate: error.code,
    });
    return [];
  }

  return (tokens ?? []) as Token[];
}

/**
 * Alles wat één profiel in één ronde nodig heeft.
 *
 * ⚠️ **Eén object en geen acht parameters** — QS8-424. De vijf stappen
 *    hieronder stonden als genummerde secties in `draaiNotificaties` en delen
 *    precies deze waarden. Ze destructureren hem bovenaan, zodat hun lichamen
 *    woordelijk hetzelfde bleven als toen ze nog in de lus stonden — dat is de
 *    goedkoopste verplaatsing die er is, en in een map zonder testruntime is
 *    dat het argument.
 */
interface Meldronde {
  db: Db;
  profiel: Profiel;
  apparaten: Token[];
  inStilte: boolean;
  nu: Date;
  lokaleDatum: string;
  lokaalUur: number;
  tel: (stand: Verzendstand) => void;
  /** Van de hele run, niet van dit profiel — zie `Opruimlijst`. */
  opruim: Opruimlijst;
}

/**
 * De dagelijkse nudge — QS8-77.
 *
 * ⚠️ Uit `draaiNotificaties` getild in QS8-424; het lichaam is woordelijk
 *    hetzelfde gebleven.
 */
async function stuurNudge(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, lokaalUur, tel } = ronde;

  // -----------------------------------------------------------------------
  // 1. De dagelijkse nudge — QS8-77
  // -----------------------------------------------------------------------
  // ⚠️ **De zes dure vragen staan achter de gratis poort** — QS8-341. Hier
  //    stond een object-literal die ze alle zes eager evalueerde, terwijl
  //    `nudgeReden()` op de eerste drie gratis velden al kortsluit: voor de
  //    23 van de 24 uren waarin deze gebruiker sowieso niets krijgt, en voor
  //    iedereen met `reminder_enabled = false`, was dat weggegooid werk.
  //
  // ⚠️ De poort en de beslissing zijn dezelfde code — `nudgeBesluit()` roept
  //    `nudgeVoorpoortReden()` aan en daarna `nudgeReden()`. Er staat hier
  //    dus géén kopie van de drie voorwaarden die uit de pas kan lopen.
  const besluit = await nudgeBesluit(
    {
      herinneringAan: profiel.reminder_enabled,
      // ⚠️ **Verschoven en niet onderdrukt — het besluit van QS8-406.** Een
      //    herinnering die in de stille uren valt, zou anders die dag
      //    helemaal niet gaan; bij 23:00 met stilte 22→7 nóóit meer. Nu komt
      //    hij op het eerste luide uur. Zie `verschovenUur()` voor waarom dit
      //    geen validatie is geworden.
      herinneringUur: verschovenUur(
        uurUit(profiel.reminder_time),
        profiel.quiet_from,
        profiel.quiet_to,
      ),
      lokaalUur,
    },
    {
      heeftDagzet: () => heeftDagzetVandaag(db, profiel.id, lokaleDatum),
      heeftAfronding: () => heeftAfrondingVandaag(db, profiel.id, lokaleDatum),
      heeftOpenWeekdoel: () => heeftOpenWeekdoel(db, profiel.id),
      inAdempauze: () => inAdempauze(db, profiel.id, lokaleDatum),
      alleenSlapendeGroepen: () => alleenSlapendeGroepen(db, profiel.id),
      alVerstuurd: () => alVerstuurd(db, profiel.id, 'nudge', lokaleDatum, null),
    },
  );

  if (besluit.mag) {
    // ⚠️ **Pas hier, en dat is acceptatiecriterium 5.** `besluit.mag` is waar ná
    //    de gratis poort én de zes dure vragen; alles daarvóór zou de held
    //    opzoeken voor gebruikers die vandaag niets krijgen.
    const toon: Toon = profiel.reminder_tone === 'firm' ? 'firm' : 'gentle';
    // ⚠️⚠️ **De nudge draagt `misser` of `stilte`, en dát is acceptatiecriterium
    //    2.** Een nudge gaat per definitie over iets dat nog openstaat, dus hij
    //    is een tegenslagsignaal — en welk van de twee het is, hangt af van hoe
    //    lang deze gebruiker al niets deed. `tegenslagtrigger()` rekent dat uit
    //    met `daysBetween()` uit `shared/time`.
    //
    // ⚠️ Geen activiteitsdatum betekent een nieuwe gebruiker die nog nooit iets
    //    deed. Die is niet "stil geworden" en krijgt Ignis, niet Lucerna.
    const bericht = async () => {
      const laatste = await laatsteActiviteitDatum(db, profiel.id, profiel.tz);
      const trigger: Trigger =
        laatste === null ? 'misser' : tegenslagtrigger(laatste as never, lokaleDatum as never);

      return metHeldenstem(ronde, 'nudge', nudgeBericht(toon, taalVan(profiel), profiel.feeling), trigger);
    };

    const stand = await stuur(db, {
      opruim: ronde.opruim,
      userId: profiel.id,
      apparaten,
      voorkeuren: profiel,
      inStilte,
      nu,
      soort: 'nudge',
      bericht,
      lokaleDatum,
      refId: null,
    });
    tel(stand);
  }
}

/**
 * Zet de stem van een held onder een bericht, of laat het bericht zoals het is.
 *
 * ⚠️⚠️ **Hier komen de twee toonmechanismen samen, en het is precies één `if`.**
 *    Heeft de gebruiker een held, dan spreekt die; heeft hij er geen, dan blijft
 *    de bestaande `gentle`/`firm`-tekst staan zoals hij was. Dat is het besluit
 *    van 14-09-2026 op QS8-475: `reminder_tone` is een knop die de gebruiker
 *    zelf gezet heeft, en die weghalen is een belofte breken.
 *
 *    ⚠️ De grens die dat leefbaar houdt is dat ze elkaar niet overlappen. De
 *       toon is alléén bereikbaar als er geen held is. Komt daar ooit een tweede
 *       tak bij, dan staan er twee toonmechanismen naast elkaar en is dát de
 *       bevinding — niet deze functie.
 *
 * ⚠️ **De dagregel beslist over tónen, niet over noteren.** Mag deze held niet
 *    verschijnen omdat er vandaag al een was, dan gaat het bericht gewoon weg in
 *    zijn neutrale vorm — de melding zelf is door `nudgeBesluit()` en de
 *    schakelaars al goedgekeurd, en die beslissing hoort een stem niet te
 *    overrulen. Een heldenverschijning die een melding tegenhoudt zou een
 *    regressie zijn en geen feature.
 */
async function metHeldenstem(
  ronde: Meldronde,
  // De avondsamenvatting gaat niet over jouw eigen werk en krijgt nooit een held (QS8-938).
  soort: Exclude<Melding, 'group_summary'>,
  bericht: Bericht,
  trigger: Trigger | null,
): Promise<Bericht> {
  const { db, profiel, lokaleDatum } = ronde;

  const stem: Stem = kiesStem(trigger, await hoofdheldVan(db, profiel.id));
  if (stem.soort === 'geen') return bericht;

  const alGeweest = await heldenVandaag(db, profiel.id, profiel.tz, lokaleDatum);
  if (!magVerschijnen(stem, alGeweest)) return bericht;

  await noteerVerschijning(db, profiel.id, stem.held, stem.trigger);

  const regel = heldregel(stem.held, stemmomentVoor(soort), taalVan(profiel));
  return { ...bericht, body: `${bericht.body} ${regel}` };
}

/**
 * De goedkeuringsverzoeken: een buddy wacht op jou.
 *
 * ⚠️ Uit `draaiNotificaties` getild in QS8-424; het lichaam is woordelijk
 *    hetzelfde gebleven.
 */
async function stuurGoedkeuringsverzoeken(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, tel } = ronde;

  // -----------------------------------------------------------------------
  // 2. Goedkeuringsverzoeken — een buddy wacht op jou
  // -----------------------------------------------------------------------
  //
  // ⚠️ Eén melding per voltooiing (`ref_id`), niet één per dag. Twee buddy's
  //    die op je wachten zijn twee verzoeken, en dan is samenvoegen tot "er
  //    wacht iets" minder bruikbaar. De unieke index op (user_id, kind,
  //    ref_id) houdt het bij één per stuk.
  const teBeoordelen = await openBeoordelingen(db, profiel.id);

  for (const rij of teBeoordelen) {
    if (await alVerstuurd(db, profiel.id, 'approval_request', lokaleDatum, rij.completionId)) {
      continue;
    }

    const stand = await stuur(db, {
      opruim: ronde.opruim,
      userId: profiel.id,
      apparaten,
      voorkeuren: profiel,
      inStilte,
      nu,
      soort: 'approval_request',
      bericht: () =>
        metHeldenstem(
          ronde,
          'approval_request',
          berichtVoor('approval_request', { naam: rij.naam }, taalVan(profiel)),
          null,
        ),
      lokaleDatum,
      refId: rij.completionId,
    });
    tel(stand);
  }
}

/**
 * De ontvangen goedkeuringen: goed nieuws over jezelf.
 *
 * ⚠️ Uit `draaiNotificaties` getild in QS8-424; het lichaam is woordelijk
 *    hetzelfde gebleven.
 */
async function stuurOntvangenGoedkeuringen(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, tel } = ronde;

  // -----------------------------------------------------------------------
  // 3. Ontvangen goedkeuringen — goed nieuws over jezelf
  // -----------------------------------------------------------------------
  const ontvangen = await verseGoedkeuringen(db, profiel.id);

  for (const rij of ontvangen) {
    if (await alVerstuurd(db, profiel.id, 'approval_received', lokaleDatum, rij.approvalId)) {
      continue;
    }

    const stand = await stuur(db, {
      opruim: ronde.opruim,
      userId: profiel.id,
      apparaten,
      voorkeuren: profiel,
      inStilte,
      nu,
      soort: 'approval_received',
      bericht: () =>
        metHeldenstem(
          ronde,
          'approval_received',
          berichtVoor('approval_received', { naam: rij.naam }, taalVan(profiel)),
          null,
        ),
      lokaleDatum,
      refId: rij.approvalId,
    });
    tel(stand);
  }
}

/**
 * Het cyclusoverzicht: je week is afgelopen.
 *
 * ⚠️ Uit `draaiNotificaties` getild in QS8-424; het lichaam is woordelijk
 *    hetzelfde gebleven.
 */
async function stuurCyclusoverzicht(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, lokaalUur, tel } = ronde;

  // -----------------------------------------------------------------------
  // 4. Het cyclusoverzicht — je week is afgelopen
  // -----------------------------------------------------------------------
  //
  // ⚠️ Op de eerste dag van je nieuwe cyclus, op je eigen herinneringsuur (of
  //    negen uur als je er geen hebt ingesteld). Dat is het moment waarop
  //    terugkijken zin heeft: de vorige week is dicht en de nieuwe is nog leeg.
  //
  // ⚠️ De cyclusgrens komt uit `shared/time` en wordt hier niet uitgerekend —
  //    correctheidsregel 7. Zonder dat zou deze job een eigen antwoord geven
  //    op "welke week is het", en dan lopen de app en de meldingen uit elkaar
  //    voor iedereen met een andere week-startdag.
  try {
    const cyclus = userCycle(
      { weekStartDay: profiel.week_start_day as Weekday, tz: profiel.tz },
      nu,
    );

    // ⚠️ **Nooit vóór de coulanceperiode** — QS8-202. Het waarom staat bij
    //    `overzichtsuur()`; de korte versie is dat de rollover een gemiste week
    //    pas ná `GRACE_HOURS` afschrijft, dus vóór dat uur is "is er een weekpas
    //    verbruikt" per definitie nee — en de ontdubbeling laat die dag geen
    //    tweede melding meer toe.
    // ⚠️ Zelfde verschuiving als bij de nudge: valt het overzichtsuur in de
    //    stille uren, dan komt het overzicht op het eerste luide uur in
    //    plaats van die week helemaal niet.
    const basisUur = overzichtsuur(uurUit(profiel.reminder_time), GRACE_HOURS);
    // ⚠️ De `??` is typenarrowing en geen gedrag: `verschovenUur()` geeft
    //    alleen `null` terug op een `null`-invoer, en `overzichtsuur()` geeft
    //    altijd een getal. De tak is dus onbereikbaar en staat er omdat de
    //    handtekening hem toelaat.
    const overzichtsUur =
      verschovenUur(basisUur, profiel.quiet_from, profiel.quiet_to) ?? basisUur;

    // ⚠️ **Niet over een week waarin je met opzet niets deed.** De nudge en het
    //    goedkeuringsverzoek slaan een lid met een lopende adempauze al over
    //    (`regels.ts`, `magNudgen`); dit overzicht deed dat tot 25-08-2026 niet,
    //    dus wie een adempauze had aangekondigd kreeg tóch "je week is
    //    afgelopen" — precies het duwtje waar een adempauze voor bedoeld is om
    //    het níét te krijgen. Gevonden bij het nameten van QS8-91.
    //
    // ⚠️ Op de **vorige** cyclus en niet op vandaag: dit bericht kijkt terug op
    //    de week die net dicht is, en vandaag is de eerste dag van de nieuwe.
    //    De grens komt uit `shared/time` en wordt hier niet uitgerekend
    //    (correctheidsregel 7).
    //
    // ⚠️ De vraag staat bínnen de tijdvoorwaarde en niet ervoor. Ervoor is het
    //    een extra query per profiel per ronde voor een bericht dat hoogstens
    //    één keer per week valt (onwrikbare regel 12).
    // ⚠️ **`>=` en niet `===`, en dat is een reparatie die los van de stille
    //    uren al nodig was.** Met een gelijkheid kost één mislukte job-run om
    //    het overzichtsuur stilzwijgend het hele weekoverzicht van die
    //    gebruiker — dezelfde klasse als QS8-202. De ontdubbeling op
    //    `(user_id, 'cycle_summary', local_date)` houdt het bij één, dus
    //    later alsnog sturen kan geen tweede opleveren.
    // ⚠️ **Eén poort en niet twee in elkaar** — QS8-422. De volgorde van de
    //    vier voorwaarden is dezelfde en `&&` kortsluit, dus de twee query's
    //    hieronder draaien nog steeds alleen op het overzichtsuur. Wat nieuw
    //    is, is dat `previousCycle()` elke ronde meerekent in plaats van
    //    alleen op de cyclusgrens — dat is rekenwerk op een object dat er al
    //    is en geen verzoek aan de database, en juist die kosten waren de
    //    reden dat de vragen hieronder achter de tijdvoorwaarde staan.
    const afgelopen = previousCycle(cyclus);
    const overzichtMag =
      cyclus.startDate === lokaleDatum &&
      lokaalUur >= overzichtsUur &&
      !(await inAdempauze(db, profiel.id, afgelopen.startDate)) &&
      !(await alVerstuurd(db, profiel.id, 'cycle_summary', lokaleDatum, null));

    if (overzichtMag) {
      // ⚠️ **Hier hing QS8-202.** "Een weekpas heeft je reeks gered" stond
      //    alleen als privéblok op het dashboard, en wie de app die week niet
      //    opende, hoorde het nooit. Dit is het enige moment waarop de app
      //    hem uit zichzelf bereikt, en het valt precies goed: de rollover
      //    verbruikt de pas op de cyclusgrens en dit bericht gaat over
      //    diezelfde net afgesloten week.
      //
      // ⚠️ **Strikt persoonlijk, en dat is de hele reden dat het een `push`
      //    is en geen systeembericht.** Een verbruikte weekpas is het bewijs
      //    van een gemiste week (domeinregel 7). Deze melding gaat naar de
      //    apparaten van de eigenaar en nergens anders heen; de soort blijft
      //    `cycle_summary`, dus er komt geen groepsoppervlak bij.
      //
      // ⚠️ De vraag staat bínnen de tijdvoorwaarde, om dezelfde reden als de
      //    adempauze hierboven: ervoor is het een extra query per profiel per
      //    ronde voor een bericht dat hoogstens één keer per week valt.
      const weekpasGered = await weekpasVerbruikt(db, profiel.id, afgelopen.startDate);

      const stand = await stuur(db, {
        opruim: ronde.opruim,
        userId: profiel.id,
        apparaten,
        voorkeuren: profiel,
        inStilte,
        nu,
        // ⚠️ De sóórt blijft `cycle_summary` en alleen de tékst verandert.
        //    `notifications_sent_kind_bekend` (0053) kent vier waarden; een
        //    vijfde zou een migratie zijn, en de ontdubbeling op
        //    `(user_id, kind, local_date)` zou een tweede melding over
        //    dezelfde week toelaten.
        //
        // ⚠️ Dit bestand staat buiten `tsc` (Deno), dus het type houdt hier
        //    niets tegen. De grendel is de grep in
        //    `tests/beloftes/weekpas-bereikt-je.test.ts`.
        soort: 'cycle_summary',
        // ⚠️ **`mijlpaal` en niet `null`, en dat is de uitzondering op de
        //    dagregel.** Een afgesloten week is het enige moment waarop een
        //    tweede stem op één dag mag. Zou hier `null` staan, dan valt de
        //    melding onder de gewone dagregel en treedt die uitzondering nooit
        //    op.
        //
        // ⚠️⚠️ **Wat hier eerst stond klopte niet: "hoofdheld plus Strix".** Het
        //    brondocument formuleert de uitzondering zo, maar in deze code
        //    spreekt bij `cycle_summary` altijd Strix — `kiesStem('mijlpaal', X)`
        //    geeft Strix, wie `X` ook is, want een specifieke trigger wint van de
        //    hoofdheld. De hoofdheld komt alleen aan het woord bij
        //    `approval_request`, `approval_received` en `commitment_witness`.
        //    Gecorrigeerd na de security-review op QS8-475; een kop die iets
        //    anders beweert dan de code doet, is precies waar de volgende lezer
        //    op afgaat.
        bericht: () =>
          metHeldenstem(
            ronde,
            'cycle_summary',
            berichtVoor('cycle_summary', { weekpasGered }, taalVan(profiel)),
            'mijlpaal',
          ),
        lokaleDatum,
        refId: null,
      });
      tel(stand);
    }
  } catch (fout) {
    console.error(
      `cyclus bepalen mislukte voor een profiel: ${
        fout instanceof Error ? fout.message : String(fout)
      }`,
    );
    await meld(fout, 'notificaties.cyclus', { code: 'cyclus_onbepaalbaar', userId: profiel.id });
  }
}

/**
 * Een straf van een ander is verschuldigd geworden.
 *
 * ⚠️ Uit `draaiNotificaties` getild in QS8-424; het lichaam is woordelijk
 *    hetzelfde gebleven.
 */
async function stuurGetuigenissen(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, tel } = ronde;

  // -----------------------------------------------------------------------
  // 5. Je bent getuige — een straf van een ander is verschuldigd geworden
  // -----------------------------------------------------------------------
  //
  // ⚠️ **De enige soort die over een ander gaat, en dat is een uitzondering
  //    met een naam.** Domeinregel 7 noemt er precies één: een straf die de
  //    gebruiker zelf vooraf heeft ingesteld en bevestigd. De eigenaar heeft
  //    deze getuige zélf aangewezen, de melding gaat pas af bij `due`
  //    (domeinregel 11), en er gaat niets naar de groep. Uitgeschreven in
  //    migratie 0178 en in `docs/decisions/2026-09-07-de-getuige-hoort-het-...`.
  //
  // ⚠️ **Niet via de groepschat**, ook niet als de getuige toevallig in een
  //    groep van de eigenaar zit. Dan zou de hele groep horen wat expliciet
  //    naar één persoon ging — de verruiming die QS8-228 níét maakte.
  //
  // ⚠️ Eén melding per commitment (`ref_id`) en niet één per dag, zelfde vorm
  //    als het goedkeuringsverzoek: twee straffen waarvan je getuige bent zijn
  //    twee dingen om te weten. De grens staat in `getuigenissen_voor()`
  //    (limiet 50) en niet hier.
  const getuigenissen = await openGetuigenissen(db, profiel.id);

  for (const rij of getuigenissen) {
    if (await alVerstuurd(db, profiel.id, 'commitment_witness', lokaleDatum, rij.commitmentId)) {
      continue;
    }

    const stand = await stuur(db, {
      opruim: ronde.opruim,
      userId: profiel.id,
      apparaten,
      voorkeuren: profiel,
      inStilte,
      nu,
      soort: 'commitment_witness',
      bericht: () =>
        metHeldenstem(
          ronde,
          'commitment_witness',
          berichtVoor('commitment_witness', { naam: rij.naam }, taalVan(profiel)),
          null,
        ),
      lokaleDatum,
      refId: rij.commitmentId,
    });
    tel(stand);
  }

}

/**
 * Sectie 6 — de straf van iemand anders is niet meer verschuldigd (QS8-321).
 *
 * ⚠️⚠️ **De tweede soort die over een ander gaat, en hij leunt op dezelfde grond
 *    als sectie 5 en niet op een nieuwe.** De ontvanger is al ingelicht dat deze
 *    straf verschuldigd wás — dat is de uitzondering die domeinregel 7 bij name
 *    noemt. Wat hier bijkomt is het rechtzetten van die mededeling, en dat is
 *    smaller dan haar doen.
 *
 * ⚠️⚠️ **De grendel zit in de RPC en niet hier**, en dat is de hele wijziging:
 *    `teruggedraaide_straffen_voor()` meldt alleen aan wie eerder een
 *    `commitment_witness`-rij kreeg. Zonder die eis onthult deze sectie een
 *    `set`-straf aan iemand voor wie die per domeinregel 11 niet bestaat — het
 *    geval is echt, want de rollover kan een straf verschuldigd maken en
 *    `beslis_deadline_verzoek()` kan hem terugzetten bínnen hetzelfde venster
 *    waarin deze job nog niet gedraaid heeft.
 *
 * ⚠️ **En de zin zegt niet waaróm.** De weg terug loopt vandaag via een
 *    ingewilligd uitstelverzoek, en dát is tegenslag van iemand anders. Zie de
 *    tekst in `_shared/notificaties/regels.ts`.
 */
async function stuurTeruggedraaideStraffen(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, tel } = ronde;

  const teruggedraaid = await openTeruggedraaid(db, profiel.id);

  for (const rij of teruggedraaid) {
    if (await alVerstuurd(db, profiel.id, 'commitment_reverted', lokaleDatum, rij.commitmentId)) {
      continue;
    }

    const stand = await stuur(db, {
      opruim: ronde.opruim,
      userId: profiel.id,
      apparaten,
      voorkeuren: profiel,
      inStilte,
      nu,
      soort: 'commitment_reverted',
      bericht: () =>
        metHeldenstem(
          ronde,
          'commitment_reverted',
          berichtVoor('commitment_reverted', { naam: rij.naam }, taalVan(profiel)),
          null,
        ),
      lokaleDatum,
      refId: rij.commitmentId,
    });
    tel(stand);
  }
}

/**
 * Neemt het slot van deze job; de afhandeling staat sinds QS8-871 één keer in
 * `neemUurjobSlot()` (`_shared/aanroeper`): dicht bij een fout, open alleen als de
 * RPC niet bestaat (QS8-842).
 */
function neemSlot(sleutel: string): Promise<Slot> {
  return neemUurjobSlot(maakClient(sleutel), 'notificaties', (fout, code) => meld(fout, 'notificaties', { code }));
}

/**
 * De groepsdagmelding — QS8-755: één positieve melding per groep per dag.
 *
 * ⚠️⚠️ **Wat hier staat en wat er met opzet niet staat.** De tekst noemt de
 *    groep en niets anders: geen persoon, geen aantal, geen titel. Er is geen
 *    "full house", geen "bijna" en geen "nog X te gaan" — de afwezigheid van zo'n
 *    bericht zou zelf zeggen dat iemand het niet haalde (domeinregel 7).
 *
 * ⚠️ **De voorpoort staat vóór de RPC en kost niets**: opt-in aan, en het
 *    digestuur (verschoven bij stille uren) bereikt. Zonder die volgorde doet
 *    elk profiel met een token elk uur één verzoek extra.
 *
 * ⚠️ **Geen `alVerstuurd()` en geen `metHeldenstem()`.** `alVerstuurd` negeert de
 *    datum zodra er een `refId` is en zou per groep één digest in een mensenleven
 *    geven; de RPC (anti-join) en de unieke index per (gebruiker, groep, dag)
 *    zijn de grendel. Een held onder dit bericht verbruikt de dagregel voor iets
 *    dat niet over jouw eigen werk gaat.
 *
 * ⚠️ De database houdt de grens zelf (vlag `groepsdigest_aan()`, demping,
 *    dagplafond in een trigger): wat de job hier vergeet te filteren, kan niet
 *    langs de insert in `stuur()`.
 */
async function stuurGroepsdigest(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, lokaalUur, tel } = ronde;

  if (profiel.notify_group_digest !== true || profiel.meldingsrust === 'samenvatting') return;
  const uur = verschovenUur(GROEPSDIGEST_UUR, profiel.quiet_from, profiel.quiet_to) ?? GROEPSDIGEST_UUR;
  if (lokaalUur < uur) return;

  const groepen = await groepenMetNieuws(db, profiel.id, lokaleDatum);

  for (const rij of groepen) {
    const stand = await stuur(db, {
      opruim: ronde.opruim,
      userId: profiel.id,
      apparaten,
      voorkeuren: profiel,
      inStilte,
      nu,
      soort: 'group_digest',
      bericht: berichtVoor(
        'group_digest',
        { naam: rij.groepsnaam, groepId: rij.groupId },
        taalVan(profiel),
      ),
      lokaleDatum,
      refId: rij.groupId,
    });
    tel(stand);
  }
}

/**
 * De pushmelding bij een por — QS8-976. Hij lift mee met deze uurjob; er is geen eigen verzendroute.
 *
 * ⚠️ De job weet niet wie er porde en vraagt het ook niet: `porpush_voor()` geeft alleen ja of nee. Geen
 *    `metHeldenstem()`, want de tekst ligt vast (besluit Quinten, 23-12-2026).
 *
 * ⚠️ **Stille uren stellen uit.** `stuur()` schrijft dan geen rij, dus de eerste ronde erna vraagt het opnieuw. Is de
 *    por intussen gezien of ouder dan 24 uur, dan zegt de database nee.
 *
 * ⚠️⚠️ **Deze soort telt niet mee in `tel()`.** Het antwoord van de job staat bij de reserverun in een openbaar
 *    Actions-log. Een gever die vlak ervoor porde, zou aan `verstuurd: 1` of `onderdrukt: 1` zien dat de ander de
 *    melding aan heeft staan (security-review). Mislukt het versturen, dan staat dat al in de console.
 */
async function stuurPorpush(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum } = ronde;

  if (!porpushToegestaan(profiel)) return;
  if (!(await porpushVoor(db, profiel.id, lokaleDatum))) return;

  await stuur(db, {
    opruim: ronde.opruim,
    userId: profiel.id,
    apparaten,
    voorkeuren: profiel,
    inStilte,
    nu,
    soort: 'por_received',
    bericht: berichtVoor('por_received', {}, taalVan(profiel)),
    lokaleDatum,
    refId: null,
  });
}

/**
 * De avondsamenvatting — QS8-938: één melding over al je groepen, in plaats van de losse.
 *
 * ⚠️ **De voorpoort staat vóór de RPC en kost niets**: toestemming, keuze en tijdstip.
 *
 * ⚠️ **Het etmaal komt uit `shared/time` en eindigt op het geplande uur**, niet op nu:
 *    later nieuws hoort bij de volgende avond (besluit Quinten 23-12-2026), en een run
 *    die opnieuw probeert vertelt hetzelfde.
 *
 * ⚠️ **`refId` is `null` met opzet.** Zo valt de rij onder de unieke index per lokale dag.
 *    De trigger uit 0381 houdt de vlag, de toestemming, de keuze en de tien uur ertussen,
 *    ook als deze job iets vergeet. Geen held eronder: dit gaat niet over jouw eigen werk.
 */
async function stuurGroepssamenvatting(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, lokaalUur, tel } = ronde;

  if (profiel.notify_group_digest !== true || profiel.meldingsrust !== 'samenvatting') return;
  const etmaal = dagberichtEtmaal(
    {
      tz: profiel.tz,
      datum: lokaleDatum as IsoDate,
      lokaalUur,
      stilVan: profiel.quiet_from,
      stilTot: profiel.quiet_to,
    },
    SAMENVATTING_UUR,
  );
  if (etmaal === null) return;

  const groepen = await groepenVoorSamenvatting(db, profiel.id, etmaal);
  const bericht = samenvattingBericht(groepen, taalVan(profiel));
  if (bericht === null) return;

  const stand = await stuur(db, {
    opruim: ronde.opruim,
    userId: profiel.id,
    apparaten,
    voorkeuren: profiel,
    inStilte,
    nu,
    soort: 'group_summary',
    bericht,
    lokaleDatum,
    refId: null,
  });
  tel(stand);
}

/**
 * De applausbundel — QS8-932: hoogstens één melding per ontvanger per lokale dag.
 *
 * ⚠️ **De tekst noemt niemand en telt niets** (zie `applause_digest` in
 *    `regels.ts`). Geen groep, geen naam, geen aantal, geen soort reactie.
 *
 * ⚠️ **Volgorde: de gratis poort, dan één RPC, dan `stuur()`.** Voorkeur
 *    (`notify_approval_received`) en uur kosten niets; de RPC (alleen
 *    service_role) beslist of er na de laatste bundel nog applaus is dat geldt.
 *    Eén vraag per profiel per uur ná 19:00 lokaal, en alleen voor wie de
 *    voorkeur aan heeft: niet erger dan `stuurGroepsdigest`.
 *
 * ⚠️ **`refId` is `null` met opzet.** Zo valt de rij onder de partiële unieke
 *    index `notifications_sent_per_dag` (een per dag); 23505 betekent in `stuur()`
 *    "al gestuurd". De trigger `notifications_sent_applaus_grens` houdt de rest
 *    (vlag uit, andere dag dan die van de ontvanger, twintig uur) ook als deze
 *    job iets vergeet. De lokale datum komt uit de ronde (`shared/time`).
 */
async function stuurApplaus(ronde: Meldronde): Promise<void> {
  const { db, profiel, apparaten, inStilte, nu, lokaleDatum, lokaalUur, tel } = ronde;

  if (profiel.notify_approval_received !== true) return;
  const uur = applausMeldUur(verschovenUur, profiel.quiet_from, profiel.quiet_to);
  if (!applausIsAanDeBeurt(lokaalUur, uur)) return;

  if (!(await applausOpenstaand(db, profiel.id, lokaleDatum))) return;

  const stand = await stuur(db, {
    opruim: ronde.opruim,
    userId: profiel.id,
    apparaten,
    voorkeuren: profiel,
    inStilte,
    nu,
    soort: 'applause_digest',
    bericht: berichtVoor('applause_digest', {}, taalVan(profiel)),
    lokaleDatum,
    refId: null,
  });
  tel(stand);
}

// ---------------------------------------------------------------------------
// De vragen die de regels stellen
// ---------------------------------------------------------------------------

/** Hoort deze ontvanger vandaag een applausbundel te krijgen? Fout geeft `false`. */
async function applausOpenstaand(db: Db, userId: string, lokaleDatum: string): Promise<boolean> {
  const { data, error } = await (db as unknown as {
    rpc: (n: string, a: object) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc('applaus_melding_voor', { p_user_id: userId, p_lokale_datum: lokaleDatum });

  if (error) {
    console.error(`applaus ophalen mislukte voor een gebruiker: ${error.message}`);
    return false;
  }
  return data === true;
}

// ⚠️ `Db` moet van een échte aanroep komen en niet van `createClient` zelf.
//    `ReturnType<typeof createClient>` vult de generieke parameters met hun
//    *constraint* in plaats van met hun default, en dat levert
//    `SupabaseClient<unknown, …, never, never>` op. Elke helper hieronder kreeg
//    daarmee een `db` die niets accepteert wat `createClient(url, key)` teruggeeft,
//    en `.rpc()` en `.insert()` kregen argumenttypes `undefined` en `never[]`.
//    Achttien fouten, en geen ervan was zichtbaar zolang deze map buiten
//    typecheck stond. Door de client via een gewone functie te bouwen, is `Db`
//    precies het type dat hier daadwerkelijk rondgaat — en blijft het dat ook
//    als de opties ooit veranderen.
function maakClient(sleutel: string) {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', sleutel, {
    auth: { persistSession: false },
  });
}

type Db = ReturnType<typeof maakClient>;

/**
 * De hoofdheld van deze gebruiker, of `null` als hij de quiz oversloeg.
 *
 * ⚠️ **Deze vraag staat ná de gratis poort** — acceptatiecriterium 5, en het is
 *    dezelfde reden waarom `nudge-besluit.ts` bestaat: voor de drieëntwintig van
 *    de vierentwintig uren waarin deze gebruiker sowieso niets krijgt, is dit
 *    weggegooid werk. Hem bij `Profiel` in de profielquery zetten leest
 *    goedkoper dan hij is: die query draait voor élk profiel, elk uur.
 *
 * ⚠️ `maybeSingle()` en niet `single()`: geen rij is een geldig antwoord.
 */
async function hoofdheldVan(db: Db, userId: string): Promise<Heldsleutel | null> {
  const { data } = await db
    .from('hero_profiles')
    .select('hero_key')
    .eq('user_id', userId)
    .maybeSingle();

  const sleutel = (data as { hero_key?: unknown } | null)?.hero_key;
  return isHeldsleutel(sleutel) ? sleutel : null;
}

/**
 * Hoeveel helden er vandaag al gesproken hebben, in de dag van de gebruiker.
 *
 * ⚠️⚠️ **De dag is die van de gebruiker en niet UTC** — acceptatiecriterium 3.
 *    `hero_appearances` draagt alleen `shown_at` (een timestamptz) en geen
 *    lokale datum, dus de grens moet hier getrokken worden. Dat gebeurt met
 *    `localDateOf()` uit `shared/time` en niet met een eigen aftrekking:
 *    correctheidsregel 7 laat geen tweede plek toe waar een dag begint.
 *
 * ⚠️ **Het venster van 48 uur is een grens op de query en niet op de betekenis.**
 *    Geen enkele tijdzone ligt meer dan een etmaal van UTC; twee etmalen ophalen
 *    dekt de lokale dag dus met ruimte, en de dagregel zelf houdt het aantal
 *    rijen op hoogstens twee per dag. Zonder die grens is dit een
 *    ongepagineerde lijstquery over een tabel die per gebruiker blijft groeien,
 *    en dat is onwrikbare regel 10.
 */
async function heldenVandaag(
  db: Db,
  userId: string,
  tz: string,
  lokaleDatum: string,
): Promise<number> {
  const grens = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  const { data } = await db
    .from('hero_appearances')
    .select('shown_at')
    .eq('user_id', userId)
    .gte('shown_at', grens);

  // ⚠️ `verschijningen` en niet `rijen`: die naam is hierboven geïmporteerd uit
  //    `bladeren` en schaduwen is hier een lintfout.
  const verschijningen = (data ?? []) as { shown_at: string }[];
  return verschijningen.filter((r) => localDateOf(r.shown_at, tz as never) === lokaleDatum).length;
}

/**
 * Schrijft weg dat deze held gesproken heeft.
 *
 * ⚠️ **Alleen de server schrijft deze tabel**, en dat is de hele opzet van 0264:
 *    `authenticated` heeft er geen enkele INSERT-kolomgrant op. Deze job draait
 *    onder `service_role` en is dus de enige schrijver die er is.
 *
 * ⚠️ **Een mislukte schrijfactie mag de melding niet tegenhouden.** De
 *    verschijning is de administratie, het bericht is de belofte aan de
 *    gebruiker. Valt de eerste om, dan wordt dat gemeld en gaat de tweede
 *    gewoon door — andersom zou een volle dagteller of een trage database een
 *    stille meldingsstop opleveren.
 */
async function noteerVerschijning(
  db: Db,
  userId: string,
  held: Heldsleutel,
  trigger: Trigger,
): Promise<void> {
  const { error } = await db
    .from('hero_appearances')
    .insert({ user_id: userId, hero_key: held, trigger });

  // ⚠️ **`await` en geen `void`.** Supabase kan de isolate bevriezen zodra het
  //    antwoord verstuurd is; een niet-afgewachte melding komt dan nooit aan.
  //    De kop van dit bestand waarschuwt daarvoor, en dit was de enige van de
  //    achttien `meld()`-aanroepen in deze map die hem negeerde.
  //
  //    Het gevolg is scherper dan het lijkt: dit is de énige schrijfactie die
  //    mág mislukken zonder de melding tegen te houden, en dus ook de enige
  //    waarvan niemand het merkt. Raakt `hero_appearances` onbeschrijfbaar, dan
  //    wordt de dagregel blind en spreken er twee helden op één dag — zonder
  //    één signaal. Gevonden in de security-review op QS8-475.
  if (error) {
    await meld(error, 'notificaties.heldverschijning', {
      code: 'heldverschijning_mislukt',
      userId,
    });
  }
}

/**
 * De laatste dag waarop deze gebruiker iets deed, in zijn eigen datum.
 *
 * ⚠️⚠️ **Twee bronnen en niet één, want "activiteit" is niet alleen de Dagzet.**
 *    Wie elke week zijn weekdoel afrondt maar nooit een Dagzet schrijft, is niet
 *    stil — en met alleen `daily_moves` zou Lucerna hem na drie dagen aanspreken
 *    alsof hij verdwenen was. Dat is precies de vergissing waar de overgang van
 *    Ignis naar Lucerna voor bestaat: niet bestraffend klinken bij een dip die er
 *    niet is.
 *
 * ⚠️ `daily_moves.local_date` is al de lokale datum van de gebruiker en vraagt
 *    geen omrekening. `completions.submitted_at` is een timestamptz en gaat
 *    daarom door `localDateOf()` — correctheidsregel 7, en niet een tweede plek
 *    waar een dag begint.
 *
 * ⚠️ Allebei `limit(1)` op een aflopende sortering: dit zijn tabellen die per
 *    gebruiker blijven groeien, en onwrikbare regel 10 laat geen ongepagineerde
 *    lijstquery toe.
 */
async function laatsteActiviteitDatum(db: Db, userId: string, tz: string): Promise<string | null> {
  const [dagzet, afronding] = await Promise.all([
    db
      .from('daily_moves')
      .select('local_date')
      .eq('user_id', userId)
      .order('local_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('completions')
      .select('submitted_at')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const datums: string[] = [];

  const laatsteDagzet = (dagzet.data as { local_date?: string } | null)?.local_date;
  if (laatsteDagzet) datums.push(laatsteDagzet);

  const laatsteAfronding = (afronding.data as { submitted_at?: string } | null)?.submitted_at;
  if (laatsteAfronding) datums.push(localDateOf(laatsteAfronding, tz as never));

  if (datums.length === 0) return null;

  // ⚠️ Een gewone stringvergelijking mag hier: ISO-datums sorteren
  //    lexicografisch gelijk aan chronologisch. Dat is geen tijdberekening maar
  //    een eigenschap van het formaat.
  return datums.sort().at(-1) ?? null;
}

async function heeftDagzetVandaag(db: Db, userId: string, datum: string): Promise<boolean> {
  const { count } = await db
    .from('daily_moves')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('local_date', datum);

  return (count ?? 0) > 0;
}

async function heeftAfrondingVandaag(db: Db, userId: string, datum: string): Promise<boolean> {
  // ⚠️ Op `submitted_at` en niet op `cycle_start_date`: de vraag is of hij
  //    vandáág iets gedaan heeft, niet of er deze week iets ligt.
  const { count } = await db
    .from('completions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('submitted_at', `${datum}T00:00:00Z`)
    .lte('submitted_at', `${datum}T23:59:59Z`);

  return (count ?? 0) > 0;
}

async function heeftOpenWeekdoel(db: Db, userId: string): Promise<boolean> {
  const { count } = await db
    .from('weekly_goals')
    .select('id, goals!inner(owner_id)', { count: 'exact', head: true })
    .eq('goals.owner_id', userId)
    .eq('status', 'todo');

  return (count ?? 0) > 0;
}

async function inAdempauze(db: Db, userId: string, datum: string): Promise<boolean> {
  const { count } = await db
    .from('breathers')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .lte('starts_cycle', datum)
    .gte('ends_cycle', datum);

  return (count ?? 0) > 0;
}

/**
 * Is er een weekpas verbruikt voor de cyclus die op `datum` begon? — QS8-202.
 *
 * ⚠️ **Leest `week_pass_events` rechtstreeks en niet `weekpas_standen()`.** Die
 *    RPC filtert op `auth.uid()` en deze job draait als `service_role`, dus daar
 *    zou hij nul rijen krijgen. Bovendien geeft hij `max(cycle_start_date)` per
 *    doel, en de vraag hier is smaller: is er voor déze week iets verbruikt.
 *
 * ⚠️ `head: true` met een `count`: er hoeft geen rij mee terug, alleen het
 *    antwoord ja of nee. Eén doel is genoeg om de zin te verantwoorden.
 */
async function weekpasVerbruikt(db: Db, userId: string, datum: string): Promise<boolean> {
  const { count, error } = await db
    .from('week_pass_events')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('event', 'spent')
    .eq('cycle_start_date', datum);

  // ⚠️ **Een mislukte vraag is niet hetzelfde als "geen weekpas".** Zonder deze
  //    tak wordt een schemawijziging of een ingetrokken recht stilzwijgend het
  //    gewone weekoverzicht, en de ontdubbeling maakt dat voor die week
  //    definitief: de gebruiker hoort het nooit meer. Coderegel 14, en dezelfde
  //    vorm als `openBeoordelingen()` hieronder.
  if (error) {
    console.error(`weekpas-stand ophalen mislukte: ${error.message}`);
    await meld(error, 'notificaties.weekpas', { code: 'weekpas_onleesbaar' });
  }

  return (count ?? 0) > 0;
}

/**
 * ⚠️ "Alleen slapende groepen" en niet "geen enkele actieve groep". Wie in geen
 *    enkele groep zit, hoort zijn nudge gewoon te krijgen — solo werken mag, en
 *    dan is er niets dat slaapt.
 */
async function alleenSlapendeGroepen(db: Db, userId: string): Promise<boolean> {
  const { data } = await db
    .from('group_members')
    .select('groups!inner(status)')
    .eq('user_id', userId)
    .eq('status', 'active');

  const groepen = (data ?? []) as unknown as { groups: { status: string } | null }[];
  if (groepen.length === 0) return false;

  return groepen.every((g) => g.groups?.status === 'sleeping');
}

async function alVerstuurd(
  db: Db,
  userId: string,
  kind: Melding,
  datum: string,
  refId: string | null,
): Promise<boolean> {
  let vraag = db
    .from('notifications_sent')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('kind', kind);

  vraag = refId === null ? vraag.eq('local_date', datum).is('ref_id', null) : vraag.eq('ref_id', refId);

  const { count } = await vraag;
  return (count ?? 0) > 0;
}

/**
 * Voltooiingen die op het oordeel van deze gebruiker wachten.
 *
 * ⚠️ Via `te_beoordelen_voor()` (migratie 0054) en **niet** via
 *    `openstaande_beoordelingen()`. Die laatste is geen SECURITY DEFINER en
 *    leunt op de RLS van de aanroeper; deze job draait als `service_role` en
 *    zou daarmee élke openstaande voltooiing in het hele project terugkrijgen.
 *    Een melding daarop baseren betekent iedereen een bericht sturen over de
 *    week van een wildvreemde. De autorisatiegrens staat nu in de functie zelf.
 */
async function openBeoordelingen(
  db: Db,
  userId: string,
): Promise<{ completionId: string; naam: string }[]> {
  const { data, error } = await db.rpc('te_beoordelen_voor', { p_user_id: userId });

  if (error) {
    console.error(`te beoordelen ophalen mislukte voor een gebruiker: ${error.message}`);
    return [];
  }

  const gevonden = (data ?? []) as unknown as {
    completion_id: string;
    owner_name: string | null;
  }[];

  return gevonden.map((r) => ({ completionId: r.completion_id, naam: r.owner_name ?? '' }));
}

/** Hoort deze gebruiker nu een porpush te krijgen, via `porpush_voor()` (0380)? Bij een fout: nee. */
async function porpushVoor(db: Db, userId: string, lokaleDatum: string): Promise<boolean> {
  const { data, error } = await (db as unknown as {
    rpc: (n: string, a: object) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc('porpush_voor', { p_user_id: userId, p_lokale_datum: lokaleDatum });

  if (error) {
    console.error(`porpush opvragen mislukte voor een gebruiker: ${error.message}`);
    return false;
  }
  return data === true;
}

/** Groepen met positief nieuws voor deze gebruiker, via `groepsdigest_voor()` (0310). */
async function groepenMetNieuws(
  db: Db,
  userId: string,
  lokaleDatum: string,
): Promise<{ groupId: string; groepsnaam: string }[]> {
  const { data, error } = await (db as unknown as {
    rpc: (n: string, a: object) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc('groepsdigest_voor', { p_user_id: userId, p_lokale_datum: lokaleDatum });

  if (error) {
    console.error(`groepsnieuws ophalen mislukte voor een gebruiker: ${error.message}`);
    return [];
  }

  return ((data ?? []) as { group_id: string; groepsnaam: string }[]).map((r) => ({
    groupId: r.group_id,
    groepsnaam: r.groepsnaam,
  }));
}

/** Groepen met positief nieuws in dit etmaal, nieuwste eerst, via `groepssamenvatting_voor()` (0381). */
async function groepenVoorSamenvatting(
  db: Db,
  userId: string,
  etmaal: { readonly van: Date; readonly tot: Date },
): Promise<{ groupId: string; groepsnaam: string }[]> {
  const { data, error } = await (db as unknown as {
    rpc: (n: string, a: object) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc('groepssamenvatting_voor', {
    p_user_id: userId,
    p_van: etmaal.van.toISOString(),
    p_tot: etmaal.tot.toISOString(),
  });

  if (error) {
    console.error(`groepssamenvatting ophalen mislukte voor een gebruiker: ${error.message}`);
    return [];
  }

  return ((data ?? []) as { group_id: string; groepsnaam: string }[]).map((r) => ({
    groupId: r.group_id,
    groepsnaam: r.groepsnaam,
  }));
}

/** Goedkeuringen op je eigen weken van de afgelopen dag. */
async function verseGoedkeuringen(
  db: Db,
  userId: string,
): Promise<{ approvalId: string; naam: string }[]> {
  const sinds = new Date(Date.now() - 26 * 3_600_000).toISOString();

  const { data, error } = await db
    .from('completion_approvals')
    .select('id, approver_id, subject_id, status, created_at')
    .eq('subject_id', userId)
    .eq('status', 'approved')
    .gte('created_at', sinds)
    .limit(20);

  if (error) {
    console.error(`goedkeuringen ophalen mislukte voor een gebruiker: ${error.message}`);
    return [];
  }

  return ((data ?? []) as { id: string }[]).map((r) => ({ approvalId: r.id, naam: '' }));
}

/**
 * De verschuldigde straffen waarvan deze gebruiker de getuige is — QS8-298.
 *
 * ⚠️ Via `getuigenissen_voor()` (migratie 0178) en **niet** via `getuigenissen()`.
 *    Die laatste leest `auth.uid()` en is voor de app; deze job draait als
 *    `service_role` en heeft daar geen. Dezelfde reden waarom `openBeoordelingen`
 *    op `te_beoordelen_voor()` leunt en niet op `openstaande_beoordelingen()`:
 *    de autorisatiegrens hoort in de functie en niet in de aanroeper.
 */
async function openGetuigenissen(
  db: Db,
  userId: string,
): Promise<{ commitmentId: string; naam: string }[]> {
  const { data, error } = await db.rpc('getuigenissen_voor', { p_user_id: userId });

  if (error) {
    console.error(`getuigenissen ophalen mislukte voor een gebruiker: ${error.message}`);
    return [];
  }

  const gevonden = (data ?? []) as unknown as {
    commitment_id: string;
    eigenaar_naam: string | null;
  }[];

  return gevonden.map((r) => ({ commitmentId: r.commitment_id, naam: r.eigenaar_naam ?? '' }));
}

/**
 * De straffen waarvan deze persoon getuige is en die niet meer verschuldigd
 * zijn — QS8-321.
 *
 * ⚠️ **De grendel zit in de RPC en niet hier**, en dat is met opzet: alleen wie
 *    eerder een `commitment_witness`-melding kreeg, hoort de terugweg. Zonder
 *    die eis onthult dit een `set`-straf aan iemand voor wie die per
 *    domeinregel 11 niet bestaat. Zie `teruggedraaide_straffen_voor()` in 0293.
 */
async function openTeruggedraaid(
  db: Db,
  userId: string,
): Promise<{ commitmentId: string; naam: string }[]> {
  const { data, error } = await db.rpc('teruggedraaide_straffen_voor', { p_user_id: userId });

  if (error) {
    console.error(`teruggedraaide straffen ophalen mislukte voor een gebruiker: ${error.message}`);
    return [];
  }

  const gevonden = (data ?? []) as unknown as {
    commitment_id: string;
    eigenaar_naam: string | null;
  }[];

  return gevonden.map((r) => ({ commitmentId: r.commitment_id, naam: r.eigenaar_naam ?? '' }));
}

/**
 * Waar `ref_id` naar wijst — QS8-298.
 *
 * ⚠️ **Hier stond `'completion'` voor élke soort met een `ref_id`.** Voor
 *    `approval_request` klopt dat, voor `approval_received` wees het al naar de
 *    verkeerde tabel, en met `commitment_witness` erbij zou de rij zeggen dat
 *    een commitment-id een voltooiing is. Er is geen CHECK op
 *    `notifications_sent.ref_type` die dat vangt, en vandaag leest niets die
 *    kolom — dus niets werd er rood van. Precies de vorm waar regel 18 over
 *    gaat: de volgende die er een join op bouwt, krijgt het verkeerde id.
 */
function refTypeVoor(soort: Melding, refId: string | null): string | null {
  if (refId === null) return null;
  if (soort === 'approval_request') return 'completion';
  if (soort === 'approval_received') return 'approval';
  if (soort === 'commitment_witness') return 'commitment';
  if (soort === 'commitment_reverted') return 'commitment';
  if (soort === 'group_digest') return 'group';
  return null;
}

// ---------------------------------------------------------------------------
// Versturen
// ---------------------------------------------------------------------------

/**
 * De VAPID-sleutels uit de omgeving, of `null` als ze er niet zijn.
 *
 * ⚠️ Ontbreken ze, dan is dat geen storing maar de stand van vandaag: er is nog
 *    geen sleutelpaar gegenereerd. Native meldingen gaan gewoon door; web-tokens
 *    worden overgeslagen en dat wordt gemeld.
 */
function vapidUitOmgeving(): VapidSleutels | null {
  const publiek = Deno.env.get('EXPO_PUBLIC_VAPID_PUBLIC_KEY') ?? '';
  const prive = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const subject = Deno.env.get('VAPID_SUBJECT') ?? '';
  if (publiek === '' || prive === '' || subject === '') return null;
  return { publiek, prive, subject };
}

/**
 * Levert af bij de browserabonnementen van één gebruiker.
 *
 * ⚠️ Drie uitkomsten, drie handelingen, en alleen de eerste verwijdert hier:
 *
 *    - `weg` (404 of 410): het abonnement bestaat niet meer — de gebruiker heeft
 *      zijn toestemming ingetrokken of de browser opnieuw geïnstalleerd. Dat zegt
 *      de pushdienst, niet onze code, en de rij gaat meteen weg — binnen het
 *      plafond van `MAX_WISSEN_PER_RUN` voor `weg` (`ongeldig` heeft een eigen).
 *    - `ongeldig` (QS8-690): het abonnement zelf is niet te versleutelen. Dat
 *      oordeel komt van onze eigen code en wordt hier alleen **genoteerd**; of
 *      de rij weggaat beslist `ruimOngeldigeOp()` aan het eind van de run, achter
 *      de stroomonderbreker van `opruimbesluit()`.
 *    - `mislukt`: alles daarbuiten, ook een kapotte VAPID-sleutel of een
 *      runtime die WebCrypto kwijt is. De rij blijft staan: een storing van dit
 *      moment mag geen dataverlies worden.
 *
 *    De beslissingen staan onder test in
 *    `src/modules/notifications/webpush-verzenden.test.ts`, de naad hier in
 *    `tests/beloftes/notificaties-binnen-de-wandklok.test.ts`.
 */
async function stuurWeb(
  db: Db,
  abonnementen: readonly Token[],
  verzending: {
    readonly bericht: Bericht;
    readonly soort: Melding;
    readonly sleutels: VapidSleutels;
    readonly nu: Date;
    readonly opruim: Opruimlijst;
  },
): Promise<number> {
  const { bericht, soort, sleutels, nu, opruim } = verzending;
  let bezorgd = 0;

  for (const rij of abonnementen) {
    if (rij.p256dh === null || rij.auth === null) {
      // De CHECK uit 0062 sluit dit uit; belandt het hier tóch, dan is de rij
      // stuk en niet het abonnement.
      console.error('web-token zonder sleutels overgeslagen');
      continue;
    }

    const doel: WebPushDoel = { endpoint: rij.token, p256dh: rij.p256dh, auth: rij.auth };
    // ⚠️ Deze run al `weg` (404/410): niet opnieuw versturen, wissen of tellen.
    //    `apparaten` is één keer per profiel gelezen en geldt voor al zijn
    //    meldingen; zonder deze regel kostte één verdwenen abonnement een plek
    //    van het plafond per melding (tweede batch-review op QS8-690).
    if (isWeg(opruim, doel)) continue;

    const uitkomst = await verstuurWebPush({
      doel,
      bericht: { titel: bericht.titel, body: bericht.body, pad: bericht.pad, soort },
      sleutels,
      nu,
      fetchImpl: fetch,
    });
    noteerUitkomst(opruim, doel, uitkomst);

    if (uitkomst.status === 'bezorgd') bezorgd += 1;
    else if (uitkomst.status === 'weg') {
      if (magWissen(opruim, 'weg')) await verwijderAbonnement(db, doel, 'verdwenen abonnement');
    }
    else if (uitkomst.status === 'mislukt') console.error(`web push mislukte: ${uitkomst.reden}`);
  }

  return bezorgd;
}

/**
 * Verwijdert precies dit abonnement: endpoint én sleutels.
 *
 * ⚠️ **Op alle drie de kolommen, niet alleen op `token`** (batch-review
 *    17-11-2026). Tussen het lezen in `apparatenVan()` en deze `delete` kan de
 *    browser zich opnieuw geabonneerd hebben op hetzelfde endpoint, met nieuwe
 *    sleutels — `registreer_push_token()` werkt de rij dan bij. Op `token` alleen
 *    wist deze regel dat verse abonnement om het oordeel over het oude.
 */
async function verwijderAbonnement(db: Db, doel: WebPushDoel, wat: string): Promise<void> {
  const { error } = await db
    .from('push_tokens')
    .delete()
    .eq('token', doel.endpoint)
    .eq('p256dh', doel.p256dh)
    .eq('auth', doel.auth);
  if (error) console.error(`${wat} opruimen mislukte: ${error.message}`);
}

/**
 * Ruimt aan het eind van de run de ongeldige abonnementen op — of niets, als de
 * stroomonderbreker gesprongen is — en meldt wat het plafond tegenhield.
 *
 * ⚠️ Ook na een afgekapte run (`volledig: false`): het besluit gaat over wat de
 *    run gezien heeft, en de onderbreker telt alleen dat.
 */
async function ruimOngeldigeOp(db: Db, opruim: Opruimlijst): Promise<void> {
  const { verwijder, onderbroken } = opruimbesluit(opruim);

  if (onderbroken) {
    console.error(
      `alle ${opruim.getoetst.size} getoetste web-abonnementen van deze run waren ongeldig; niets opgeruimd`,
    );
    // ⚠️ **Pas vanaf `ALARM_VANAF` naar Sentry** (code-critic op het herstel). Een
    //    run die één of twee web-meldingen verstuurt en toevallig alleen kapotte
    //    rijen treft, is gezond; een alarm dat daarop afgaat leer je negeren, en
    //    dit is het enige alarm voor een toets die álles afkeurt.
    if (opruim.getoetst.size >= ALARM_VANAF) {
      await meld(new Error('elk web-abonnement ongeldig'), 'notificaties.opruimen', {
        code: 'webpush_alles_ongeldig',
        count: opruim.kandidaten.size,
      });
    }
  }

  for (const { doel, reden } of verwijder) {
    if (!magWissen(opruim, 'ongeldig')) continue;
    console.error(`ongeldig abonnement opgeruimd: ${reden}`);
    await verwijderAbonnement(db, doel, 'ongeldig abonnement');
  }

  await meldPlafond(opruim);
}

/**
 * Meldt wat het plafond tegenhield, met een eigen code per bron.
 *
 * ⚠️ **Twee codes, twee foutmeldingen en twee plafonds** (tweede en derde
 *    batch-review). Het plafond is bij een gedeeltelijk kapotte toets de énige
 *    rem, en `webpush_wisplafond_ongeldig` dan het enige signaal. Normaal
 *    verloop (`weg`) mag dat signaal niet overstemmen en ook niet veroorzaken:
 *    `weg` heeft daarom een eigen plafond (`magWissen(opruim, 'weg')`), en
 *    `_ongeldig` telt alleen wat `ongeldig` zelf opmaakte. Een eigen code alleen
 *    was niet genoeg: met een gedeelde teller ging `_ongeldig` af na drie gewone
 *    404/410's.
 */
async function meldPlafond(opruim: Opruimlijst): Promise<void> {
  for (const bron of ['weg', 'ongeldig'] as const) {
    const aantal = opruim.tegengehouden[bron];
    if (aantal === 0) continue;
    console.error(`${aantal} web-abonnement(en) (${bron}) niet gewist: plafond van ${MAX_WISSEN_PER_RUN} per run`);
    // ⚠️ **Een eigen foutmelding per bron, en niet alleen een eigen `code`.**
    //    Sentry groepeert op de melding; de `code` gaat in `extra` en maakt geen
    //    eigen issue (security-review, derde ronde). Met één melding landde een
    //    `_ongeldig` in het issue dat `_weg` al lang als routine had laten zien.
    await meld(new Error(`wisplafond bereikt (${bron})`), 'notificaties.opruimen', {
      code: `webpush_wisplafond_${bron}`,
      count: aantal,
    });
  }
}

/**
 * De native helft: één verzoek aan Expo voor alle toestellen van deze gebruiker.
 *
 * @returns hoeveel adressen er bereikt zijn — nul of alle, want Expo neemt de
 *   hele batch aan of geen.
 */
async function stuurExpo(
  userId: string,
  apparaten: readonly Token[],
  soort: Melding,
  bericht: Bericht,
): Promise<number> {
  const berichten = apparaten.map((t) => ({
    to: t.token,
    title: bericht.titel,
    body: bericht.body,
    // De diepe link. `expo-router` leest dit uit `data.pad`.
    data: { pad: bericht.pad, soort },
    sound: 'default',
    // Een por van gisteren hoort niet alsnog te bellen op een toestel dat uit stond (besluit 6, QS8-976). Zes uur,
    // zoals web push. De andere soorten houden Expo's standaard.
    ...(soort === 'por_received' ? { ttl: 6 * 60 * 60 } : {}),
  }));

  try {
    const antwoord = await fetch(EXPO_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(berichten),
      // CLAUDE.md coderegel 14: elke externe call heeft een timeout.
      signal: AbortSignal.timeout(15_000),
    });

    if (!antwoord.ok) {
      console.error(`Expo gaf HTTP ${antwoord.status} voor een gebruiker`);
      return 0;
    }

    return apparaten.length;
  } catch (fout) {
    console.error(
      `versturen mislukte voor een gebruiker: ${fout instanceof Error ? fout.message : String(fout)}`,
    );
    // ⚠️ Dit is de stap die de keten van EPIC 11 afmaakt. Valt hij om, dan komt
    //    er geen enkele melding aan en is er verder geen enkel signaal.
    await meld(fout, 'notificaties.versturen', { code: 'versturen_mislukt', userId });
    return 0;
  }
}

/**
 * Stuurt naar elk geregistreerd apparaat en legt vast dát er gestuurd is.
 *
 * ⚠️ **Twee bestemmingen sinds 25-08-2026.** Een native token gaat naar Expo, een
 *    browserabonnement rechtstreeks naar de pushdienst van die browser, met een
 *    versleutelde payload en een VAPID-kop. Tot die datum kende deze functie er
 *    één, en een webabonnement — dat een endpoint-URL ís — ging dus naar Expo,
 *    dat er niets mee kan. De crypto stond er, de sleutels stonden in
 *    `.env.example`, de service worker was geregistreerd; alleen deze schakel
 *    ontbrak, en er was daardoor niets kapot om rood van te worden.
 *
 * ⚠️ De rij in `notifications_sent` wordt **vóór** het versturen geschreven, en
 *    dat is een bewuste ruil. Andersom levert een crash tussen versturen en
 *    vastleggen een tweede melding op bij de volgende run; zo levert een
 *    mislukte verzending hooguit een gemiste melding op. Een dubbele push is
 *    vervelender dan een gemiste — en de unieke index is de grendel die deze
 *    volgorde pas betrouwbaar maakt.
 *
 * ⚠️ **Maar een ronde waarin níéts is aangekomen, haalt die rij weer weg.** Zonder
 *    dat staat er een permanent "verstuurd" voor een melding die nooit bezorgd
 *    is, en zorgt precies die dedupe-index dat hij ook nooit meer geprobeerd
 *    wordt. Deelt de aflevering zich — native gelukt, web mislukt — dan blijft de
 *    rij staan: er ís dan iemand bereikt, en opnieuw sturen zou een dubbele
 *    melding zijn.
 */
/**
 * Wat er met één melding gebeurd is.
 *
 * ⚠️ **Drie standen en geen `boolean`, en dat is niet cosmetisch.** `false`
 *    betekende "mislukt"; met een schakelaar erbij zou het "mislukt óf bewust
 *    onderdrukt" gaan betekenen, en dan is er geen enkele plek meer waar je kunt
 *    zien dat het mechanisme zijn werk doet. Een job heeft geen scherm — dit
 *    onderscheid ís zijn tegenhanger van onwrikbare regel 16.
 */
type Verzendstand = 'verstuurd' | 'onderdrukt' | 'mislukt';

async function stuur(
  db: Db,
  opdracht: {
    userId: string;
    apparaten: readonly Token[];
    soort: Melding;
    /**
     * De tekst, of een functie die hem maakt.
     *
     * ⚠️⚠️ **Een functie, want de heldenstem heeft een bijwerking** — QS8-475.
     *    `metHeldenstem()` schrijft een rij in `hero_appearances`, en als
     *    argument van deze functie draait dat vóór de poort hieronder. Gevolg:
     *    iemand die de soort uitzette of in zijn stille uren zit, krijgt geen
     *    melding maar kríjgt wel een verschijning — de quote staat de volgende
     *    ochtend op zijn scherm, en de dagregel is opgebruikt door een bericht
     *    dat nooit kwam.
     *
     *    Dat is woordelijk de fout waar de kop hieronder al voor waarschuwde,
     *    maar dan op een tweede tabel. Gevonden in de security-review op
     *    QS8-475.
     */
    bericht: Bericht | (() => Promise<Bericht>);
    lokaleDatum: string;
    refId: string | null;
    nu: Date;
    voorkeuren: Meldingsvoorkeuren;
    inStilte: boolean;
    opruim: Opruimlijst;
  },
): Promise<Verzendstand> {
  // ⚠️⚠️ **Het keelpunt, en het staat vóór de rij in `notifications_sent`.**
  //    Alle vijf de soorten gaan hier langs; een zesde kan er niet omheen zonder
  //    deze functie te omzeilen, en dat bewaakt
  //    `tests/beloftes/elke-soort-passeert-de-poort.test.ts`.
  //
  // ⚠️ **Vóór de insert en niet erna, en dat verschil is dataverlies.** Wordt de
  //    rij wél geschreven en de melding niet verstuurd, dan is de ontdubbeling
  //    verbruikt: zet de gebruiker de soort later weer aan, dan komt die melding
  //    nooit meer. Nu blijft de rij weg en probeert de volgende ronde opnieuw —
  //    en de queries erboven leveren alleen wat nog openstaat, dus er ontstaat
  //    geen stapel oude meldingen.
  const reden = meldingPoortReden(opdracht.soort, opdracht.voorkeuren, opdracht.inStilte);
  if (reden !== null) return 'onderdrukt';

  // ⚠️ **Pas hier de tekst maken.** Zie de toelichting bij `bericht` hierboven:
  //    alles met een bijwerking hoort ná de poort, niet ervoor.
  const bericht =
    typeof opdracht.bericht === 'function' ? await opdracht.bericht() : opdracht.bericht;

  const { data: logRij, error: logFout } = await db
    .from('notifications_sent')
    .insert({
      user_id: opdracht.userId,
      kind: opdracht.soort,
      local_date: opdracht.lokaleDatum,
      ref_type: refTypeVoor(opdracht.soort, opdracht.refId),
      ref_id: opdracht.refId,
    })
    .select('id')
    .single();

  if (logFout) {
    // Een unieke-indexfout betekent dat een andere run hem al gestuurd heeft.
    // Dat is geen storing maar precies waar die index voor is.
    if (logFout.code !== '23505') {
      console.error(`melding vastleggen mislukte voor een gebruiker: ${logFout.message}`);
    }
    return 'mislukt';
  }

  const web = opdracht.apparaten.filter((t) => t.platform === 'web');
  const native = opdracht.apparaten.filter((t) => t.platform !== 'web');

  let bezorgd = 0;

  if (native.length > 0) {
    bezorgd += await stuurExpo(opdracht.userId, native, opdracht.soort, bericht);
  }

  if (web.length > 0) {
    const sleutels = vapidUitOmgeving();
    if (sleutels === null) {
      console.error('VAPID-sleutels ontbreken; web-abonnementen overgeslagen');
    } else {
      bezorgd += await stuurWeb(db, web, { bericht, soort: opdracht.soort, sleutels, nu: opdracht.nu, opruim: opdracht.opruim });
    }
  }

  if (bezorgd === 0) {
    // Niets aangekomen. De rij weer weg, zodat de volgende ronde het opnieuw mag
    // proberen in plaats van hem als verstuurd te beschouwen.
    const { error } = await db
      .from('notifications_sent')
      .delete()
      .eq('id', (logRij as { id: string }).id);
    if (error) {
      console.error(
        `mislukte melding kon niet teruggedraaid worden voor een gebruiker: ${error.message}`,
      );
    }
    return 'mislukt';
  }

  return 'verstuurd';
}
