/**
 * Een foto verkleinen in de browser — QS8-901.
 *
 * ⚠️ **Alleen op web, en anders `null`.** Op native verkleint de kiezer zelf (`quality`); op web doet hij dat niet, en
 *    dan is een gewone telefoonfoto te groot voor de emmer.
 *
 * ⚠️ Mislukt het, dan ook `null`: de aanroeper gaat verder met het origineel, en de keuring van de emmer beslist.
 */

/** Pogingen van mooi naar klein; de eerste die past wint. */
export const POGINGEN = [
  { zijde: 1600, kwaliteit: 0.8 },
  { zijde: 1600, kwaliteit: 0.6 },
  { zijde: 1200, kwaliteit: 0.6 },
  { zijde: 800, kwaliteit: 0.5 },
] as const;

/** De maat waarin de langste zijde hoogstens `zijde` is. Vergroot nooit. */
export function pasIn(
  breedte: number,
  hoogte: number,
  zijde: number,
): { readonly breedte: number; readonly hoogte: number } {
  const schaal = Math.min(1, zijde / Math.max(breedte, hoogte));
  return {
    breedte: Math.max(1, Math.round(breedte * schaal)),
    hoogte: Math.max(1, Math.round(hoogte * schaal)),
  };
}

export async function verkleinInBrowser(uri: string, maxBytes: number): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;

  try {
    const beeld = await laad(uri);
    for (const poging of POGINGEN) {
      const blob = await teken(beeld, poging.zijde, poging.kwaliteit);
      if (blob !== null && blob.size <= maxBytes) return new Uint8Array(await blob.arrayBuffer());
    }
    return null;
  } catch {
    // Een beeld dat de browser niet kan lezen: de keuring op de bytes geeft straks de melding.
    return null;
  }
}

function laad(uri: string): Promise<HTMLImageElement> {
  return new Promise((klaar, mislukt) => {
    const beeld = document.createElement('img');
    beeld.onload = () => klaar(beeld);
    beeld.onerror = () => mislukt(new Error('beeld niet te lezen'));
    beeld.src = uri;
  });
}

function teken(beeld: HTMLImageElement, zijde: number, kwaliteit: number): Promise<Blob | null> {
  const maat = pasIn(beeld.naturalWidth, beeld.naturalHeight, zijde);
  const doek = document.createElement('canvas');
  doek.width = maat.breedte;
  doek.height = maat.hoogte;
  const pen = doek.getContext('2d');
  if (pen === null) return Promise.resolve(null);
  // JPEG kent geen doorzichtigheid; zonder deze grond wordt een doorzichtige PNG zwart.
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, maat.breedte, maat.hoogte);
  pen.drawImage(beeld, 0, 0, maat.breedte, maat.hoogte);
  return new Promise((klaar) => doek.toBlob(klaar, 'image/jpeg', kwaliteit));
}
