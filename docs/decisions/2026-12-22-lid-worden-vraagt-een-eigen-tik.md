# Lid worden vraagt een eigen tik — QS8-964

Datum: 22-12-2026. Vervangt het automatische deel van besluit A49
(`docs/decisions/007-besluitenronde-25-08.md`). **Besluit Quinten 22-12-2026**
(doorgegeven via de orchestrator): lid worden vraagt altijd een eigen tik van het account dat lid wordt, en de ene
extra tik voor een nieuwe gebruiker is akkoord.

## Wat er mis was

De app bewaart een geopende uitnodigingslink, zodat hij de bevestigingsmail overleeft. Die link was van het
apparaat. Opende A hem zonder mee te doen en startte de app daarna met de sessie van B, dan werd B binnen 24 uur
vanzelf lid van een beschermde groep. 📏 Nagespeeld op de webexport van `2688982f`: één verzoek
`join_group_with_code` met het token van B, zonder tik.

Hetzelfde gebeurde als de link geopend was terwijl er niemand was ingelogd. De app kan dan niet weten wie er
kijkt. Alleen een user-id vergelijken dicht dat geval niet.

## Wat er nu geldt

| Wie opende de link | Wat de app na het inloggen doet |
| -- | -- |
| Dit account, of nog niemand | Het uitnodigingsscherm, met Deelnemen en Niet nu |
| Een ander account | Hetzelfde scherm, met de zin dat een ander account de link opende. Eén keer; daarna is hij vergeten |

- **Niets wordt nog vanzelf verzilverd.** `useAutomatischToetreden` en `routeVoorUitnodiging()` zijn weg. De twee
  overgebleven plekken die `neemDeel()` aanroepen zijn een knop: het uitnodigingsscherm en `app/groep/deelnemen.tsx`.
- **De termijn van 24 uur voor de uitnodiging is daarmee ook weg.** Hij begrensde alleen het vanzelf toetreden; een
  verlopen link werd al getoond en niet weggegooid.
- **"Niet nu" is nieuw** en vergeet de link. Zonder die knop zou de app iemand die niet mee wil doen bij elke start
  opnieuw naar het scherm sturen. Voor een open groep was dat al zo.

- **Dezelfde link houdt zijn eerste account.** Wisselt A naar B met het scherm open, dan leest B dat een ander account
  hem opende. Opent B dezelfde link zelf, dan staat dat er ook; dat verschil kan de app niet zien.
- **Een code die niet meer werkt wordt vergeten.** Eerst kwam dat scherm bij elke start terug.

## De prijs

Wie nieuw is en via een link komt, tikt na het aanmaken van zijn account één keer extra op Deelnemen. Het scherm zei
"sta je daarna gewoon in de groep" en zegt nu dat je pas meedoet als je zelf tikt.

## Aannames en grenzen

- B ziet de uitnodiging van A één keer, met de groepsnaam en de leden. Dat is zo gevraagd ("dan toon je alleen het
  scherm"). Wie de link heeft, ziet dit altijd al.
- De keuze staat in de client. Voor de server is een toetreding met een geldige code en een geldige sessie altijd
  goed; hij kan niet zien of er getikt is.
- De bewaarde werkcode (`src/modules/organisaties/pending.ts`) kent ook geen account, maar vult alleen een veld in.
- Niet gemeten op een toestel of in productie.

## Toetsing

- `tests/browser/uitnodiging-van-ander.test.ts`: A opent, B start de app; en hetzelfde met een link die zonder sessie
  geopend is. Rood op de webexport van vóór de fix. Ook: de wissel met het scherm open.
- `tests/beloftes/lid-worden-vraagt-een-tik.test.ts`: wie `neemDeel` kan aanroepen.
- `src/schermen/onboarding/instap-naad.test.ts`, `tests/render/uitnodigingsscherm.test.ts` en
  `src/modules/buddies/pending.test.ts`: de wacht, het scherm en de opslag.
