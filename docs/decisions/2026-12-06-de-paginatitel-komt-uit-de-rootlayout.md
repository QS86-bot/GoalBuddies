# De paginatitel komt uit de rootlayout, en og:url is het algemene adres — QS8-829

**Datum:** 06-12-2026 · **Issue:** QS8-829 · **Vervolg op:** QS8-706

## Wat er mis was

📏 Gemeten op een lokale `expo export` van `main` `1ee695a`: elke geëxporteerde pagina
begon met `<head><title data-rh="true"></title>`, en geen enkele pagina had een
`og:url`. Een linkvoorbeeld in WhatsApp of Outlook kan daardoor terugvallen op het kale
adres.

## Waarom de titel niet in `app/+html.tsx` staat

De lege `<title>` komt niet uit de schil. `@expo/router-server` zet bij de prerender de
uitvoer van react-helmet **vóór** alles wat in `<head>` staat
(`mixHeadComponentsWithStaticResults()`), en die uitvoer bevat altijd een `<title>`, ook
als niemand hem vulde. Een tweede `<title>` in `app/+html.tsx` zou daarom op de tweede
plaats staan, en browsers en crawlers lezen de eerste.

Alleen `expo-router/head` vult die titel. Hij staat nu in `app/_layout.tsx`, één keer, met
`<title>{paginatitel()}</title>`. `paginatitel()` heeft geen parameter en geeft de
merknaam uit de catalogus.

⚠️ **Alleen op web (`Platform.OS === 'web'`).** De security-review vond het, en het is
nagelezen in expo-router 57.0.13: op iOS roept `Head` bij elke render
`getHeadOriginFromConstants()` aan (`build/head/url.js`). `app.json` heeft geen
`origin` voor de plugin `expo-router`. Dan gooit hij in een ontwikkelbuild, en toont hij
in productie een `alert()`. Een titel is voor web bedoeld, dus de poort staat om het blok,
en een test eist dat.

## De verruiming van grendel 4, en hoe smal ze is

Grendel 4 in `tests/beloftes/een-linkvoorbeeld-draagt-geen-groep.test.ts` verbood
`expo-router/head` overal. De reden blijft juist: een `<Head>` op een scherm is de weg
waarlangs een groepsnaam in de head belandt, en dan in de cache van een crawler.

De verruiming is daarom zo smal als het kan, en ze staat onder test:

- `expo-router/head` mag alleen in `app/_layout.tsx`;
- daar staat precies één `<Head>`-blok, met precies `<title>{paginatitel()}</title>`;
- `paginatitel()` heeft geen parameter;
- eigen `og:`- en `twitter:`-tags blijven overal verboden, ook in `_layout`;
- de omwegen ook (gevonden door de security-review, en al open vóór dit issue):
  - een diepe import `expo-router/build/head`;
  - `react-helmet`;
  - een alias van de import in `_layout`;
  - een kale `<title>`, `<meta>` of `<link>` in een component, die React 19 zelf naar de
    head tilt;
  - `document.title`/`document.head`.

  Alleen `app/+html.tsx` en het ene `Head`-blok mogen zulke tags bevatten.

Elke afwijking is met de hand rood gemaakt. De mutaties staan in de kop van die test.

## og:url

`og:url` is `${appUrl}/`, op elke pagina. De export is statisch en kent het adres van de
pagina niet. Op `/uitnodiging/<code>` zou het adres van de pagina precies de code zijn die
niet in een linkvoorbeeld hoort. Alle routes delen dus één voorbeeld. Dat was al zo voor
titel, beschrijving en logo (QS8-706).

## De controle op de export

`npm run prerender:controle` leest sinds dit issue ook de `<head>` (`kopBezwaren()`):

- precies één `<title>`, die niet leeg is;
- precies één `og:url`, met pad `/` en zonder query of fragment;
- geen routeparameter (`[code]`) en geen `/uitnodiging` in de head.

📏 Gemeten: de export van `1ee695a` geeft 94 bezwaren, de export van deze tak geeft er 0.

⚠️ **Ook de deploy leest dit.** `eisEenNeutralePrerender()` in `scripts/deploy-web.mjs`
gebruikt dezelfde `bezwaren()`. Een export met een lege titel of zonder algemeen `og:url`
wordt dus niet meer geüpload. Dat is met opzet: een crawler cachet het linkvoorbeeld, en
wat live heeft gestaan krijg je niet terug. De naad staat onder test in
`tests/scripts/deploy-prerender.test.ts`.

⚠️ **`_sitemap.html` is vrijgesteld van de titel** (`ZONDER_ROOTLAYOUT`). expo-router
prerendert die pagina zonder `app/_layout.tsx`. Een gewoon onbekend adres krijgt hem niet:
`.htaccess` stuurt dat naar `index.html`. Zijn `og:url` wordt wél geëist.

De uitzondering ruimt zichzelf op. Krijgt een vrijgestelde pagina toch een titel, dan
wordt de controle rood. 📏 Zo is het gegaan met `+not-found.html`. Die stond eerst ook in
het register. Sinds QS8-825 (#842) staat hij onder de rootlayout, en daarom is zijn rij in
deze PR weggehaald, na de merge van main op `3201c97b`.

## Wat niet gemeten is

- Wat WhatsApp of Outlook werkelijk van deze head maakt. Gemeten is de HTML van de export
  en de head ná de hydratie in Chromium, op `/uitnodiging/<code>`, een groepsadres en een
  onbekend adres: overal de titel "GoalBuddies", `og:url` het algemene adres en geen code.
- De live site. Er is niet gedeployd.

## Tweede security-review (06-12-2026, op `1dd165a2` met main erin)

Oordeel: **akkoord.** Er was geen kritieke bevinding. Twee bevindingen op Middel zijn in deze PR dichtgezet:

1. Een `<title>` kon nog via vormen die geen JSX zijn: `createElement('title')`,
   `const T = 'title'`, `document['title']` en `querySelector('title')`. React 19 tilt
   zo'n tag naar de head, dus de groepsnaam zou ná de hydratie in de titel staan. De
   verbodstoets (`HEADTAG`) kent die vormen nu ook (G4k–G4n).
2. `app/_layout.tsx` was vrijgesteld van de omweg-toets, dus een `Helmet` daar ging
   langs alles heen. Nu wordt alleen de ene import van `Head` weggeknipt, en de rest van
   het bestand valt onder dezelfde toets (G4o).

De vier Laag-bevindingen staan met hun **Wordt zwaarder als** in `docs/ENGINEER-REVIEW.md`:

- `.js`/`.jsx` buiten de scan;
- de catch-all-route;
- valse positieven die een deploy tegenhouden;
- `documentTitle` van expo-router.

Bijvangst die de review noemde: de webpoort om `Head` voorkomt ook dat iOS de huidige URL,
met de uitnodigingscode, aan Handoff of Spotlight doorgeeft.
