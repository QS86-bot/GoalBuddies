/**
 * K54 A (QS8-1064, besluit Quinten 24-12-2026): elke hoofdknop draagt een symbool met zijn tekst erbij.
 *
 * Deel a zorgde dat een primaire symboolknop altijd zijn tekst toont. Deel c gaf de 41 hoofdknoppen die alleen tekst
 * hadden een symbool, als voorstel per knop dat Quinten in `docs/afdrukken/qs8-1064-c/` beoordeelt. Deze toets houdt
 * het zo: een `<Button>` die primair kán zijn (een letterlijke `"primair"`, of een uitdrukking waarin `'primair'` staat)
 * en geen `symbool` heeft, is rood.
 *
 * ⚠️ De standaardvariant van `Button` is `secundair`; een knop zonder `variant` valt hier dus niet onder.
 * ⚠️ Gelezen met de TypeScript-parser en niet met een regex: een `=>` in `onPress` sluit voor een regex de tag af, en
 *    dan valt een `variant` die erna staat weg. Zo telde de eerste inventaris er ongeveer zestig in plaats van 41.
 *
 * IJKING — met de hand (24-12-2026), elke mutatie apart en daarna teruggezet:
 *   A  `symbool="send"` weg uit `app/wachtwoord-vergeten.tsx`          -> alleen 'elke hoofdknop draagt een symbool' rood,
 *                                                                         met precies dat bestand in de lijst
 *   B  `kanPrimairZijn` telt alleen een letterlijke "primair"          -> alleen 'ziet ook een variant die primair
 *                                                                         kán zijn' rood
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const WORTEL = join(import.meta.dirname, '..', '..');

function kanPrimairZijn(variant: string | undefined): boolean {
  return variant !== undefined && /['"]primair['"]/.test(variant);
}

/** De regels van elke `<Button>` in `bron` die primair kan zijn en geen `symbool` heeft. */
function primairZonderSymbool(bron: string): number[] {
  const sf = ts.createSourceFile('x.tsx', bron, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const regels: number[] = [];
  const bezoek = (n: ts.Node): void => {
    const open = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : undefined;
    if (open?.tagName.getText(sf) === 'Button') {
      const attrs = new Map(
        open.attributes.properties.filter(ts.isJsxAttribute).map((a) => [a.name.getText(sf), a.initializer?.getText(sf)]),
      );
      if (kanPrimairZijn(attrs.get('variant')) && !attrs.has('symbool')) {
        regels.push(sf.getLineAndCharacterOfPosition(open.getStart(sf)).line + 1);
      }
    }
    ts.forEachChild(n, bezoek);
  };
  bezoek(sf);
  return regels;
}

function bronbestanden(): string[] {
  return ['app', 'src']
    .flatMap((map) => readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' }).map((f) => join(map, f)))
    .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f))
    .map((f) => f.replace(/\\/g, '/'));
}

describe('primairZonderSymbool', () => {
  it('meldt een hoofdknop met alleen tekst', () => {
    expect(primairZonderSymbool('const x = <Button variant="primair" onPress={() => go()}>Ga</Button>;')).toEqual([1]);
  });

  it('ziet ook een variant die primair kán zijn', () => {
    expect(primairZonderSymbool("const x = <Button variant={a ? 'secundair' : 'primair'}>Ga</Button>;")).toEqual([1]);
  });

  it('laat een hoofdknop met symbool, een gewone knop en een knop zonder variant met rust', () => {
    const bron = [
      'const a = <Button variant="primair" symbool="check">Ja</Button>;',
      'const b = <Button variant="secundair">Nee</Button>;',
      'const c = <Button onPress={() => go()}>Terug</Button>;',
      "const d = <Button variant={k ? 'secundair' : 'stil'}>Kies</Button>;",
    ].join('\n');
    expect(primairZonderSymbool(bron)).toEqual([]);
  });
});

describe('app/ en src/', () => {
  it('elke hoofdknop draagt een symbool (K54 A)', () => {
    const fout = bronbestanden().flatMap((f) =>
      primairZonderSymbool(readFileSync(join(WORTEL, f), 'utf8')).map((r) => `${f}:${r}`),
    );
    expect(fout).toEqual([]);
  });
});
