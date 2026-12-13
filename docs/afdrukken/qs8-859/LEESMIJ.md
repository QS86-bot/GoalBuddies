# Afdrukken van Account verwijderen — QS8-859

Gemaakt op 07-12-2026 van tak `quintenstrijdonk/qs8-859-er-is-geen-back-up-bij-account`, met de wijziging van deze tak in de werkboom. Chromium, schaal 2, het paneel opengeklikt ("Ik wil mijn account verwijderen").

| bestand | breedte | weergave | taal |
|---|---|---|---|
| `light-390-nl.png`, `dark-390-nl.png` | 390 px | licht, donker | nl |
| `light-1280-nl.png`, `dark-1280-nl.png` | 1280 px | licht, donker | nl |
| `light-390-en.png`, `dark-390-en.png` | 390 px | licht, donker | en |

De zin onder "Zeker weten?" is `profiel.backup_termijn`: *"Je gegevens verdwijnen direct uit de app. Een kopie in onze back-up wordt na 30 dagen gewist."* (besluit Quinten, 07-12-2026).

Gerenderd met het echte `AccountVerwijderen`-component (`src/schermen/instellingen/AccountPaneel.tsx`) via react-native-web, op de manier van `tests/browser/bundel.ts`. `@/modules/auth`, `@/modules/organisaties` en de expo-modules zijn nagemaakt; de organisatiewaarschuwing is daardoor leeg. Het thema is stijl B met de weergave expliciet op licht of donker. De harnas is niet gecommit: het zijn afdrukken voor een review en geen test. Wat ze tonen, staat onder test in `tests/beloftes/de-backuptermijn-staat-op-drie-plekken-gelijk.test.ts`.

⚠️ Op de 1280-afdruk is het paneel 640 px breed: dat is de harnas, niet het scherm. In de app staat het in de kolom van Instellingen.
