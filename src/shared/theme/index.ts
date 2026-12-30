/**
 * De publieke rand van het design system.
 *
 * ⚠️ Componenten lezen kleuren uitsluitend hiervandaan. Een hexwaarde in een
 *    component is een fout: de twee Q-Projects-apps delen dit stelsel, en een
 *    losse kleur laat ze uit elkaar lopen.
 */

export type { Afstandsschaal, Categoriekleuren, Heldkleuren, Heldpalet, Palette } from './tokens';
export {
  categoriekleurenNavy,
  categoriekleurenNavyLight,
  fontMono,
  fontSans,
  kapitaal,
  LETTERFAMILIE,
  TEKST_MINIMUM,
  typeschaal,
  typeschaalDesktop,
  typeschaalVoor,
  type Typemaat,
  type Typeschaal,
  type Typeschaalvorm,
  type Lettergewicht,
  heldkleurenNavy,
  heldkleurenNavyLight,
  afstand,
  afstandVoor,
  arcering,
  cijfer,
  HELDPALETSLEUTELS,
  PALETSLEUTELS,
  radius,
  RAAKMAAT_GROF,
  RAAKMAAT_TAB,
  RAND_HOOFDPANEEL,
  regel,
  inspringing,
  roles,
  space,
  vorm,
} from './tokens';
export { kaartscheiding, type Kaartscheiding } from './kaart';
export { knopkleuren, knopmaat, knopmaatVoor, KNOPVARIANTEN, metDekking, uitgeschakeldeDekking, type Knopkleuren, type KnopVariant } from './knop';
export { accentTekstKleur, legeDagRand, risicolabelKleur, voorbeeldtekstKleur } from './tekstkleuren';
export { rondjekleuren, RONDJE_DEKKING, SYMBOOLTONEN, type Rondjekleuren, type Symbooltoon } from './symbooltoon';
export { contrastRatio, WCAG } from './contrast';
export { pictogramkleurenDonker, pictogramkleurenLicht, type Pictogramkleuren } from './pictogramkleuren';
export { heldVlak, type HeldVlak } from './heldenbord';
export {
  allePaletten,
  STANDAARD_MODUS,
  STANDAARD_UITERLIJK,
  MODI,
  schaduwVoor,
  UITERLIJK_IDS,
  UITERLIJKEN,
  uiterlijk,
  type Modus,
  type Uiterlijk,
  type UiterlijkId,
  type UiterlijkPalet,
  type Verloop,
} from './uiterlijken';

export {
  navyLightTheme,
  navyTheme,
  STANDAARD_THEMAKEUZE,
  themeFor,
  themeVoorKeuze,
  uiterlijkIdVoor,
  type Dichtheid as ThemaDichtheid,
  type Theme,
  type Themakeuze,
} from './themes';

export { ThemeProvider, useTheme } from './ThemeProvider';
