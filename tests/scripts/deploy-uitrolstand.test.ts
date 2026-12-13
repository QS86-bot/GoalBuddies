import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `deploy-htaccess.test.ts`.
import { uitrolpoort, VLAG_ACHTER } from '../../scripts/deploy-web.mjs';
import { beoordeel } from '../../scripts/uitrolstand-controle.mjs';

/**
 * QS8-853 — `npm run deploy` weigert zolang de migratiemap vóórloopt op productie.
 *
 * ⚠️ De belofte is de naad tussen `supabase/uitgerold.json` en de upload: de regel "migratie eerst, deploy daarna"
 *    stond alleen als zin in `docs/DEPLOY.md`. Daarom gaat elk geval hieronder door de échte `beoordeel()` van
 *    `uitrolstand-controle.mjs` en niet door een zelfgemaakt uitslagobject: anders toetst de test een vorm die de
 *    controle nooit oplevert.
 *
 * ⚠️ En de helft die hij met rust moet laten telt even zwaar: de droge run (CI, op elke PR) weigert nooit, want
 *    tussen twee uitrollen is een gat de normale toestand.
 *
 * IJKING (06-12-2026), mutatie per grendel:
 *   - `weiger` voor het gat op `false` gezet → precies "weigert een echte deploy bij een gat" valt om;
 *   - `weiger` voor een kapotte stand op `false` → precies de twee "weigert ook als de stand…"/"onleesbaar"-gevallen vallen om;
 *   - `!droog &&` weggehaald uit het gat-pad → precies "de droge run weigert nooit, maar is luid" valt om;
 *   - `!achterOk &&` weggehaald → precies "gaat door met de uitgeschreven vlag" valt om.
 */

const VANDAAG = '2026-12-06';
const MAP = ['0341', '0342', '0343', '0344', '0346'];

function stand(hoogste: string, registerrijen: number) {
  return { hoogste, registerrijen, gemeten: VANDAAG, bron: 'test' };
}

describe('de uitrolpoort van deploy-web', () => {
  it('weigert een echte deploy bij een gat, en noemt de migraties', () => {
    const poort = uitrolpoort(beoordeel(stand('0343', 3), MAP, VANDAAG), { droog: false, achterOk: false });
    expect(poort.weiger).toBe(true);
    expect(poort.regels.join('\n')).toContain('0344, 0346');
    expect(poort.regels.join('\n')).toContain(VLAG_ACHTER);
  });

  it('laat een echte deploy door als productie elke migratie draagt', () => {
    const poort = uitrolpoort(beoordeel(stand('0346', 5), MAP, VANDAAG), { droog: false, achterOk: false });
    expect(poort).toMatchObject({ weiger: false, luid: false });
  });

  it('de droge run weigert nooit, maar is luid', () => {
    const poort = uitrolpoort(beoordeel(stand('0343', 3), MAP, VANDAAG), { droog: true, achterOk: false });
    expect(poort).toMatchObject({ weiger: false, luid: true });
  });

  it('gaat door met de uitgeschreven vlag, en zegt dat', () => {
    const poort = uitrolpoort(beoordeel(stand('0343', 3), MAP, VANDAAG), { droog: false, achterOk: true });
    expect(poort).toMatchObject({ weiger: false, luid: true });
    expect(poort.regels.join('\n')).toContain(VLAG_ACHTER);
  });

  it('weigert ook als de stand zelf niet klopt (een gat ónder de lijn)', () => {
    const poort = uitrolpoort(beoordeel(stand('0346', 4), MAP, VANDAAG), { droog: false, achterOk: false });
    expect(poort.weiger).toBe(true);
  });

  it('weigert als het bestand onleesbaar is', () => {
    const poort = uitrolpoort(beoordeel(null, MAP, VANDAAG), { droog: false, achterOk: false });
    expect(poort.weiger).toBe(true);
  });
});
