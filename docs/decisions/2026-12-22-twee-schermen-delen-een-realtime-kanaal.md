# Twee schermen, één realtime-kanaal: een tweede luisteraar mag een scherm niet omgooien

QS8-940. Vandaag en Groep toonden bij Quinten pas iets na herladen, met elk account. Er is geen migratie, geen `.htaccess` en geen extra deploy-stap.

## 1. Wat er misging

Vandaag, Groep en Beoordelen luisteren alle drie via `volgBeoordelingen()` naar nieuwe voltooiingen. Ze vroegen alle drie om een kanaal met de vaste naam `beoordelingen`.

- supabase-js geeft bij een bestaande naam **het bestaande kanaal** terug.
- `.on('postgres_changes')` gooit op een kanaal dat al aangemeld is.
- Tabbladen blijven gemount. Het tweede scherm gooide dus in zijn `useEffect`, en `TabFout` verving het hele tabblad door "Dit scherm kon niet getoond worden".

Herladen hielp omdat er dan weer één scherm gemount is. Het was dus geen cache en geen service worker. 📏 Gemeten op 22-12-2026 op de livebundel van 13-12 en op `main` (547ec54), met een verzonnen sessie en een nagebootste Supabase.

De knop **Beoordelen** op Vandaag viel op dezelfde fout om. Peer-goedkeuring was langs die knop niet te bereiken.

Dit is regel 18, vraag 6: "er is er altijd precies één" was "er kunnen er meer zijn" geworden toen de kaart in QS8-148 op een tweede tabblad kwam. Elk scherm apart klopte.

## 2. Wat er gekozen is

- **`src/lib/realtime.ts` is de enige plek die een kanaal opent.** `eigenKanaal()` geeft elk kanaal een volgnummer. De naam betekent niets voor de server: wat je krijgt bepalen de filters en RLS.
- **De beoordelingen delen één abonnement** (`gedeeldAbonnement()`). De eerste luisteraar opent het, de laatste die opzegt sluit het. Drie schermen kosten zo één kanaal op de gratis tier.
- **De chat krijgt een eigen kanaal per abonnement.** 📏 Hij brak op dezelfde manier: twee keer `volgChat()` op dezelfde groep gooide dezelfde fout. Dat is gemeten op de client. Of een gebruiker die toestand via de schermen bereikt, is niet gemeten.
- De gebeurtenissen en filters zijn niet veranderd. Er is nergens een abonnement op DELETE (domeinregel 7).

- **Sluit de server het gedeelde kanaal, dan opent het volgende scherm een nieuw.** Dat was bevinding L1 (Laag) van de security-review: zonder deze regel haakte elk later scherm aan bij een dood kanaal. Het heropent niet vanzelf, want een server die blijft sluiten gaf dan een lus.

- **Een kanaal hoort bij een account.** Het account is een verplicht argument van `volgBeoordelingen()` en `volgChat()`. Zonder account gaat er niets open, en een ander account krijgt een eigen kanaal. 📏 De toets op uitloggen vond twee fouten, allebei op een echte export:
  - **Na uitloggen bleef het kanaal van A open.** Tabbladen blijven gemount, dus niemand zegde op.
  - **Bij een koude start luisterde de app anoniem.** Het scherm mount eerder dan de sessie bekend is. Het kanaal ging zonder gebruikerstoken naar de server. supabase-js zet het token daarna wel klaar, maar stuurt het alleen na aan een kanaal dat al aangemeld is. RLS ziet dan een anonieme bezoeker, dus er komt naar verwachting geen melding binnen tot het token vernieuwd wordt. Het ontbrekende token is gemeten; het uitblijven van meldingen op productie niet.

**Afgewezen:** alleen een uniek volgnummer, ook voor de beoordelingen. Dat is kleiner, maar geeft drie kanalen voor dezelfde vraag.

⚠️ Het eerste voorstel op het issue noemde nog een reden: `removeChannel()` zou asynchroon zijn, waardoor snel opzeggen en heropenen misgaat. 📏 Dat klopt niet. Een aangemeld kanaal gaat er synchroon uit, en die toets was ook zonder de fix groen. Hij staat er nog, als vangnet voor een volgende versie van supabase-js.

## 3. Hoe het bewaakt wordt

| Toets | Wat hij doet | Rood gezien |
|---|---|---|
| `tests/beloftes/realtime-tegelijk.test.ts` | beide abonnementen op de echte supabase-js-client, met alleen de socket vervangen; plus: nergens anders een `.channel(` | zonder de fix, en op de mutaties hieronder |
| `tests/browser/tabbladen.test.ts` | Vandaag → Groep → Vandaag, andersom, de knop Beoordelen, en uitloggen en inloggen als een ander (op Profiel, en in een ander browsertabblad), op een echte export | de eerste drie op de export van `main`; de accountwissel op de versie zonder accountargument |

De mutaties: volgnummer weg, niet delen, niet leegmaken na de laatste, te vroeg sluiten, nooit sluiten, de functie als sleutel, `*` in plaats van `INSERT`, een eigen `.channel(` in de chat, het groepsfilter weg, `dicht()` niet aanroepen, en een late sluiting die het huidige kanaal vergeet. "De functie als sleutel" bleef eerst groen; daarvoor is de toets met twee schermen en dezelfde functie toegevoegd.

Voor het account: de `null`-grens weg, één kanaal voor alle accounts, `dicht()` zonder werking, en nooit sluiten. Alle vier rood.

De browsertest draait in de poort en 's nachts (`browsertest.yml`), niet op elke PR. De eerste test draait wel in elke `npm test`.

## 4. De security-review

Regel 19: verplicht, want dit raakt de goedkeuring. Oordeel: akkoord, geen lek. De app geeft geen gegevens uit het kanaal door: een melding laat het scherm opnieuw ophalen, onder RLS en het token van dat moment. L1 staat in §2 en is verwerkt.

Een tweede review bekeek `dicht()` en het accountargument: akkoord, niets kritieks of middels. Verwerkt: B ziet nooit even de telling van A, en een toets houdt vast dat alleen de twee getoetste abonnementen `eigenKanaal()` aanroepen. Open gelaten, met een rij in `docs/ENGINEER-REVIEW.md`: na een sluiting door de server blijven bestaande schermen stil tot er een nieuw scherm luistert.

## 5. Niet gemeten

- Een echt account. Dat dit de klacht van Quinten is, volgt uit het patroon: dezelfde twee schermen, elk account, weg na herladen.
- Safari en native. De oorzaak zit in gedeelde code, dus de fout trad daar naar verwachting ook op.
- Of de productieserver kanalen in de praktijk sluit.
