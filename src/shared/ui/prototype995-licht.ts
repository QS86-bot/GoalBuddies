/** PROTOTYPE QS8-995: licht of donker palet, uit de achtergrond. */
export function luminantie995(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
}
