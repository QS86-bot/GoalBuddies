/** Pure rekenvorm van de arcering, los van `react-native-svg` zodat een test in Node hem kan laden — QS8-936. */
/** De begin- en eindpunten van de lijnen die een vierkant van `maat` diagonaal vullen. */
export function arceerlijnen(maat: number, tussenruimte: number): readonly { x1: number; y1: number; x2: number; y2: number }[] {
  const lijnen: { x1: number; y1: number; x2: number; y2: number }[] = [];
  // Lijnen van linksonder naar rechtsboven (45 graden); `d` loopt over beide diagonaalhelften heen.
  for (let d = tussenruimte; d < maat * 2; d += tussenruimte) {
    lijnen.push({ x1: Math.max(0, d - maat), y1: Math.min(maat, d), x2: Math.min(maat, d), y2: Math.max(0, d - maat) });
  }
  return lijnen;
}
