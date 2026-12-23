# "Stilte" in de heldenlijst hangt aan het ja van het lid (QS8-989, migratie 0430)

**Besluit van Quinten, 22-12-2026** (via MC bij Orchestrator B): in een open groep toont de heldenlijst
"stilte" (drie dagen niets gedaan) alleen nog bij een lid dat ja zei op "meer laten zien". B81 vond het
tijdens QS8-969: na die reparatie zei de weekweergave van een lid zonder ja niet meer "nog niets gedaan",
maar de heldenlijst wel, want `stilte` lijkt sterk op "nog niets gedaan". Het bestond al onder A41.

## Wat er gebouwd is

`groep_helden()` (0430) rekent per lid één keer `lid_deelt_met_groep()` uit (0370, QS8-925) en laat een
verschijning met `trigger = 'stilte'` alleen door als dat waar is. `mijlpaal` blijft voor iedereen zoals hij
was. Handtekening en grant blijven gelijk; er verandert geen rij en geen kolom.

## De keuzes, en waarom

1. **Het filter staat vóór `distinct on`, niet erna.** Erna zou een lid zonder ja wiens nieuwste
   verschijning `stilte` is uit de lijst wegvallen. `mijlpaal` wordt bij elke weekafsluiting geschreven
   (0279), dus een lid dat ontbreekt terwijl de anderen er staan, is af te leiden als "de laatste tijd
   stilte". Met het filter ervóór krijgt de groep van zo'n lid zijn nieuwste mijlpaal, en `totaal` telt
   alleen wat er staat. 📏 Geijkt: met het filter ná `distinct on` wordt de eerste toets in
   `tests/rls/stilte-in-de-heldenlijst.test.ts` rood (plus twee die erop volgen).
2. **Eén aanroep per lid, niet per verschijning.** De helper is `security definer` en wordt niet
   ingeplakt; per rij zou hij `groep_deelleden()` voor elke verschijning in zeven dagen opnieuw draaien
   (onwrikbare regel 12). Advies van de spec-planner.
3. **Geen uitzondering voor jezelf.** De lijst is wat de groep ziet. Wie zichzelf met `stilte` ziet staan
   terwijl de groep dat niet ziet, leest een belofte die niet klopt.
4. **De hele poort van `groep_deelleden()` geldt, niet alleen het ja.** Een open groep die ooit vindbaar
   was, toont van niemand stilte; een blokkade in welke richting ook houdt hem dicht voor die kijker. Dat
   is de AVG-vloer van QS8-923 (groepen van onbekenden beschermd) en geen bijvangst.

## Wat een aanname is

- **[AANNAME] Tekstversie 1 van de toestemming blijft geldig.** De ja-tekst (`toestemming.punt_*`) noemt
  de held niet. Dat verruimt voor niemand iets: wie ja zei, houdt wat zijn open groep al zag. Wie nee zegt
  of niet antwoordt, laat sinds 0430 minder zien dan daarvoor.
- **[AANNAME] Een mijlpaal blijft zichtbaar zonder ja.** Het besluit noemt alleen stilte.

## De teksten (besloten 23-12-2026, gebouwd in QS8-1045)

Drie teksten kloppen niet meer helemaal en zijn in deze tak **niet** gewijzigd:

- `zichtbaarheid.open_uitleg` en `bevestiging.groep_openzetten.uitleg` beloven "welke held er bij wie langs
  is geweest" zonder voorbehoud. Na 0430 ziet de groep de stilteheld alleen van wie ja zei. De tekst belooft
  dus méér dan er gebeurt — geen lek, wel een onjuistheid.
- `toestemming.afleiden` en `toestemming.vraag_uitleg` zeggen dat nee zeggen "niets verandert aan wat de groep
  nu ziet". In een open groep is dat sinds 0430 niet meer waar: de stilteheld verdwijnt.

Quinten koos op 23-12-2026 tekstkeuze A (reactie op QS8-989): de vier zinnen noemen de stilteheld, in NL en EN, en
tekstversie 1 blijft. Gebouwd in QS8-1045, met afdrukken vóór en na in `docs/afdrukken/qs8-1045/` en de belofte onder
test in `tests/beloftes/stilteheld-in-de-uitleg.test.ts`.
