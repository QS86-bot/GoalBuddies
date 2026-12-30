import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import { Stack, usePathname, useRouter, useSegments, type Href } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  PerAccount,
  ProfielProvider,
  SessionProvider,
  useTijdzoneSync,
  useRoutebestemming,
  useSession,
} from '@/modules/auth';
import { fetchOpenstaandeMeldingen } from '@/modules/buddies';
import {
  expoPush,
  maakWebPushBron,
  registreerPushToken,
  zetPushBron,
} from '@/modules/notifications';
import { UiterlijkProvider, useKoppelUiterlijk } from '@/modules/uiterlijk/react';
import { vangInstallatieaanbod } from '@/shared/pwa';
import { clientEnv } from '@/lib/env';
import {
  koppelGlobaleFouten,
  maakSentrySink,
  releaseVoor,
  reportError,
  setErrorSink,
} from '@/lib/observability';
import { apparaatVoorkeuren, t, zetTaalUitApparaat } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { RootVangnet, useGehydrateerd, Verbindingsbalk, zetMeldingWacht } from '@/shared/ui';
import { installeerWerker } from '@/shared/werker';
import { useInstapwacht } from '@/schermen/onboarding';
import { useVolgTaal } from '@/shared/i18n/react';
import { paginatitel } from '@/shared/web/linkvoorbeeld';
import { zetFocusring } from '@/shared/web/focusring';
import { meldAppGestart } from '@/shared/web/startmelding';

/**
 * De wortel van de app. Alles wat elk scherm nodig heeft, hangt hier.
 *
 * ⚠️ De volgorde van de providers is niet vrij. `UiterlijkProvider` (die het `ThemeProvider` draagt) staat bóven de
 *    navigatie, anders valt hij bij elke routewissel weg en flitst het verkeerde
 *    thema. En `ProfielProvider` staat ónder `SessionProvider`, want zonder
 *    sessie is er geen profiel om te laden.
 */
export default function RootLayout() {
  useVolgTaal();
  // QS8-915: `beforeinstallprompt` vuurt één keer en vroeg; de bron moet luisteren vóór Instellingen opent.
  useEffect(() => vangInstallatieaanbod(), []);
  // QS8-949: hier en niet in `Shell`, zodat ook een app die in `RootVangnet` landt als gestart telt.
  useEffect(() => meldAppGestart(), []);
  // ⚠️ QS8-710: het vangnet staat BOVEN alle providers en niet erbinnen. Een fout
  //    in `ThemeProvider`, `Screen` of `Taakbalk` valt dan in een foutstaat die
  //    geen van die dingen gebruikt (`RootVangnet`).
  return (
    <PadVangnet>
      {/* ⚠️ QS8-829: de `<title>` van elke webpagina, ook in de prerender. Een vaste
          tekst en verder niets: `Head` tekent niets in de body, dus de hydratie
          (QS8-740) ziet hetzelfde. Dit is de énige `expo-router/head` in de app;
          `tests/beloftes/een-linkvoorbeeld-draagt-geen-groep.test.ts` houdt dat zo.
          ⚠️ Alleen op web: op iOS vraagt `Head` bij elke render de `origin` uit de
          Expo-config, en zonder die waarde gooit hij (dev) of toont hij een
          `alert()` (productie). Gelezen in expo-router 57.0.13, `head/url.js`. */}
      {Platform.OS === 'web' ? (
        <Head>
          <title>{paginatitel()}</title>
        </Head>
      ) : null}
      <SafeAreaProvider>
        <UiterlijkProvider>
          <SessionProvider>
            <ProfielProvider>
              <Shell />
            </ProfielProvider>
          </SessionProvider>
        </UiterlijkProvider>
      </SafeAreaProvider>
    </PadVangnet>
  );
}

/**
 * Het vangnet met het pad als resetsleutel: een padwissel haalt de foutstaat weg.
 *
 * ⚠️ **`usePathname()` staat hier en niet in `RootLayout`.** Dat hook abonneert
 *    op de routestore; stond hij in `RootLayout`, dan maakte elke navigatie daar
 *    een nieuw kindelement en renderden alle providers, `Shell` en `Stack` mee.
 *    In deze wrapper blijft `children` hetzelfde element en slaat React de rest
 *    over (code-critic, QS8-710).
 */
function PadVangnet({ children }: { readonly children: ReactNode }) {
  const pad = usePathname();

  return <RootVangnet resetSleutel={pad}>{children}</RootVangnet>;
}

/**
 * Het ene lettertype (QS8-1064, K49): Inter in drie gewichten, één keer geladen. De namen zijn die van
 * `LETTERFAMILIE` in `tokens.ts`. ⚠️ Een laadfout houdt de app niet tegen: dan tekent hij de systeemletter.
 */
const LETTERTYPEN = { Inter_400Regular, Inter_600SemiBold, Inter_700Bold };

function Shell() {
  const theme = useTheme();
  const [letterGeladen, letterFout] = useFonts(LETTERTYPEN);
  // K58 (QS8-1064): de ene focusring op het web, in het accent van het gekozen uiterlijk.
  useEffect(() => {
    if (Platform.OS === 'web') zetFocusring(theme.colors.accent);
  }, [theme.colors.accent]);
  // ⚠️ QS8-740: wat van de taal afhangt wordt pas getekend ná de hydratie. De
  //    prerender (`expo export`) kent het apparaat niet en rendert in de taal van
  //    de bouwmachine; elke client met een andere taal gaf daardoor React-fout
  //    #418. Server en eerste clientronde tekenen nu hetzelfde: alleen de
  //    achtergrond. Zie `useGehydrateerd`.
  // ⚠️ QS8-1064: en pas als het lettertype er is (of niet kon laden), anders verspringt elke regel één keer.
  const klaar = useGehydrateerd() && (letterGeladen || letterFout !== null);

  return (
    // De achtergrondkleur staat óók hier, niet alleen op elk scherm. Tijdens een
    // routeovergang is heel even de laag hieronder zichtbaar, en die hoort niet
    // wit te zijn in de donkere modus.
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      {klaar ? (
        <>
          <Routewacht />
          <Uitnodigingswacht />
          <Pushwacht />
          <Meldingwacht />
          <Tijdzonewacht />
          <Uiterlijkwacht />
          <Verbindingsbalk>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: theme.colors.bg },
              }}
              // ⚠️ QS8-961: geen scherm houdt de gegevens van een vorig account vast. De tabbladen
              //    doen dit zelf (`(tabs)/_layout`), anders begint ook hun navigator opnieuw.
              screenLayout={({ children, route }) =>
                route.name === '(tabs)' ? <>{children}</> : <PerAccount>{children}</PerAccount>
              }
            />
          </Verbindingsbalk>
        </>
      ) : null}
    </View>
  );
}

/**
 * Verzoent de uiterlijkvoorkeur met de account zodra er een sessie is — QS8-731.
 *
 * ⚠️ **Een wacht en geen scherm**, om dezelfde reden als `Tijdzonewacht`: de provider staat bóven de sessie
 *    (anders flitst het thema bij elke routewissel) en kent dus zelf geen gebruiker. Zonder deze wacht blijft
 *    de keuze op het apparaat en reist ze nooit mee.
 */
function Uiterlijkwacht() {
  const { userId } = useSession();
  useKoppelUiterlijk(userId);
  return null;
}

/**
 * Houdt de tijdzone van het profiel gelijk aan die van het apparaat — QS8-472.
 *
 * ⚠️ **Een wacht en geen scherm**, om dezelfde reden als `Pushwacht`: dit moet
 *    bij elke start gebeuren en niet pas als iemand toevallig zijn profiel
 *    opent. Het handmatige veld dat hier de tegenhanger van was, is met dit
 *    issue verdwenen; staat deze wacht er niet, dan is er géén pad meer waarlangs
 *    een tijdzone ooit nog verandert.
 *
 * ⚠️ Binnen `ProfielProvider`, want de hook leest het geladen profiel. Staat hij
 *    erbuiten, dan is `profiel` altijd `null` en doet hij stilletjes niets.
 */
function Tijdzonewacht() {
  useTijdzoneSync();
  return null;
}

/**
 * Registreert het pushtoken van dit apparaat zodra er een sessie is — QS8-91.
 *
 * ⚠️ Bij elke start opnieuw, en dat is geen verspilling. `push_tokens.token` is
 *    uniek, dus wie zich het laatst registreert krijgt het token op zijn naam.
 *    Op een gedeeld apparaat is dat precies goed: zonder dit blijft de vorige
 *    gebruiker meldingen krijgen op een telefoon waar hij niet meer op zit.
 *
 * ⚠️ **De bron wordt één keer gezet, buiten de component.** Niet in een
 *    `useEffect`, want het is een registratie en geen neveneffect van renderen.
 *    Dit leest als wat het is: de app kiest bij het opstarten zijn pushbron.
 *
 * ⚠️ **Twee bronnen, één interface — precies waar `tokens.ts` op ontworpen was.**
 *    Op web `maakWebPushBron()` (QS8-124), op native `expoPush` (Q-TODO B4,
 *    toestemming van Quinten op 21-08-2026). Eén regel, en verder niets: geen
 *    scherm, geen datalaag, geen Edge Function.
 *
 * ⚠️ `maakWebPushBron()` **vraagt niets en maakt niets aan** — hij leest een
 *    bestaand abonnement. Aanzetten gebeurt achter een klik op het
 *    profielscherm. Bij het opstarten toestemming vragen kost je het kanaal
 *    permanent, want een weggeklikte prompt zet `Notification.permission` op
 *    `denied`. Hij raakt hier bovendien niets aan en geeft alleen een object met
 *    een async functie terug, dus dit is ook veilig tijdens de statische export,
 *    waar geen `navigator` bestaat.
 *
 * ⚠️ Op een echt toestel komt er nog steeds niets binnen: daarvoor is een
 *    EAS-project met FCM- en APNs-sleutels nodig, en dat zit in de build en niet
 *    in de server. `expoPush` geeft dan `null` met een reden in het logboek in
 *    plaats van een fout die op een netwerkprobleem lijkt. Zie `docs/DEPLOY.md`.
 */
/**
 * De bestemming voor foutmeldingen — QS8-24, criterium 1.
 *
 * ⚠️ **Dit ontbrak, en het is de reden dat het criterium openstond.**
 *    `reportError()` bestond, 34 bestanden riepen hem aan, en `setErrorSink()`
 *    werd door niets in de productiecode aangeroepen. Elke gemelde fout eindigde
 *    in `console.error`, op een apparaat dat niemand leest. Elk schakeltje af,
 *    de keten nergens aangesloten — CLAUDE.md regel 18, vraag 5.
 *
 * ⚠️ **Buiten de component, net als `zetPushBron`.** Dit moet vaststaan vóórdat
 *    het eerste scherm rendert, anders is een fout tijdens die eerste render
 *    precies de fout die je niet te zien krijgt.
 *
 * ⚠️ Zonder DSN blijft de sink `undefined` en valt `reportError()` terug op
 *    `console.error`. Dat is in ontwikkeling precies wat je wilt zien.
 */
setErrorSink(
  maakSentrySink({
    dsn: clientEnv().sentryDsn,
    runtime: Platform.OS,
    // ⚠️ **Zonder dit veld is een fout uit `npm run dev` niet te onderscheiden
    //    van een fout uit productie.** Sinds de DSN een standaard in `env.ts`
    //    heeft, rapporteert élke omgeving — en dan is de eerste echte
    //    productiefout zoek tussen het geknoei van de ontwikkelaar.
    omgeving: clientEnv().sentryOmgeving,
    // ⚠️ De versie uit `app.json`, en weglaten als hij er niet is in plaats van
    //    er iets van te maken. Sentry koppelt source maps aan een release; een
    //    verzonnen versie koppelt ze aan de verkeerde.
    release: versieVanDeApp(),
  }),
);

/**
 * `goalbuddies@0.1.0`, of `undefined` als de versie onbekend is.
 *
 * ⚠️ De vorm komt uit `releaseVoor()` en wordt hier niet nog eens opgeschreven.
 *    `scripts/deploy-web.mjs` hangt de source maps aan deze naam; lopen de twee
 *    uiteen, dan matcht er niets. Een test vergelijkt ze — zie de kop van
 *    `release.ts`.
 */
function versieVanDeApp(): string | undefined {
  return releaseVoor(Constants.expoConfig?.version);
}

/**
 * De fouten die niemand opving.
 *
 * ⚠️ Zonder dit meldt de app alleen de fouten waarvan iemand al had bedacht dat
 *    ze konden optreden. Een `TypeError` in een render of een afgewezen `Promise`
 *    zonder `.catch()` komt nergens terecht — en dat zijn nu juist de gevallen
 *    waarin je niet weet dat je iets stuk hebt gemaakt.
 *
 * ⚠️ Alleen op web, en alleen als er een `window` is. Bij de statische export
 *    draait deze module in Node, waar `addEventListener` niet bestaat. Op native
 *    zou dit via `ErrorUtils` gaan; die code is hier niet te toetsen en staat er
 *    daarom niet — zie de kop van `globale-fouten.ts`.
 */
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  koppelGlobaleFouten(window, (fout, waar) => {
    reportError(fout, waar);
  });
}

zetPushBron(Platform.OS === 'web' ? maakWebPushBron() : expoPush);

// ⚠️ De service worker met de app-schil — QS8-916. Alleen op web en alleen in een
//    productiebouw; tijdens de statische export is er geen `window` en doet dit
//    niets. Buiten de component, net als de pushbron: het is een registratie bij
//    het opstarten en geen neveneffect van renderen. Zie `src/shared/werker`.
if (Platform.OS === 'web') installeerWerker({ productie: !__DEV__ });

// ⚠️ De taal van het apparaat als startwaarde — QS8-113. Zodra het profiel
//    geladen is en er een keuze in staat, wint die (zie `ProfielProvider`).
//    Buiten de component en niet in een effect: dit moet vaststaan vóórdat het
//    eerste scherm rendert, anders flitst er een Nederlandse regel voorbij bij
//    iemand die Engels heeft ingesteld.
// ⚠️ **Eén aanroep en niet twee** — QS8-221. `zetTaalUitApparaat()` zet de taal
//    én de notatie waarin datums worden geschreven. Los zouden ze elkaar
//    overschrijven, afhankelijk van de volgorde waarin ze hier staan; dan is de
//    juistheid een eigenschap van dit bestand in plaats van van de module.
zetTaalUitApparaat(apparaatVoorkeuren());

/**
 * Zet de stip op de tab Profiel zodra er een beheerder met een open melding is ingelogd — QS8-777.
 *
 * ⚠️ **Eén vraag per sessie en niet per scherm.** De RPC beslist wie mag beoordelen (`meldingstip.ts`); deze wacht kent
 *    de rol niet. Een mislukte lading laat de stip zoals hij was: de kaart op Profiel zegt dan zelf dat het ophalen
 *    mislukte. Bij uitloggen gaat hij uit, zodat een volgend account niet de stip van het vorige erft.
 */
function Meldingwacht() {
  const { session } = useSession();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    // ⚠️ Eerst uit, voor elke gebruiker: een directe wissel van A naar B zonder tussenliggende `null` mag B niet de
    //    stip van A laten erven als B's eigen lading mislukt (security-review QS8-777, Laag 1).
    zetMeldingWacht(false);
    if (userId === null) return;
    let actueel = true;
    fetchOpenstaandeMeldingen({ limiet: 1 }).then(
      (rijen) => {
        if (actueel) zetMeldingWacht(rijen.length > 0);
      },
      () => {
        // De fout is al gemeld (`safety.reports_queue`); de kaart op Profiel toont de storing zelf.
      },
    );
    return () => {
      actueel = false;
    };
  }, [userId]);

  return null;
}

function Pushwacht() {
  const { session } = useSession();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (userId === null) return;

    // ⚠️⚠️ **Hier stond `void registreerPushToken(userId)`, en `void` gooit de
    //    uitkomst weg** (QS8-377). Sinds die functie een `Resultaat` teruggeeft,
    //    is dat precies wat `tests/beloftes/uitkomst-niet-weggooien.test.ts`
    //    verbiedt — en die grendel heeft deze regel ook daadwerkelijk gevangen.
    //
    // ⚠️ Er staat hier nog steeds geen melding op het scherm, en dat is een
    //    besluit: bij elke start registreren we opnieuw, en een foutmelding bij
    //    elke start is erger dan geen. De weigering wordt onthouden door de
    //    datalaag en getoond in het meldingenblok in Profiel — de plek waar de
    //    gebruiker kijkt als hij zich afvraagt waarom hij niets krijgt.
    void (async () => {
      const uitkomst = await registreerPushToken(userId);
      if (!uitkomst.ok) {
        // De melding staat al in `laatstePushWeigering()`; hier is er niemand om
        // hem aan te tonen.
        return;
      }
    })();
  }, [userId]);

  return null;
}

/**
 * Stuurt de gebruiker naar de plek waar hij hoort.
 *
 * ⚠️ Drie regels, en de volgorde is de hele truc:
 *
 *    1. Zolang de sessie of het profiel laadt: níéts doen. Bij een koude start
 *       is er heel even geen sessie terwijl die wél in de opslag staat. Wie hier
 *       te vroeg beslist, gooit elke ingelogde gebruiker bij elke start terug
 *       naar het inlogscherm.
 *    2. Geen sessie → het welkomstscherm (K06, QS8-1063). Behalve op de uitnodigingspagina: die is juist
 *       bedoeld voor iemand die de app nog niet heeft.
 *    3. Wel een sessie maar geen afgeronde onboarding → de uitleg.
 *    4. Net afgerond op het profielscherm → het eerste doel of een meegenomen
 *       proefplan (K04, QS8-1063; vervangt A56). Dat doet deze wacht en niet het
 *       scherm (QS8-793): twee navigatoren raceten, en de wacht won.
 */
function Routewacht() {
  const segments = useSegments();
  // ⚠️ Het pad naast de segmenten: `useSegments()` geeft `[onderdeel]` en niet `account` (QS8-1083).
  const pad = usePathname();
  const router = useRouter();

  // ⚠️ `useSegments()` typeert zichzelf als een tuple van één; het tweede segment
  //    bestaat wel degelijk (`/onboarding/vragenlijst`) en de wacht heeft het
  //    nodig — zie `NA_ONBOARDING_BEREIKBAAR`.
  //
  // ⚠️ De beslissing zelf staat in `modules/auth/routewacht` en de stand die hem
  //    voedt in `useRoutebestemming()`, niet hier: er is geen enkele test in `app/`,
  //    en deze wacht heeft op 28-08 en op 22-11 (QS8-793) aantoonbaar een belofte
  //    gebroken zonder dat er iets rood werd. Buiten dit bestand is hij te toetsen
  //    — zie `routewacht.test.ts` en `src/modules/auth/routewacht-afronden.test.ts`.
  const bestemming = useRoutebestemming(segments as readonly string[], pad);

  useEffect(() => {
    if (bestemming !== null) router.replace(bestemming);
  }, [bestemming, router]);

  return null;
}

/**
 * Brengt je naar de uitnodiging, de werkcode of de groep die op dit apparaat is
 * blijven staan — QS8-805 (eerder ook `Werkcodewacht`, QS8-663).
 *
 * ⚠️ Waarom dit hier hangt en niet op het uitnodigingsscherm. Iemand tikt een
 *    link aan, drukt op "account maken", krijgt een bevestigingsmail, tikt die
 *    aan — en landt in een verse app-sessie waar dat scherm allang weg is. De
 *    routewacht stuurt hem daarna door de onboarding heen. Zonder deze wacht
 *    komt hij aan het eind op een lege groepenlijst terecht, terwijl de
 *    uitnodigingspagina hem beloofde dat hij daar terug zou komen.
 *
 * ⚠️ **Wat hij doet staat in `useInstapwacht()`** (`src/schermen/onboarding`), en
 *    niet hier: dit bestand laadt niet onder jsdom, en de beslissing waarheen is
 *    dezelfde `leesInstap()` die het profielscherm bij Klaar leest. Hij maakt je
 *    nergens lid van: dat vraagt een tik (QS8-964).
 */
function Uitnodigingswacht() {
  const router = useRouter();
  const naar = useCallback((pad: string) => router.replace(pad as Href), [router]);
  useInstapwacht(naar);
  return null;
}

/** Voor schermen die op de sessie wachten. Geen wit vlak, geen sprong. */
export function Bezig() {
  const theme = useTheme();
  return (
    <View
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="progressbar"
      accessibilityLabel={t('algemeen.laden')}
    >
      <ActivityIndicator color={theme.colors.accent} />
    </View>
  );
}
