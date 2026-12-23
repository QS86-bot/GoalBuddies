# VOORSTEL — artikel 8 van de privacyverklaring en P3, na de uitrol van 0408 (QS8-987)

**Status: voorstel, wacht op akkoord van Quinten.** Niets in de juridische teksten is veranderd. Dit vervangt de toets
door een jurist niet; die leest nog mee (QS8-973). Opgesteld op 23-12-2026, vervolg volgens `docs/DEPLOY.md` §2.5j.

## 1. Wat er feitelijk gebeurt (gemeten, niet aangenomen)

📏 **Productie, alleen lezend, 23-12-2026 ±17:10 UTC:**

| Wat | Gemeten |
|---|---|
| `week_reviews.user_id` → `profiles` | `on delete cascade` |
| `week_review_replies.author_id` → `profiles` | `on delete cascade` |
| `week_review_replies.week_review_id` → `week_reviews` | `on delete cascade` (al sinds 0026) |
| `profiles.id` → `auth.users` | `on delete cascade` |
| `verwijder_mijn_account()` | verwijdert de rij in `auth.users` |
| Trigger `profielen_weekreacties_vooraf` op `profiles` | aanwezig (0408 §3, tegen een deadlock bij twee vertrekkers) |
| Migratieregister | hoogste 0418; 0408 staat erin |
| Al naamloze rijen van vóór 0408 | 0 weekafsluitingen, 0 reacties |

**Gevolg, uit die keten:** wie zijn account verwijdert, neemt in dezelfde transactie mee: (a) al zijn weekafsluitingen met de
drie teksten (wat je deed, wat tegenzat, wat je gaat doen), (b) **alle reacties onder die weekafsluitingen, ook die van
groepsgenoten**, en (c) de reacties die hij zelf onder weekafsluitingen van anderen schreef. Dat geldt ook als een account
buiten de app om verwijderd wordt, want het hangt aan de foreign keys en niet aan de functie.

**Code (gelezen op `main`, niet nagespeeld):** de tekst in de app (`profiel.verwijder_uitleg`) zegt dit al, NL en EN, en is live
(meting van U op QS8-987, 23-12). De naad staat onder test in `tests/rls/weekafsluiting-gaat-mee.test.ts`.

**Niet gemeten:** de back-up. Artikel 8 belooft "Een kopie in onze back-up wordt na 30 dagen gewist"; dat staat buiten dit
issue en is hier niet nagegaan.

## 2. Artikel 8 — huidige tekst en voorstel

### NL, `privacyverklaring-concept-nl.md`

**Nu:**

> * **Blijft, zonder je naam:** je weekafsluitingen (wat je deed, wat tegenzat, wat je ging doen) en je reacties daarop.
>
> [NOG NIET GEBOUWD, QS8-987]
> * **Ook weg:** je weekafsluitingen met alle reacties eronder, en de reacties die jij op weekafsluitingen van anderen
>   schreef.
> [/NOG NIET GEBOUWD, QS8-987]

**Voorstel:** de regel "Blijft" weg, het blok open, en "ook die van anderen" erbij:

> * **Ook weg:** je weekafsluitingen (wat je deed, wat tegenzat, wat je ging doen) met alle reacties eronder, ook die van
>   anderen, en de reacties die jij op weekafsluitingen van anderen schreef.

### EN, `privacy-policy-draft-en.md`

**Nu:**

> * **Stays, without your name:** your weekly wrap-ups (what you did, what got in the way, what you were going to do) and your
>   replies to wrap-ups.
>
> [NOT YET BUILT, QS8-987]
> * **Also removed:** your weekly wrap-ups with all replies to them, and the replies you wrote on other people's weekly
>   wrap-ups.
> [/NOT YET BUILT, QS8-987]

**Voorstel:**

> * **Also removed:** your weekly wrap-ups (what you did, what got in the way, what you were going to do) with all replies to
>   them, including other people's, and the replies you wrote on other people's weekly wrap-ups.

"Weekly wrap-ups" volgt het besluit van 23-12 (reactie 311d4f3b op QS8-987).

## 3. P3 in `open-punten-voor-de-jurist.md` — huidige tekst en voorstel

**Nu:**

> * **P3. Weekafsluitingen en de profielfoto** blijven staan na het verwijderen van een account (QS8-987, QS8-970). De
>   tellers gaan mee vanaf de uitrol van QS8-988. De tekst in de app (`profiel.verwijder_uitleg`) noemt ze niet. Voor de
>   weekafsluitingen geldt dit tot de uitrol van migratie 0408 (QS8-987); daarna verdwijnen ze, met de reacties.

**Voorstel:**

> * **P3. De profielfoto** blijft staan na het verwijderen van een account (QS8-970). De tellers gaan mee vanaf de uitrol van
>   QS8-988. De tekst in de app (`profiel.verwijder_uitleg`) noemt de profielfoto niet.
>   **Weekafsluitingen:** sinds de uitrol van migratie 0408 op 23-12-2026 (QS8-987) verdwijnen ze bij het verwijderen van een
>   account, met alle reacties eronder, ook die van anderen, en met de reacties die de vertrekker bij anderen schreef. De app
>   zegt dat vóór de knop. **Vraag aan de jurist:** mag de app tekst van anderen wissen omdat de schrijver van de
>   weekafsluiting zijn account verwijdert? Quinten koos daarvoor omdat "wat zat tegen" over gezondheid kan gaan; een reactie
>   eronder kan daar letterlijk uit citeren.

## 4. Wat er verder mee moet (niet gevraagd, wel dezelfde stap)

- **Artikel 10 van de voorwaarden** (`gebruiksvoorwaarden-concept-nl.md`, `terms-of-use-draft-en.md`) heeft hetzelfde
  QS8-987-blok. Voorstel: daar dezelfde zin, NL en EN, en het blok open.
- **`privacyverklaring-onderbouwing.md`**, rij "Weekafsluitingen na verwijderen": "Tot de uitrol zegt de tekst dat ze blijven"
  wordt "Uitgerold op 23-12-2026; gemeten: vier foreign keys op cascade".
- **P1 in dezelfde lijst is verouderd:** QS8-974 (PR #973) is gemerged en live (meting van U, 23-12). Niet in dit voorstel
  meegenomen; aparte regel.

## 5. Advies

1. **Neem het voorstel over, met "ook die van anderen".** Het blok van QS8-973 zegt "met alle reacties eronder", en dat is
   juist, maar een lezer leest "reacties" licht als de zijne. Dat er tekst van groepsgenoten verdwijnt is het opvallendste
   gevolg, en de app zegt het al met zoveel woorden ("Ook de reacties onder jouw weekafsluitingen gaan weg"). De verklaring
   hoort niet zachter te zijn dan het scherm.
2. **Haal de regel "Blijft" weg, niet alleen het label.** Die regel is sinds de uitrol onwaar; twee bullets die elkaar
   tegenspreken zijn erger dan één die ontbreekt.
3. **Neem artikel 10 van de voorwaarden in dezelfde stap mee**, anders zegt de ene tekst "weg" en de andere niets.
4. De wis-vraag bij P3 hoort bij de jurist; dit voorstel beslist hem niet.
