import { en } from '../i18n/en';
import { nl } from '../i18n/nl';

/**
 * De metatags voor het linkvoorbeeld — QS8-706.
 *
 * ⚠️⚠️ **Wat hier staat, is publiek en onherroepelijk.** Een crawler van
 *    WhatsApp of een mailprovider haalt de pagina op, leest deze tags en
 *    cachet het resultaat. Wie de uitnodigingslink ontvangt, óók wie er nooit
 *    op klikt en dus nooit lid wordt, ziet wat hier staat. Daarom is de
 *    functie een functie van het **adres van de app** en van niets anders: geen
 *    groepsnaam, geen ledental, geen code, geen afzender. Er is geen parameter
 *    waar een groepsgegeven doorheen kan (domeinregel 7 en 4).
 *
 * ⚠️ De export is statisch: elke route krijgt dezelfde tags. Dat is hier een
 *    voordeel en geen beperking — een voorbeeld dat per groep verschilt, zou
 *    precies de uitlek zijn die dit bestand uitsluit.
 *
 * ⚠️ De tekst komt uit de catalogi (nl én en), rechtstreeks en niet via
 *    `t()`: dit draait tijdens `expo export` zonder profiel, en de pagina is
 *    één bestand voor alle talen (`<html lang="nl">`).
 */

interface Metatag {
  /** `property` voor Open Graph, `name` voor de rest. */
  readonly soort: 'property' | 'name';
  readonly sleutel: string;
  readonly inhoud: string;
}

/**
 * De merkafbeelding uit `public/` (K16, QS8-1063): 1200x630, dus een grote kaart. Merk en belofte, verder niets.
 * `scripts/maak-linkvoorbeeld.mjs` tekent hem.
 */
export const BEELD_PAD = '/linkvoorbeeld.png';
const BEELD_BREEDTE = 1200;
const BEELD_HOOGTE = 630;

/**
 * ⚠️ QS8-797: de pagina is één bestand voor alle talen, dus de beschrijving draagt
 *    beide: de Nederlandse zin en de Engelse erachter. Een ontvanger die één van de
 *    twee niet leest, ziet toch een zin die hij begrijpt. Titel is de merknaam.
 *
 * ⚠️ QS8-1044 (besluit Quinten 23-12-2026, optie B): elke helft is één korte zin,
 *    "Werk samen aan je doelen. Work on your goals together." De lange versie werd in
 *    de kaart afgekapt. De belofte staat in `tests/beloftes/een-linkvoorbeeld-draagt-geen-groep.test.ts`.
 */
export function linkvoorbeeldBeschrijving(): string {
  return `${nl['linkvoorbeeld.beschrijving']} ${en['linkvoorbeeld.beschrijving']}`;
}

/**
 * De `<title>` van elke pagina — QS8-829. Dezelfde merknaam als `og:title`, en
 * net als die een vaste tekst: geen parameter, dus geen groepsnaam of code.
 *
 * ⚠️ Hij staat in `app/_layout.tsx` (via `expo-router/head`) en niet in
 *    `app/+html.tsx`: de prerender zet de `<title>` van react-helmet altijd vóór
 *    de rest van de head, ook als hij leeg is, en een browser of crawler leest de
 *    eerste. Een tweede `<title>` in de schil zou dus nooit gelezen worden.
 */
export function paginatitel(): string {
  return nl['linkvoorbeeld.titel'];
}

/**
 * ⚠️ `og:url` is het **algemene adres van de site** en nooit het adres van de pagina
 *    (QS8-829). De export is statisch, dus hij kent het adres van de pagina niet;
 *    en op `/uitnodiging/<code>` zou het adres van de pagina precies de code zijn die
 *    hier niet in hoort. Alle routes delen daardoor één voorbeeld, en dat is de
 *    bedoeling.
 */
export function linkvoorbeeldTags(appUrl: string): readonly Metatag[] {
  const basis = appUrl.replace(/\/+$/, '');
  const titel = paginatitel();
  const beschrijving = linkvoorbeeldBeschrijving();
  const beeld = `${basis}${BEELD_PAD}`;

  return [
    { soort: 'property', sleutel: 'og:type', inhoud: 'website' },
    { soort: 'property', sleutel: 'og:url', inhoud: `${basis}/` },
    { soort: 'property', sleutel: 'og:site_name', inhoud: titel },
    { soort: 'property', sleutel: 'og:title', inhoud: titel },
    { soort: 'property', sleutel: 'og:description', inhoud: beschrijving },
    { soort: 'property', sleutel: 'og:image', inhoud: beeld },
    { soort: 'property', sleutel: 'og:image:width', inhoud: String(BEELD_BREEDTE) },
    { soort: 'property', sleutel: 'og:image:height', inhoud: String(BEELD_HOOGTE) },
    { soort: 'name', sleutel: 'description', inhoud: beschrijving },
    { soort: 'name', sleutel: 'twitter:card', inhoud: 'summary_large_image' },
    { soort: 'name', sleutel: 'twitter:title', inhoud: titel },
    { soort: 'name', sleutel: 'twitter:description', inhoud: beschrijving },
    { soort: 'name', sleutel: 'twitter:image', inhoud: beeld },
  ];
}
