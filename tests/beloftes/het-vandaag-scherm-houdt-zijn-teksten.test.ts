import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from './roept-aan';

/**
 * Het Vandaag-scherm toont na de splitsing dezelfde tekstsleutels — QS8-748.
 *
 * ⚠️ **De belofte is "dezelfde tekst, andere bestanden", en dat is een eigenschap
 *    van het geheel.** `app/(tabs)/index.tsx` is gesplitst in
 *    `src/schermen/vandaag/`; een test die in het ene bestand naar één zin zoekt,
 *    verhuist niet mee (regel 18, vraag 4). Daarom legt dit bestand de
 *    **verzameling** vast die het scherm vóór de splitsing droeg, en leest hij
 *    alles terug wat het scherm nu is: het routebestand én de map eronder.
 *
 * ⚠️ De lijst is gemeten aan het bestand zoals het op `main` stond vóór dit issue
 *    (1505 regels): elke `t('…')` met een letterlijke sleutel. Sleutels die via
 *    een helper komen (`heldTekstSleutel`, `badgeLabels`, de bevestigingen) staan
 *    niet in dit bestand en zijn dus ook niet verhuisd.
 *
 * ⚠️ Wil je bewust een sleutel toevoegen of laten vervallen, pas dan deze lijst
 *    aan in dezelfde commit — dat is de handeling die het besluit zichtbaar maakt.
 */
const SLEUTELS_VOOR_DE_SPLITSING: readonly string[] = [
  'algemeen.laden',
  // Erbij in QS8-1065 (K07): wie je week bevestigde.
  'algemeen.oud_lid',
  'badge.blijven_staan',
  'badge.kop',
  // `badge.nog_geen` verviel met QS8-1062 (K27): zonder prestatie is er geen prestatieblok.
  'bevestigd.door',
  'bevestigd.titel',
  'bewijsfoto.gekozen',
  'bewijsfoto.knop',
  'bewijsfoto.vereist',
  'bewijsfoto.weghalen',
  'dagzet.alleen_ik',
  'dagzet.titel',
  'dagzet.uitleg',
  'dagzet.vandaag',
  'dagzet.vastleggen',
  'dagzet.voorbeeld',
  // `dagzet.zichtbaarheid`, `dagzet.zichtbaarheid_hint` en `dagzet.deel_groep` vervielen met QS8-956: de vraag is nu welke groep.
  'dagzet.wie_leest',
  'dashboard.week_van',
  'eenheid.dag',
  'getuigenis.afgehandeld',
  'getuigenis.titel',
  'getuigenis.uitleg',
  'getuigenis.van',
  'getuigenis.verschuldigd',
  'overzicht.open',
  'ritme.dagen_gehaald',
  // Erbij in QS8-991: een week met een vloer en zonder plafond.
  'ritme.dagen_zonder_plafond',
  'ritme.maak_ongedaan_label',
  'ritme.plafond_gehaald',
  'ritme.vink_af_label',
  'ritme.vloer_gehaald',
  'ritme.vloer_nog_niet',
  'vandaag.afronden',
  'vandaag.annuleren',
  'vandaag.antwoord_opnieuw',
  'vandaag.buddy_vraag',
  'vandaag.coulance_tekst',
  'vandaag.coulance_titel',
  'vandaag.eyebrow_deze',
  'vandaag.eyebrow_week',
  'vandaag.indienen',
  'vandaag.leeg_tekst',
  'vandaag.leeg_titel',
  'vandaag.meenemen_knop',
  'vandaag.meenemen_uitleg',
  'vandaag.niveau_hint',
  'vandaag.niveau_label',
  'vandaag.notitie_label',
  'vandaag.notitie_optioneel',
  'vandaag.notitie_verplicht',
  'vandaag.openstaand',
  'vandaag.opnieuw_indienen',
  'vandaag.plafond',
  'vandaag.reeks_telt_weken',
  'vandaag.stand',
  'vandaag.stand_leeg',
  'vandaag.titel',
  'vandaag.toevoegen_uitleg',
  'vandaag.vloer',
  'vandaag.week_afsluiten',
  'vandaag.weekdoel_toevoegen',
  'vandaag.weggooien',
  'vandaag.weggooien_label',
  'weekplan.ingeschoven_kop',
  'weekplan.ingeschoven_tekst',
  'weekstrook.dag',
  'weekstrook.dag_actief',
  'weekstrook.dag_rustig',
  'weekstrook.dag_vandaag',
  'weekstrook.fout',
  'weekstrook.leeg',
  'weekstrook.titel',
  'tellers.fout',
  'tellers.label_punten',
  'tellers.label_reeks',
  'tellers.label_vangnet',
  'tellers.onbekend',
  'tellers.punten',
  'tellers.punten_uitleg',
  'tellers.reeks',
  // ⚠️ `tellers.reeks_uitleg(_een)` en `tellers.vangnet_uitleg(_nul)` staan niet in
  //    deze lijst: ze komen uit een voorwaarde (`t(n === 1 ? 'a' : 'b')`) en de zeef
  //    hieronder ziet alleen een letterlijke sleutel direct na `t(`.
  'tellers.titel',
  'tellers.vangnet',
  'tellers.punten_laden',
  'tellers.label_vangnet_een',
  'tellers.label_vangnet_nul',
  'tellers.label_reeks_een',
  // QS8-805, bewust erbij: de kaart die de vragenlijst aanbiedt aan wie hem oversloeg.
  'vandaag.vragenlijst_kaart_titel',
  'vandaag.vragenlijst_kaart_tekst',
  'vandaag.vragenlijst_kaart_knop',
  'vandaag.vragenlijst_kaart_niet_nu',
  // QS8-930: de nachtuilvraag.
  'nachtuil.vraag_gisteren',
  'nachtuil.vraag_vorige_week',
  'nachtuil.toelichting',
  'nachtuil.ja_afvinken',
  'nachtuil.ja_afvinken_label',
  'nachtuil.afgevinkt',
  'nachtuil.afronden',
  'nachtuil.nee',
  'nachtuil.klaar',
  // QS8-915, bewust erbij: de eenmalige iPhone-uitleg "zet op je beginscherm".
  'installeren.ios_titel',
  'installeren.ios_sluit',
  'installeren.ios_stappen',
  // QS8-956, bewust erbij: welke groep een nieuwe Dagzet leest, en hem weer alleen voor jezelf maken.
  'dagzet.andere_groep',
  'dagzet.gedeeld_met',
  'dagzet.gedeeld_rust',
  'dagzet.geen_groep',
  'dagzet.keuze_blijft',
  'dagzet.keuze_laden',
  'dagzet.keuze_mislukt',
  'dagzet.keuze_opnieuw',
  'dagzet.nog_geen_keuze',
  'dagzet.toch_groep',
  'dagzet.uitleg_groep',
  // QS8-926, bewust erbij: de zin na het afronden in een groep zonder goedkeuring, uit wat de database teruggaf.
  'goedkeuring.telt_meteen',
  // QS8-1011, bewust erbij: het blok met je eerdere ingediende weken.
  'vandaag.wachtend',
  // QS8-1017, bewust erbij: de regel en de knop onder een week waar niemand meer kan goedkeuren.
  'vandaag.wachtend_zonder_buddy',
  'vandaag.wachtend_naar_doel',
  // QS8-962, bewust erbij: zelf een notitie of foto delen.
  'delen.dicht',
  'delen.eerst',
  'delen.geen_groep',
  'delen.geen_ja',
  'delen.gevoelig',
  'delen.kop',
  'delen.laden_mislukt',
  'delen.met',
  'delen.niet_bevestigd',
  'delen.niet_bevestigd_met_reden',
  'delen.niets',
  'delen.open',
  'delen.terug',
  'delen.uitleg',
  'delen.vooraf_mislukt',
  // QS8-1053, bewust erbij: tekst A onder een week die niet vanzelf goedgekeurd wordt (besluit Quinten 23-12-2026).
  'vandaag.wachtend_zonder_termijn',
  // QS8-1068, bewust erbij: K05 (de lege staat zonder een enkel doel) en K28 (één foutmelding bovenaan).
  'vandaag.eerste_titel',
  'vandaag.eerste_tekst',
  'vandaag.eerste_knop',
  'doelen.zelf_invullen',
  'vandaag.deel_mislukt',
  // QS8-1067, bewust erbij: de getuigenkaart vraagt om een vriendelijke herinnering (K25), en een plafond zonder buddy
  // wijst met één knop naar een groep (K24).
  'getuigenis.herinner',
  'weekdoel.delen_met_groep',
  // QS8-1062, bewust erbij: de drie zones, de huddledagkaart en het duwtje.
  'vandaag.zone_nu',
  'vandaag.zone_week',
  'vandaag.zone_meer',
  'vandaag.meer_open',
  'vandaag.meer_dicht',
  'vandaag.meer_leeg',
  'vandaag.huddle_kop',
  'vandaag.huddle_zin',
  'vandaag.huddle_knop',
  'duwtje.vloer_genoeg',
  'duwtje.dagen_over',
  'duwtje.klein_beginnen',
  'duwtje.tien_minuten',
  'duwtje.een_ding',
  // QS8-1065, bewust erbij: de eenmalige kaarten na het indienen.
  'naindienen.eerste_week_tekst',
  'naindienen.geen_buddy_tekst',
  'naindienen.link_laden',
  'naindienen.meldingen_aanzetten',
  'naindienen.meldingen_kop',
  'naindienen.meldingen_tekst',
  'naindienen.niet_nu',
  'naindienen.uitnodigen',
  // QS8-1073, bewust erbij: een zin terug melden, en daarna "Ook blokkeren?".
  'zin_melden.gemeld',
  'zin_melden.knop',
  'zin_melden.knop_label',
  'zin_melden.niet_nu',
  'zin_melden.ook_blokkeren',
  'zin_melden.toelichting_hint',
  'zin_melden.uitleg',
];

const WORTEL = join(__dirname, '..', '..');
const SCHERMDIR = join(WORTEL, 'src', 'schermen', 'vandaag');

function schermBronnen(): readonly string[] {
  const bestanden = readdirSync(SCHERMDIR)
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => join(SCHERMDIR, f));
  return [join(WORTEL, 'app', '(tabs)', 'index.tsx'), ...bestanden].map((p) =>
    zonderCommentaar(readFileSync(p, 'utf8')),
  );
}

/** Elke letterlijke sleutel in `t('…')`, ook als de aanroep over twee regels loopt. */
function sleutelsIn(bron: string): ReadonlySet<string> {
  return new Set([...bron.matchAll(/\bt(?:Aantal)?\(\s*'([a-z_.0-9]+)'/g)].map((m) => m[1] as string));
}

describe('het Vandaag-scherm na de splitsing (QS8-748)', () => {
  it('toont precies de tekstsleutels van vóór de splitsing', () => {
    const nu = new Set<string>();
    for (const bron of schermBronnen()) for (const k of sleutelsIn(bron)) nu.add(k);

    expect([...nu].sort()).toEqual([...SLEUTELS_VOOR_DE_SPLITSING].sort());
  });

  it('de zeef is geijkt: hij vindt een sleutel op één regel en over twee regels, en laat een naam met rust', () => {
    expect([...sleutelsIn("t('a.b') + t(\n  'c.d',\n) + gebeurt('x.y')")].sort()).toEqual(['a.b', 'c.d']);
  });

  it('het routebestand zelf draagt geen logica meer buiten de samenstelling', () => {
    const route = readFileSync(join(WORTEL, 'app', '(tabs)', 'index.tsx'), 'utf8');
    expect(route).not.toMatch(/\buseEffect\(|\buseState\(|\bfetch[A-Z]\w*\(/);
  });
});
