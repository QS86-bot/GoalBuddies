import type { Heldpalet } from '../theme';

/**
 * De tekening van elk heldensymbool als paden — QS8-1062. Overgenomen uit onze eigen `docs/helden-codex.html`
 * (vak van 24 bij 24); cirkels, ellipsen en de rechthoek zijn omgezet naar paden.
 *
 * ⚠️ Gegevens en geen kleur: `HeldEmbleem` kleurt ze met het heldenpalet. `vul` is een gevuld deel, anders een lijn.
 */
export interface Embleemdeel {
  readonly d: string;
  readonly vul?: true;
}

function ellips(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;
}

const cirkel = (cx: number, cy: number, r: number): string => ellips(cx, cy, r, r);

export const HELDEMBLEMEN: Readonly<Record<keyof Heldpalet, readonly Embleemdeel[]>> = {
  strix: [
    { d: ellips(12, 13.5, 6.2, 6.8) },
    { d: `${cirkel(9.3, 12, 1.7)}${cirkel(14.7, 12, 1.7)}` },
    { d: `${cirkel(9.3, 12, 0.4)}${cirkel(14.7, 12, 0.4)}`, vul: true },
    { d: 'M12 13.2L10.8 15.4L13.2 15.4ZM6.5 8.2L4.8 4.6L8.6 6.3ZM17.5 8.2L19.2 4.6L15.4 6.3Z' },
  ],
  ignis: [
    { d: 'M9.8 10.5H14.1A2.6 2.6 0 0 1 16.7 13.1V15.9A2.6 2.6 0 0 1 14.1 18.5H9.8A2.6 2.6 0 0 1 7.2 15.9V13.1A2.6 2.6 0 0 1 9.8 10.5Z' },
    { d: 'M9.4 10.5V8.6M12 10.5V7.8M14.6 10.5V8.6' },
    { d: 'M13 7.4C13.9 6.2 13.6 5 12.6 4.2C13.4 5.4 12.9 6.4 12.1 7.1C11.6 6 11.9 5.1 12.6 4.4C11.3 4.8 10.7 6.1 11.3 7.4Z', vul: true },
  ],
  meridian: [
    { d: cirkel(12, 12, 7.4) },
    { d: 'M12 6.2V7.6M12 16.4V17.8M6.2 12H7.6M16.4 12H17.8' },
    { d: 'M14.6 9.4L12.9 12.9L9.4 14.6L11.1 11.1Z', vul: true },
  ],
  forge: [
    { d: cirkel(12, 6.4, 1.5) },
    { d: 'M12 7.9L7.6 18.6M12 7.9L16.4 18.6M9.3 13.6H14.7M7.6 18.6H9.6M14.4 18.6H16.4' },
  ],
  lucerna: [
    { d: 'M8.6 17.4C8.6 14.6 9.8 13 12 13C14.2 13 15.4 14.6 15.4 17.4Z' },
    { d: 'M7.2 17.4H16.8M7.8 19.4H16.2M12 13V10.6M15.4 15C17 14.4 18 13 17.8 11.4' },
    { d: 'M12 10.6C10.9 9.6 11 8.2 12 7.2C13 8.2 13.1 9.6 12 10.6Z', vul: true },
  ],
  quip: [
    { d: 'M17 5.5C13 6 9.5 9.5 8 15.5C10 14.8 12 13.8 13.4 12.2M8 15.5L6.2 18.4' },
    { d: 'M10.2 12.6L11.6 13.6M11.6 10.6L13 11.6M17.6 6.4L18.6 5M18.8 8L20.2 7.6M15.8 4.6L15.4 3.2' },
  ],
};
