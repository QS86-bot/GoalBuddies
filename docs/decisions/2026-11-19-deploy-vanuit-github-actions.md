# Deploy vanuit GitHub Actions (QS8-718, 19-11-2026)

Besluit van Quinten (19-11-2026): de webbundel moet ook zonder zijn eigen machine
gedeployd kunnen worden, handmatig te starten vanaf een telefoon. Drie keuzes in
de uitwerking zijn niet vanzelfsprekend.

## 1. De deploy-job draait op Windows

`pakIn()` in `scripts/deploy-web.mjs` pakt in met `powershell` en `Compress-Archive`
over een pad met backslashes. 📏 Gemeten op 19-11-2026 met nepwaarden: een droge run
op Linux liep schoon door build, secret-scan en DSN-controle en stopte op
*Inpakken mislukte*. Het script op Linux laten werken verandert het archief
waarmee de laatste echte deploy slaagde; de runner veranderen niet. Prijs: meer
Actions-minuten en een tragere `npm ci`. De naad is getoetst in
`tests/scripts/deploy-workflow.test.ts`.

## 2. De omgeving `productie` is de grendel op de secrets, niet de workflow

De stap "alleen vanaf main" beschermt niet tegen een gewijzigde workflow op een
andere branch: die draait met de secrets van de repository. Wat dat wel doet is een
omgeving met *Deployment branches* = `main`, en Required reviewers voor wie `echt`
mag starten. Dat zijn instellingen van Quinten en geen code; de workflow noemt
de omgeving en de handleiding zegt wat erin moet.

## 3. De droge run krijgt nooit een secret; een sha moet op de hoofdlijn staan

De droge run draait de hele Expo-build met alle dependencies; die hoeven het
Hostinger-token niet te zien. Hij bouwt met vaste nepwaarden en zegt dat in het
log. Een sha moet op de first-parent-keten van `main` liggen: "voorouder" is te
ruim, want een merge-commit maakt alle tussencommits van een PR tot voorouder,
ook een commit waarin `ci.yml` een eigen groene uitslag vervalste.

## Wat niet gemeten is

De echte Hostinger-verbinding, `Inpakken` op de Windows-runner en de eerste run op
GitHub. Wat blijft liggen staat als ER-rij in de afleverregel van QS8-718.

## Aanvulling QS8-840 (08-12-2026): een rem die ook in een privé-repo werkt (draft)

De rem van dit document is de omgeving `productie` met Quinten als *required
reviewer*. Voor een privé-repo zonder betaald plan is die regel volgens de
GitHub-documentatie niet beschikbaar (aanname; vanuit een cloudsessie niet te meten,
de proxy weigert `/environments/` met 403). De repo gaat privé (QS8-126).

**Gebouwd als vooruitwerk: optie D (B + C).** De keuze tussen A (betaald plan,
grens 1), B, C en D ligt bij Quinten; dit is een draft tot hij kiest.

- **B:** modus *echt* vraagt de invoer `bevestig`, het begin (≥ 7 tekens) van de
  sha die live gaat. Getoetst tegen de sha die de poort-job vaststelt, niet tegen
  `github.sha`: met de invoer `sha` kan ook een oudere commit van `main` live, en de
  bevestiging hoort te gaan over wat er vertrekt.
- **C:** modus *echt* vraagt het secret `DEPLOY_SLEUTEL` in de omgeving
  `productie`, dat Quinten per deploy zet en daarna wist.
- De invoer `bevestig` is in de YAML niet `required: true`: dat zou ook de droge
  run een bevestiging laten vragen. De eis staat in `beoordeelRem()`, en die
  weigert bij *echt* zonder bevestiging.

**Wat het niet is** (security-review QS8-840, 08-12-2026; oordeel: blokkerend tot
Quinten beslist):

- **Geen rem tegen wie de workflow op `main` kan wijzigen.** `bezwaren()` maakt het
  weghalen, verplaatsen of uitschakelen van de stap rood in CI, maar een reviewer die
  dat leest is er in de solo-fase niet, en branchbescherming op een privé-repo is
  volgens de documentatie ook betaald (aanname, niet gemeten).
- **Geen rem tegen een re-run van een oude echte run.** Die draait de YAML van toen,
  tot 30 dagen terug. 📏 Op 08-12 was de enige run droog; een echte run vóór het
  landen moet verwijderd worden.
- **B is een rem tegen vergissingen.** De sha is openbaar voor wie kan lezen. Alleen C
  houdt een ander tegen, en alleen buiten het venster waarin de sleutel staat.
- **De rem leunt op de omgeving `productie`.** Zijn omgevingsgeheimen en *deployment
  branches* in een gratis privé-repo ook weg (aanname uit de documentatie zoals
  bekend; docs.github.com was vanuit de sessie niet bereikbaar), dan kan iemand met
  schrijfrechten op een andere branch een workflow zonder rem draaien en de secrets
  lezen. Daartegen helpt alleen **geen andere schrijvers** of optie A.

**Wat dit betekent voor de keuze.** D is zinvol als de omgeving na het privé zetten
blijft werken (dan vervangt C de reviewer), of als Quinten de enige schrijver is en
blijft (dan is D een rem tegen vergissingen, en dat is wat er overblijft). In het
andere geval is A de enige rem die de secrets afschermt. Meet eerst; de meting staat
in `docs/DEPLOY.md`.

Verwerkt uit dezelfde review: de rem staat vóór `npm ci` (een dependency kan het
script niet meer herschrijven), en `bezwaren()` keurt `continue-on-error`, `|| true`,
`echo node …`, een andere job en een afwijkende bron voor de vier `env:`-regels af.
