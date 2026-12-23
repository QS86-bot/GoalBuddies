import { describe, expect, it } from 'vitest';

import {
  PLAFOND,
  UITZONDERINGEN,
  beoordeel,
  meet,
  stijlenUitImports,
  teltMee,
  vindEigenRijen,
} from '../../scripts/knoppenrij-controle.mjs';

/**
 * De ratel op knoppenblokken: QS8-1024, besluit van Quinten op 23-12-2026 (MC 1a en 3a).
 *
 * ⚠️ **Een controle die je niet kunt voeden, kun je niet ijken** (CLAUDE.md bij regel 18). `vindEigenRijen()` krijgt
 *    een tekst en geen bestand, dus elke vorm is hier los aan te bieden. De helft die met rust gelaten moet worden
 *    weegt even zwaar: een controle die elke `View` met een knop meldt, leer je uitzetten.
 *
 * IJKING: met de hand gedraaid op 23-12-2026, één mutatie per grendel, en telkens de genoemde test rood:
 *
 *   A  `knoppenIn` telt een `.map()` als één knop             → "een lijst van knoppen is een blok"
 *   B  `heeftGedeeldeStijl` kijkt niet naar `styles.X`        → "een View met de gedeelde stijl uit de StyleSheet"
 *   C  `veldenMetLosseKnop` slaat het veld nooit over          → "een veld met een losse knop eronder"
 *   D  `isTerugGegeven` geeft altijd `false`                   → "een teruggegeven fragment met twee knoppen"
 *   E  `beoordeel` slaat de lege uitzondering over             → "een uitzondering die niets meer uitzondert"
 *   F  `beoordeel` kent alleen "teveel"                         → "onder het plafond is ook rood"
 *   G  `app/doel/[id].tsx` mijlpaalpijl terug naar `{i > 0 ? … : null}` in een eigen `View` → de codebase-test
 */

const tel = (code: string, geimporteerd: ReadonlySet<string> = new Set()) =>
  vindEigenRijen(code, 'app/proef.tsx', geimporteerd);

describe('knoppenrij-controle: wat hij moet vinden', () => {
  it('een View met twee knoppen en een eigen stijl', () => {
    const v = tel(`const A = () => <View style={styles.eigen}><Button /><Pictogramknop /></View>;`);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ tag: 'View', knoppen: 2, sleutel: 'app/proef.tsx#eigen' });
  });

  it('een Card en een Sectie tellen als blok', () => {
    expect(tel(`const A = () => <Card><Button /><Button /></Card>;`)).toHaveLength(1);
    expect(tel(`const A = () => <Sectie><Deelknop /><MeerKnop /></Sectie>;`)).toHaveLength(1);
  });

  it('knoppen via een fragment, een && en een ternary tellen mee', () => {
    expect(tel(`const A = () => <View><><Button /></>{x && <Button />}</View>;`)).toHaveLength(1);
    expect(tel(`const A = () => <View><Button />{x ? <Button /> : <Pictogramknop />}</View>;`)).toHaveLength(1);
  });

  it('een lijst van knoppen is een blok', () => {
    expect(tel(`const A = () => <View>{xs.map((x) => <Button key={x} />)}</View>;`)).toHaveLength(1);
    expect(tel(`const A = () => <View>{xs.map((x) => { return <Button key={x} />; })}</View>;`)).toHaveLength(1);
  });

  it('een veld met een losse knop eronder', () => {
    const v = tel(`const A = () => <View><Field label="a" /><Caption>teller</Caption><Button /></View>;`);
    expect(v.map((x) => x.tag)).toEqual(['Field']);
  });

  it('een veld met een Knoppenrij eronder hoort die rij in knoppen te geven', () => {
    expect(tel(`const A = () => <><Field label="a" /><Knoppenrij><Button /></Knoppenrij></>;`).map((x) => x.tag)).toEqual(['Field']);
  });

  it('een teruggegeven fragment met twee knoppen', () => {
    expect(tel(`function A() { return (<><Button /><Button /></>); }`).map((x) => x.tag)).toEqual(['fragment']);
    expect(tel(`const A = () => <><Button /><Button /></>;`).map((x) => x.tag)).toEqual(['fragment']);
  });
});

describe('knoppenrij-controle: wat hij met rust moet laten', () => {
  it('een View met maar één knop', () => {
    expect(tel(`const A = () => <View style={styles.x}><Body /><Button /></View>;`)).toEqual([]);
  });

  it('een View met de gedeelde stijl, rechtstreeks', () => {
    expect(tel(`const A = () => <View style={knoppenrij}><Button /><Button /></View>;`)).toEqual([]);
  });

  it('een View met de gedeelde stijl uit de StyleSheet', () => {
    const code = `const A = () => <View style={styles.knoppen}><Button /><Button /></View>;
      const styles = StyleSheet.create({ knoppen: knoppenrij });`;
    expect(tel(code)).toEqual([]);
  });

  it('een View met de gedeelde stijl uit een stijlbestand ernaast', () => {
    const code = `import { styles } from './stijlen';\nconst A = () => <View style={styles.acties}><Button /><Button /></View>;`;
    const lees = (pad: string) => (pad.endsWith('stijlen.ts') ? `export const styles = { acties: knoppenrij };` : null);
    const namen = stijlenUitImports(code, '/x', lees);
    expect([...namen]).toEqual(['acties']);
    expect(tel(code, namen)).toEqual([]);
  });

  it('takken die elkaar uitsluiten tellen als de grootste', () => {
    const code = `const A = () => <View>{a === 'x' ? <Button /> : null}{a === 'y' ? <Button /> : null}</View>;`;
    expect(tel(code)).toEqual([]);
  });

  it('een knop in een eigen geneste View telt niet bij het blok erboven', () => {
    expect(tel(`const A = () => <View><View><Button /></View><Button /></View>;`)).toEqual([]);
  });

  it('een wachtwoordveld en een veld zonder spraak hebben geen microfoon om mee uit te lijnen', () => {
    expect(tel(`const A = () => <View><Field wachtwoord /><Button /></View>;`)).toEqual([]);
    expect(tel(`const A = () => <View><Field zonderSpraak /><Button /></View>;`)).toEqual([]);
  });

  it('een veld met zijn knoppen in de prop', () => {
    expect(tel(`const A = () => <View><Field knoppen={<><Button /><Button /></>} /><Body /></View>;`)).toEqual([]);
  });

  it('een fragment in een prop of in een element is niet teruggegeven', () => {
    expect(tel(`const A = () => <Kopregel acties={<><Button /><Button /></>} />;`)).toEqual([]);
  });
});

describe('knoppenrij-controle: beoordeel', () => {
  const vondst = (sleutel: string) => ({ pad: 'app/x.tsx', regel: 1, tag: 'View', knoppen: 2, sleutel });

  it('gelijk aan het plafond is groen', () => {
    expect(beoordeel([vondst('a#x')], 1, {})).toMatchObject({ ok: true });
  });

  it('boven het plafond is rood', () => {
    expect(beoordeel([vondst('a#x')], 0, {})).toMatchObject({ ok: false, reden: 'teveel' });
  });

  it('onder het plafond is ook rood', () => {
    expect(beoordeel([], 1, {})).toMatchObject({ ok: false, reden: 'teruim' });
  });

  it('een uitzondering telt niet mee', () => {
    expect(beoordeel([vondst('a#x')], 0, { 'a#x': 'reden' })).toMatchObject({ ok: true, aantal: 0 });
  });

  it('een uitzondering die niets meer uitzondert', () => {
    expect(beoordeel([], 0, { 'a#weg': 'reden' })).toMatchObject({ ok: false, reden: 'loos', loos: ['a#weg'] });
  });
});

describe('knoppenrij-controle: de codebase', () => {
  it('telt schermen en componenten, geen tests en niet de rij zelf', () => {
    expect(teltMee('app/doel/[id].tsx')).toBe(true);
    expect(teltMee('src/shared/ui/Field.tsx')).toBe(true);
    expect(teltMee('src/shared/ui/Field.test.tsx')).toBe(false);
    expect(teltMee('src/shared/ui/Knoppenrij.tsx')).toBe(false);
    expect(teltMee('scripts/x.mjs')).toBe(false);
  });

  it('staat op het plafond, en elke uitzondering draagt een reden', () => {
    const uitslag = beoordeel(meet());
    expect(uitslag.vondsten).toEqual([]);
    expect(uitslag).toMatchObject({ ok: true, aantal: PLAFOND });
    for (const reden of Object.values(UITZONDERINGEN)) expect(reden.length).toBeGreaterThan(20);
  });
});
