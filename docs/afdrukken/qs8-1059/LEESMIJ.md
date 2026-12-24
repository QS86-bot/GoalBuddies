# Afdrukken QS8-1059

Wachtwoord vergeten. Uiterlijk B en C (kleurvariant Baai), licht en donker, 390 breed, dubbele pixeldichtheid.

- `1-inloggen-met-link-*`: het inlogscherm met de link "Wachtwoord vergeten?" naast Inloggen.
- `2-aanvragen-*`: het aanvraagscherm.
- `3-bevestiging-*`: na "Stuur de link". De knop staat een minuut op slot.
- `4-nieuw-wachtwoord-*`: het scherm na de link uit de mail, met het adres van de sessie.
- `5-te-kort-*`: een wachtwoord van vier tekens.
- `6-gelukt-*`: na het opslaan.
- `7-verlopen-link-*`: een verlopen of al gebruikte link (`#error_code=otp_expired`).

**Wat dit is:** de echte webexport van deze branch in Chromium, met echte klikken. Na de reeks waren er per uiterlijk
precies deze verzoeken naar Supabase Auth: `POST /auth/v1/recover?redirect_to=…/wachtwoord-nieuw`, `GET /auth/v1/user`
(de sessie uit de link), `PUT /auth/v1/user` met het nieuwe wachtwoord, en `POST /auth/v1/logout?scope=others`.

**Wat dit niet is:** Supabase Auth is nagebootst. Er is geen mail verstuurd en geen echte herstellink gevolgd; de link is
met de hand in de adresbalk gezet in de vorm die GoTrue gebruikt. De uiterlijkkeuze is lokaal en in een nagebootste
accountrij gezet. De afdruk toont het zichtbare deel van het scherm. iOS en Android zijn niet gemeten.

**Opnieuw gemaakt op 24-12-2026**, na de merge van `main` (6f753c7a). Er veranderde alleen wat `main` veranderde, niets
uit deze branch. In alle uiterlijken is de voorbeeldtekst in een leeg invoerveld lichter (`Field.tsx`), dus in 1 en 2. In
licht heeft het woord GOALBUDDIES boven de titel een andere kleur (`accentTekstKleur()`), en dat geldt voor alle zeven.
