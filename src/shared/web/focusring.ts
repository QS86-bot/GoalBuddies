/**
 * De focusring op het web (QS8-1064, K58 A, besluit Quinten 24-12-2026): **een buitenring van 2px in het accent, op
 * 2px afstand, bij `:focus-visible`, overal.**
 *
 * ⚠️ **Eén regel in CSS en geen stijl per component.** Tot K58 kleurde elk component bij `onFocus` zijn eigen rand, en
 *    wat het vergat (een `Pressable` in een kaart, een link) had geen ring. Een gevulde hoofdknop (K02) heeft
 *    bovendien al een rand in die kleur, dus daar zag je niets. `:focus-visible` laat de browser beslissen of de
 *    focus van het toetsenbord kwam; een tik of klik tekent geen ring.
 * ⚠️ `!important`, omdat react-native-web op invoervelden zelf `outline: none` zet.
 * ⚠️ Het accent haalt 3:1 op elke ondergrond (`accentafstand.test.ts`), dus de ring is overal te zien.
 */
export const FOCUSRING = { breedte: 2, afstand: 2 } as const;

const STIJL_ID = 'gb-focusring';

export function focusringCss(kleur: string): string {
  return `:focus-visible{outline:${FOCUSRING.breedte}px solid ${kleur} !important;outline-offset:${FOCUSRING.afstand}px !important;}`;
}

/** Zet of vervangt de ene focusregel in `<head>`. Buiten de browser doet hij niets. */
export function zetFocusring(kleur: string): void {
  const doc = (globalThis as { document?: Document }).document;
  if (doc === undefined) return;
  let stijl = doc.getElementById(STIJL_ID);
  if (stijl === null) {
    stijl = doc.createElement('style');
    stijl.id = STIJL_ID;
    doc.head.appendChild(stijl);
  }
  stijl.textContent = focusringCss(kleur);
}
