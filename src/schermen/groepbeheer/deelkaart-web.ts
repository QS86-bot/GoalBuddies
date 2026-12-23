import { t } from '@/shared/i18n';
import { maakQr } from '@/shared/qr';
import { grafemen } from '@/shared/tekst';
import { deelkaartKleuren as kleur } from '@/shared/theme/tokens';

/**
 * De deelkaart als PNG, alleen op het web — QS8-931.
 *
 * ⚠️ **Rechtstreeks op een canvas en niet via SVG-rasterisatie**, zodat er geen afhankelijkheid van een
 *    `foreignObject` of een ingebed lettertype is. De matrix komt uit `maakQr()`, dezelfde als op het scherm.
 * ⚠️ **Teken voor teken breken op grafemen**, nooit `slice`: de groepsnaam mag een emoji dragen (CLAUDE.md, Emoji).
 */

const B = 720;
const H = 960;
const ZONE = 4;

export type BewaarUitkomst = 'gedeeld' | 'bewaard' | 'afgebroken' | 'mislukt';

const MAX_REGELS = 4;

/** Breekt een naam in regels die binnen `max` pixels passen; een te lang woord breekt op grafemen. */
export function breekNaam(naam: string, past: (tekst: string) => boolean): string[] {
  const regels: string[] = [];
  let regel = '';
  for (const woord of naam.split(/\s+/u).filter((w) => w !== '')) {
    const kandidaat = regel === '' ? woord : `${regel} ${woord}`;
    if (past(kandidaat)) {
      regel = kandidaat;
      continue;
    }
    if (regel !== '') regels.push(regel);
    regel = '';
    for (const teken of grafemen(woord)) {
      if (regel !== '' && !past(regel + teken)) {
        regels.push(regel);
        regel = '';
      }
      regel += teken;
    }
  }
  if (regel !== '') regels.push(regel);
  return regels;
}

/** Kapt op grafemen tot de tekst met een beletselteken past. */
export function kapMetBeletsel(tekst: string, past: (t: string) => boolean): string {
  const tekens = grafemen(tekst);
  while (tekens.length > 0 && !past(`${tekens.join('')}\u2026`)) tekens.pop();
  return `${tekens.join('')}\u2026`;
}

function tekenCode(ctx: CanvasRenderingContext2D, link: string, y: number, grootte: number): boolean {
  const matrix = maakQr(link);
  if (matrix === null) return false;
  const module = Math.floor(grootte / (matrix.length + 2 * ZONE));
  const totaal = module * (matrix.length + 2 * ZONE);
  const x0 = (B - totaal) / 2;
  ctx.fillStyle = kleur.papier;
  ctx.fillRect(x0, y, totaal, totaal);
  ctx.fillStyle = kleur.inkt;
  matrix.forEach((rij, my) =>
    rij.forEach((donker, mx) => {
      if (donker) ctx.fillRect(x0 + (mx + ZONE) * module, y + (my + ZONE) * module, module, module);
    }),
  );
  return true;
}

function tekenKaart(canvas: HTMLCanvasElement, groepsnaam: string, link: string): boolean {
  const ctx = canvas.getContext('2d');
  if (ctx === null) return false;
  canvas.width = B;
  canvas.height = H;
  ctx.fillStyle = kleur.papier;
  ctx.fillRect(0, 0, B, H);
  ctx.strokeStyle = kleur.rand;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, B - 4, H - 4);
  ctx.fillStyle = kleur.inkt;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 56px system-ui, sans-serif';
  const breed = (tekst: string) => ctx.measureText(tekst).width <= B - 120;
  const alle = breekNaam(groepsnaam, breed);
  // ⚠️ Past de naam niet, dan sluit de laatste regel met een beletselteken en kapt op grafemen: nooit stil afgesneden.
  const regels = alle.length <= MAX_REGELS ? alle : [...alle.slice(0, MAX_REGELS - 1), kapMetBeletsel(alle.slice(MAX_REGELS - 1).join(' '), breed)];
  regels.forEach((regel, i) => ctx.fillText(regel, B / 2, 130 + i * 68));
  if (!tekenCode(ctx, link, 130 + 4 * 68 + 10, 460)) return false;
  ctx.font = '700 64px system-ui, sans-serif';
  ctx.fillText(t('deelkaart.doe_mee'), B / 2, H - 80);
  return true;
}

function alsBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((oplossen) => canvas.toBlob((blob) => oplossen(blob), 'image/png'));
}

/** Deelt de kaart als bestand waar het kan, anders download. Een mislukking is `mislukt`, nooit een stil succes. */
export async function bewaarKaart(groepsnaam: string, link: string): Promise<BewaarUitkomst> {
  try {
    const canvas = document.createElement('canvas');
    if (!tekenKaart(canvas, groepsnaam, link)) return 'mislukt';
    const blob = await alsBlob(canvas);
    if (blob === null) return 'mislukt';
    const bestand = new File([blob], 'deelkaart.png', { type: 'image/png' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [bestand] })) {
      await navigator.share({ files: [bestand] });
      return 'gedeeld';
    }
    const url = URL.createObjectURL(blob);
    const anker = document.createElement('a');
    anker.href = url;
    anker.download = 'deelkaart.png';
    anker.click();
    // Niet direct intrekken: Safari en Firefox starten de download asynchroon (QS8-931, L4).
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'bewaard';
  } catch (fout) {
    // Wie het deelvenster wegtikt (AbortError) heeft niets misgedaan: geen melding en geen succes.
    return fout instanceof DOMException && fout.name === 'AbortError' ? 'afgebroken' : 'mislukt';
  }
}
