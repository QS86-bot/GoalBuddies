# Een blokkade verbergt alleen wie jíj blokkeerde — QS8-1084

**Besluit van Quinten, 30-12-2026, optie 1, via Orchestrator B op QS8-1084.** Gebouwd in migratie 0449.

## Wat er misging

📏 Gemeten door Orchestrator U in ronde 14 (25-12-2026): A blokkeert B. B zoekt A en krijgt "Niemand…"; `/mensen/<A>`
geeft "niet te zien". B kan A dus niet terug blokkeren.

`blokkeer()` (0276) zelf werkt voor elk id en geeft altijd `{ok:true}`. Wat ontbrak was een plek om op te drukken:

- `zoek_mensen()` filterde via `vindbaar_voor_mij()` een blokkade **in beide richtingen** weg (0272);
- `/mensen/<id>` toont alleen iets bij een gedeelde groep (`profiel_van_lid()`, 0308).

Delen ze een groep, dan kon B al blokkeren. Het geval is dus twee vreemden die elkaar via zoeken vonden.

## De drie opties die voorlagen

1. **Gekozen.** Een blokkade verbergt alleen nog wie jij zelf blokkeerde. Wie jou blokkeerde, zie je als elke vindbare
   vreemde, en de Blokkeer-knop staat op de kaart.
2. Zoeken laten zoals het is en alleen de lege staat op `/mensen/<id>` een Blokkeer-knop geven. Lekt niets, maar B komt
   daar alleen met een oude link: in de praktijk lost het het issue niet op.
3. Optie 1, maar zonder foto en profielknop. Dat verschil verraadt de blokkade.

## Waarom optie 1

Vindbaar betekent vindbaar voor **elk** account. Met een tweede account vond B A dus toch. Het verdwijnen uit de
zoeklijst beschermde A daarmee nauwelijks, en het was precies het signaal waaraan B de blokkade aflas.

## Waar de regel zit, en waarom daar

In `vindbaar_voor_mij()`, en niet in `zoek_mensen()` alleen. Die functie is de ene vraag "zie ik deze vreemde?", en vier
plekken stellen hem: `zoek_mensen()`, de foto (`avatars_select`), `uitnodigbare_groepen_voor()` en
`nodig_uit_voor_groep()`. Zou alleen de zoeklijst de blokkeerder tonen, dan verraadt elk van de andere drie de
blokkade: een foto die niet laadt, een uitnodigknop zonder groepen, of `not_available` waar elke andere vreemde `ok`
geeft.

`mijn_blokkades()` gaat mee. 0448 liet de naam weg bij wie jou blokkeerde, "want die vind je niet via zoeken". Dat is
niet meer waar, en bleef de regel staan, dan zag B na terug blokkeren "Iemand die je blokkeerde" waar een vindbare
vreemde met naam staat.

## Wat de blokkeerder blijft beschermen

- Een uitnodiging van B aan A komt wel in de tabel, maar `groepsuitnodiging_geldig()` (0442) laat haar voor A nooit zien:
  `blokkade_met_groep()` vindt B als actief lid. B ziet zijn verzonden uitnodigingen niet (`groepsuitnodigingen_select`
  is `false`); voor hem is het een vraag die onbeantwoord blijft, zoals bij een vreemde die niet reageert.
- Samen in een groep kan niet (`blokkade_met_groep()`, 0145), en de koppeling zet ze nooit samen.
- Het profiel van A ziet B alleen bij een gedeelde groep, zoals bij elke vreemde.

## Wat de blokkeerder opgeeft

Wie blokkeert om te verdwijnen, blijft voor de geblokkeerde vindbaar op naam en foto, tot hij vindbaar uitzet. Dat is
het besluit.

## Aannames

- Een uitnodiging van B aan A legt B's groep vast als "met onbekenden" en telt op B's dagteller, net als elke verzonden
  uitnodiging. Dat is geen verschil met een vreemde, dus geen lek; het is wel een gevolg dat B niet kan zien.
- Een aanvraag van B om lid te worden van een vindbare groep van A loopt via `blokkade_met_groep()` en valt buiten dit
  besluit. Of die weigering zich aan B verraadt, is niet onderzocht in dit issue.

## Toets

`tests/rls/terug-blokkeren-qs8-1084.test.ts` legt elk oppervlak voor de blokkeerder naast dat voor een vindbare
vreemde zonder blokkade, en eist hetzelfde antwoord. Drie bestaande tests legden het oude besluit vast en zijn
omgedraaid: `vindbaar-buiten-je-groep`, `geblokkeerd-zonder-naam-qs8-1079` en `uitnodiging-vanaf-profiel`.
