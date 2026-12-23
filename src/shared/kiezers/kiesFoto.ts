import * as ImagePicker from 'expo-image-picker';

import { base64NaarBytes, herkenFormaat, ontdoeVanMetadata } from '../afbeelding';

import { verkleinInBrowser } from './verklein';

/**
 * Een foto kiezen — QS8-71 (groepschat) en QS8-391 (bewijs bij een voltooiing).
 *
 * ⚠️ **Losgetrokken van het scherm, en niet alleen om onder de vijftig regels te
 *    blijven.** Dit stuk kent vier uitgangen — geen toestemming, afgebroken,
 *    geen bruikbare data, en gelukt — en dat is de enige vorm waarin ze los te
 *    toetsen zijn. Zelfde reden en zelfde vorm als `kiesAfbeelding()` in
 *    `src/modules/auth/useAvatarKeuze.ts`.
 *
 * ⚠️⚠️ **Hij staat in `shared/kiezers` sinds 11-09-2026** (QS8-423). Hij stond
 *    in `shared/ui`, en de meting hieronder is de reden dat hij niet in
 *    `modules/buddies` kán staan — maar `shared/ui` was het verkeerde antwoord
 *    op een juiste meting: een kiezer rendert niets, draagt geen label en kent
 *    geen toon. De alinea hieronder zegt dat zelf al met zoveel woorden.
 *
 * ⚠️ **De oorspronkelijke meting, en hij staat nog.** `expo-image-picker` sleept react-native mee, en de
 *    barrel van een module wordt door tests geïmporteerd die geen RN-omgeving
 *    hebben. 📏 Met dit bestand in `modules/buddies/index.ts` viel
 *    `tests/rls/doorloop.test.ts` om op `ReferenceError: __DEV__ is not
 *    defined` — die test importeert `modules/buddies` uit de barrel, en
 *    schrijft bij `modules/auth` al met zoveel woorden op dat hij dáár het
 *    bronbestand pakt om precies deze reden. Een fotokiezer is bovendien geen
 *    module-communicatie maar een platformvermogen; hij hoort in de laag die
 *    het platform al kent.
 *
 * ⚠️ De foutsleutels staan in het type en niet als losse strings: een sleutel
 *    die niet in de catalogus bestaat, is dan een typefout en geen lege melding.
 *    Vandaar een **unie** en geen `string`: bij QS8-391 kwam er een tweede
 *    aanroeper bij, en dan is "welke sleutels mogen hier staan" precies de vraag
 *    die het type hoort te beantwoorden.
 */
export type Fotofoutsleutel =
  | 'chatfoto.kiezen_mislukt'
  | 'bewijsfoto.kiezen_mislukt'
  | 'todofoto.kiezen_mislukt';

export type Fotokeuze =
  | { readonly soort: 'afgebroken' }
  | { readonly soort: 'fout'; readonly sleutel: Fotofoutsleutel }
  | { readonly soort: 'gekozen'; readonly data: Uint8Array; readonly mime: string };

export interface Fotokeuzeopties {
  /**
   * Verklein de foto in de browser tot hij onder deze grens past (QS8-901).
   *
   * ⚠️ `quality` hieronder doet op web niets: `ExponentImagePicker.web.ts` leest die optie niet. Een telefoonfoto van
   *    een paar MB loopt daar dus vast op de grens van de emmer. Op native doet `quality` het werk en doet dit niets.
   */
  readonly verkleinTotBytes?: number;
  /** `camera`: meteen een foto maken in plaats van er een kiezen. Alles na de opname is hetzelfde. */
  readonly bron?: 'bibliotheek' | 'camera';
}

/**
 * ⚠️ **Geen `aspect` en geen vierkante uitsnede**, anders dan bij de avatar. Een
 *    avatar ís rond; een foto in een gesprek is wat iemand liet zien, en die
 *    bijsnijden verandert wat hij bedoelde.
 *
 * ⚠️ `quality` staat laag omdat beide buckets op 1 MB dicht zitten (migratie
 *    0222 en 0227). Dat is een gemak en geen grendel — de keuring in
 *    `keurChatfoto()` / `keurBewijsfoto()` en de buckets zelf zijn dat wél.
 *
 * ⚠️⚠️ **En hier staat met opzet géén grootte-poort vóór het lezen, anders dan
 *    in `kiesDocument()` — QS8-436.** Dat is geen omissie maar een meting.
 *
 *    `kiesDocument()` kreeg er bij QS8-431 wél een, omdat `leesBestand()` daar
 *    in onze eigen code staat: er is een "ervóór". Hier maakt `base64: true` de
 *    bytes bínnen de picker-aanroep, dus tegen de tijd dat wij het asset in
 *    handen hebben is het geheugen al uitgegeven. Er is geen moment waarop een
 *    poort iets kán voorkomen.
 *
 *    ⚠️⚠️ **Maar de échte reden is een andere, en die is zwaarder: `fileSize`
 *       en de bytes die wij versturen gaan over verschillende bestanden.** 📏
 *       Gelezen in de meegeleverde native bron van `expo-image-picker` 57.0.14:
 *
 *       - **Android** (`MediaHandler.kt`) zet `fileSize = fileData?.fileSize ?:
 *         outputFile.length()`, en `fileData` komt uit een query op
 *         `OpenableColumns.SIZE` van de **bron**-URI. Het gecomprimeerde
 *         uitvoerbestand is alleen de terugval, dus in de praktijk is het altijd
 *         de originele grootte.
 *       - **iOS** (`ImageUtils.swift`) geeft voor HEIC, TIFF, AVIF, WEBP en BMP
 *         de **rauwe** bytes terug — `quality` doet daar niets. Alleen de
 *         `default`-tak hercodeert naar JPEG.
 *       - En `base64`, wat wij lezen, is op beide platformen de gecomprimeerde
 *         versie; op iOS altijd JPEG (`readJpegBase64From`, met een comment in
 *         de bron erbij).
 *
 *       Bij een HEIC van 3 MB — de standaard op een iPhone — is `fileSize` dus
 *       3 MB terwijl deze functie een JPEG van een paar honderd kB teruggeeft.
 *       **Een poort daarop weigert een foto die ruim binnen de emmergrens valt:
 *       een regressie voor de gewone gebruiker en geen bescherming.**
 *
 *    ⚠️ Die meting is gelezen uit één versie en kan bij een upgrade verlopen,
 *       en daarom staat ze onder een grendel in plaats van alleen hier:
 *       `tests/beloftes/de-fotokiezer-meet-een-ander-bestand-dan-hij-verstuurt.test.ts`
 *       wordt rood zodra de major verschuift, zodra een van de drie gelezen
 *       takken uit de bron verdwijnt, of zodra iemand hier `fileSize` uitleest.
 *       De afweging staat in
 *       `docs/decisions/2026-09-21-de-poort-die-er-met-reden-niet-staat.md`.
 *
 * ⚠️ **De foutsleutel komt van de aanroeper**, want de melding hoort bij het
 *    scherm waar je staat en niet bij de kiezer. Alleen de sleutel verschilt;
 *    de vier uitgangen zijn identiek, en die zijn de reden dat dit een eigen
 *    bestand is.
 *
 * ⚠️⚠️ **`ontdoeVanMetadata()` staat hier en niet in `uploadChatfoto()`, en dat
 *    is een keuze.** De bytes die deze functie teruggeeft, gaan naar het scherm
 *    (voor de voorvertoning) én naar de upload. Knippen we pas bij het uploaden,
 *    dan bestaat er een moment waarop de app een afbeelding mét coördinaten in
 *    handen heeft en doorgeeft. Hier is de enige plek waar de bytes de app
 *    binnenkomen, en dus de enige plek waar "ze zijn nooit ongeknipt geweest"
 *    een ware zin is.
 *
 * ⚠️⚠️ **En daarom geldt de knip sinds deze samenvoeging voor béide emmers en
 *    niet alleen voor de chat.** Een bewijsfoto gaat naar de groepsgenoten die
 *    hem beoordelen; die draagt dezelfde coördinaten en hetzelfde tijdstip. Dat
 *    de kiezer één functie is, is precies waarom de tweede aanroeper dit gratis
 *    meekreeg — en het is de reden om de knip hier te houden en niet per upload
 *    te herhalen.
 *
 * ⚠️ **Mislukt het knippen, dan is er geen foto.** Niet een foto zonder
 *    voorvertoning, niet een foto die het toch probeert: de faalstand valt dicht
 *    (QS8-395).
 */
export async function kiesFoto(
  sleutel: Fotofoutsleutel,
  opties: Fotokeuzeopties = {},
): Promise<Fotokeuze> {
  const camera = opties.bron === 'camera';
  const toestemming = camera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!toestemming.granted) return { soort: 'fout', sleutel };

  const instelling = { mediaTypes: ['images' as const], quality: 0.6, base64: true };
  const keuze = camera
    ? await ImagePicker.launchCameraAsync(instelling)
    : await ImagePicker.launchImageLibraryAsync(instelling);

  const gekozen = keuze.canceled ? null : (keuze.assets[0] ?? null);
  if (gekozen === null) return { soort: 'afgebroken' };

  // ⚠️ Verkleinen komt voor het knippen: de browser draait de foto recht met de EXIF-stand die de knip weghaalt.
  const kleiner =
    opties.verkleinTotBytes === undefined
      ? null
      : await verkleinInBrowser(gekozen.uri, opties.verkleinTotBytes);
  const base64 = gekozen.base64 ?? null;
  const bytes = kleiner ?? (base64 === null ? null : base64NaarBytes(base64));
  if (bytes === null) return { soort: 'fout', sleutel };

  // ⚠️⚠️ **Het formaat komt uit de bytes en niet uit `gekozen.mimeType`** —
  //    QS8-547. Die eigenschap beschrijft het bestand dat de picker op schijf
  //    zette; `base64` hierboven is een JPEG die daar los van staat. Op een
  //    iPhone liepen die twee uit elkaar bij élke HEIC-foto — de standaard —
  //    en dan weigerde `ontdoeVanMetadata()` een formaat dat er niet in zat.
  const mime = herkenFormaat(bytes);
  if (mime === null) return { soort: 'fout', sleutel };

  const schoon = ontdoeVanMetadata(bytes, mime);
  if (!schoon.ok) return { soort: 'fout', sleutel };

  return { soort: 'gekozen', data: schoon.data, mime };
}
