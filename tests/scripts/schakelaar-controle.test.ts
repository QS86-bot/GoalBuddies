import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { losseSchakelaars, telt, VRIJGESTELD } from '../../scripts/schakelaar-controle.mjs';

/**
 * De controle die een losse schakelaar buiten `Schakelregel` weigert — QS8-1030.
 *
 * Beide helften: de vormen die hij moet vinden, en de vormen die hij met rust moet laten. Een controle die alles
 * meldt, leer je negeren.
 *
 * IJKING — met de hand, 23-12-2026: de rij van `KlassementSchakelaar.tsx` teruggezet naar de kale `<Schakelaar>` van
 * `main` -> `npm run schakelaar:controle` rood met twee vondsten (de import en de tag), en 'de repo is schoon' rood.
 */
const SCHERM = 'src/schermen/groep/Iets.tsx';

describe('wat hij vindt', () => {
  it.each([
    ['de tag', `<Schakelaar aan={x} label="a" onPress={f} />`, 'tag <Schakelaar>'],
    ['de import uit de barrel', `import { Card, Schakelaar, Sectie } from '@/shared/ui';`, 'import van Schakelaar'],
    ['de import uit het bestand', `import { Schakelaar } from '@/shared/ui/Schakelaar';`, 'import van Schakelaar'],
    ['een import over meer regels', `import {\n  Card,\n  Schakelaar,\n} from '@/shared/ui';`, 'import van Schakelaar'],
    ['Switch uit react-native', `import { View, Switch } from 'react-native';`, 'Switch uit react-native'],
    ['de tag <Switch>', `<Switch value={a} />`, 'tag <Switch>'],
    ['een eigen schakelaar', `<Pressable accessibilityRole="switch" />`, 'eigen schakelaar (rol switch)'],
    ['een eigen schakelaar met role', `<View role='switch' />`, 'eigen schakelaar (rol switch)'],
    ['rol tussen accolades', `<View role={'switch'} />`, 'eigen schakelaar (rol switch)'],
  ])('%s', (_naam, bron, soort) => {
    expect(losseSchakelaars(SCHERM, bron).map((v) => v.soort)).toContain(soort);
  });

  it('noemt de regel', () => {
    expect(losseSchakelaars(SCHERM, `a\nb\n<Schakelaar />`)).toEqual([{ pad: SCHERM, regel: 3, soort: 'tag <Schakelaar>' }]);
  });

  it('geldt ook in app/', () => {
    expect(losseSchakelaars('app/groep/x.tsx', '<Schakelaar />')).toHaveLength(1);
  });
});

describe('wat hij met rust laat', () => {
  it.each([
    ['de rij zelf', `import { Schakelregel } from '@/shared/ui';\n<Schakelregel aan eersteRegel="body">x</Schakelregel>`],
    ['een component met Schakelaar in de naam', `import { KlassementSchakelaar } from '@/schermen/groep';\n<KlassementSchakelaar />`],
    ['een comment dat hem noemt', '/** De `Schakelaar` springt niet zelf om. */'],
    ['een Switch uit een ander pakket', `import { Switch } from 'expo-router';`],
    ['een ander rolwoord', `<View accessibilityRole="button" />`],
  ])('%s', (_naam, bron) => {
    expect(losseSchakelaars(SCHERM, bron)).toEqual([]);
  });

  it('de vrijgestelde bestanden, en alleen die drie', () => {
    expect([...VRIJGESTELD.keys()].sort()).toEqual([
      'src/shared/ui/Schakelaar.tsx',
      'src/shared/ui/Schakelregel.tsx',
      'src/shared/ui/index.ts',
    ]);
    for (const pad of VRIJGESTELD.keys()) expect(losseSchakelaars(pad, '<Schakelaar />')).toEqual([]);
  });

  it('tests en bestanden buiten app/ en src/', () => {
    expect(telt('src/shared/ui/Schakelaar.test.tsx')).toBe(false);
    expect(telt('tests/browser/harnas/x.tsx')).toBe(false);
    expect(telt('scripts/x.mjs')).toBe(false);
    expect(telt('src/x.ts')).toBe(true);
  });
});

describe('de repo', () => {
  it('is schoon', () => {
    const uit = execFileSync('git', ['ls-files', 'app', 'src'], { encoding: 'utf8' }).split('\n').filter(telt);
    const vondsten = uit.flatMap((p) => losseSchakelaars(p, readFileSync(p, 'utf8')));
    expect(vondsten).toEqual([]);
  });
});
