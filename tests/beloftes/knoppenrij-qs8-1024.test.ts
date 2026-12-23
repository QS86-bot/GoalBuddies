import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

/**
 * QS8-1024, besluit van Quinten op 23-12-2026, MC 2a: **een pijl aan de rand wordt uitgezet en blijft grijs staan**.
 * Zo verschuift de rij niet als je een item naar boven of beneden zet, en staan alle rijen even breed. Dit is de
 * vorm die de To-do al had; de mijlpalen, de weekplanstappen en de twee stappenreeksen verborgen hem.
 *
 * ⚠️ De test leest de bron en zoekt de `disabled` bij de knop. Een pijl die terug in `{i > 0 ? … : null}` gaat, haalt
 *    die `disabled` weg en wordt hier rood.
 *
 * IJKING: met de hand, 23-12-2026: in `app/doel/[id].tsx` de pijl omhoog terug naar `{i > 0 ? <Pictogramknop …/> :
 * null}` zonder `disabled` → 'de mijlpalen' rood.
 */
const lees = (pad: string) => readFileSync(pad, 'utf8');

/** Het blok van de knop met dit symbool, van `<Pictogramknop` of `<Button` tot zijn eerste `/>` of `>`. */
function knopMet(bron: string, glyph: string): string[] {
  return [...bron.matchAll(/<(?:Pictogramknop|Button)\b[^>]*?\/?>/gs)].map((m) => m[0]).filter((b) => b.includes(`"${glyph}"`));
}

describe('Een pijl aan de rand staat er grijs (QS8-1024, MC 2a)', () => {
  it('de mijlpalen', () => {
    const bron = lees('app/doel/[id].tsx');
    expect(knopMet(bron, 'arrow-up').some((b) => b.includes('disabled={i === 0}'))).toBe(true);
    expect(knopMet(bron, 'arrow-down').some((b) => b.includes('disabled={i === mijlpalen.length - 1}'))).toBe(true);
  });

  it('de stappen van het weekplan', () => {
    const bron = lees('src/shared/ui/Weekplanblok.tsx');
    expect(knopMet(bron, 'arrow-up').some((b) => b.includes('disabled={bezig || eerste}'))).toBe(true);
    expect(knopMet(bron, 'arrow-down').some((b) => b.includes('disabled={bezig || laatste}'))).toBe(true);
  });

  it('vorige in de uitleg en in de vragenlijst', () => {
    expect(knopMet(lees('app/onboarding/uitleg.tsx'), 'arrow-left').some((b) => b.includes('disabled={stap === 0}'))).toBe(true);
    expect(
      knopMet(lees('src/schermen/vragenlijst/Stapnavigatie.tsx'), 'arrow-left').some((b) => b.includes('disabled={stap === FOCUS}')),
    ).toBe(true);
  });
});
