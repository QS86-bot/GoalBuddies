import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { kapAf, telTekens } from '../../src/shared/tekst';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * De belofte van QS8-912: **de knoppen die Quinten op 14-12 als symbool koos, zijn een `Pictogramknop` en niets
 * anders.** Geen scherm bouwt een eigen icoonknop; elk label komt uit de catalogus in nl én en; er staat geen emoji.
 *
 * Dit toetst de naad (waar het scherm de gedeelde knop aanroept) en de catalogus. Het gedrag van de knop zelf
 * staat in `tests/render/pictogramknop-qs8-912.test.ts`. Een gebied dat erbij komt, krijgt hier een rij.
 *
 * ⚠️ `close` en `trash-can-outline` blijven gescheiden: weghalen uit een plan of voorbeeld tegenover echt wissen.
 *    Een rij die `close` noemt voor een verwijderknop is een fout, geen keuze.
 *
 * IJKING — met de hand, 14-12-2026 (welke test omviel staat per regel):
 *   A  in `Weekplanblok.tsx` één `<Pictogramknop … />` terug naar `<Button>` → 'Weekplan' rood
 *   B  `weekplan.verwijder_label` uit `en.ts` halen → 'elk label bestaat in nl en en' rood
 *   C  `glyph="close"` bij het weekplan-verwijderen naar `trash-can-outline` → 'Weekplan' rood
 */

interface Rij {
  readonly gebied: string;
  readonly bestand: string;
  /** Moet in hetzelfde `<Pictogramknop … />`-blok staan: de sleutel of de naam van de helper die hem kiest. */
  readonly bevat: string;
  readonly glyph: string;
}

export const RIJEN: readonly Rij[] = [
  { gebied: 'Overal', bestand: 'src/shared/ui/Screen.tsx', bevat: "t('nav.terug')", glyph: 'arrow-left' },
  { gebied: 'Overal', bestand: 'src/shared/ui/Paginakop.tsx', bevat: "tAantal('paginakop.meldingen'", glyph: 'bell-outline' },
  { gebied: 'Overal', bestand: 'src/shared/ui/Field.tsx', bevat: 'knopSleutel(zichtbaar)', glyph: 'eye-outline' },
  { gebied: 'Overal', bestand: 'src/shared/ui/Field.tsx', bevat: 'knopSleutel(zichtbaar)', glyph: 'eye-off-outline' },
  { gebied: 'Overal', bestand: 'src/shared/ui/Microfoon.tsx', bevat: 'microfoonSleutel(m.spraak.luistert)', glyph: 'microphone' },
  { gebied: 'Overal', bestand: 'src/shared/ui/Microfoon.tsx', bevat: 'microfoonSleutel(m.spraak.luistert)', glyph: 'stop-circle-outline' },
  { gebied: 'Overal', bestand: 'src/shared/ui/DatumKeuze.tsx', bevat: "t('datumkeuze.vorige_maand')", glyph: 'chevron-left' },
  { gebied: 'Overal', bestand: 'src/shared/ui/DatumKeuze.tsx', bevat: "t('datumkeuze.volgende_maand')", glyph: 'chevron-right' },
  { gebied: 'Overal', bestand: 'src/shared/ui/DatumKeuze.tsx', bevat: "t('datumkeuze.wissen')", glyph: 'close-circle-outline' },
  // QS8-1068 en QS8-1072 (K28): een foutstaat heeft de tekstknop "Opnieuw proberen" van `Foutmelding`, geen symboolknop.
  //   `tests/beloftes/een-foutvorm-qs8-1072.test.ts` bewaakt dat.
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('doelbewerken.knop')", glyph: 'pencil-outline' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('mijlpalenblok.omhoog_label'", glyph: 'arrow-up' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('mijlpalenblok.omlaag_label'", glyph: 'arrow-down' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('mijlpalenblok.bewerken_label'", glyph: 'pencil-outline' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('mijlpalenblok.verwijderen_label'", glyph: 'trash-can-outline' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('mijlpalenblok.toevoegen_knop')", glyph: 'plus' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('weekdoelform.knop')", glyph: 'plus' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('commitmentspoor.toon')", glyph: 'chevron-down' },
  { gebied: 'Doel', bestand: 'app/doel/[id].tsx', bevat: "t('commitmentspoor.verberg')", glyph: 'chevron-up' },
  { gebied: 'Weekplan', bestand: 'src/shared/ui/Weekplanblok.tsx', bevat: "t('weekplan.omhoog_label'", glyph: 'arrow-up' },
  { gebied: 'Weekplan', bestand: 'src/shared/ui/Weekplanblok.tsx', bevat: "t('weekplan.omlaag_label'", glyph: 'arrow-down' },
  { gebied: 'Weekplan', bestand: 'src/shared/ui/Weekplanblok.tsx', bevat: "t('weekplan.bijstellen_label'", glyph: 'pencil-outline' },
  { gebied: 'Weekplan', bestand: 'src/shared/ui/Weekplanblok.tsx', bevat: "t('weekplan.verwijder_label'", glyph: 'close' },
  { gebied: 'Weekplan', bestand: 'src/shared/ui/Weekplanblok.tsx', bevat: "t('weekplan.start_nu_label'", glyph: 'play' },
  { gebied: 'To-do', bestand: 'app/(tabs)/lijst.tsx', bevat: "t('lijst.omhoog_label'", glyph: 'arrow-up' },
  { gebied: 'To-do', bestand: 'app/(tabs)/lijst.tsx', bevat: "t('lijst.omlaag_label'", glyph: 'arrow-down' },
  { gebied: 'To-do', bestand: 'app/(tabs)/lijst.tsx', bevat: "t('lijst.hernoemen_label'", glyph: 'pencil-outline' },
  { gebied: 'To-do', bestand: 'app/(tabs)/lijst.tsx', bevat: "t('lijst.verwijderen_label'", glyph: 'trash-can-outline' },
  { gebied: 'Chat', bestand: 'app/groep/chat/[id].tsx', bevat: "t('chat.versturen')", glyph: 'send' },
  { gebied: 'Chat', bestand: 'app/groep/chat/[id].tsx', bevat: "t('chatfoto.knop')", glyph: 'image-plus' },
  { gebied: 'Chat', bestand: 'app/groep/chat/[id].tsx', bevat: "t('chatdoc.knop')", glyph: 'paperclip' },
  { gebied: 'Chat', bestand: 'app/groep/chat/[id].tsx', bevat: "t('chatfoto.weghalen')", glyph: 'close' },
  { gebied: 'Chat', bestand: 'app/groep/chat/[id].tsx', bevat: "t('chatdoc.weghalen')", glyph: 'close' },
  { gebied: 'Chat', bestand: 'src/shared/ui/ChatRegel.tsx', bevat: "t('chat.weghalen_label'", glyph: 'trash-can-outline' },
  { gebied: 'Chat', bestand: 'src/shared/ui/ChatRegel.tsx', bevat: "t('melden.bericht_knop')", glyph: 'flag-outline' },
  { gebied: 'Groep', bestand: 'src/schermen/groep/NuBlok.tsx', bevat: "t('groepdetail.naar_chat')", glyph: 'chat-outline' },
  { gebied: 'Groep', bestand: 'app/groep/[id].tsx', bevat: "t('groepdetail.naar_leden')", glyph: 'account-multiple-outline' },
  { gebied: 'Groep', bestand: 'app/groep/[id].tsx', bevat: "t('groepdetail.beheren')", glyph: 'cog-outline' },
  { gebied: 'Vandaag', bestand: 'src/schermen/vandaag/WeekdoelKaart.tsx', bevat: "t('bewijsfoto.knop')", glyph: 'camera-outline' },
  { gebied: 'Vandaag', bestand: 'src/schermen/vandaag/WeekdoelKaart.tsx', bevat: "t('bewijsfoto.weghalen')", glyph: 'close' },
  { gebied: 'Vandaag', bestand: 'src/schermen/vandaag/delen.tsx', bevat: "t('vandaag.weekdoel_toevoegen')", glyph: 'plus' },
  { gebied: 'Vandaag', bestand: 'app/beoordelen.tsx', bevat: "t('beoordelen.verversen')", glyph: 'refresh' },
  // QS8-1081: de plus van Doelen en Groep is de gevulde hoofdknop met tekst geworden; zie het blok onderaan.
  // QS8-1068 (K45): de plusknop van het invoerveld is de tekstknop "Toevoegen" geworden.
  { gebied: 'Tabbladen', bestand: 'app/(tabs)/lijst.tsx', bevat: "t('lijst.deel_knop')", glyph: 'share-variant-outline' },
  { gebied: 'Tabbladen', bestand: 'app/(tabs)/lijst.tsx', bevat: "t('lijst.deel_met_label'", glyph: 'share-variant-outline' },
  { gebied: 'Tabbladen', bestand: 'app/(tabs)/groep.tsx', bevat: "t('groepen.mensen_zoeken')", glyph: 'magnify' },
  // QS8-1038: verhuisd naar het paneel Je voortgang.
  { gebied: 'Profiel', bestand: 'src/schermen/instellingen/ProfielKaarten.tsx', bevat: "t('prestaties.ingang_knop')", glyph: 'trophy-outline' },
  { gebied: 'Profiel', bestand: 'src/schermen/instellingen/ProfielKaarten.tsx', bevat: "t('statistiek.ingang_knop')", glyph: 'chart-line' },
  { gebied: 'Profiel', bestand: 'app/(tabs)/profiel.tsx', bevat: "t('meldingen.ingang_knop')", glyph: 'bell-outline' },
  { gebied: 'Profiel', bestand: 'src/shared/ui/AvatarKeuze.tsx', bevat: "t('avatar.kiezen')", glyph: 'camera-outline' },
  { gebied: 'Profiel', bestand: 'src/shared/ui/AvatarKeuze.tsx', bevat: "t('avatar.verwijderen')", glyph: 'trash-can-outline' },
  { gebied: 'Profiel', bestand: 'src/shared/ui/Deelknop.tsx', bevat: 'terugmelding ?? label', glyph: 'share-variant-outline' },
  { gebied: 'Prestaties', bestand: 'src/schermen/prestaties/DeelMetGroep.tsx', bevat: "t('prestaties.deel_sluiten')", glyph: 'close' },
  { gebied: 'Rest', bestand: 'app/doel/coach/[id].tsx', bevat: "t('coach.opnieuw')", glyph: 'refresh' },
  { gebied: 'Rest', bestand: 'app/doel/weekdoelen/[id].tsx', bevat: "t('weekcoach.opnieuw')", glyph: 'refresh' },
];

// Gelezen zonder commentaar: een uitgecommentarieerde aanroep telt niet als aanroep (QS8-568).
const lees = (pad: string): string => zonderCommentaar(readFileSync(pad, 'utf8'));
const blokken = (bron: string) => bron.match(/<Pictogramknop\b[\s\S]*?\/>/g) ?? [];
const gebieden = [...new Set(RIJEN.map((r) => r.gebied))];

describe('De naad: de schermen gebruiken de gedeelde knop (QS8-912)', () => {
  for (const gebied of gebieden) {
    it(`${gebied}: elke knop is een Pictogramknop met het juiste symbool en label`, () => {
      for (const rij of RIJEN.filter((r) => r.gebied === gebied)) {
        const bron = lees(rij.bestand);
        const hit = blokken(bron).some((b) => b.includes(rij.bevat) && b.includes(rij.glyph));
        expect(hit, `${rij.bestand}: ${rij.bevat} → ${rij.glyph}`).toBe(true);
      }
    });
  }

  it('Weekplan en Screen bouwen geen eigen icoonknop en geen <Button> meer voor deze knoppen', () => {
    for (const f of ['src/shared/ui/Weekplanblok.tsx', 'src/shared/ui/Screen.tsx']) {
      const bron = lees(f);
      expect(bron, f).not.toMatch(/<Button\b/);
      expect(bron, f).not.toMatch(/vector-icons|react-native-svg/);
    }
  });

  it('close is weghalen uit een plan; een verwijderknop gebruikt close niet', () => {
    const doel = lees('app/doel/[id].tsx');
    const rij = blokken(doel).find((b) => b.includes('mijlpalenblok.verwijderen_label'))!;
    expect(rij).toContain('trash-can-outline');
    expect(rij).not.toContain('"close"');
  });

  it('de verwijderknop van een mijlpaal is de gevaarvariant', () => {
    const doel = lees('app/doel/[id].tsx');
    expect(blokken(doel).find((b) => b.includes('mijlpalenblok.verwijderen_label'))).toContain('variant="gevaar"');
  });

  it('de twee potloden op Doel zijn gescheiden door hun plek: het doelpotlood staat in de kop, niet in een rij', () => {
    const doel = lees('app/doel/[id].tsx');
    const kop = doel.indexOf("t('doelbewerken.knop')");
    const rij = doel.indexOf("t('mijlpalenblok.bewerken_label'");
    expect(kop).toBeGreaterThan(-1);
    expect(kop).toBeLessThan(rij);
    // Het doelpotlood hoort bij de titelrij van de kaart, vóór de mijlpalenlijst.
    expect(doel.slice(kop - 600, kop)).toContain('titelrij');
    expect(nl['doelbewerken.knop']).not.toBe(nl['mijlpalenblok.bewerken_label']);
  });
});

describe('De uitlijning van de veldknoppen (QS8-912)', () => {
  // `Pictogramknop` staat zelf links (`alignSelf: 'flex-start'`). Het oog ligt sinds QS8-1063 (K14, besluit Quinten) rechts ín het veld, verticaal gecentreerd. De microfoon
  // staat sinds QS8-1042 (verzoek van Quinten) rechts naast het veld, in één rij ermee, en niet meer in de
  // `Knoppenrij` eronder: zie `tests/render/microfoon-naast-veld-qs8-1042.test.ts`.
  it('het oog staat rechts in het veld, de microfoon naast het veld en niet in de Knoppenrij', () => {
    const field = lees('src/shared/ui/Field.tsx');
    const mic = lees('src/shared/ui/Microfoon.tsx');
    expect(field).toMatch(/oog: \{ position: 'absolute'/);
    expect(field).toMatch(/<View style=\{styles\.oog\}>\s*<Pictogramknop/);
    expect(mic).not.toMatch(/alignSelf: 'flex-end'/);
    expect(mic).not.toMatch(/<Knoppenrij>\s*<Pictogramknop/);
    expect(mic).toMatch(/<View style=\{styles\.invoer\}>\{invoer\}<\/View>\s*\{!m\.toon \? null : \(\s*<Pictogramknop/);
  });

  it('de microfoon geeft op native busy en geen selected door (QS8-803)', () => {
    const mic = lees('src/shared/ui/Microfoon.tsx');
    expect(mic).toContain("gekozen={Platform.OS === 'web' ? m.spraak.luistert : undefined}");
    expect(mic).toContain('bezig={m.spraak.luistert}');
  });
});

describe('Delen en bewijs (QS8-912)', () => {
  it('Delen op de To-do is symbool met tekst, en bij één groep staat de groepsnaam vóór de tik in de tekst', () => {
    const delen = blokken(lees('app/(tabs)/lijst.tsx')).filter((x) => x.includes('share-variant-outline'));
    expect(delen).toHaveLength(2);
    for (const b of delen) expect(b, b).toContain("tekst={");
    expect(delen[0]).toContain("t('lijst.deel_met_label', { groep: enige.name })");
    expect(delen[1]).toContain("t('lijst.deel_met_label', { groep: gekozen.name })");
  });

  it('een profielfoto verwijderen is echt weg: de prullenbak in de gevaarvariant, en nooit close', () => {
    const b = blokken(lees('src/shared/ui/AvatarKeuze.tsx')).find((x) => x.includes('avatar.verwijderen'))!;
    expect(b).toContain('glyph="trash-can-outline"');
    expect(b).toContain('variant="gevaar"');
    expect(b).not.toContain('"close"');
  });

  it('de stap na de tik noemt met welke groep: het label bij één groep, "Gedeeld met" erna, de uitleg bij meer', () => {
    expect(nl['lijst.deel_met_label']).toContain('{groep}');
    expect(en['lijst.deel_met_label']).toContain('{groep}');
    expect(nl['lijst.deel_aan']).toContain('{groep}');
    expect(nl['lijst.deel_uitleg']).toMatch(/alleen de groep die je kiest/);
  });

  it('de terugmelding van Deelknop blijft tekst en is ook het label', () => {
    const b = blokken(lees('src/shared/ui/Deelknop.tsx'))[0]!;
    expect(b).toContain('tekst={terugmelding ?? label}');
    expect(b).toContain('accessibilityLabel={terugmelding ?? label}');
  });

  // QS8-1000 (keuze 11): de prullenbak draagt overal het woord ernaast, dus ook bij de profielfoto.
  it('de profielingangen en de avatarknoppen zijn alleen een symbool, behalve de prullenbak', () => {
    for (const f of ['app/(tabs)/profiel.tsx', 'src/schermen/instellingen/ProfielKaarten.tsx', 'src/shared/ui/AvatarKeuze.tsx']) {
      for (const b of blokken(lees(f))) expect(b.includes('tekst='), `${f}: ${b}`).toBe(b.includes('trash-can-outline'));
    }
  });
});

describe('De chatknoppen (QS8-912)', () => {
  it('versturen is de hoofdactie: de accentvariant, en die komt uit het palet en niet uit een eigen kleur', () => {
    const chat = lees('app/groep/chat/[id].tsx');
    expect(blokken(chat).find((b) => b.includes('chat.versturen'))).toContain('variant="accent"');
    const knop = lees('src/shared/ui/Pictogramknop.tsx');
    expect(knop).toContain('rand: c.accent');
    expect(knop).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  it('een eigen bericht verdwijnt niet zonder bevestiging: de prullenbak opent alleen de vraag', () => {
    const chat = lees('app/groep/chat/[id].tsx');
    expect(chat).toMatch(/onWeghalen: \(\) => setWegId\(/);
    // Eén definitie en precies één aanroep, en die staat in `onBevestig` van de vraag.
    expect(chat.match(/haalWeg\(/g)).toHaveLength(2);
    const vraag = chat.slice(chat.indexOf('<Bevestiging'), chat.indexOf('/>', chat.indexOf('<Bevestiging')));
    expect(vraag).toContain('berichtWeghalen');
    expect(vraag).toMatch(/onBevestig=\{\(\) => \{\s*void haalWeg\(wegId\);/);
    expect(vraag).toMatch(/onAnnuleer=\{\(\) => setWegId\(null\)\}/);
  });

  it('de weghaalvraag noemt de prijs, in beide talen', () => {
    for (const taal of [nl, en] as Record<string, string>[]) {
      for (const k of ['titel', 'uitleg', 'knop']) expect(taal[`bevestiging.bericht_weghalen.${k}`], k).toBeTruthy();
    }
  });

  it('het weghaal-label (ook de tooltip) kapt een lang bericht af, met de tekenhelper en niet met slice', () => {
    const rij = blokken(lees('src/shared/ui/ChatRegel.tsx')).find((b) => b.includes('chat.weghalen_label'))!;
    expect(rij).toContain('kapAf(bubbeltekst(body, bijlage), WEGHAAL_LABEL_MAX)');
    expect(lees('src/shared/ui/ChatRegel.tsx')).toContain('const WEGHAAL_LABEL_MAX = 40');
    expect(kapAf('a'.repeat(4000), 40).length).toBeLessThanOrEqual(40);
    expect(telTekens(kapAf('😀'.repeat(100), 40))).toBeLessThanOrEqual(40);
  });

  it('beide bijlageknoppen gaan dicht zolang er één bezig is', () => {
    const chat = lees('app/groep/chat/[id].tsx');
    for (const sleutel of ['chatfoto.knop', 'chatdoc.knop']) {
      expect(blokken(chat).find((b) => b.includes(sleutel)), sleutel).toContain('disabled={keuze.bezig !== null}');
    }
  });

  it('weghalen noemt het bericht in zijn label, in beide talen, en is de prullenbak in de gevaarvariant', () => {
    expect((nl as Record<string, string>)['chat.weghalen_label']).toContain('{tekst}');
    expect((en as Record<string, string>)['chat.weghalen_label']).toContain('{tekst}');
    const rij = blokken(lees('src/shared/ui/ChatRegel.tsx')).find((b) => b.includes('chat.weghalen_label'))!;
    expect(rij).toContain('variant="gevaar"');
    expect(rij).toMatch(/tekst: kapAf\(bubbeltekst\(/);
  });

  it('een bijlage weghalen is close (uit het voorbeeld) en nooit de prullenbak', () => {
    const chat = lees('app/groep/chat/[id].tsx');
    const rij = blokken(chat).find((b) => b.includes('chatfoto.weghalen'))!;
    expect(rij).toContain('glyph="close"');
    expect(chat).not.toContain('trash-can-outline');
  });

  it('versturen en bijlage kiezen tonen een laadstand die niemand dubbel laat tikken', () => {
    const chat = lees('app/groep/chat/[id].tsx');
    expect(blokken(chat).find((b) => b.includes('chat.versturen'))).toContain('laden={bezig}');
  });
});

describe('De catalogus (QS8-912)', () => {
  const sleutels = new Set<string>();
  for (const rij of RIJEN) {
    const bron = lees(rij.bestand);
    for (const b of blokken(bron).filter((x) => x.includes(rij.bevat))) {
      for (const m of b.matchAll(/t\('([a-z_.]+)'/g)) sleutels.add(m[1]!);
    }
  }

  it('elk label bestaat in nl en en', () => {
    expect(sleutels.size).toBeGreaterThan(20);
    for (const k of sleutels) {
      expect(nl as Record<string, string>, `nl: ${k}`).toHaveProperty([k]);
      expect(en as Record<string, string>, `en: ${k}`).toHaveProperty([k]);
    }
  });

  it('een label met {titel} noemt in beide talen de titel', () => {
    for (const k of ['lijst.omhoog_label', 'lijst.omlaag_label', 'lijst.hernoemen_label', 'lijst.verwijderen_label']) {
      expect((nl as Record<string, string>)[k], `nl ${k}`).toContain('{titel}');
      expect((en as Record<string, string>)[k], `en ${k}`).toContain('{titel}');
    }
  });

  it('de glyphlijst heeft geen duplicaten en geen emoji, en elke rij hierboven staat erin', () => {
    // Gelezen uit de bron: `Pictogramknop` zelf laadt de iconenset en die laadt niet buiten een renderer.
    const bron = lees('src/shared/ui/Pictogramknop.tsx');
    const lijst = [...bron.slice(bron.indexOf('PICTOGRAMKNOP_GLYPHS = ['), bron.indexOf('] as const')).matchAll(/'([^']+)'/g)].map((m) => m[1]!);
    expect(new Set(lijst).size).toBe(lijst.length);
    for (const g of lijst) expect(g).toMatch(/^[a-z-]+$/);
    for (const r of RIJEN) expect(lijst, r.glyph).toContain(r.glyph);
  });
});

/**
 * QS8-1081 (besluit Quinten 24-12-2026; K02, K54): op Doelen en Groep is de plus de gevulde hoofdknop met tekst, een
 * `<Button variant="primair" symbool="plus">`. Of hij er precies één keer staat, gevuld en leeg, toetst
 * `tests/render/een-gevulde-hoofdknop-qs8-1081.test.ts`; dit blok toetst het symbool, dat onder jsdom niet te zien is.
 */
describe('De hoofdknop van Doelen en Groep draagt "plus" (QS8-1081)', () => {
  const knoppen = (bron: string) => bron.match(/<Button\b[^>]*>[\s\S]*?<\/Button>/g) ?? [];
  for (const [bestand, sleutel] of [
    ['app/(tabs)/doelen.tsx', "t('doelen.nieuw')"],
    ['app/(tabs)/groep.tsx', "t('groepen.nieuw')"],
  ] as const) {
    it(`${bestand}: ${sleutel} is primair met het symbool plus`, () => {
      const blok = knoppen(lees(bestand)).filter((b) => b.includes(sleutel));
      expect(blok, bestand).toHaveLength(1);
      expect(blok[0]).toContain('variant="primair"');
      expect(blok[0]).toContain('symbool="plus"');
    });
  }
});

