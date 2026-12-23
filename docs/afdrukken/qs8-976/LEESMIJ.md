# Afdrukken van "Melding bij een por" — QS8-976

Gemaakt op 23-12-2026: de echte webexport van deze tak op `/instellingen/meldingen` in Chromium, met de nagebootste
Supabase van `tests/browser/nep-app.ts`. Breedte 390 px, schaal 2, uiterlijk B (`b-*`) en C baai (`c-*`), donker en licht.

| bestand | toestand |
|---|---|
| `*-direct.png` | vlag aan, meldingsrust *Direct*: de schakelaar werkt (hier staat de keuze op Aan; standaard is Uit) |
| `*-samenvatting.png` | vlag aan, *Samenvatting*: grijs met de bewaarde keuze en "Werkt alleen bij Direct." |
| `b-donker-vlag-uit.png` | **zo landt het:** de vlag staat uit en de rij is er niet |
| `b-donker-engels.png` | de Engelse teksten. ⚠️ De grijze zin is daarna gewijzigd in "Only works with Direct." (besluit Quinten, MC2); op de afdruk staat nog "Right away", zoals de knop eronder heet |

**Wat dit niet is:** de pushmelding zelf op een toestel. iOS en Android zijn niet gemeten. Het tijdelijke harnas is niet
gecommit; het gedrag staat onder test in `tests/render/instellingenpanelen.test.ts`.
