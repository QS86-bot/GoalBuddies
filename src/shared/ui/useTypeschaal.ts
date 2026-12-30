import { Platform, useWindowDimensions } from 'react-native';

import type { Typeschaal } from '../theme/tokens';

import { heeftGrofteWijzer } from './raakmaat';
import { typeschaalBij } from './typeschaal-vorm';

/**
 * De typeschaal van dit scherm (QS8-921): op de computer met een muis vanaf 900 breed de desktopschaal, anders die
 * van K50. **Een component leest tekst-, knop- en kopmaten hier en niet rechtstreeks uit `typeschaal`**, anders krijgt
 * hij op de computer de maat van het toestel; `tests/beloftes/een-typeschaal.test.ts` bewaakt dat.
 *
 * ⚠️ De breedte volgt het venster mee; de wijzer wordt per render gelezen en niet beluisterd. Wie een muis aan een
 *    tablet koppelt, ziet de andere schaal pas bij de volgende render.
 */
export function useTypeschaal(): Typeschaal {
  const { width } = useWindowDimensions();
  return typeschaalBij(width, Platform.OS, heeftGrofteWijzer());
}
