// ⚠️ Geen imports, met opzet: een test voedt deze beslissing zonder React Native of de database te laden.

/**
 * De beslissing zelf, los van React zodat een test hem gedragsmatig kan voeden: verschuift de huddledag, dan wordt er
 * eerst om een bevestiging gevraagd en gaat er niets naar de server; anders wordt er meteen bewaard.
 */
export async function slaOpMetBevestiging(
  dagVerzet: boolean,
  vraag: () => void,
  bewaar: () => Promise<void>,
): Promise<void> {
  if (dagVerzet) {
    vraag();
    return;
  }
  await bewaar();
}
