#!/usr/bin/env node
/**
 * pinuitzonderingen-controle — wie mag er langs `guard_group_update()`?
 *
 * ⚠️ **De bevinding van 16-08 vroeg of een beveiligingsbeslissing op een rolnaam
 *    mag leunen, en op 25-08-2026 is dat gemeten in plaats van beredeneerd.**
 *    `guard_group_update()` pint de uitnodigingscode, de oprichter, de status,
 *    de slaapstand en de zichtbaarheid van een groep vast, en stapt opzij zodra
 *    `current_user not in ('authenticated', 'anon')`. Dat werkt omdat PostgREST
 *    van rol wisselt — maar het betekent óók dat élke `SECURITY DEFINER`-functie
 *    die een client mag aanroepen langs die pin komt, want die draait als zijn
 *    eigenaar.
 *
 *    De vraag was of dat een gat is. Het antwoord: nee, maar alleen zolang
 *    iemand de lijst kent — een groep archiveren, toetreden, de code roteren,
 *    de code intrekken en de zichtbaarheid of ontdekbaarheid omzetten móéten
 *    die kolommen kunnen wijzigen. De volgende die er ooit bijkomt erft de
 *    uitzondering zonder dat iemand het merkt, en dát is wat dit script
 *    tegenhoudt.
 *
 * ⚠️⚠️ **"Er zijn er vijf" stond hier tot 02-09-2026, en dat klopte niet meer —
 *    het waren er acht, en dit script zag er zes.** Twee van de gemiste
 *    functies zijn `SECURITY DEFINER`-**triggerfuncties** (`wek_groep`,
 *    `wek_groep_via_review`): die hebben geen EXECUTE-recht voor
 *    `authenticated` nodig, want een trigger vuurt zonder — dus de vraag die op
 *    dat recht scopete, zag ze niet. Een client die een bericht plaatst, vuurt
 *    ze wél, en ze schrijven `groups.status` en `last_activity_at`.
 *
 *    Er lekte niets (hardgecodeerde waarden, en de rij komt uit `new.group_id`
 *    die door de INSERT-policy van de brontabel begrensd is), maar dit register
 *    bestaat om precies één ding te beloven en die belofte had een gat.
 *    **Een telling die in een commentaar staat, veroudert; laat het script hem
 *    uitrekenen.** Daarom staat het getal hier niet meer.
 *
 * ⚠️ **Waarom geen herbouw naar een expliciete vlag.** Het alternatief is de
 *    kolommen onvoorwaardelijk pinnen en die functies een sessievlag laten
 *    zetten. Dat draait de standaard om — uitzondering per statement in plaats
 *    van per rol — en dat is netter. Maar het raakt acht beveiligingsfuncties
 *    die vandaag correct zijn, en een functie die de vlag vergeet faalt stíl:
 *    zijn wijziging wordt teruggedraaid zonder fout. Dat is een slechtere ruil
 *    dan een register. Komt er ooit een zesde uitzondering bij, dan is dát het
 *    moment om die afweging opnieuw te maken.
 *
 * ⚠️⚠️ **Eén argument uit die afweging is op 07-09-2026 vervallen, en dat hoort
 *    hier te staan voordat iemand hem overneemt.** "Een functie die de vlag
 *    vergeet faalt stíl" gold omdat de pin-triggers zwegen. Migratie 0187
 *    (QS8-314) laat `guard_group_member_update()` wérpen in plaats van stil
 *    terugzetten, en gebruikte daarbij zelf zo'n vlag.
 *
 * ⚠️ **Dat voorbeeld is met 0204 vervallen en het argument niet** (QS8-325). De
 *    vlag was `app.hervat_lidmaatschap`, voor de overgang `paused → active`; die
 *    stand bestaat niet meer, dus de vlag en de twee tests die hem ijkten zijn
 *    weg. Wat blijft is dat de trigger wérpt — dát was het argument. Levende
 *    voorbeelden van hetzelfde patroon staan in `sleutelzetters()`:
 *    `app.heropent_groep` (0153) en de drie sleutels van 0199.
 *
 *    De ruil is dus niet meer "register versus stille fout" maar "register
 *    versus hoorbare fout", en dat is een andere som. Hij is hier niet gemaakt:
 *    `guard_group_update()` zwijgt nog steeds en dit register bewaakt hem nog
 *    steeds. Wie die herbouw ooit oppakt, begint bij deze alinea en niet bij de
 *    vorige.
 *
 * ⚠️ Twee latere pin-triggers — `guard_group_member_update()` en
 *    `archief_blijft_archief()` — gelden voor élke rol en kennen de
 *    `current_user`-uitzondering van dit script niet. Dát patroon heeft zich dus
 *    niet verspreid, en dat is de reden dat dit script maar over één trigger
 *    gaat.
 *
 * ⚠️⚠️ **Maar het vlagpatroon wél, en sinds 07-09-2026 naar een tweede trigger.**
 *    `archief_blijft_archief()` had er al één (`app.heropent_groep`, 0153) en
 *    `guard_group_member_update()` heeft er sinds 0187 ook één
 *    (`app.hervat_lidmaatschap`, QS8-314). Geen van beide leunt op een rolnaam —
 *    het zijn genoemde sessie-instellingen voor één genoemde overgang — maar wie
 *    hierboven leest "het patroon heeft zich niet verspreid" en daar "er is maar
 *    één ontsnappingsroute" van maakt, heeft het mis. De teller over allebei die
 *    sleutels is `sleutelzetters()`, uitgebreid in 0187.
 */

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { psqlArgumenten, verbindingsmelding } from './psql.mjs';

/**
 * De functies die met opzet langs `guard_group_update()` mogen, met de reden.
 *
 * ⚠️ Alleen `SECURITY DEFINER`-functies die een client mag aanroepen staan hier.
 *    Een functie die alleen `service_role` mag aanroepen (de rollover, de
 *    slaapstand) is geen clientoppervlak en hoort er niet in.
 */
export const REGISTER = new Map([
  [
    'nodig_uit_voor_groep',
    'Raakt geen van de gepinde kolommen: zet alleen `ooit_vindbaar` aan en `klassement_aan` uit (0442, QS8-1065), zodat de ' +
      'groep na een uitnodiging vanaf een profiel beschermd blijft. Elk actief lid mag dat, na bevestiging.',
  ],
  [
    'heropen_groep',
    'Zet `status` van `archived` terug naar `active` (0153, QS8-217) — de ' +
      'tegenhanger van `archiveer_groep` en met dezelfde eisen: een actieve ' +
      'beheerder plus een expliciete bevestiging. ⚠️ Hij komt bovendien langs een ' +
      'tweede slot dat de andere functies hier niet hebben: de trigger ' +
      '`archief_blijft_archief()` pint een archief voor élke rol vast, en laat ' +
      'deze ene transitie alleen door als `app.heropent_groep` het id van precies ' +
      'die groep draagt. Die instelling zet niemand anders.',
  ],
  [
    'archiveer_organisatie',
    'Zet `status` op `archived` voor elk team van de organisatie (QS8-880, V1). Dezelfde eisen als ' +
      '`archiveer_groep`, maar op organisatieniveau: een actieve organisatiebeheerder plus een expliciete ' +
      'bevestiging (0364). De weg terug houdt `archief_blijft_archief()` dicht voor een team van een ' +
      'gearchiveerde organisatie (V4).',
  ],
  [
    'archiveer_lege_groep',
    'Zet `status` op `archived` zodra een groep geen lid meer heeft met een status anders dan `inactive` (0439, ' +
      'QS8-1077, besluit Quinten). AFTER DELETE OR UPDATE OF status-trigger op `group_members`, dus geen ' +
      'EXECUTE-recht nodig; een client vuurt hem bij vertrekken of zijn account opzeggen. `archiveer_groep` kan het ' +
      'niet: die eist een actieve beheerder, en die is er per definitie niet meer. De waarde is hardgecodeerd, de ' +
      'rij komt uit `old.group_id`, en de functie zet alleen de richting naar het archief, nooit terug. Bewaakt ' +
      'door `tests/rls/lege-groep-archief.test.ts`.',
  ],
  [
    'archiveer_groep',
    'Zet `status` op `archived`. Dat ís de pinned kolom, en de functie eist een ' +
      'actieve beheerder plus een expliciete bevestiging (0092).',
  ],
  [
    'join_group_with_code',
    'Werkt `last_activity_at` bij en wekt een slapende groep. Beide staan op de ' +
      'pin-lijst; de functie toetst de code, de limiet en de groepsgrootte zelf.',
  ],
  [
    'rotate_invite_code',
    'Vervangt `invite_code` — de enige bedoelde route daarnaartoe. Zonder deze ' +
      'uitzondering zou een gecompromitteerde code niet te vervangen zijn.',
  ],
  [
    'set_invite_revoked',
    'Zet `invite_revoked`. Zelfde reden: intrekken moet kunnen, en alleen hier.',
  ],
  [
    'wek_groep',
    'Zet een slapende groep terug op `active` en werkt `last_activity_at` bij, ' +
      'als AFTER INSERT-trigger op `chat_messages`, `week_reviews` en ' +
      '`chain_links`. ⚠️ **Deze en de volgende stonden hier tot 02-09 niet in, ' +
      'en dat was een gat in dit register en niet in het schema** (QS8-264): ' +
      'een definer-triggerfunctie heeft geen EXECUTE-recht voor ' +
      '`authenticated` nodig, dus de oude vraag zag hem niet — terwijl een ' +
      'client die een bericht plaatst hem wél vuurt. De waarden zijn ' +
      'hardgecodeerd (`active`, `now()`) en de rij komt uit `new.group_id`, ' +
      'die door `is_group_member()` in de INSERT-policy van elke brontabel ' +
      'begrensd is.',
  ],
  [
    'wek_groep_via_review',
    'Idem, als AFTER INSERT-trigger op `week_review_replies`. Zelfde ' +
      'hardgecodeerde waarden en dezelfde begrenzing op de brontabel.',
  ],
  [
    'zet_groepsgoedkeuring',
    'Zet alleen `goedkeuring_verplicht` (0387, QS8-926) en raakt geen van de gepinde kolommen aan. Actieve beheerder, ' +
      'bevestiging, een rij in `group_events` en een systeembericht; nooit een teamgroep, automatisch gevormde, vindbare of ' +
      'gearchiveerde groep; bewaakt door `tests/rls/goedkeuring-zet.test.ts`.',
  ],
  [
    'zet_groepsklassement',
    'Zet alleen `klassement_aan` (0336, QS8-666, A57) en raakt geen van de gepinde kolommen aan. Actieve beheerder, ' +
      'bevestiging, een rij in `group_events` en een systeembericht; bewaakt door `tests/rls/klassement-zet.test.ts`.',
  ],
  [
    'zet_groepszichtbaarheid',
    'Zet `zichtbaarheid` (besluit A41). De zwaarste van het register — actieve ' +
      'beheerder, expliciete bevestiging, een rij in `group_events`, een ' +
      'systeembericht en een rem van 24 uur (0076).',
  ],
  [
    'zet_huddledag',
    'Zet `huddle_day` (QS8-360, migratie 0208). Zelfde vorm en zelfde reden als ' +
      'de twee regels hieronder: de kolom heeft géén kolomgrant meer en wordt ' +
      'door `guard_group_update()` teruggezet, dus dit is de enige route — en ' +
      'die toetst zelf op actieve beheerder, vergrendelt de groepsrij en ' +
      'weegt beide periodestarts. ⚠️ Hij raakt de gepinde kolommen niet aan.',
  ],
  [
    'zet_groepsontdekbaarheid',
    'Zet `ontdekbaar` (QS8-231, migratie 0144). Zelfde vorm en zelfde reden ' +
      'als de regel hierboven: de kolom heeft géén kolomgrant en wordt door ' +
      '`guard_group_update()` teruggezet, dus dit is de enige route — en die ' +
      'toetst zelf op actieve beheerder en expliciete bevestiging, schrijft ' +
      'een rij in `group_events` en plaatst een systeembericht. ⚠️ Hij raakt ' +
      'de gepinde kolommen niet aan; hij *leest* `zichtbaarheid` om te ' +
      'weigeren als de groep open is.',
  ],
]);

/**
 * ⚠️ **De SQL kiest niet meer wie er schrijft; die vraag is naar JavaScript
 *    verhuisd.** Hier stond één regex over `pg_get_functiondef()`, en die leest
 *    de definitie inclusief commentaar. Op 27-08-2026 sloeg hij aan op een zin
 *    die uitlegde wat een functie juist **niet** doet, en de reparatie was toen
 *    de zin herschrijven in plaats van de code.
 *
 *    De valse positief was daarbij het kleine probleem. Het grote was dat
 *    niemand wist hoeveel valse negatieven eronder zaten: een `with`-clausule,
 *    een `execute`, `update only groups` of een aanhalingsteken kwam er ongezien
 *    langs — en dit script bewaakt de pin op de gevoeligste tabel die er is.
 *
 *    Een heuristiek in SQL kun je niet voeden. `schrijftNaarGroups()` hieronder
 *    wél, en `tests/scripts/pinuitzonderingen-controle.test.ts` biedt hem elke
 *    vorm los aan — de vormen die hij moet vinden én de vormen die hij met rust
 *    moet laten. Dezelfde reparatie als bij `tekst:controle` na QS8-115.
 *
 * ⚠️ Het scheidingsteken is `\x02`, en geen `|` of tab: een functiedefinitie
 *    bevat allebei. Het is een stuurteken dat in geen enkele definitie voorkomt.
 */
const VRAAG = `
select p.proname || chr(2) || replace(pg_get_functiondef(p.oid), chr(10), chr(1))
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
  and (
    -- (a) een functie die een client zélf mag aanroepen
    has_function_privilege('authenticated', p.oid, 'EXECUTE')
    -- (b) een definer-functie die aan een trigger hangt. ⚠️ Hier zat het gat:
    --     zo'n functie hééft geen EXECUTE-recht voor \`authenticated\` nodig —
    --     een trigger vuurt zonder — dus (a) zag hem niet. Een client die een
    --     bericht plaatst, vuurt hem wél. Gemeten op 02-09-2026:
    --     \`wek_groep\` en \`wek_groep_via_review\` schrijven allebei
    --     \`groups.status\` en \`last_activity_at\` en stonden niet in het
    --     register.
    or exists (
      select 1 from pg_trigger t
      where t.tgfoid = p.oid and not t.tgisinternal
    )
  )
order by p.proname;
`;

/**
 * Haalt commentaar uit een functiedefinitie.
 *
 * ⚠️ Alleen commentaar, en met opzet géén stringliteralen. Een functie die
 *    `execute 'update groups set ...'` doet, schrijft écht naar `groups`; die
 *    string wegpoetsen zou juist de gevaarlijkste vorm onzichtbaar maken. Een
 *    foutmelding waarin toevallig "update groups" staat, levert dan een valse
 *    positief op — en die kant is bij een beveiligingscontrole de goede kant om
 *    op te leunen.
 */
export function zonderCommentaar(definitie) {
  return definitie
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');
}

/**
 * Schrijft deze functiedefinitie naar `groups`?
 *
 * ⚠️ De vormen die meetellen staan in de test, niet hier in een zin. Wat de
 *    regex doet: `update`, dan optioneel `only`, dan optioneel een schema, dan
 *    `groups` — met of zonder aanhalingstekens, en met willekeurige witruimte
 *    ertussen. `\b` sluit `groups_backup` en `group_members` uit.
 */
export function schrijftNaarGroups(definitie) {
  return /\bupdate\s+(only\s+)?("?public"?\s*\.\s*)?"?groups"?\b/i.test(
    zonderCommentaar(definitie),
  );
}

/** De trigger die de uitzondering maakt. Verdwijnt hij, dan klopt dit script niet meer. */
const VRAAG_TRIGGER = `
select case when pg_get_functiondef(p.oid) ~ 'current_user' then 'ja' else 'nee' end
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'guard_group_update';
`;

export function ontleed(uitvoer) {
  return uitvoer.split('\n').map((r) => r.trim()).filter((r) => r.length > 0);
}

/**
 * Uit de ruwe psql-uitvoer: de namen van de functies die naar `groups` schrijven.
 *
 * ⚠️ De nieuwe regels zijn door de SQL op `\x01` gezet zodat één functie één
 *    regel blijft; hier gaan ze terug, want `--`-commentaar loopt tot het einde
 *    van een regel en zonder die nieuwe regels slokt het de rest van de functie op.
 */
export function schrijvers(uitvoer) {
  const gevonden = [];

  for (const regel of ontleed(uitvoer)) {
    const grens = regel.indexOf('\u0002');
    if (grens === -1) continue;

    const naam = regel.slice(0, grens);
    const definitie = regel.slice(grens + 1).replaceAll('\u0001', '\n');
    if (schrijftNaarGroups(definitie)) gevonden.push(naam);
  }

  return gevonden;
}

/**
 * Legt de gevonden schrijvers naast het register — tweezijdig.
 *
 * @param schrijvers functienamen, zoals `ontleed()` ze levert.
 */
export function beoordeel(schrijvers, register = REGISTER) {
  const gezien = new Set(schrijvers);
  return {
    onbekend: schrijvers.filter((f) => !register.has(f)),
    verdwenen: [...register.keys()].filter((f) => !gezien.has(f)),
  };
}

function psql(vraag) {
  return execFileSync('psql', psqlArgumenten(vraag), { encoding: 'utf8' });
}

function hoofd() {
  let gevonden;
  let leuntOpRol;
  try {
    gevonden = schrijvers(psql(VRAAG));
    leuntOpRol = ontleed(psql(VRAAG_TRIGGER))[0];
  } catch (fout) {
    console.error(
      verbindingsmelding({
        naam: 'pinuitzonderingen-controle',
        leest: 'Deze controle leest `pg_proc` en niet de migratiebestanden.',
        melding: fout instanceof Error ? fout.message : String(fout),
      }),
    );
    return 1;
  }

  if (leuntOpRol !== 'ja') {
    console.log(
      'pinuitzonderingen-controle: `guard_group_update()` leunt niet meer op een rolnaam.\n\n' +
        'Dat is goed nieuws en het maakt dit script overbodig — de uitzondering die het\n' +
        'bewaakte bestaat niet meer. Haal hem weg, samen met zijn register.',
    );
    return 0;
  }

  const { onbekend, verdwenen } = beoordeel(gevonden);

  if (onbekend.length > 0) {
    console.error(
      `✗ ${onbekend.length} functie(s) mogen langs \`guard_group_update()\` zonder reden:\n`,
    );
    for (const f of onbekend) console.error(`    ${f}()`);
    console.error(
      '\nEen SECURITY DEFINER-functie draait als zijn eigenaar, dus de pin op\n' +
        '`invite_code`, `created_by`, `status`, `last_activity_at` en `zichtbaarheid`\n' +
        'geldt daar niet. Kan deze functie die kolommen wijzigen, en hoort dat?\n' +
        'Zo ja: zet hem met de reden in REGISTER in scripts/pinuitzonderingen-controle.mjs.\n' +
        'Zo nee: laat hem de kolommen niet aanraken, of maak hem SECURITY INVOKER.',
    );
    return 1;
  }

  if (verdwenen.length > 0) {
    console.error(`✗ ${verdwenen.length} functie(s) in het register bestaan niet meer:\n`);
    for (const f of verdwenen) console.error(`    ${f}()`);
    console.error(
      '\nEen register dat achterloopt, geeft redenen voor code die weg is. Haal ze eruit.',
    );
    return 1;
  }

  console.log(
    `pinuitzonderingen-controle: ${gevonden.length} functies mogen langs de pin op \`groups\`, ` +
      'allemaal met een reden.',
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(hoofd());
