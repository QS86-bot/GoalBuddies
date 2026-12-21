/**
 * Waar een terugknop heen gaat — QS8-905. De keuze zelf, zonder React, zodat hij in node te toetsen is.
 *
 * `terug` is wat `router.back()` doet, `naar` is de vaste bestemming. Een scherm met `vast` gaat altijd naar
 * `naar` (een onderdeel gaat naar zijn lijst, ook als de geschiedenis een ander onderdeel noemt); zonder
 * `vast` gaat het terug naar waar je was, en alleen zonder geschiedenis naar `naar`.
 */
export type TerugKeuze = 'terug' | 'naar';

export function kiesTerug(heeftGeschiedenis: boolean, vast: boolean): TerugKeuze {
  if (vast) return 'naar';
  return heeftGeschiedenis ? 'terug' : 'naar';
}
