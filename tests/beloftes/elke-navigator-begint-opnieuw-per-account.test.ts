import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * Elke navigator laat zijn schermen per account opnieuw beginnen — QS8-961.
 *
 * ⚠️ `tests/browser/accountwissel.test.ts` toetst de belofte op drie schermen, en die draait niet
 *    op elke PR. Een nieuwe `_layout.tsx` zonder omhulsel, of een scherm met een eigen `layout`
 *    (die `screenLayout` stil vervangt), zou daar niet rood van worden.
 */
const WORTEL = resolve(__dirname, '..', '..');
const NAVIGATOR = /<(Stack|Tabs|Drawer|Slot)[\s/>]/;

/** Wat er aan een layoutbestand schort, of `null`. */
function gebrek(bron: string): string | null {
  const code = zonderCommentaar(bron);
  if (/\slayout[=:]/.test(code)) return 'een scherm met een eigen `layout`';
  if (NAVIGATOR.test(code) && !/screenLayout=[\s\S]*?<PerAccount>\{children\}<\/PerAccount>/.test(code)) return 'geen `PerAccount`';
  return null;
}

describe('elke navigator begint opnieuw per account', () => {
  const layouts = globSync('app/**/_layout.tsx', { cwd: WORTEL });

  it('vindt de twee navigators', () => {
    expect(layouts.filter((p) => NAVIGATOR.test(readFileSync(resolve(WORTEL, p), 'utf8'))).length).toBeGreaterThanOrEqual(2);
  });

  it.each(layouts)('%s', (pad) => {
    expect(gebrek(readFileSync(resolve(WORTEL, pad), 'utf8'))).toBeNull();
  });

  it('meldt een navigator zonder omhulsel en een scherm dat hem vervangt', () => {
    const goed = '<Tabs screenLayout={({ children }) => <PerAccount>{children}</PerAccount>}>';
    expect(gebrek(goed)).toBeNull();
    expect(gebrek('export default () => null')).toBeNull();
    expect(gebrek('<Stack screenOptions={{}} />')).not.toBeNull();
    expect(gebrek(`${goed}<Tabs.Screen name="x" layout={Eigen} />`)).not.toBeNull();
  });
});
