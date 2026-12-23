import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import type { DeelUitkomst } from './deelkaart-delen';

let vorige: string | null = null;

/**
 * Legt de kaart zoals hij op het scherm staat vast als PNG en geeft hem aan het deelvenster van het systeem — QS8-953.
 *
 * ⚠️ **Wat je ziet is wat je deelt**: de afbeelding komt uit dezelfde view als de kaart op het scherm, dus er is geen
 *    tweede tekening die iets meer kan dragen dan groepsnaam, QR en "Doe mee". De view heeft `collapsable={false}`
 *    nodig, anders haalt Android hem weg.
 * ⚠️ Geen `width`/`height`: iOS rekent die in punten en Android in pixels. Zonder is het de eigen resolutie van het toestel.
 * ⚠️ Het tijdelijke bestand wordt niet meteen vrijgegeven, op Android kan de ontvangende app het nog lezen; pas
 *    bij de volgende deelactie ruimt de vorige op, zodat er nooit meer dan één blijft liggen.
 * ⚠️ Geen timeout op `shareAsync`: die wacht op een mens. Wegtikken is geen fout en lost gewoon op.
 */
export async function deelKaart(kaart: RefObject<View | null>): Promise<DeelUitkomst> {
  try {
    if (!(await Sharing.isAvailableAsync())) return 'mislukt';
    const uri = await captureRef(kaart, { format: 'png', result: 'tmpfile' });
    if (vorige !== null) releaseCapture(vorige);
    vorige = uri;
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    return 'gedeeld';
  } catch {
    return 'mislukt';
  }
}
