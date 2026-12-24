/**
 * Tekent het beeld van het linkvoorbeeld (`public/linkvoorbeeld.png`, 1200x630) — K16 (QS8-1063).
 *
 * ⚠️ Dit script is de bron, de PNG is het verslag (zoals `maak-iconen.mjs`). Draai
 *    `node scripts/maak-linkvoorbeeld.mjs` om hem opnieuw te maken. Vraagt Playwright met zijn Chromium.
 *
 * ⚠️ **Publiek en onherroepelijk** (domeinregel 7 en 4): een crawler cachet dit beeld. Er staat alleen het
 *    merk en de belofte op, geen groep, naam of code. De kop is dezelfde zin als `welkom.kop` in de
 *    catalogus; `tests/scripts/linkvoorbeeld-beeld.test.ts` legt kop en kleuren naast elkaar.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const BREEDTE = 1200;
export const HOOGTE = 630;
export const KOP = 'Doelen haal je samen.';

// src/shared/theme/tokens.ts — thema `navy` (uiterlijk B).
export const BG = '#0e1730';
export const ACCENT = '#e8b648';

const UIT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'linkvoorbeeld.png');

/** De pagina die gefotografeerd wordt. Het merk zijn de twee gekoppelde ringen van het icoon. */
export function linkvoorbeeldHtml({ kop, bg, accent }) {
  return `<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><style>
  html, body { margin: 0; padding: 0; width: ${BREEDTE}px; height: ${HOOGTE}px; }
  body { background: ${bg}; color: ${accent}; font-family: Inter, 'DejaVu Sans', sans-serif;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 56px; }
  .merk { display: flex; align-items: center; gap: 28px; font-size: 56px; font-weight: 600; }
  h1 { margin: 0; font-size: 84px; font-weight: 800; text-align: center; max-width: 1080px; }
</style></head><body>
  <div class="merk">
    <svg width="132" height="84" viewBox="0 0 132 84" fill="none" stroke="${accent}" stroke-width="11" aria-hidden="true">
      <circle cx="47" cy="42" r="34"/><circle cx="85" cy="42" r="34"/>
    </svg>
    <span>GoalBuddies</span>
  </div>
  <h1>${kop}</h1>
</body></html>`;
}

async function teken() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  try {
    const pagina = await browser.newPage({ viewport: { width: BREEDTE, height: HOOGTE }, deviceScaleFactor: 1 });
    await pagina.setContent(linkvoorbeeldHtml({ kop: KOP, bg: BG, accent: ACCENT }), { timeout: 30_000 });
    await pagina.screenshot({ path: UIT, timeout: 30_000 });
  } finally {
    await browser.close();
  }
  console.log(`geschreven: ${UIT}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await teken();
