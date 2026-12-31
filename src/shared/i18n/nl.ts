/**
 * De Nederlandse catalogus — QS8-113.
 *
 * ⚠️ **Dit bestand is de bron.** Elke andere taal is een vertaling hiervan, en
 *    `catalogus.test.ts` eist dat elke taal exact dezelfde sleutels heeft. Een
 *    sleutel toevoegen zonder hem te vertalen maakt die test rood — met opzet:
 *    een half vertaalde taal is erger dan een taal die er nog niet is, want de
 *    gebruiker ziet dan willekeurig twee talen door elkaar.
 *
 * ⚠️ **Sleutels zijn `module.onderwerp.detail`**, niet de Nederlandse zin zelf.
 *    Een zin als sleutel leest prettig tot je hem wilt bijschaven: dan verandert
 *    de sleutel mee en zijn alle vertalingen stil verlopen zonder dat iets rood
 *    wordt.
 *
 * ⚠️ **Parameters tussen accolades**, en de waarde is altijd al opgemaakt door de
 *    aanroeper. Er wordt hier niet gerekend, niet geformatteerd en geen datum
 *    omgezet — dat hoort in `shared/time` (correctheidsregel 7).
 */
export const nl = {
  // ---------------------------------------------------------------------------
  // Systeemberichten in de groepschat — de zinnen uit migratie 0059
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Er hoort er hier precies één te staan voor elke naam in
  //    `SYSTEEM_GEBEURTENISSEN`. Een chatbericht is een onveranderlijke kopie;
  //    sinds 0059 wordt de zin bij het tónen gemaakt en niet bij het schrijven,
  //    dus vanaf hier is meertaligheid in de chat een kwestie van dit bestand.
  //
  // ⚠️ **Tel ze niet in een zin.** Hier stond "deze acht" terwijl het er negen
  //    waren, en de tiende (`chain_milestone`, migratie 0070) ontbrak helemaal —
  //    zes uur lang toonde de groepschat de letterlijke sleutel. `t()` valt bij
  //    een onbekende sleutel terug op de sleutel zelf, en dat is een string die
  //    niet leeg is; de test die "elke gebeurtenis heeft een zin" heette, kwam
  //    daar dus doorheen. De telling staat nu in
  //    `systeemberichten.test.ts` en niet in dit commentaar.
  'systeembericht.member_joined': '{naam} doet mee.',
  'systeembericht.completion_pending': '{naam} heeft een week afgerond en wacht op bevestiging.',
  'systeembericht.completion_approved': '{actor} bevestigde de week van {naam}.',
  // ⚠️ **De samengevouwen varianten — QS8-198.** Ze tonen niets extra's: dezelfde
  //    personen en dezelfde gebeurtenis, op één regel in plaats van drie. Wat ze
  //    níét mogen krijgen is een titel, een notitie of een niveau; dat geldt hier
  //    net zo hard als voor de losse zinnen (beslisdocument 002 §3).
  'systeembericht.member_joined_gevouwen': '{namen} doen mee.',
  'systeembericht.completion_pending_gevouwen':
    '{namen} hebben een week afgerond en wachten op bevestiging.',
  'systeembericht.completion_approved_gevouwen': '{actor} bevestigde de weken van {namen}.',
  'systeembericht.milestone_done': '{naam} heeft een mijlpaal gehaald.',
  'systeembericht.goal_completed': '{naam} heeft een doel afgerond.',
  'systeembericht.commitment_unlocked': '{naam} heeft een beloning vrijgespeeld.',
  'systeembericht.commitment_due':
    'De afspraak die {naam} zelf heeft vastgelegd, is nu aan de beurt.',
  'systeembericht.deadline_requested': '{naam} vraagt de groep om een streefdatum te verschuiven.',
  'systeembericht.group_sleeping': 'Deze groep is stil geworden. Eén bericht maakt hem weer wakker.',

  /**
   * ⚠️ Het enige systeembericht zonder persoonsnaam, en het enige met een getal.
   *    Het getal is de drempel die gehaald is (10, 25, 50, …) en komt uit
   *    `chat_messages.payload`, niet uit een berekening — zie migratie 0075.
   */
  'systeembericht.chain_milestone': 'De Ketting van deze groep telt {aantal} schakels.',
  /**
   * ⚠️ **Eén zin met alle cijfers erin, en dat is acceptatiecriterium 2 van
   *    QS8-79.** Habit Huddle heeft losse recap-berichten moeten terugdraaien:
   *    een reeks meldingen achter elkaar leest als spam en niet als een moment.
   *
   * ⚠️ **Geen namen, en dat is domeinregel 7.** Alle drie de getallen zijn
   *    groepstotalen. "Wie het meest" zou ook een lijst zijn van wie onderaan
   *    staat, en een recap die vertelt dat het een rustig seizoen was, is een
   *    tegenslagbericht met een vrolijke kop erop. Bij nul op alle drie wordt hij
   *    helemaal niet verstuurd — zie `maak_seizoensrecaps()`.
   */
  'systeembericht.season_recap':
    'Het seizoen zit erop. Samen hebben jullie {weken} afgerond, {mijlpalen} gehaald ' +
    'en {schakels} aan De Ketting toegevoegd.',

  /**
   * ⚠️ Besluit A41 (QS8-132). De zin zegt wat er verandert en niet wat iemand
   *    ervan moet vinden: een lid dat het niet wil, moet er iets mee kunnen doen
   *    (zijn doel ontkoppelen), en daar heeft hij een feit voor nodig.
   */
  'systeembericht.group_opened':
    '{naam} heeft deze groep opengezet. Leden zien vanaf nu ook elkaars tegenslag.',
  'systeembericht.group_protected':
    '{naam} heeft deze groep weer beschermd. Tegenslag van een ander is niet meer zichtbaar.',

  /**
   * ⚠️ QS8-231, migratie 0144. Het enige systeembericht van dit issue, en het is
   *    er een omdat niemand er achteraf achter mag komen dat zijn groep vindbaar
   *    is geworden voor onbekenden. De zin noemt daarom meteen de grens: wat een
   *    vreemde ziet, en dat het daarbij blijft.
   *
   * ⚠️ Er komt géén bericht bij het wéér verbergen. Dat is geen nieuws — er
   *    verandert niets aan wat iemand in de groep ziet — en geen afwezig signaal.
   */
  'systeembericht.group_discoverable':
    '{naam} heeft deze groep vindbaar gemaakt. Mensen die je nog niet kent zien de naam, het onderwerp, de omschrijving en het aantal leden. Verder niets.',

  /**
   * ⚠️ De veertiende, migratie 0208 (QS8-360). Noemt de beheerder en de
   *    gebeurtenis — geen aantallen. Uit "twee van de vijf zijn meeverhuisd" is
   *    af te leiden wie er nog niet had afgesloten, en dat is domeinregel 7 op
   *    een plek waar je hem makkelijk mist: de gebeurtenis zelf is geen
   *    tegenslag.
   */
  'systeembericht.huddle_day_changed':
    '{naam} heeft de huddledag verzet. De week die nu loopt is meeverhuisd; wat er al afgesloten was blijft afgesloten.',

  /**
   * Een prestatie die iemand zelf in deze groep deelde — QS8-736. Positief, en nooit een
   * titel, niveau of XP. De tweede zin is voor een prestatie die deze app niet bij naam kent.
   */
  'systeembericht.prestatie_gedeeld': '{naam} deelt een prestatie: {prestatie}.',
  'systeembericht.prestatie_gedeeld_zonder_prestatie': '{naam} deelt een prestatie.',
  /**
   * ⚠️ Migratie 0323 (QS8-656). Over het team, niet over een persoon: geen
   *    {naam} en geen titel. Wie het teamdoel maakte of afrondde, staat er met
   *    opzet niet in.
   */
  'systeembericht.team_goal_created': 'Er is een nieuw teamdoel. Neem je aandeel als je mee wilt doen.',
  'systeembericht.team_goal_completed': 'Het team heeft een teamdoel afgerond.',
  // ⚠️ Migratie 0333 (QS8-666, A57, teksten van Quinten 21-11-2026). Over de groep: geen {naam}, geen punten.
  'systeembericht.leaderboard_enabled': 'Het klassement staat aan in deze groep.',
  'systeembericht.leaderboard_disabled': 'Het klassement staat uit in deze groep.',
  // ⚠️ Migratie 0387 (QS8-926, B66). Over de groep: geen {naam}, geen titel, geen week.
  'systeembericht.approval_required_on': 'Een voltooiing in deze groep vraagt weer om bevestiging door een buddy.',
  'systeembericht.approval_required_off': 'Een voltooiing in deze groep vraagt niet meer om bevestiging door een buddy.',
  // ⚠️ Migratie 0438 (QS8-1048, besluit A). De persoon en de gebeurtenis: geen regel, geen getal, geen week.
  'systeembericht.approval_rule_changed':
    '{naam} heeft de bevestigingsregel van deze groep veranderd. Een week die al ingediend is, houdt de regel van toen.',
  'systeembericht.organisatie_gearchiveerd': '{actor} heeft de organisatie gearchiveerd.',
  'systeembericht.organisatie_gearchiveerd_zonder_naam': 'Een beheerder heeft de organisatie gearchiveerd.',

  /** Iemand die er niet meer is. Zie oppervlak 18 in beslisdocument 002. */
  'algemeen.oud_lid': 'Een oud-lid',
  // Het voegwoord van een opsomming. Staat hier omdat het per taal verschilt.
  'algemeen.en': 'en',

  // ---------------------------------------------------------------------------
  // Aanmelden en inloggen — de referentie-implementatie van QS8-113
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Aanmelden, inloggen en het profiel — QS8-115
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Een inlogfout zegt nooit óf het e-mailadres bestaat. Dat is geen vaagheid
  //    maar bescherming: een scherm dat "dit account bestaat niet" zegt, is een
  //    gratis manier om te controleren wie er lid is. Houd dat vast in élke
  //    vertaling.
  'auth.fout.ongeldig': 'Dit e-mailadres en wachtwoord horen niet bij elkaar.',
  'auth.fout.bestaat_al': 'Er bestaat al een account met dit adres. Log in of herstel je wachtwoord.',
  'auth.fout.niet_bevestigd': 'Bevestig eerst je e-mailadres. Check je inbox.',
  'auth.fout.te_vaak': 'Te veel pogingen. Wacht even en probeer het opnieuw.',
  'auth.fout.zwak_wachtwoord': 'Dit wachtwoord voldoet niet. Gebruik een langere zin.',
  'auth.inbox.kop': 'Check je inbox.',
  'auth.inbox.tekst': 'We hebben een link gestuurd naar {email}. Tik erop en je bent binnen.',
  'auth.inbox.opnieuw': 'Mail opnieuw sturen',
  'auth.inbox.ander_adres': 'Ander adres gebruiken',
  'auth.inbox.wacht': 'Even wachten: over een minuut kun je opnieuw sturen.',
  'auth.inbox.opnieuw_gedaan': 'Als dat kon, is er een nieuwe mail onderweg. Zie je niets, kijk dan ook bij je spam.',
  'auth.fout.geen_verbinding': 'Geen verbinding. Controleer je internet en probeer opnieuw.',
  'auth.fout.algemeen': 'Er ging iets mis. Probeer het opnieuw.',
  'auth.fout.invoer': 'Controleer je invoer.',
  'auth.fout.uitloggen': 'Uitloggen lukte niet. Probeer het opnieuw.',
  'auth.link.bevestigd': 'Je adres {email} is bevestigd.',
  'auth.link.mislukt': 'Deze link werkt niet meer. Hij is al gebruikt of verlopen. Is je adres al bevestigd, log dan gewoon in.',
  'auth.link.elders':
    'Deze link werkt alleen in de browser waarin je hem aanvroeg. Was het je bevestigingsmail, dan is je adres wel bevestigd: log hier in.',
  // Wachtwoord vergeten — QS8-1059.
  'auth.herstel.vergeten_link': 'Wachtwoord vergeten?',
  'auth.herstel.titel': 'Wachtwoord vergeten',
  'auth.herstel.uitleg': 'Vul je e-mailadres in. We sturen je een link waarmee je een nieuw wachtwoord instelt.',
  'auth.herstel.knop': 'Stuur de link',
  'auth.herstel.bevestiging': 'Als dit adres bij ons bekend is, krijg je een mail met een link.',
  'auth.herstel.geen_mail': 'Geen mail binnen een paar minuten? Kijk in je spam, of vraag over een uur opnieuw een link aan.',
  'auth.herstel.wacht': 'Je hebt net een link aangevraagd. Wacht een minuut voor je het opnieuw probeert.',
  'auth.herstel.te_vaak': 'Je hebt het net al een paar keer geprobeerd. Probeer het over een uur opnieuw.',
  'auth.herstel.terug_inloggen': 'Terug naar inloggen',
  'auth.herstel.nieuw_titel': 'Nieuw wachtwoord',
  'auth.herstel.nieuw_uitleg': 'Kies een nieuw wachtwoord voor je account.',
  'auth.herstel.voor_account': 'Voor het account {email}.',
  'auth.herstel.nieuw_label': 'Nieuw wachtwoord',
  'auth.herstel.nieuw_knop': 'Wachtwoord opslaan',
  'auth.herstel.gelukt': 'Je wachtwoord is gewijzigd. Je bent ingelogd.',
  'auth.herstel.naar_app': 'Naar de app',
  'auth.herstel.verlopen_kop': 'Deze link werkt niet meer',
  'auth.herstel.verlopen_tekst': 'De link is verlopen of al gebruikt. Vraag een nieuwe aan.',
  'auth.herstel.geen_link_kop': 'Open de link uit je mail',
  'auth.herstel.geen_link_tekst': 'Een nieuw wachtwoord stel je hier in via de link uit de herstelmail.',
  'auth.herstel.elders_kop': 'Open de link in dezelfde browser',
  'auth.herstel.elders_tekst':
    'Een herstellink werkt alleen in de browser waarin je hem aanvroeg. Vraag hier een nieuwe aan en open die op dit apparaat.',
  'auth.herstel.nieuwe_link': 'Nieuwe link aanvragen',
  'auth.herstel.zelfde': 'Kies een ander wachtwoord dan je vorige.',

  'auth.verwijder.verlopen': 'Je sessie is verlopen. Log opnieuw in en probeer het dan.',
  'auth.verwijder.enige_beheerder':
    'Je bent de enige beheerder van een groep waar nog anderen in zitten. Maak ' +
    'eerst iemand anders beheerder. Anders blijft die groep achter zonder dat ' +
    'iemand hem kan beheren.',
  'auth.verwijder.mislukt': 'Je account verwijderen lukte niet. Probeer het opnieuw.',
  'auth.verwijder.mislukt_kort': 'Je account verwijderen lukte niet.',

  'auth.oauth.alleen_browser':
    'Inloggen met Google werkt nu alleen in de browser. Gebruik voorlopig je e-mailadres.',
  'auth.oauth.mislukt': 'Inloggen via deze aanbieder lukte niet. Probeer je e-mailadres.',

  'profiel.laden_mislukt': 'Je profiel kon niet geladen worden.',
  'profiel.opslaan_mislukt': 'Opslaan lukte niet. Probeer het opnieuw.',
  'profiel.weekbelofte_loopt': 'Je startdag kan niet veranderen zolang je weekbelofte loopt. Na het einde van die week kan het weer.',

  // ⚠️ Zod-meldingen. Deze staan in schema's die op moduleniveau gebouwd worden,
  //    dus de aanroep moet lui zijn: `{ error: () => t(...) }` en niet
  //    `{ error: t(...) }`. Zie de kop van `auth/schemas.ts`.
  'validatie.wachtwoord_kort': 'Gebruik minstens 8 tekens. Een korte zin werkt prima.',
  'validatie.wachtwoord_lang':
    'Dit wachtwoord is te lang. Het mag hoogstens 72 bytes zijn: een gewone letter telt voor 1, een letter met accent voor 2 of 3, een emoji voor 3 of meer. Maak de zin korter.',
  'validatie.email': 'Dit ziet er niet uit als een e-mailadres.',
  'validatie.wachtwoord_leeg': 'Vul je wachtwoord in.',
  'validatie.weekdag': 'Een week begint op een dag tussen zondag en zaterdag.',
  'validatie.tijdzone': 'Onbekende tijdzone.',
  'validatie.naam_leeg': 'Vul een naam in.',
  'validatie.naam_lang': 'Maximaal 80 tekens.',
  'validatie.tijd': 'Gebruik een tijd als 20:00.',

  // ---------------------------------------------------------------------------
  // Commitment devices — QS8-83, QS8-84
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **De toon is een acceptatiecriterium en geen smaak.** QS8-84 vraagt
  //    letterlijk om nuchter en niet vernederend: iemand heeft dit zichzelf
  //    vooraf opgelegd en bevestigd. Er wordt niets uitgeroepen, niets verweten
  //    en niets aangemoedigd — er wordt verteld wat er is gebeurd. Er staat een
  //    test op die uitroeptekens en verwijtende woorden weigert, in béíde talen.
  'commitment.reward.set.titel': 'Staat klaar',
  'commitment.reward.set.uitleg': 'Deze beloning komt vrij zodra je dit doel op tijd afrondt.',
  'commitment.reward.unlocked.titel': 'Vrijgespeeld',
  'commitment.reward.unlocked.uitleg': 'Je hebt je doel gehaald. Je groep heeft het gezien.',
  'commitment.reward.cancelled.titel': 'Vervallen',
  'commitment.reward.cancelled.uitleg': 'Deze beloning is niet meer van toepassing.',

  'commitment.penalty.set.titel': 'Staat vast',
  'commitment.penalty.set.uitleg':
    'Dit gaat in werking als je streefdatum verstrijkt zonder dat het doel af is. ' +
    'Een week missen doet er niets aan.',
  'commitment.penalty.due.titel': 'Nu aan de beurt',
  'commitment.penalty.due.uitleg':
    'Je streefdatum is verstreken. De groep die je gekozen hebt, kan dit nu lezen.',
  // QS8-820 (0343): verschuldigd bij een groep waar je geen lid meer van bent.
  'commitment.penalty.due.uitleg_groep_verlaten':
    'Je streefdatum is verstreken. De groep die je gekozen had, krijgt dit niet te zien zolang je er geen lid van bent.',
  'commitment.penalty.resolved.titel': 'Afgehandeld',
  'commitment.penalty.resolved.uitleg': 'Je hebt deze afspraak nagekomen.',
  'commitment.penalty.cancelled.titel': 'Vervallen',
  'commitment.penalty.cancelled.uitleg':
    'Je hebt je doel afgerond, dus deze afspraak gaat niet meer in werking.',

  'getuigenis.titel': 'Jij bent getuige',
  'getuigenis.uitleg':
    'Deze mensen hebben jou als getuige van een afspraak gekozen. Hun streefdatum is verstreken.',
  'getuigenis.van': '{naam} heeft een afspraak met jou als getuige: {tekst}',
  'getuigenis.herinner': 'Herinner {naam} er vriendelijk aan.',
  'getuigenis.afgehandeld': 'Afgehandeld',
  'getuigenis.verschuldigd': 'Nu aan de beurt',

  'commitment.onbekend.titel': 'Onbekend',
  'commitment.onbekend.uitleg': 'De stand van deze afspraak is niet te bepalen.',

  'commitment.fout.geen_begunstigde':
    'Kies eerst wie de getuige is: een groep of één persoon.',
  'commitment.begunstigde.naamloos': 'Een groepsgenoot',
  'commitment.fout.invoer': 'Controleer je invoer.',
  'commitment.fout.vastleggen': 'Vastleggen lukte niet. Probeer het opnieuw.',
  // ⚠️ QS8-660 (0325): een werkaandeel en een vriendenkring zijn twee werelden.
  'commitment.fout.teamstraf':
    'Een afspraak op een teamaandeel heeft alleen je team of een teamgenoot als getuige. ' +
    'En een team is alleen getuige van een teamaandeel. Kies een andere getuige.',
  'commitment.fout.intrekken': 'Intrekken lukte niet.',
  'commitment.fout.laden': 'De beloning en de afspraak konden niet geladen worden.',
  'stuurloos.kop': 'Je getuige is er niet meer',
  'stuurloos.uitleg':
    'De persoon die je als getuige had aangewezen, heeft zijn account opgezegd. Je afspraak staat nog open. Wijs iemand anders aan, of wikkel haar af als je haar bent nagekomen.',
  // QS8-820 (0343): een straf bij een groep waar je geen lid meer van bent.
  'stuurloos.kop_groep': 'Je zit niet meer in de groep die getuige is',
  'stuurloos.uitleg_groep':
    'Je afspraak staat nog open, maar je bent geen lid meer van de groep die je als getuige had gekozen. Zolang dat zo is, krijgt die groep haar niet te zien. Wijs iemand anders aan, of wikkel haar af als je haar bent nagekomen.',
  'stuurloos.wie': 'Wie let er vanaf nu op?',
  'stuurloos.aanwijzen': 'Deze persoon aanwijzen',
  // ⚠️ QS8-651: bij twee of meer kandidaten is er geen voorgeselecteerde, en de
  //    knop staat uit tot er gekozen is. Deze zin zegt waarom hij uit staat.
  'stuurloos.kies_eerst': 'Kies eerst wie er vanaf nu op let.',
  'stuurloos.niemand':
    'Er is nu niemand in je groepen om aan te wijzen. Zodra er iemand bijkomt, kan het hier.',
  'stuurloos.afwikkelen': 'Ik ben deze afspraak nagekomen',
  'stuurloos.zeker': 'Deze afspraak afwikkelen?',
  'stuurloos.afwikkelen_uitleg':
    'Je legt hiermee vast dat je je afspraak bent nagekomen. Er is nu geen getuige die dat kan bevestigen, dus dit staat op jouw woord. Terugdraaien kan niet.',
  'stuurloos.ja_afwikkelen': 'Ja, afwikkelen',
  'stuurloos.terug': 'Terug',
  'commitment.fout.herstel': 'Dat lukte niet. Probeer het opnieuw.',
  'commitment.herstel.heeft_getuige':
    'Deze afspraak heeft nog een getuige. Je kunt haar alleen overdragen als je getuige zijn account heeft opgezegd.',
  'commitment.herstel.niet_verschuldigd':
    'Deze afspraak is nog niet aan de beurt. Zolang dat zo is, kun je haar gewoon intrekken.',
  'commitment.herstel.getuige_leest_hem_niet':
    'Deze persoon kan je afspraak niet zien, omdat je niet meer in het team zit. Wikkel haar af als je haar bent nagekomen.',
  'commitment.herstel.geen_groepsgenoot':
    'Je kunt alleen iemand aanwijzen met wie je een groep deelt.',
  'commitment.herstel.niet_jezelf': 'Je kunt niet je eigen getuige zijn.',
  'commitment.fout.spoor': 'De geschiedenis kon niet geladen worden.',

  'validatie.commitment_kort': 'Schrijf op wat je jezelf oplegt.',
  'validatie.commitment_lang': 'Maximaal 500 tekens.',
  'validatie.link': 'Dit is geen geldige link.',
  'validatie.link_https': 'Een afbeeldingslink moet met https:// beginnen.',

  // ---------------------------------------------------------------------------
  // Bevestigingen — QS8-106. Elke tekst noemt wát de handeling kost.
  // ---------------------------------------------------------------------------
  //
  // ⚠️ "Weet je het zeker?" is geen bevestiging maar een drempel.
  //    `acties.test.ts` eist dat elke uitleg een gevolg benoemt en dat elke titel
  //    op een vraagteken eindigt — die test toetst de catalogus en niet meer het
  //    oude object.
  'bevestiging.annuleren': 'Annuleren',
  'bevestiging.weekdoel_afsluiten.titel': 'Deze week afsluiten?',
  'bevestiging.weekdoel_afsluiten.uitleg':
    'Het weekdoel blijft staan en telt als een gemiste week zodra je week voorbij is. ' +
    'Dat kost één punt en onderbreekt je reeks, tenzij je er een weekpas op zet. ' +
    'Je kunt hem daarna doorschuiven naar volgende week.',
  'bevestiging.weekdoel_afsluiten.knop': 'Afsluiten',

  'bevestiging.weekdoel_verwijderen.titel': 'Dit weekdoel weggooien?',
  'bevestiging.weekdoel_verwijderen.uitleg':
    'Alleen bedoeld voor een vergissing: een dubbele invoer, of een weekdoel onder het ' +
    'verkeerde doel. De rij verdwijnt en er blijft niets van staan. Kan alleen kort na ' +
    'het aanmaken en zolang je nog niets hebt ingediend.',
  'bevestiging.weekdoel_verwijderen.knop': 'Weggooien',

  'bevestiging.weekdoel_doorschuiven.titel': 'Meenemen naar deze week?',
  'bevestiging.weekdoel_doorschuiven.uitleg':
    'Je krijgt hetzelfde weekdoel opnieuw in de week die nu loopt. ' +
    '⚠️ De gemiste week blijft gemist: het punt is al geboekt en je reeks is al ' +
    'onderbroken. Doorschuiven verhuist het werk, het repareert je reeks niet.',
  'bevestiging.weekdoel_doorschuiven.knop': 'Meenemen',

  'bevestiging.doel_verwijderen.titel': 'Dit doel weggooien?',
  'bevestiging.doel_verwijderen.uitleg':
    'Alleen bedoeld voor een doel dat je net per ongeluk hebt aangemaakt. Het kan zolang ' +
    'er niets aan hangt: geen weekdoelen, geen punten, niet gedeeld met een groep. ' +
    'Heeft je doel wél geschiedenis, archiveer het dan. Dan blijft alles bewaard.',
  'bevestiging.doel_verwijderen.knop': 'Weggooien',

  'bevestiging.doel_afronden.titel': 'Dit doel afronden?',
  'bevestiging.doel_afronden.uitleg':
    'Elke groep waaraan dit doel hangt, krijgt een bericht dat je het afgerond hebt, en een chatbericht haal je niet meer weg. Rond je op tijd af, dan komt je beloning vrij en vervalt een afspraak die je had vastgelegd. Ben je na de streefdatum, dan verloopt je beloning en blijft je afspraak staan: die is dan aan de beurt. Terugzetten kan niet.',
  'bevestiging.doel_afronden.knop': 'Afronden',

  // ---------------------------------------------------------------------------
  // Feestelijke momenten — QS8-76
  // ---------------------------------------------------------------------------
  'viering.weekdoel.titel': 'Je week is bevestigd',
  'viering.weekdoel.tekst': 'Een buddy heeft je week bevestigd. Die telt.',
  'viering.zelfbevestigd.titel': 'Je week is binnen',
  'viering.zelfbevestigd.tekst': 'Je groep vraagt geen bevestiging door een buddy, dus je week telt meteen.',
  'viering.mijlpaal.titel': 'Mijlpaal gehaald',
  'viering.mijlpaal.tekst': 'Een stuk van je doel staat. Dit is er een om even bij stil te staan.',
  'viering.doel.titel': 'Je doel is af',
  'viering.doel.tekst':
    'Je hebt dit van begin tot eind volgehouden. Dat doen de meeste mensen niet.',
  'viering.wissel.week_binnen': 'Weer een week binnen.',
  'viering.wissel.staat': 'Die staat.',
  'viering.wissel.op_rij': 'Dat is week {n} op rij.',
  'viering.prestatie': 'Je hebt een nieuwe prestatie.',
  'viering.prestatie_bekijken': 'Bekijken',

  // ---------------------------------------------------------------------------
  // "Vraag je groep om hulp" — QS8-95
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Vier sleutels en niet één, want de zin heeft een meervoudsvorm
  //    en `t()` kan dat niet. Dat is precies de grens van deze catalogus, en hij
  //    is zichtbaar gemaakt in plaats van weggemoffeld: de aanroeper kiest.
  'hulpvraag.opening': 'Ik loop achter op "{doel}".',
  'hulpvraag.tijd_een_week': ' Ik heb nog 1 week te gaan.',
  'hulpvraag.tijd_weken': ' Ik heb nog {weken} weken te gaan.',
  'hulpvraag.slot': ' Iemand een idee?',

  // ---------------------------------------------------------------------------
  // De Risico-radar — QS8-93, QS8-94
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **Uitsluitend voor de eigenaar.** `goal_risk` is eigenaar-only (migratie
  //    0050). Kopieer deze teksten nooit naar een groepsscherm: een risicostand
  //    is een afgeleide van gemiste weken, en dat is precies waar domeinregel 7
  //    over gaat.
  //
  // ⚠️ **De toon telt wat er wél is.** "Je hebt drie van de vier weken gemist"
  //    is waar en is precies de zin die iemand de app laat sluiten. "Je haalde
  //    één van de vier weken" zegt hetzelfde zonder het verwijt. Er staat een
  //    test op die het woord "gemist" weigert.
  'risico.label.on_track': 'Op koers',
  'risico.label.at_risk': 'Oppassen',
  'risico.label.behind': 'Achterstand',
  'risico.label.unreachable': 'Deadline onhaalbaar',

  // ⚠️ Aantallen mét hun zelfstandig naamwoord, als eigen sleutel. Zo blijft het
  //    aantal zinnen hieronder twaalf in plaats van achtenveertig, en staat de
  //    meervoudsvorm op één plek per woord. Tot QS8-115 stond er onvoorwaardelijk
  //    "mijlpalen", dus "1 mijlpalen" bestond gewoon.
  'eenheid.mijlpaal_een': '1 mijlpaal',
  'eenheid.mijlpaal_meer': '{n} mijlpalen',
  'eenheid.dag_een': '1 dag',
  'eenheid.dag_meer': '{n} dagen',
  'eenheid.week_een': '1 week',
  'eenheid.week_meer': '{n} weken',
  'eenheid.schakel_een': '1 schakel',
  'eenheid.schakel_meer': '{n} schakels',

  'risico.unreachable.datum_is_er_een':
    'Je streefdatum is er, en er staat nog {mijlpalen} open. Verschuif je datum of haal er werk uit.',
  'risico.unreachable.datum_is_er_meer':
    'Je streefdatum is er, en er staan nog {mijlpalen} open. Verschuif je datum of haal er werk uit.',
  'risico.unreachable.te_veel_werk_een':
    'Er staat nog {mijlpalen} open en {tijd}. Zelfs met één mijlpaal per week red je dat niet.',
  'risico.unreachable.te_veel_werk_meer':
    'Er staan nog {mijlpalen} open en {tijd}. Zelfs met één mijlpaal per week red je dat niet.',
  'risico.tijd_over_een': 'er is nog 1 week',
  'risico.tijd_over_meer': 'er zijn nog {n} weken',
  'risico.unreachable.kaal': 'Er is meer werk over dan er tijd is tot je streefdatum.',

  'risico.behind.niets_afgerond':
    'Je hebt de laatste {weken_bekeken} geen week afgerond, en er staat nog werk open. Dit is het moment om je doel kleiner te maken of je datum te verschuiven.',
  'risico.behind.tempo':
    'Je haalde {gehaald} van je laatste {weken_bekeken}. Om {mijlpalen} in {weken} af te ronden heb je een hoger tempo nodig dan dat.',
  'risico.behind.kaal': 'Je hebt een hoger tempo nodig dan je de laatste weken haalde.',

  // ⚠️ "Telt volledig mee" moet erin blijven staan. De vloer halen betekent dat
  //    de week telt (domeinregel 8); een waarschuwing die dat weglaat, leert de
  //    gebruiker dat de vloer niet goed genoeg is. Er staat een test op.
  'risico.at_risk.vloer':
    'Je haalt je weken, maar bijna altijd op de vloer. Dat telt volledig mee. Alleen schuift je plafond zo wel steeds verder weg.',
  // ⚠️ **Deze zin bestaat sinds 0163 (QS8-279) en hij is niet cosmetisch.** De
  //    noemer telt een week pas als gehaald wanneer élk beoordeeld weekdoel erin
  //    goedgekeurd is, dus wie er elke week één laat liggen heeft een tempo van
  //    nul terwijl hij van alles afrondt. Zonder deze zin krijgt hij
  //    `risico.at_risk.tempo` te lezen: "je zit nu op 0" — bij twintig van de
  //    vierentwintig weekdoelen. De uitweg die hier genoemd wordt is de vloer, en
  //    dat is met opzet: dat is de milde weg die domeinregel 8 openhoudt.
  'risico.at_risk.deels':
    'Je rondt elke week iets af, maar de laatste {weken_bekeken} geen enkele week helemaal. Plan er per week minder, of zet een vloer onder wat blijft liggen.',
  'risico.at_risk.tempo':
    'Je hebt {mijlpalen} in {weken} te gaan. Dat vraagt {benodigd} per week; je zit nu op {tempo}.',
  'risico.at_risk.kaal': 'Je loopt nog binnen de lijnen, maar er is weinig ruimte over.',

  'risico.on_track.geen_geschiedenis':
    'Nog geen geschiedenis om iets uit af te leiden, en dat is prima. Een nieuw doel begint op koers.',
  // QS8-1008: bij één beoordeelde, gehaalde week geen "1 van je laatste 1 week". Niet "je eerste week": het
  // venster kan na een pauze ook maar één week tellen.
  'risico.on_track.tempo_een':
    'Je haalde de afgelopen week, met {mijlpalen} in {weken} te gaan. Dat gaat lukken.',
  'risico.on_track.tempo_meer':
    'Je haalde {gehaald} van je laatste {weken_bekeken}, met {mijlpalen} in {weken} te gaan. Dat gaat lukken.',
  'risico.on_track.kaal': 'Je tempo is genoeg voor wat er nog ligt.',

  // ---------------------------------------------------------------------------
  // De stand van een weekdoel — QS8-75
  // ---------------------------------------------------------------------------
  //
  // ⚠️ De toon is zakelijk en niet bestraffend. "Niet afgerond" en niet
  //    "mislukt"; "Afgesloten" en niet "opgegeven". Alleen de eigenaar ziet deze
  //    labels — `weekly_goals_select` houdt `missed`, `carried` en `cancelled`
  //    weg bij groepsgenoten — maar domeinregel 7 gaat ook over toon.
  'weekdoel.adempauze': 'Adempauze',
  'weekdoel.meegenomen': 'Meegenomen naar deze week',
  'weekdoel.afgesloten': 'Afgesloten',
  'weekdoel.niet_afgerond': 'Niet afgerond',
  'weekdoel.nog_te_doen': 'Nog te doen',
  'weekdoel.plafond_gehaald': 'Plafond gehaald',
  'weekdoel.vloer_gehaald': 'Vloer gehaald',
  'weekdoel.gehaald': 'Gehaald',
  'weekdoel.wacht_op_buddy': '{wat}: wacht op je buddy',
  // ⚠️ QS8-1035, besluit Quinten 23-12-2026: plafond, vloer en "Gehaald" (V1a, V2a). De teller blijft (V3a).
  'weekdoel.niemand_kan_goedkeuren': '{wat}. Deel het met een groep, dan kan een buddy het bevestigen.',
  'weekdoel.delen_met_groep': 'Delen met een groep',
  'weekdoel.wacht_op_bevestigingen': '{wat}: {gedaan} van de {nodig} bevestigd',

  // ---------------------------------------------------------------------------
  // Reeks, Ketting en weekpassen — QS8-75, QS8-80, QS8-81
  // ---------------------------------------------------------------------------
  'paginakop.voortgang': 'Voortgang',
  'paginakop.meldingen_een': 'Te bevestigen, {aantal} wacht',
  'paginakop.meldingen_meer': 'Te bevestigen, {aantal} wachten',
  'reeks.geen': 'Nog geen reeks',
  'reeks.een': '1 week op rij',
  'reeks.meer': '{n} weken op rij',

  // ⚠️ De Ketting telt **opdagen** en is onderweg per definitie onaf. Er staat
  //    daarom wat er wél is en nooit wat er mist — geen "nog 2 te gaan", want dat
  //    is dezelfde mededeling met een vriendelijk gezicht. Er staat een test op
  //    die "van 3", "nog N", "te gaan" en "mist" weigert.
  'ketting.niemand': 'Nog niemand doet mee',
  'ketting.net_begonnen': 'De week is net begonnen',
  'ketting.jij_alleen': 'Je schakel ligt er',
  'ketting.voltallig': 'Voltallig: de ketting is rond',
  'ketting.schakels_een': '1 schakel deze week',
  'ketting.schakels_meer': '{n} schakels deze week',

  // ⚠️ Nul is geen mislukking en klinkt hier ook niet zo. "Geen weekpassen" leest
  //    als een tekort; het gaat om iets dat je kúnt verdienen en nog niet hebt.
  'weekpas.geen': 'Nog geen weekpas',
  'weekpas.een': '1 weekpas',
  'weekpas.meer': '{n} weekpassen',
  'weekpas.van_maximum': '{wat} van {maximum}',

  'punten.uitleg': 'Plafond gehaald +2, vloer gehaald +1, week gemist −1, adempauze 0.',

  'weekpas.uitleg': 'Een weekpas houdt je reeks overeind als je een week mist. Het minpunt voor die week krijg je wél; een pas beschermt je reeks, niet je punten. Je hoeft niets te doen: mis je een week, dan zetten we er automatisch een in. Weekpassen spaar je per doel. Kwam je pas er later bij, dan kun je hem nog 48 uur zelf inzetten. Een groep die meer van je mag zien (Instellingen, bij Privacy en groepen), ziet in de week daarna “Weekpas” bij je naam en weet dan dat je een week gemist hebt.',

  'weekpas.vol':
    'Je hebt er {voorraad}, en meer kun je er niet tegelijk hebben. Verdien je er een terwijl je vol zit, dan komt hij vrij zodra je er een gebruikt.',
  'weekpas.nog_een_week': 'Nog één voltooide week',
  'weekpas.nog_weken': 'Nog {n} voltooide weken',
  'weekpas.eerste': '{nog} en je eerste weekpas ligt klaar.',
  'weekpas.volgende': '{nog} tot de volgende.',

  // ---------------------------------------------------------------------------
  // Gedeelde componenten — QS8-115
  // ---------------------------------------------------------------------------
  'chat.van_jou': 'Jij: {tekst}',
  'chat.van_ander': '{naam}: {tekst}',
  'chat.weghalen_label': 'Bericht weghalen: {tekst}',

  // ⚠️ Geen van beide is een foutmelding met een uitroepteken. Delen dat niet
  //    lukt is een eigenschap van de browser en niet iets dat de gebruiker fout
  //    deed; de zin wijst hem naar wat wél werkt.
  'delen.gekopieerd': 'Gekopieerd. Plak hem in je chat',
  'delen.mislukt': 'Delen lukt hier niet. Selecteer de link hierboven',
  'delen.uitnodiging_onderwerp': '{naam} nodigt je uit voor GoalBuddies',
  'delen.uitnodiging_onderwerp_zonder_naam': 'Je bent uitgenodigd voor GoalBuddies',
  'delen.uitnodiging_tekst': '{naam} nodigt je uit voor de groep “{groep}” op GoalBuddies, een app waarmee je samen met anderen aan je doelen werkt. Open de link om de groep te zien en mee te doen:\n{link}',
  'delen.uitnodiging_tekst_zonder_naam': 'Je bent uitgenodigd voor de groep “{groep}” op GoalBuddies, een app waarmee je samen met anderen aan je doelen werkt. Open de link om de groep te zien en mee te doen:\n{link}',
  'linkvoorbeeld.titel': 'GoalBuddies',
  'linkvoorbeeld.beschrijving': 'Werk samen aan je doelen.',

  'stand.punten': 'Punten',
  'stand.langste_reeks': 'Langste reeks',

  'mijlpalen.geen': 'Nog geen mijlpalen',
  'mijlpalen.voortgang_een': '{done} van {total} mijlpaal',
  'mijlpalen.voortgang_meer': '{done} van {total} mijlpalen',

  // De uitklaplijst — QS8-1018. `niets_gekozen` is alleen voor een schermlezer; in beeld staat `kies`.
  'keuzelijst.kies': 'Kies',
  'keuzelijst.niets_gekozen': 'nog niets gekozen',
  'keuzelijst.veld': '{label}: {keuze}',

  // ---------------------------------------------------------------------------
  // De datumkiezer — QS8-223
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Geen enkele sleutel hier draagt een datumnotatie. Wat de knop toont komt
  //    uit `toonDatum()` en wat de kop toont uit `toonMaand()`; een voorbeeld als
  //    "JJJJ-MM-DD" in de tekst zou precies de eis terugzetten die dit component
  //    weghaalt.
  'datumkeuze.kies': 'Kies een datum',
  'datumkeuze.niets_gekozen': 'nog geen datum',
  'datumkeuze.wissen': 'Geen datum',
  'datumkeuze.vorige_maand': 'Vorige maand',
  'datumkeuze.volgende_maand': 'Volgende maand',

  'weekstart.label': 'Mijn week begint op',
  'weekstart.hint':
    'Bepaalt wanneer je weekdoelen opnieuw beginnen en wanneer je punten tellen. ' +
    'Later aanpasbaar; weekdoelen die je nog moet doen gaan dan mee.',

  'weekpas.punt_toch_af': 'Vorige week is niet afgerond, maar je reeks loopt gewoon door. Voor die week is er wel één punt afgegaan.',
  'laden.mislukt': 'Er is niets verloren gegaan: wat je eerder bewaarde, staat er nog. Blijft dit misgaan, dan ligt het aan ons.',
  'laden.opnieuw': 'Opnieuw proberen',
  'mijlpaal.procent': '{procent}%',
  'mijlpaal.voortgang_label_een': '{gehaald} van {totaal} mijlpaal gehaald',
  'mijlpaal.voortgang_label_meer': '{gehaald} van {totaal} mijlpalen gehaald',
  'privacy.kop_ziet': 'Deze groep ziet',
  'privacy.kop_nooit': 'Deze groep ziet nooit',
  'privacy.alles_tonen': 'Alles tonen',
  'privacy.minder_tonen': 'Minder tonen',
  'privacy.ziet.naam': 'Je naam en je profielfoto.',
  'privacy.ziet.doelen': 'De doelen die je aan de groep koppelt, en hoe ver je met de mijlpalen bent.',
  'privacy.ziet.reeks': 'Je reeks per doel, ook als die opnieuw begint. Wie steeds kijkt, ziet zo bij welk doel een week niet lukte.',
  'privacy.ziet.gemist': 'Ook welke weken niet lukten.',
  'privacy.ziet.deze_week': 'Of je deze week al iets gedaan hebt, en "Weekpas" of "Adempauze" bij je naam.',
  'privacy.ziet.xp': 'Je XP en je niveau.',
  'privacy.ziet.klassement': 'Je punten in deze groep, in het klassement.',
  'privacy.ziet.berichten': 'Wat je in de chat schrijft, en je weekafsluiting.',
  'privacy.ziet.straf': 'Een afspraak of weekbelofte die je zelf aan deze groep hangt, zodra die aan de beurt is: bij welk doel en welke week.',
  'privacy.nooit.gemist': 'Het weekdoel van een week die je miste, en wat je erbij schreef.',
  'privacy.nooit.punten': 'Je puntentotaal en je minpunten.',
  'privacy.nooit.xp': 'Je XP en je niveau.',
  'privacy.nooit.aandeel': 'Hoe ver je bent met je aandeel in een teamdoel.',
  'privacy.nooit.losse_doelen': 'Doelen die je niet aan de groep koppelt.',
  'privacy.nooit.dagzet': 'Je Dagzet, tenzij je deze groep erbij kiest.',
  'privacy.nooit.straf': 'Wat er in je afspraak staat, zolang die niet aan de beurt is.',
  'privacy.samenvatting.beschermd': 'Beschermd: je groep ziet je voortgang en je reeks, nooit je gemiste weekdoel zelf.',
  'privacy.samenvatting.beschermd_ja': 'Beschermd: je groep ziet je voortgang en je reeks. Na een gemiste week ziet ze \'Weekpas\', nooit het weekdoel zelf.',
  'privacy.samenvatting.open': 'Open: je groep ziet ook je gemiste weken.',
  'privacy.deze_groep_kop': 'Wat deze groep van je ziet',
  'privacy.groepen_kop': 'Wat elke groep van je ziet',
  'privacy.groepen_leeg': 'Je zit nog in geen groep.',
  'privacy.laden_mislukt': 'Wat je groepen zien, kon niet geladen worden.',
  'uitnodiging.doe_mee': 'Doe mee met {groep}',
  'uitnodiging.kern_beschermd': 'Deze groep is beschermd: de anderen zien je voortgang en je reeks, nooit je gemiste weekdoel zelf. Je kunt later zelf kiezen wat je deelt.',
  'uitnodiging.kern_open': 'Deze groep is open: de anderen zien ook welke weken niet lukten.',
  'uitnodiging.wat_ziet_de_groep': 'Wat ziet de groep precies?',
  'aanmelden.nog_een_stap': 'Nog één stap en je zit in {groep}.',
  'uitnodiging.open_waarschuwing': 'Doe je mee, dan ziet deze groep ook jouw gemiste weken.',
  'uitnodiging.titel': 'Je bent uitgenodigd',
  'uitnodiging.titel_verlopen': 'Deze link werkt niet meer',
  'uitnodiging.eyebrow': 'Buddy-groep',
  'uitnodiging.leeg_titel': 'Deze uitnodiging werkt niet meer',
  'uitnodiging.leeg_tekst': 'De link is ingetrokken of vervangen door een nieuwe. Vraag degene die je uitnodigde om hem nog eens te sturen. Dan krijg je meteen de geldige.',
  'uitnodiging.leden_een': '{n} lid · huddledag {dag}',
  'uitnodiging.leden_meer': '{n} leden · huddledag {dag}',
  'uitnodiging.leden_onbekend': 'Huddledag {dag}',
  'uitnodiging.geen_gedeeld_doel': 'Werkt nog niet aan een gedeeld doel',
  'uitnodiging.pas_bij_meedoen': 'Wie er meedoet en waar ze aan werken zie je zodra je meedoet. Dat is met opzet: wat mensen hier delen, delen ze met hun groep en niet met iedereen die de link krijgt.',
  'uitnodiging.wat_je_doet': 'Wat je hier gaat doen',
  'uitnodiging.uitleg_kern': 'Je kiest één doel met een datum erop. Elke week bepaal je wat je af wilt hebben, en één van je buddy’s bevestigt dat het gelukt is. Meer niet.',
  'uitnodiging.uitleg_missen_beschermd': 'Een week missen kost een punt en verder niets. De groep ziet de week niet, alleen dat je reeks opnieuw begint, tenzij je later zelf kiest om meer met je groep te delen.',
  'uitnodiging.uitleg_missen_open': 'Een week missen kost een punt en verder niets. In deze groep zien de anderen het wel. Dat is wat "open" hierboven betekent.',
  'uitnodiging.al_lid': 'Je zit in de groep',
  'uitnodiging.doorsturen': 'Je wordt doorgestuurd naar de groep.',
  'uitnodiging.eerst_profiel': 'Maak eerst je profiel af. Daarna staat de groep voor je klaar.',
  'uitnodiging.naar_groep': 'Naar de groep',
  'uitnodiging.profiel_afmaken': 'Profiel afmaken',
  'uitnodiging.al_lid_titel': 'Je zit al in deze groep',
  'uitnodiging.al_lid_tekst': 'Met dit account ben je al lid. Je hoeft niet nog een keer mee te doen. Wil je iemand anders uitnodigen, stuur dan deze link door.',
  'uitnodiging.lid_onbekend': 'We konden niet nagaan of je al in deze groep zit. Kijk hierboven met welk account je meedoet.',
  'uitnodiging.controleren': 'We kijken of je al in deze groep zit.',
  'account.ingelogd_als': 'Ingelogd als {naam}',
  'account.ingelogd_adres': 'Account: {adres}',
  'account.niet_ingelogd': 'Je bent niet ingelogd.',
  'account.verkeerd_account': 'Klopt dit niet? Log uit op je profiel en open de link opnieuw met het juiste account.',
  'uitnodiging.deelnemen': 'Deelnemen aan deze groep',
  'uitnodiging.inloggen': 'Inloggen of account maken',
  'uitnodiging.blijft_bewaard': 'Je uitnodiging blijft op dit apparaat bewaard. Ook als je eerst je e-mail moet bevestigen, kom je daarna hier terug. Je doet pas mee als je zelf op Deelnemen tikt.',
  'uitnodiging.van_ander': 'Deze uitnodiging is op dit apparaat geopend met een ander account. Meedoen doe je alleen als je dat zelf wilt.',
  'uitnodiging.niet_nu': 'Niet nu',
  'uitnodiging.rondkijken': 'Toch even rondkijken',
  'uitnodiging.deelnemen_mislukt': 'Deelnemen lukte niet. Probeer het zo nog eens.',
  'veld.wachtwoord_tonen': 'Tonen',
  'veld.wachtwoord_verbergen': 'Verbergen',
  'spraak.starten': 'Inspreken',
  'spraak.stoppen': 'Stoppen',
  'spraak.luistert': 'Aan het luisteren',
  'spraak.uitleg_titel': 'Je stem gaat naar de browser',
  'spraak.uitleg_body': 'Om je woorden om te zetten in tekst stuurt je browser de opname naar zijn eigen spraakdienst. In Chrome en Edge is dat een server van de maker van de browser. Wat je inspreekt verlaat dus je toestel. Wil je dat niet, typ dan gewoon; dat werkt overal hetzelfde.',
  'spraak.uitleg_akkoord': 'Begrepen, inspreken',
  'spraak.uitleg_annuleren': 'Toch typen',
  'spraak.fout_geweigerd': 'De microfoon staat uit voor deze site. Zet hem aan in de instellingen van je browser en probeer het opnieuw.',
  'spraak.fout_verbinding': 'De spraakdienst was niet te bereiken. Controleer je verbinding en probeer het opnieuw.',
  'spraak.fout_niets_verstaan': 'Er is niets verstaan. Probeer het nog eens, wat dichter bij de microfoon.',
  'spraak.fout_algemeen': 'Inspreken lukte niet. Probeer het zo nog eens, of typ je tekst.',
  'aanmelden.titel_nieuw': 'Account maken',
  'aanmelden.titel_terug': 'Welkom bij GoalBuddies',
  'aanmelden.eyebrow': 'GoalBuddies',
  'welkom.afscheid': 'Je account is verwijderd.',
  'welkom.kop': 'Doelen haal je samen.',
  'welkom.belofte': 'Kies één doel, deel je week met je buddy’s, en vier wat lukt.',
  'welkom.begin': 'Begin met je eerste doel',
  'aanmelden.email': 'E-mailadres',
  'aanmelden.email_hint': 'jij@voorbeeld.nl',
  'aanmelden.wachtwoord': 'Wachtwoord',
  'aanmelden.wachtwoord_hint': 'Minstens 8 tekens. Een korte zin werkt prima en onthoud je beter.',
  'aanmelden.knop_nieuw': 'Account maken',
  'aanmelden.knop_inloggen': 'Inloggen',
  'aanmelden.heb_al_account': 'Ik heb al een account',
  'aanmelden.ben_nieuw': 'Ik ben nieuw hier',
  'proefplan.titel': 'Maak je weekplan',
  'proefplan.eyebrow': 'Gratis, zonder account',
  'proefplan.intro': 'Typ een doel en kies hoe je week eruitziet. Je krijgt direct een plan van vier weken met een plafond en een vloer. De vloer is de versie die je ook op je slechtste week nog haalt.',
  'proefplan.doel_label': 'Jouw doel',
  'proefplan.doel_placeholder': 'Bijvoorbeeld: elke week hardlopen',
  'proefplan.dagen_label': 'Op hoeveel dagen per week wil je ermee bezig zijn?',
  'proefplan.dagen_optie': '{aantal}',
  'proefplan.drukte_label': 'Hoe druk is je leven nu?',
  'proefplan.drukte_rustig': 'Rustig',
  'proefplan.drukte_gewoon': 'Gewoon',
  'proefplan.drukte_vol': 'Vol',
  'proefplan.ervaring_label': 'Hoe vaak lukte dit je eerder?',
  'proefplan.ervaring_nieuw': 'Nog nooit',
  'proefplan.ervaring_opnieuw': 'Een paar keer',
  'proefplan.ervaring_gewend': 'Het is een gewoonte',
  'proefplan.leeg': 'Vul je doel in en je plan verschijnt hier.',
  'proefplan.plan_kop': 'Je plan voor {doel}',
  'proefplan.week': 'Week {nummer}',
  'proefplan.plafond': 'Plafond: {aantal} dagen',
  'proefplan.plafond_een': 'Plafond: 1 dag',
  'proefplan.vloer': 'Vloer: {aantal} dagen',
  'proefplan.vloer_een': 'Vloer: 1 dag',
  'proefplan.vloer_uitleg': 'Haal je de vloer, dan telt de week gewoon mee.',
  'proefplan.privacy': 'Terwijl je typt wordt er niets opgeslagen of verstuurd. Dat gebeurt pas als je op de bewaarknop tikt.',
  'proefplan.privacy_ingelogd': 'Er wordt niets opgeslagen of verstuurd. Sluit je dit scherm, dan is je invoer weg.',
  'proefplan.mee_kop': 'Neem dit plan mee naar je account',
  'proefplan.mee_tekst': 'We bewaren dan je doel en je drie keuzes op onze server, zonder je naam of e-mailadres. Na {dagen} dagen wissen we ze. Dat gebeurt eerder als je er een doel van maakt of het plan weggooit.',
  'proefplan.mee_toestemming': 'Omdat dit over je gezondheid gaat, bewaren we je plan alleen als jij het goedvindt.',
  'proefplan.mee_knop': 'Bewaar en maak een account',
  'proefplan.mee_knop_ja': 'Ja, bewaar en maak een account',
  'proefplan.mee_zonder': 'Verder zonder dit plan',
  'proefplan.mee_mislukt': 'Je plan bewaren lukte niet. Probeer het nog eens, of ga verder zonder dit plan.',
  'proefplan.mee_vol': 'We kunnen op dit moment geen plannen bewaren. Probeer het later nog eens, of ga verder zonder dit plan.',
  'proefplan.aanmelden_kop': 'Je plan gaat mee',
  'proefplan.aanmelden_tekst': 'Maak hieronder je account of log in. Daarna staat je plan klaar op Vandaag. Herlaad of sluit deze pagina niet voor die tijd, want dan raakt het plan los van je account.',
  'proefplan.wacht_kop': 'Je plan staat klaar',
  'proefplan.wacht_tekst': 'Je maakte een plan voor {doel}. We bewaren het tot en met {datum}.',
  'proefplan.wacht_knop': 'Bekijk je plan',
  'proefplan.wacht_laden': 'Je plan kon niet geladen worden.',
  'proefplan.wacht_wissen_mislukt': 'Je plan weggooien lukte niet. Probeer het nog eens.',
  'proefplan.wacht_leeg_titel': 'Er staat geen plan klaar',
  'proefplan.wacht_leeg_tekst': 'Je plan is al een doel geworden, weggegooid of verlopen.',
  'proefplan.wacht_leeg_knop': 'Maak een doel',
  'proefplan.over_titel': 'Jouw plan',
  'proefplan.over_eyebrow': 'Meegenomen naar je account',
  'proefplan.over_uitleg': 'Maak je hier een doel van, dan begint week 1 nu. Week 2, 3 en 4 staan klaar in je weekplan.',
  'proefplan.over_maak': 'Maak hier een doel van',
  'proefplan.over_weg': 'Gooi dit plan weg',
  'proefplan.dag_een': '1 dag',
  'proefplan.dagen': '{aantal} dagen',
  'proefplan.knop_ingelogd': 'Maak dit plan in de app',
  'proefplan.eerlijk': 'Dit voorbeeld gaat niet mee. In de app typ je je doel opnieuw in en pas je het naar wens aan.',
  'aanmelden.proef_ingang': 'Probeer eerst zonder account',
  'aanmelden.bestaand_account': 'Of gebruik een bestaand account',
  'aanmelden.alleen_browser': 'Inloggen met Google werkt op dit moment alleen in de browser.',
  // Tweede ingang: zakelijk — QS8-663
  'aanmelden.positionering': 'Haal je doelen samen met mensen die je steunen. Elke week een stap, en niemand die je afrekent.',
  'aanmelden.werk_link': 'Kom je via je werk?',
  'aanmelden.werk_kop': 'Ik kom via mijn werk',
  'aanmelden.werk_tekst': 'Heb je een uitnodigingslink of een code van je werkgever? Maak eerst een account; dan kom je bij je team. Wat je team ziet is de teambalk en jouw eigen aandeel, nooit hoe ver een ander is.',
  'aanmelden.werk_knop': 'Code onthouden',
  'aanmelden.werk_onthouden': 'Je code is onthouden. Maak of kies hierboven je account; daarna kun je met één druk op de knop lid worden.',
  'beoordeling.titel': 'Bevestigen',
  'beoordeling.leeg_titel': 'Niets te bevestigen',
  'beoordeling.leeg_tekst': 'Zodra een buddy een week afrondt, staat hij hier. Eén zin terug is genoeg. Daar gaat het om.',
  'beoordeling.terugdraai_venster': 'Verkeerde buddy? Je kunt dit nog {minuten} minuten terugdraaien.',
  'beoordeling.terugdraaien': 'Terugdraaien',
  'beoordeling.klopt_zo': 'Klopt zo',
  'beoordeling.vraag_titel': 'Wat wil je weten?',
  'beoordeling.vraag_uitleg': 'Een vraag, geen oordeel. De meeste onduidelijkheid is gewoon onduidelijkheid.',
  'beoordeling.vraag_hint': 'Hoe ver ben je gekomen met het tweede hoofdstuk?',
  'beoordeling.vraag_versturen': 'Vraag versturen',
  'beoordeling.toch_niet': 'Toch niet',
  'beoordeling.goedkeuren': 'Bevestigen',
  'beoordeling.vertel_meer': 'Vertel me meer',
  'beheer.titel': 'Groep beheren',
  'beheer.eyebrow': 'Alleen voor beheerders',
  'beheer.geen_beheerder_titel': 'Alleen een beheerder kan deze groep instellen',
  'beheer.geen_beheerder_tekst': 'Je bent lid van deze groep, maar geen beheerder. Vraag degene die de groep heeft aangemaakt om de naam, de huddledag of de uitnodigingslink te wijzigen.',
  'beheer.naam': 'Naam van de groep',
  'beheer.naam_hint': 'De donderdagclub',
  'beheer.huddledag_uitleg': 'Wijzigen breekt geen lopende ketting: een schakel draagt de week waarin hij gelegd is, en die wordt nooit herberekend.',
  'beheer.bewijs_label': 'Hoeveel bewijs vraagt deze groep?',
  'beheer.bewijs_hint': 'Een duim omhoog op een bewering is een formaliteit. Eén zin kost tien seconden en geeft je buddy iets om op te reageren. Dat is wat het gesprek op gang brengt.',
  'beheer.bewijs_wijzigen': 'Wijzigen raakt bestaande afrondingen niet.',
  'beheer.opslaan': 'Opslaan',
  'beheer.link_titel': 'Uitnodigingslink',
  'beheer.link_uitleg': 'Wie deze link opent, ziet de groep en hoeveel mensen erin zitten, ook zonder account. Wat jullie aan doelen delen, ziet iemand pas na het meedoen. Deel de link toch alleen met mensen die je erbij wilt.',
  'beheer.deel': 'Deel de uitnodiging',
  'deelkaart.toon': 'Toon de deelkaart',
  'deelkaart.verberg': 'Verberg de deelkaart',
  'deelkaart.doe_mee': 'Doe mee',
  'deelkaart.qr_label': 'QR-code naar de uitnodiging voor {groep}',
  'deelkaart.bewaar': 'Bewaar als afbeelding',
  'deelkaart.bewaard': 'De afbeelding is bewaard',
  'deelkaart.mislukt': 'Bewaren lukt hier niet. Maak een schermafbeelding',
  'deelkaart.deel': 'Deel als afbeelding',
  'deelkaart.deel_mislukt': 'Delen lukt hier niet. Maak een schermafbeelding',
  'deelkaart.uitleg': 'De kaart zelf noemt alleen de groep, geen leden. Wie de code scant, ziet en krijgt wat elke uitnodigingslink geeft, dus deel hem alleen waar je de link ook zou delen. Een bewaarde afbeelding blijft bestaan ook als je de link later sluit; sluiten maakt de code dood, de afbeelding niet.',
  'beheer.kopieer': 'Of kopieer hem met de hand',
  'beheer.link_gesloten': 'De link is gesloten. Niemand kan er op dit moment mee binnenkomen.',
  'beheer.nieuwe_link': 'Nieuwe link maken',
  'beheer.link_openzetten': 'Link weer openzetten',
  'beheer.link_sluiten': 'Link sluiten',
  'beheer.sluiten_uitleg': 'Sluiten laat de code bestaan maar weigert iedereen. Een nieuwe link maken vervangt de code, en dan is de oude definitief dood. Dat doe je als een link ergens is beland waar hij niet hoorde.',
  'beheer.terug': 'Terug naar de groep',
  'beheer.melding_gesloten': 'De link is gesloten.',
  'beheer.melding_open': 'De link staat weer open.',
  'onboarding.profiel_leeg_titel': 'We kunnen je gegevens even niet ophalen.',
  'onboarding.profiel_leeg_tekst': 'Er gaat niets verloren: je doelen en je groepen staan er nog.',
  'onboarding.profiel_fout_tekst': 'Je account staat er. Probeer het zo opnieuw; lukt het dan nog niet, dan ligt het aan ons.',
  'onboarding.uitleg.kop': 'Eén doel, met een datum erop',
  'onboarding.uitleg.doel': 'Je begint met één doel dat af moet zijn op een dag die jij kiest. Niet vijf doelen. Eén.',
  'onboarding.uitleg.week': 'Elke week bepaal je wat je af wilt hebben. Aan het eind van je week vink je af wat gelukt is.',
  'onboarding.verder': 'Verder',
  'onboarding.account_ingang': 'Uitloggen of je account verwijderen',

  // Navigatie — QS8-211. Deze staan bewust apart van elk scherm: de terugknop en
  // de uitgang uit de instelroute horen bij `Screen` en niet bij het scherm dat
  // ze toevallig als eerste nodig had.
  'knop.verwijderen': 'Verwijderen',
  'knop.weghalen': 'Weghalen',
  'nav.terug': 'Terug',
  'nav.naar_overzicht': 'Klaar, naar mijn overzicht',
  'onboarding.profiel_titel': 'Even over jou',
  'onboarding.naam': 'Hoe heet je?',
  'onboarding.naam_hint': 'Dit zien je buddy’s. Een voornaam is genoeg.',
  'onboarding.naam_plaatshouder': 'Bijvoorbeeld Sam',
  'onboarding.naam_opnieuw_titel': 'Hoe wil je heten?',
  'onboarding.naam_opnieuw_uitleg': 'Je had nog geen naam gekozen. Kies er nu een: dit zien je buddy’s, ook in een groep met mensen die je nog niet kent. Tot je er een kiest, staat er „Nog geen naam”.',
  'onboarding.tijdzone_van_telefoon': 'Tijdzone: {zone}, van je telefoon.',
  'onboarding.waarvoor': 'Waarvoor kom je?',
  'onboarding.waarvoor_hint': 'Kwam je binnen om een vriend te helpen? Dan hoef je zelf geen doel. Je kunt er altijd later een maken.',
  'onboarding.zelf_doel': 'Ik wil zelf een doel',
  'onboarding.kom_helpen': 'Ik kom helpen',
  'onboarding.klaar': 'Klaar',
  'groepdetail.zichtbaarheid': 'Zichtbaarheid van deze groep: {stand}',
  'groepdetail.titel': 'Jouw groep',
  'groepdetail.titel_naam': 'Jouw groep: {naam}',
  'groepdetail.titel_zonder_groep': 'Groep',
  'groepdetail.inhoud': 'Op deze pagina vind je onder meer: {onderdelen}',
  'groepdetail.eyebrow': 'Huddledag {dag}',
  'groepdetail.eyebrow_vandaag': 'Vandaag is de huddledag',
  'groepdetail.geen_lid_titel': 'Je hebt geen toegang tot deze groep',
  'groepdetail.geen_lid_tekst': 'Je bent geen lid van deze groep, of hij bestaat niet meer. Vraag om een nieuwe uitnodigingslink als je erbij hoort.',
  'groepdetail.slaapt': 'Deze groep slaapt: er is een tijd niets gebeurd, dus de herinneringen zijn gestopt. Sluit iemand een week af, dan is hij meteen weer wakker.',
  'groepdetail.ketting_mislukt': 'De Ketting kon niet geladen worden.',
  'groepdetail.deze_week_uitleg': 'Bij leden die dat met deze groep delen, staat ook of ze deze week al iets hebben afgevinkt of ingediend voor een doel in deze groep. Welke dag en hoe vaak staat er niet bij. De groepsweek begint op {dag}. Staat er niets bij een naam, dan zegt dat niets over die week.',
  'groepdetail.pauze_uitleg': '“Adempauze” betekent dat minstens één doel nu stilstaat; er staat dan geen ‘Week rond’. “Weekpas” betekent dat een weekpas iemands reeks beschermt na een gemiste week.',
  'groepdetail.deel_mislukt': 'Een deel van deze groep kon niet geladen worden.',
  'groepdetail.deze_week_mislukt': 'Wie er deze week al iets gedaan heeft of pauzeert, kon niet geladen worden.',
  // QS8-1066 (K34): het blok bovenaan het groepsscherm.
  'groepdetail.nu_kop': 'Nu',
  'groepdetail.gesprek_uitleg': 'De weekafsluiting is het vaste moment op de huddledag: drie vragen, en de antwoorden van iedereen op één kaart. De chat is voor de rest van de week.',
  'groepdetail.naar_weekafsluiting': 'De weekafsluiting',
  'groepdetail.naar_chat': 'Groepschat',
  'groepdetail.link_uitleg': 'Wie deze link opent, ziet de groep en hoeveel mensen erin zitten, ook zonder account. Deel hem alleen met mensen die je erbij wilt.',
  'demping.titel': 'Groep dempen',
  'demping.uitleg_uit': 'Dempen zet de meldingen van deze groep uit: je krijgt geen bericht meer als een buddy op jouw bevestiging wacht.',
  'demping.uitleg_aan': 'Deze groep is gedempt: je krijgt geen meldingen meer als een buddy op jouw bevestiging wacht.',
  'demping.blijft': 'Wat over jouw eigen werk gaat blijft binnenkomen, zoals een bevestiging door een buddy. Je lidmaatschap, punten, reeks en het recht om te bevestigen veranderen niet; bevestigen kan nog steeds in de app.',
  'demping.privacy': 'Alleen jij ziet dat je dempt. De groep krijgt er geen bericht van en ziet het nergens.',
  'demping.dempen': 'Groep dempen',
  'demping.opheffen': 'Demping opheffen',
  'demping.dempen_label': 'Meldingen van deze groep dempen',
  'demping.opheffen_label': 'Demping van deze groep opheffen',
  'demping.laden_mislukt': 'De stand van de demping kon niet geladen worden.',
  'demping.zetten_mislukt': 'De demping kon niet worden aangepast. Probeer het zo nog eens.',
  'porren.instelling_titel': 'Porren van groepsgenoten',
  'porren.instelling_uitleg': 'Staat dit aan, dan kunnen groepsgenoten met wie je meer deelt je een duwtje geven. Zet je het uit, dan geldt dat voor iedereen, in al je groepen. Niemand krijgt daar bericht van, maar je groepsgenoten zien de porknop bij je naam niet meer.',
  'porren.instelling_schakel': 'Porren van groepsgenoten',
  'porren.instelling_aan': 'Niemand kan je porren.',
  'porren.instelling_uit': 'Groepsgenoten met wie je meer deelt, kunnen je porren.',
  'porren.instelling_laden_mislukt': 'Je keuze over porren kon niet geladen worden.',
  'porren.knop': 'Porren',
  'porren.knop_label': '{naam} porren',
  'porren.klaar': 'Verstuurd.',
  'porren.gepord_vandaag': 'Vandaag al gepord',
  'porren.dagmax': 'Je hebt vandaag al je porren gegeven. Morgen kan het weer.',
  'porren.nu_niet': 'Porren kan nu niet.',
  'porren.mislukt': 'Dat is niet gelukt. Probeer het zo nog eens.',
  'porren.laden_mislukt': 'De porren konden niet geladen worden.',
  'porren.ontvangen': '{naam} denkt aan je.',
  'porren.gezien_knop': 'Gezien',
  'porren.antwoord.ik_ga_ervoor': 'Ik ga ervoor',
  'porren.antwoord.bedankt': 'Bedankt',
  'porren.antwoord_label': 'Antwoord {naam}: {antwoord}',
  'porren.antwoord_verstuurd': 'Je antwoord is verstuurd.',
  'porren.antwoord_uitleg': 'Alleen {naam} ziet je antwoord.',
  'porren.antwoord_ontvangen.ik_ga_ervoor': '{naam} gaat ervoor.',
  'porren.antwoord_ontvangen.bedankt': '{naam} zegt bedankt voor je por.',
  'groepdetail.beheren': 'Groep beheren',
  'groepdetail.naar_groepen': 'Naar mijn groepen',
  'deadlineverzoek.leeg_titel': 'Niets te beslissen',
  'deadlineverzoek.leeg_tekst': 'Zodra iemand om een nieuwe streefdatum vraagt, staat het hier.',
  'deadlineverzoek.van_naar': 'Van {oud} naar {nieuw}.',
  'deadlineverzoek.reden_label': 'Wil je er iets bij zeggen?',
  'deadlineverzoek.reden_hint': 'Mag leeg. Eén zin helpt je buddy meer dan een kale afwijzing.',
  'deadlineverzoek.reden_voorbeeld': 'Zullen we eerst kijken of we het samen haalbaar kunnen maken?',
  'deadlineverzoek.versturen': 'Versturen',
  'deadlineverzoek.toch_niet': 'Toch niet',
  'deadlineverzoek.akkoord': 'Akkoord',
  'deadlineverzoek.liever_niet': 'Liever niet',
  // ⚠️ QS8-370. Nuchter en zonder oordeel over de aanvrager: de zin zegt wat
  //    er staat en wat je beslissing doet, en verder niets. Geen "let op",
  //    geen uitroepteken — dit is informatie die je nodig hebt, geen
  //    waarschuwing tégen de persoon die het vraagt.
  'deadlineverzoek.straf_staat_erop':
    'Op dit doel staat een afspraak die de eigenaar zelf heeft vastgelegd. Ga je akkoord, dan schuift de datum waarop die aan de beurt is mee.',
  // ⚠️ De derde toestand: onbekend is niet hetzelfde als geen. Zwijgen zou
  //    hier "er is niets aan de hand" betekenen, en dat mag je niet zeggen als
  //    je het niet weet.
  'deadlineverzoek.straf_onbekend':
    'We konden niet ophalen of er een afspraak op dit doel staat.',
  'koppel.ontkoppel': 'Niet meer delen met deze groep',
  'koppel.titel': 'Je doel delen met deze groep',
  /**
   * ⚠️ **Twee zinnen en niet één, sinds besluit A41.** Hier stond onvoorwaardelijk
   *    "niet je weken", en dat was vanaf migratie 0077 onwaar in een open groep:
   *    koppelen deelt daar élke weekdoelrij, inclusief `missed` en `carried`.
   *
   *    De zin stond boven de koppelknop, dus de app deed een privacybelofte op
   *    exact het moment dat de gebruiker toestemming gaf. Gevonden door de
   *    critical-user-ronde van 24-08; de kop van 0077 beweerde intussen dat "een
   *    eigenaar die zijn doel aan een open groep koppelt, weet wat hij deelt".
   *
   * ⚠️ Wie hier een derde oppervlak opent, splitst deze zin niet nóg een keer maar
   *    kijkt eerst of hij nog klopt. `beloftes.test.ts` wordt rood bij een nieuwe
   *    onvoorwaardelijke onzichtbaarheidsbelofte.
   */
  'koppel.uitleg_beschermd': 'Zolang je niets koppelt, ziet niemand hier waar je aan werkt. Koppelen deelt de titel, je mijlpaalvoortgang, je ingediende en bevestigde weken en je huidige reeks. Je notities en foto’s alleen zolang een week op een oordeel wacht, of als je er zelf een deelt. Niet je persoonlijke puntentotaal. De app toont de groep geen gemiste of doorgeschoven week, tenzij deze groep meer van je ziet (Instellingen, bij Privacy en groepen). Dan ziet ze ook of je deze week al iets hebt afgevinkt of ingediend, of je een adempauze hebt en of er na een gemiste week een weekpas is ingezet. Ook je niveau en je XP ziet ze dan. Een reeks die op nul staat, ziet de groep wel. Heeft de groep een klassement, dan kunnen de punten die je in deze groep verdient daar wel in staan. Je kunt het altijd weer ongedaan maken.',
  'koppel.uitleg_open': 'Zolang je niets koppelt, ziet niemand hier waar je aan werkt. Deze groep staat open: koppelen deelt de titel, je mijlpaalvoortgang én je weken, ook de weken die je niet gehaald hebt. Je notities en foto\u2019s alleen zolang een week op een oordeel wacht, of als je er zelf een deelt. Je persoonlijke puntentotaal blijft van jou. Je kunt het altijd weer ongedaan maken.',
  'koppel.geen_doel_titel': 'Je hebt nog geen doel om te delen',
  'koppel.geen_doel_tekst': 'Begin met één doel met een datum erop. Daarna kun je het hier aan deze groep koppelen.',
  // QS8-1058: al je actieve doelen hangen al aan deze groep. Tekst A, voorgelegd aan Quinten.
  'koppel.alles_gekoppeld_titel': 'Al je doelen staan in deze groep',
  'koppel.alles_gekoppeld_tekst': 'Maak je een nieuw doel, dan kun je het hier ook koppelen.',
  'koppel.nieuw_doel': 'Nieuw doel',

  // ---------------------------------------------------------------------------
  // Gedeeld met — QS8-56 (PRD 5.5): hetzelfde doel in meer dan één groep
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Eigen sleutels en niet de `koppel.*` hierboven, want het is een andere
  //    vraag. Op het groepsscherm kies je een doel bij een groep die vaststaat;
  //    hier kies je groepen bij een doel dat vaststaat. Dezelfde zin hergebruiken
  //    zou "deze groep" laten slaan op een groep die de gebruiker nog moet kiezen.
  'deling.kop': 'Gedeeld met',
  'deling.uitleg':
    'Eén doel mag in meer dan één groep staan. Elke groep is een aparte toestemming: ' +
    'je koppelt en ontkoppelt ze los van elkaar.',
  'deling.nergens': 'Je deelt dit doel nog met niemand. Het staat alleen op jouw scherm.',
  'deling.geen_groepen':
    'Je zit nog in geen enkele groep. Zodra je er een hebt, kun je dit doel er hier aan koppelen.',
  'deling.overal': 'Dit doel staat in al je groepen.',
  'deling.koppel_kop': 'Ook delen met',
  'deling.koppel': 'Delen met {naam}',
  /**
   * ⚠️ **Twee zinnen, om precies dezelfde reden als bij `koppel.uitleg_*`.** Dit
   *    is een tweede knop die dezelfde toestemming vraagt; als deze zin zwijgt
   *    over de weken in een open groep, is de belofte alsnog gebroken — alleen op
   *    een ander scherm. `beloftes.test.ts` bewaakt dat de beschermde variant een
   *    open tegenhanger heeft en dat die twee verschillen.
   *
   * ⚠️ Ze staan bij élke groep en niet één keer boven de lijst. Een doel kan in
   *    een open én een beschermde groep tegelijk staan (EPIC 13 toetst precies
   *    die stand), en dan is één zin boven de lijst voor de helft onwaar.
   */
  'deling.uitleg_beschermd':
    'Beschermd. Deze groep ziet de titel, je mijlpaalvoortgang, je ingediende en bevestigde weken en je huidige reeks. Je notities en foto’s alleen zolang een week op een oordeel wacht, of als je er zelf een deelt. Niet je persoonlijke puntentotaal. De app toont de groep geen gemiste of doorgeschoven week, tenzij deze groep meer van je ziet (Instellingen, bij Privacy en groepen). Dan ziet ze ook of je deze week al iets hebt afgevinkt of ingediend, of je een adempauze hebt en of er na een gemiste week een weekpas is ingezet. Ook je niveau en je XP ziet ze dan. Een reeks die op nul staat, ziet de groep wel. Heeft de groep een klassement, dan kan ze daar punten zien die je in deze groep verdient.',
  'deling.uitleg_open':
    'Open. Deze groep ziet de titel, je mijlpaalvoortgang én je weken, ook de weken die je ' +
    'niet gehaald hebt. Je notities en foto\u2019s alleen zolang een week op een oordeel wacht, of als je er zelf een deelt. Je persoonlijke puntentotaal blijft van jou.',
  'deelnemen.titel': 'Deelnemen',
  'deelnemen.eyebrow': 'Met een code',
  'deelnemen.code_label': 'Uitnodigingscode of -link',
  'deelnemen.code_hint': 'Twaalf tekens. Streepjes, spaties en de hele link mogen; die halen we er zelf af.',
  'deelnemen.herkend': 'Herkend als: {code}',
  'deelnemen.nog_niet_herkend': 'Nog geen geldige code herkend.',
  'deelnemen.knop': 'Deelnemen aan deze groep',
  'deelnemen.werkt_niet': 'Werkt de code niet?',
  'deelnemen.werkt_niet_uitleg': 'Een link kan ingetrokken zijn, of vervangen door een nieuwe. Vraag degene die je uitnodigde om de link nog eens te sturen. Die is dan meteen de geldige.',
  'deelnemen.terug': 'Terug',
  'groepnieuw.titel': 'Nieuwe groep',
  'groepnieuw.eyebrow': 'Nieuwe groep',
  // QS8-1066 (K37): de huddledag ingeklapt, standaard je eigen week-start.
  'groepnieuw.huddledag_samenvatting': 'Huddledag: {dag}',
  'groepnieuw.huddledag_standaard': 'Dezelfde dag als je eigen week-start. Je kunt hem later nog wijzigen.',
  'groepnieuw.wijzigen': 'Wijzigen',
  'groepnieuw.huddledag_wijzigen_label': 'Huddledag wijzigen',
  'groepnieuw.naam': 'Hoe heet je groep?',
  'groepnieuw.naam_hint': 'Twee tot zestig tekens. Iets dat jullie herkennen in een WhatsApp-bericht.',
  'groepnieuw.naam_voorbeeld': 'De donderdagclub',
  'groepnieuw.huddledag': 'Huddledag',
  'groepnieuw.huddledag_hint': 'De dag waarop jullie samenkomen. Bepaalt de weekafsluiting, De Ketting en het groepsoverzicht. Niet wanneer jouw eigen weekdoelen resetten: dat blijft je persoonlijke week-startdag.',
  'groepnieuw.later_wijzigen': 'Later te wijzigen. Een lopende ketting breekt daar niet van: schakels blijven staan in de week waarin ze gelegd zijn.',
  'groepnieuw.wat_daarna': 'Wat er daarna gebeurt',
  'groepnieuw.wat_daarna_a': 'Je krijgt een uitnodigingslink die je kunt delen. Wie hem opent ziet de groep en hoeveel mensen erin zitten, ook zonder account. Wat jullie aan doelen delen, ziet iemand pas na het meedoen. Je kunt de link altijd vernieuwen of sluiten.',
  'groepnieuw.wat_daarna_b': 'Je wordt beheerder. Er kunnen twaalf mensen in een groep, maar drie tot vijf werkt in de praktijk het best.',
  'groepnieuw.aanmaken': 'Groep aanmaken',
  'groepnieuw.annuleren': 'Annuleren',

  // ---------------------------------------------------------------------------
  // Zichtbaarheid van een groep — besluit A41 (QS8-132)
  // ---------------------------------------------------------------------------
  //
  // ⚠️ De teksten zeggen wat er verandert en niet wat je ervan moet vinden. Een
  //    open groep is geen slechtere groep; hij past bij andere mensen. Maar wie
  //    hem openzet, verandert wat er over ánderen zichtbaar is, en dat mag hier
  //    nergens weggeschreven worden.
  'zichtbaarheid.beschermd': 'Beschermd',
  'zichtbaarheid.open': 'Open',
  'zichtbaarheid.beschermd_uitleg':
    'De groep ziet de titel en voortgang van wat je koppelt, je ingediende en bevestigde weken en je huidige reeks. De app toont de groep geen gemiste of doorgeschoven week, tenzij een lid de groep meer laat zien. Dan ziet ze ook of er deze week al iets is afgevinkt of ingediend, of er een adempauze loopt en of er na een gemiste week een weekpas is ingezet. Ook het niveau en de XP van dat lid ziet ze dan. Een reeks die op nul staat, ziet de groep wel. Heeft de groep een klassement, dan kan iedereen daar punten zien die je in deze groep verdiende, maar nooit een gemiste week of je persoonlijke totaal.',
  'zichtbaarheid.open_uitleg':
    'De groep ziet ook wat er niet lukt: gemiste en doorgeschoven weken, elkaars beste reeks, wie er in welke week meedeed, het klassement met punten uit deze groep (als de groep dat heeft), en welke held er de afgelopen week bij wie langs is geweest. Dat is ook de held die na een gemiste week komt. De held na drie stille dagen ziet de groep alleen bij wie dat deelt. Kies dit alleen als iedereen dat wil.',
  'zichtbaarheid.niet_bevestigd': 'Bevestig eerst: dit verandert wat de groep over anderen ziet.',
  'zichtbaarheid.onbekend': 'Die instelling bestaat niet.',
  'zichtbaarheid.ongewijzigd': 'Zo stond hij al.',
  // ⚠️ Een rollend etmaal en geen kalenderdag — `created_at > now() - interval
  //    '1 day'` in migratie 0076. "Morgen kan het weer" was daarom onwaar voor
  //    wie 's avonds omzet. En de zin noemt nu de huidige stand, want hij
  //    verschijnt terwijl er "Nu ingesteld: Beschermd" boven staat.
  'zichtbaarheid.te_snel': 'Deze groep is in de afgelopen 24 uur al een keer opengezet. Beschermd blijft hij intussen gewoon; over een dag kun je het opnieuw proberen.',

  'groepnieuw.zichtbaarheid': 'Wat ziet de groep van elkaar?',
  // QS8-798, besluit Quinten 23-11-2026: een nieuwe groep zonder organisatie begint met het klassement aan (0336).
  'groepnieuw.klassement_standaard':
    'Een nieuwe groep begint met een klassement: iedereen in de groep ziet de punten van wie ze deelt, ook in een beschermde groep. Een gemiste week komt er nooit in voor. Een beheerder kan het klassement uitzetten.',
  'uitnodiging.klassement_standaard':
    'Een groep begint standaard met een klassement: iedereen in de groep kan daar punten zien die je in deze groep verdient. Een gemiste week komt er nooit in voor. Een beheerder kan het uitzetten.',
  // QS8-801 (0341): de echte stand uit `invite_preview()`.
  'uitnodiging.klassement_aan':
    'In deze groep staat het klassement aan: iedereen in de groep kan daar punten zien die je in deze groep verdient. Een gemiste week komt er nooit in voor. Een beheerder kan het uitzetten.',
  'uitnodiging.klassement_uit':
    'In deze groep staat het klassement uit. Gaat het later aan, dan kan iedereen in de groep daar punten zien die je in deze groep verdiend hebt, ook die van daarvóór. Een gemiste week komt er nooit in voor.',
  // Besluit Quinten 23-11-2026: een teamgroep kan nooit een klassement hebben (groups_team_geen_klassement).
  'uitnodiging.klassement_team': 'Deze groep heeft geen klassement.',
  'groepnieuw.zichtbaarheid_hint':
    'Dit is de belangrijkste keuze op dit scherm. Hij is later te wijzigen, maar niet ongemerkt: iedereen krijgt het te zien.',

  'beheer.zichtbaarheid_titel': 'Wat de groep van elkaar ziet',
  'beheer.zichtbaarheid_nu': 'Nu ingesteld: {stand}',
  'beheer.zichtbaarheid_waarschuwing':
    'Openzetten werkt met terugwerkende kracht: de groep ziet vanaf dat moment ook de gemiste weken die er al staan. Iedereen krijgt er een bericht van, zodat wie dat niet wil zijn doel kan ontkoppelen.',
  'bevestiging.huddledag_verzetten.titel': 'De huddledag verzetten?',
  'bevestiging.huddledag_verzetten.uitleg':
    'De week die nu loopt schuift mee naar de nieuwe dag. Wat er al afgesloten is blijft afgesloten. Voor de anderen kan de lopende week hierdoor eerder aflopen, soms al vandaag. Je kunt dit een keer per dag doen.',
  'bevestiging.huddledag_verzetten.knop': 'Ja, verzet de huddledag',

  'bevestiging.groep_openzetten.titel': 'Deze groep openzetten?',
  'bevestiging.groep_openzetten.uitleg':
    'Vanaf nu ziet iedereen in deze groep ook elkaars gemiste en doorgeschoven weken, elkaars beste reeks ooit, van elke week wie er meedeed, een klassement met punten uit deze groep, en welke held er de afgelopen week bij wie langs is geweest. Dat is ook de held die na een gemiste week komt, en het geldt ook voor de weken die er al staan. De held na drie stille dagen ziet de groep alleen bij wie dat deelt. Het klassement gaat aan als het nog uit stond, behalve in een groep die ooit vindbaar was. Dit gaat dus niet alleen over jou. Iedereen krijgt een bericht in de groepschat, zodat wie dat niet wil zijn doel kan ontkoppelen. Dat werkt voor alles wat aan een doel hangt; de heldenlijst hangt aan je lidmaatschap en blijft dus staan zolang je in de groep zit. Terugzetten kan altijd en meteen.',
  'bevestiging.groep_openzetten.knop': 'Ja, zet hem open',
  'bevestiging.groep_beschermen.titel': 'Deze groep weer beschermen?',
  'bevestiging.groep_beschermen.uitleg':
    'De groep ziet vanaf nu alleen nog wat er lukt. Dicht gaat: gemiste en doorgeschoven weken, de beste reeks, wie welke week meedeed en de heldenlijst, ook met terugwerkende kracht. Het klassement blijft staan; een beheerder kan het apart uitzetten. Iedereen krijgt er een bericht van.',
  'bevestiging.groep_beschermen.knop': 'Ja, bescherm hem',
  'bevestiging.groep_ontdekbaar_maken.titel': 'Deze groep vindbaar maken?',
  'bevestiging.groep_ontdekbaar_maken.uitleg':
    'Mensen die je nog niet kent kunnen deze groep dan vinden en lidmaatschap aanvragen. Zij zien de naam, het onderwerp, je omschrijving, de voertaal, de huddledag en hoeveel leden er zijn. Zij zien niet wie erin zitten, welke doelen erin staan, de chat, De Ketting of iemands reeks. Wie erbij komt, ziet ook de to-do\'s die al met de groep gedeeld zijn. Aanvragen komen bij jou binnen en je hoeft er geen enkele aan te nemen. Iedereen in de groep krijgt er een bericht van. Een vindbare groep heeft geen klassement: staat het aan, dan gaat het uit, en het kan daarna nooit meer aan, ook niet als je de groep weer verbergt. Verbergen kan altijd en meteen.',
  'bevestiging.groep_ontdekbaar_maken.knop': 'Ja, maak hem vindbaar',
  // ⚠️ QS8-959 (0377): in het klassement staat wie ja zei, vanaf dat ja. `_oud` is de tekst van 0336 voor een groep die toen al
  //    een klassement had: daar komen ook de punten van vóór vandaag erin (domeinregel 10). Er staat bewust niet "een punt dat je
  //    verliest komt er ook niet in": een ingetrokken goedkeuring boekt correcties mét groep, dus de stand kan binnen
  //    het venster van vijftien minuten dalen. Alleen de gemiste week is een belofte die de database houdt.
  'bevestiging.klassement_aanzetten.titel': 'Het klassement aanzetten?',
  'bevestiging.klassement_aanzetten.uitleg':
    'In het klassement staat wie zegt dat de groep meer mag zien, met de punten die diegene vanaf dat moment in deze groep verdiende. Iedereen in de groep ziet die lijst. Een gemiste week komt er nooit in voor. Wie er niet in wil staan, zet het delen uit in Instellingen, bij Privacy en groepen. Iedereen krijgt een bericht in de groepschat. Uitzetten kan altijd en meteen.',
  'bevestiging.klassement_aanzetten.knop': 'Ja, zet het aan',
  // QS8-959 (besluit h10): een groep die vóór 0377 al een klassement had, houdt de oude regel en dus deze tekst.
  'bevestiging.klassement_aanzetten_oud.titel': 'Het klassement aanzetten?',
  'bevestiging.klassement_aanzetten_oud.uitleg':
    'Vanaf nu ziet iedereen in deze groep elkaars plek en de punten die in deze groep verdiend zijn, ook die van vóór vandaag. Een gemiste week komt er nooit in voor. Dit geldt voor alle leden: niemand kan er voor zichzelf tussenuit. Iedereen krijgt een bericht in de groepschat. Uitzetten kan altijd en meteen.',
  'bevestiging.klassement_aanzetten_oud.knop': 'Ja, zet het aan',
  'bevestiging.klassement_uitzetten.titel': 'Het klassement uitzetten?',
  'bevestiging.klassement_uitzetten.uitleg':
    'Het klassement verdwijnt voor iedereen in deze groep. De punten blijven bewaard en komen terug als je het weer aanzet. Iedereen krijgt een bericht in de groepschat.',
  'bevestiging.klassement_uitzetten.knop': 'Ja, zet het uit',
  // QS8-926 (B66, 0387). Uitzetten raakt alle leden: een week telt dan zonder dat een buddy ernaar keek. De uitleg noemt
  // ook wat nooit verandert (een straf of weekbelofte vraagt altijd een buddy).
  'bevestiging.goedkeuring_uitzetten.titel': 'Bevestiging door een buddy uitzetten?',
  'bevestiging.goedkeuring_uitzetten.uitleg':
    'Een voltooiing in deze groep hoeft dan niet meer door een buddy bevestigd te worden. Zelf afronden telt dan meteen voor de reeks en de punten, en telt mee in het klassement van de groep. Een afspraak of weekbelofte past niet in zo’n groep: die vraagt altijd een buddy. Zolang iemand in de groep er een heeft lopen, kun je dit niet uitzetten. Iedereen krijgt een bericht in de groepschat. Je kunt dit altijd terugzetten.',
  'bevestiging.goedkeuring_uitzetten.knop': 'Ja, zet het uit',
  'bevestiging.goedkeuring_aanzetten.titel': 'Bevestiging door een buddy aanzetten?',
  'bevestiging.goedkeuring_aanzetten.uitleg':
    'Een voltooiing in deze groep moet dan weer door een buddy bevestigd worden. Wat al zelf is afgerond, blijft staan. Iedereen krijgt een bericht in de groepschat.',
  'bevestiging.goedkeuring_aanzetten.knop': 'Ja, zet het aan',
  'bevestiging.uitdaging_starten.titel': 'De uitdaging starten?',
  'bevestiging.uitdaging_starten.uitleg': 'Iedereen in deze groep ziet de aftelling en jullie afspraak boven de groep. Aan het eind staat er één getal voor de hele groep. De datums en de tekst zijn daarna niet meer te veranderen; stoppen kan wel.',
  'bevestiging.uitdaging_starten.knop': 'Ja, start hem',
  'bevestiging.uitdaging_stoppen.titel': 'De uitdaging stoppen?',
  'bevestiging.uitdaging_stoppen.uitleg': 'De uitdaging verdwijnt voor iedereen in deze groep en er komt dan geen uitslag. Ieders weekdoelen en punten blijven zoals ze zijn.',
  'bevestiging.uitdaging_stoppen.knop': 'Ja, stop hem',
  'bevestiging.groep_verbergen.titel': 'Deze groep weer verbergen?',
  'bevestiging.groep_verbergen.uitleg':
    'De groep verdwijnt uit de zoeklijst en er kan niemand meer aankloppen. Aanvragen die al binnen zijn blijven staan en kun je gewoon beantwoorden. Voor de leden verandert er niets.',
  'bevestiging.groep_verbergen.knop': 'Ja, verberg hem',
  'bevestiging.groep_verlaten.titel': 'Deze groep verlaten?',
  'bevestiging.groep_verlaten.uitleg':
    'Je doel gaat uit deze groep en je kunt de chat, de weekafsluitingen en De Ketting hier niet meer openen. Wat je hebt opgebouwd blijft staan: je punten, je reeks, je voltooiingen en de bevestigingen die je hebt gegeven. Hangt je doel ook aan een andere groep, dan verandert daar niets. Terugkomen kan alleen met een geldige uitnodigingslink.',
  'bevestiging.groep_verlaten.knop': 'Ja, verlaat deze groep',
  'bevestiging.weekstart_verzetten.titel': 'Je week op een andere dag laten beginnen?',
  'bevestiging.weekstart_verzetten.uitleg':
    'Je week begint vanaf nu op de nieuwe dag. Weekdoelen die je nog moet doen gaan mee naar je nieuwe week, dus je raakt niets kwijt. Weken die je al hebt ingediend of afgerond blijven staan waar ze staan, en je punten en je reeks veranderen niet. Een adempauze die loopt of nog komt, verhuist mee en duurt evenveel weken.',
  'bevestiging.weekstart_verzetten.knop': 'Ja, verzet mijn weekstart',
  'verlaten.titel': 'Deze groep verlaten',
  'verlaten.uitleg':
    'Je stapt uit deze groep. Je doel wordt losgekoppeld van deze groep en van geen enkele andere.',
  'verlaten.blijft':
    'Je punten, je reeks en je geschiedenis blijven staan. Ook voor je buddies verandert er niets aan wat zij hebben opgebouwd.',
  'verlaten.knop': 'Groep verlaten',
  'verlaten.geen_lid': 'Je bent geen lid van deze groep.',
  'verlaten.laatste_beheerder':
    'Je bent de enige beheerder. Kies eerst iemand die het overneemt.',
  'verlaten.geen_geldige_opvolger': 'Kies een actief lid van deze groep.',
  'verlaten.opvolger_titel': 'Wie neemt het beheer over?',
  'verlaten.opvolger_uitleg':
    'Jij bent de enige beheerder. Zonder opvolger kan niemand deze groep nog beheren, dus kies er een voordat je vertrekt.',
  'verlaten.laatste_lid':
    'Je bent het laatste lid. De groep wordt bij je vertrek gearchiveerd, zodat er geen groep zonder beheerder achterblijft.',
  'bevestiging.groep_archiveren.titel': 'Deze groep archiveren?',
  'bevestiging.groep_archiveren.uitleg':
    'Niemand kan er daarna nog iets in doen: geen berichten, geen weekafsluitingen, geen nieuwe leden. Lezen kan wel: de chat en de weekafsluitingen blijven voor de leden gewoon te openen, en de reeksen van je buddies blijven kloppen. Als beheerder kun je de groep later weer terughalen.',
  'bevestiging.groep_archiveren.knop': 'Ja, archiveer deze groep',
  'beheer.archief_opnieuw': 'Iedereen kiest daarna opnieuw of de groep meer mag zien, en het klassement begint opnieuw.',
  'beheer.archief_opnieuw_oud': 'Iedereen kiest daarna opnieuw of de groep meer mag zien.',
  'beheer.archief_titel': 'Groep archiveren',
  'beheer.archief_uitleg':
    'Is deze groep klaar, dan sluit je hem hiermee af. Niemand kan er nog iets in doen; teruglezen blijft voor alle leden mogelijk.',
  'beheer.archief_waarschuwing':
    'Er wordt niets gewist, en je kunt de groep later als beheerder weer terughalen.',
  'beheer.archiveren': 'Deze groep archiveren',
  'beheer.melding_gearchiveerd': 'De groep is gearchiveerd.',
  'groep.gearchiveerd': 'Deze groep is gearchiveerd. Je kunt alles teruglezen, maar er is niets meer in te doen.',
  'groep.link_gearchiveerd': 'Deze groep is gearchiveerd. Je kunt er niet meer bij.',
  'beheer.heropen_titel': 'Groep terughalen',
  'beheer.heropen_uitleg':
    'Deze groep staat in het archief. Haal hem terug en iedereen kan er weer berichten, weekafsluitingen en doelen in kwijt.',
  'beheer.heropenen': 'Deze groep terughalen',
  'beheer.melding_heropend': 'De groep is teruggehaald uit het archief.',
  'bevestiging.groep_heropenen.titel': 'Deze groep terughalen?',
  'bevestiging.groep_heropenen.uitleg':
    'De groep doet daarna weer volledig mee: iedereen kan er weer in schrijven, doelen aan koppelen en meedoen aan de weekafsluiting. De leden krijgen hier geen bericht van, dus laat het ze zelf even weten.',
  'bevestiging.groep_heropenen.knop': 'Ja, haal deze groep terug',
  'beheer.naar_open': 'Deze groep openzetten',
  'beheer.naar_beschermd': 'Deze groep weer beschermen',
  'beheer.melding_open_gezet': 'De groep staat open. Iedereen heeft er een bericht van gekregen.',
  'beheer.melding_beschermd_gezet': 'De groep is weer beschermd.',
  'tab.vandaag': 'Vandaag',
  'tab.doelen': 'Doelen',
  'tab.groep': 'Groep',
  'tab.profiel': 'Ik',
  'tab.melding_wacht': 'er wacht een melding',
  'tab.navigatie': 'Hoofdmenu',
  // QS8-949: getoond door een los script in `+html.tsx`, als de app zelf niet start.
  'startmelding.kop': 'De app is nog niet gestart',
  'startmelding.tekst': 'Laad de pagina opnieuw. Helpt dat niet, controleer dan je internetverbinding.',
  'startmelding.knop': 'Opnieuw laden',
  'vangnet.kop': 'De app kon niet verder',
  'vangnet.tekst': 'Er ging iets mis bij het opbouwen van dit scherm. Ga terug naar het beginscherm. Blijft het misgaan, start de app dan opnieuw.',
  'vangnet.opnieuw': 'Naar het beginscherm',
  'tab.fout_kop': 'Dit scherm kon niet getoond worden',
  'tab.fout_tekst': 'Je gegevens zijn niet aangeraakt, en het menu werkt gewoon.',
  'doelen.titel': 'Doelen',
  'doelen.leeg_titel': 'Begin met één doel',
  'doelen.leeg_tekst': 'Zeg in één zin wat je wilt bereiken. De Doelcoach maakt er mijlpalen en een eerste week van.',
  // K05 (QS8-1068): de gevulde knop van de lege staat. "Liever zelf invullen" is de stille.
  'doelen.leeg_coach': 'Maak een doel met de Doelcoach',
  'groepen.heb_link': 'Ik heb een uitnodigingslink',
  'vandaag.eerste_titel': 'Begin met één doel',
  'vandaag.eerste_tekst': 'Zeg in één zin wat je wilt bereiken. De Doelcoach maakt er mijlpalen en een eerste week van.',
  'vandaag.eerste_knop': 'Mijn eerste doel maken',
  'doelen.van_totaal': '{aantal} van {totaal} doelen.',
  'doelen.nieuw': 'Nieuw doel',
  'doelen.zelf_invullen': 'Liever zelf invullen',
  'doelen.meer_laden': 'Meer doelen laden',
  'doelen.doel': 'Doel',
  'doelen.streefdatum': 'Streefdatum {datum}',
  'doelen.datum_verstreken': 'Datum verstreken',
  'doelen.weken_afgerond_een': '1 week afgerond',
  'doelen.weken_afgerond_meer': '{n} weken afgerond',
  'groepen.titel': 'Je groepen',
  'groepen.leeg_titel': 'Nog geen buddy-groep',
  'groepen.leeg_tekst': 'Drie mensen is de beste maat: groot genoeg dat er altijd iemand reageert, klein genoeg dat je elkaar echt kent. Maak een groep aan, of open de uitnodigingslink die je kreeg.',
  'groepen.uitleg_kop': 'Je groep kijkt mee',
  'groepen.uitleg_ziet': 'Je groep ziet je voortgang en je reeks, nooit je gemiste weekdoel. Een afspraak die je zelf aan de groep hangt, ziet ze pas als die aan de beurt is.',
  'groepen.uitleg_goedkeuren': 'In de meeste groepen bevestigt een buddy je week. Je eigen week bevestigen kan nooit. Je groep kan ook kiezen dat afvinken meteen telt.',
  'groepen.uitleg_link': 'Wat ziet mijn groep?',
  'groepen.aanmaken': 'Groep aanmaken',
  'groepen.nieuw': 'Nieuwe groep',
  'groepen.heb_code': 'Ik heb een uitnodiging',
  'groepen.ontdekken': 'Een groep vinden om mee te doen',
  'groepen.mensen_zoeken': 'Iemand zoeken op naam',
  'groepen.wachten_onbekend': 'Wachten er buddy’s op je?',
  'groepen.wacht_een': 'Een buddy wacht op je',
  'groepen.wachten_meer': '{n} buddy’s wachten op je',
  'groepen.week_afgerond': 'Ze hebben hun week afgerond. Eén zin terug is genoeg. Dat is het hele punt.',
  'groepen.beoordelen': 'Bevestigen',
  'groepen.slaapt': 'Deze groep slaapt. Sluit iemand een week af, dan is hij meteen weer wakker.',
  'groepen.huddledag': 'Huddledag: {dag}',
  // ⚠️ **De dag zelf noemt geen dagnaam meer (QS8-199).** "Huddledag: zondag" op
  //    zondag laat de lezer zelf uitrekenen dat het vandaag is, en dat is precies
  //    wat er tot 05-09 niet opviel. Wat hier telt is het nú, niet de naam.
  'groepen.huddledag_vandaag': 'Huddledag: vandaag',
  // QS8-775: de koppen van de groepenlijst (variant A). Alleen getoond als er een teamgroep is.
  'groepen.sectie_prive': 'Privé',
  'groepen.sectie_werk': 'Werk',
  'groepen.sectie_werk_naam': 'Werk · {naam}',
  'uiterlijk.laden': 'Je keuzes worden geladen.',
  'uiterlijk.stijl_kop': 'Stijl',
  'uiterlijk.stijl_uitleg': 'Kies je stijl. Klassiek is de standaard.',
  'uiterlijk.stijl_a': 'Rustig',
  'uiterlijk.stijl_b': 'Klassiek',
  'uiterlijk.stijl_c': 'Kleurrijk',
  'uiterlijk.variant_kop': 'Kleurvariant',
  'uiterlijk.variant_baai': 'Baai',
  'uiterlijk.variant_avondgloed': 'Avondgloed',
  'uiterlijk.variant_bosrand': 'Bosrand',
  'uiterlijk.variant_pruim': 'Pruim',
  'uiterlijk.variant_koraal': 'Koraal',
  'uiterlijk.weergave_kop': 'Weergave',
  'uiterlijk.weergave_uitleg': 'Kies je Systeem, dan volgt de app de instelling van je toestel, ook als die ’s avonds omschakelt.',
  'uiterlijk.weergave_donker': 'Donker',
  'uiterlijk.weergave_licht': 'Licht',
  'uiterlijk.weergave_systeem': 'Systeem',
  'uiterlijk.emoji_kop': 'Emoji op prestaties',
  'uiterlijk.emoji_uitleg': 'Geldt alleen voor de emoji op je prestatiekaarten. Emoji die je zelf typt, blijven altijd staan.',
  'uiterlijk.emoji_aan': 'Aan',
  'uiterlijk.emoji_uit': 'Uit',
  'uiterlijk.voorvertoning_label': 'Voorvertoning van je uiterlijk',
  'uiterlijk.voorvertoning_kop': 'Zo ziet het eruit',
  'uiterlijk.voorvertoning_gehaald': 'Gehaald',
  'uiterlijk.voorvertoning_bezig': 'Onderweg',
  'uiterlijk.voorvertoning_knop': 'Weekdoel afronden',
  'uiterlijk.voorvertoning_stijl': 'Uiterlijk: {naam}',
  'uiterlijk.privacy': 'Je uiterlijk hoort bij je account.',
  'uiterlijk.alleen_lokaal': 'Je keuze staat op dit apparaat en is nog niet op je account opgeslagen. Bij de volgende start van de app wordt dat gelijkgetrokken.',
  'statistiek.titel': 'Je statistieken',
  'prestaties.titel': 'Je prestaties',
  'prestaties.ingang_titel': 'Je prestaties',
  'prestaties.ingang_uitleg': 'Je niveau, je XP en alles wat je verdiend hebt.',
  'prestaties.ingang_knop': 'Prestaties bekijken',
  'prestaties.niveau': 'Niveau {niveau}',
  'prestaties.niveau_nul': 'Nog geen niveau',
  'prestaties.xp_laden': 'Je niveau wordt geladen.',
  'prestaties.xp_niet_beschikbaar': 'Je niveau is nu even niet te zien. Je prestaties hieronder staan er gewoon.',
  'prestaties.xp_voortgang': 'Niveau {niveau}: {xp} XP, het volgende niveau begint bij {volgende} XP.',
  'prestaties.xp_hoogste': 'Niveau {niveau}: {xp} XP. Dit is het hoogste niveau.',
  'prestaties.xp_begin': '{xp} XP. Je eerste niveau begint bij {volgende} XP.',
  'prestaties.categorie_eerste_stappen': 'Eerste stappen',
  'prestaties.categorie_reeksen': 'Reeksen',
  'prestaties.zeldzaamheid_gewoon': 'Gewoon',
  'prestaties.zeldzaamheid_ongewoon': 'Ongewoon',
  'prestaties.zeldzaamheid_zeldzaam': 'Zeldzaam',
  'prestaties.zeldzaamheid_xp': '{zeldzaamheid}, levert {xp} XP op',
  'prestaties.behaald_op': 'Behaald op {datum}',
  'prestaties.nog_te_behalen': 'Nog te behalen',
  'prestaties.rij_label': '{naam}. {zeldzaamheid}, {xp} XP. {status}.',
  'prestaties.leeg_titel': 'Nog geen prestaties',
  'prestaties.leeg_tekst': 'Hier komen je prestaties te staan. De vakken met "Nog te behalen" zijn wat je nog kunt verdienen; je eerste komt sneller dan je denkt.',
  'prestaties.privacy': 
    'Alleen jij ziet je prestaties, behalve een prestatie die je zelf deelt. Je niveau en je XP ziet ook een groep waaraan je meer laat zien. Wat je verdiend hebt, blijft staan.',
  'prestaties.deel_knop': 'Deel met een groep',
  'prestaties.deel_knop_label': '{naam}: deel met een groep',
  'prestaties.deel_uitleg': 'Kies één groep. Alle leden van die groep zien dan in de chat dat jij deze prestatie hebt: alleen de naam ervan, geen XP of niveau. Elke prestatie kun je één keer per groep delen, en per dag kun je er een beperkt aantal delen. Een gedeeld bericht kun je niet meer terughalen.',
  'prestaties.deel_groep': 'Deel met {groep}',
  'prestaties.deel_geen_groep': 'Je zit nog in geen groep om mee te delen.',
  'prestaties.deel_geen_groep_uitleg': 'Maak eerst een groep of word lid van een groep via het tabblad Groep. Daarna kun je hier delen.',
  'prestaties.deel_groep_label': '{naam}: deel met {groep}',
  'prestaties.deel_sluiten': 'Sluiten',
  'prestaties.deel_gelukt': 'Gedeeld met {groep}.',
  'prestaties.deel_al': 'Je deelde deze prestatie al in {groep}.',
  'prestaties.deel_limiet': 'Je hebt vandaag het maximum aan gedeelde prestaties bereikt. Morgen kan weer.',
  'prestaties.deel_team_uit': 'In deze groep kun je geen prestaties delen.',
  'prestaties.deel_niet_mogelijk': 'Delen lukt niet: je bent geen lid meer van deze groep.',
  'prestaties.deel_niet_deelbaar': 'Deze prestatie kun je niet delen.',
  'prestaties.deel_niet_behaald': 'Delen lukt niet: deze prestatie staat nog niet bij jou. Laad het scherm opnieuw.',
  'prestaties.deel_log_in': 'Je bent uitgelogd. Log opnieuw in en probeer het nog eens.',
  'prestaties.deel_fout': 'Delen is niet gelukt. Probeer het zo nog eens.',
  'statistiek.ingang_titel': 'Je statistieken',
  'statistiek.ingang_uitleg': 'Je weken en het moment van de dag waarop je indient.',
  'statistiek.ingang_knop': 'Statistieken bekijken',
  'statistiek.periode_kop': 'Periode',
  'statistiek.periode_30': '30 dagen',
  'statistiek.periode_90': '90 dagen',
  'statistiek.periode_jaar': 'Een jaar',
  'statistiek.periode_alles': 'Alles',
  'statistiek.weken_kop': 'Je weken',
  'statistiek.weken_uitleg': 'Eén teken per week, volgens jouw week-start. Een gevuld vlak is een week waarin je iets indiende; een klein open rondje is een week zonder indiening. Een gearceerd vlak is een beschermde week.',
  'statistiek.week': 'Week van {datum}: {staat}',
  'statistiek.week_huidig': 'Deze week, vanaf {datum}: {staat}',
  'statistiek.week_actief': 'iets ingediend',
  'statistiek.week_met_pauze': 'beschermd',
  'statistiek.week_rustig': 'rustig',
  'statistiek.week_loopt': 'Deze week, vanaf {datum}: loopt nog',
  'statistiek.legenda_actief': 'Gevuld vlak: een week met een indiening. Een dikke rand is de huidige week.',
  'statistiek.legenda_pauze': 'Gearceerd vlak: een beschermde week, door een adempauze of een weekpas. Die telt niet als indiening.',
  'statistiek.legenda_rustig': 'Klein open rondje: een rustige week.',
  'statistiek.tijdstip_kop': 'Wanneer je indient',
  'statistiek.tijdstip_uitleg': 'Hoeveel voltooiingen je op welk deel van de dag indiende, in jouw tijdzone. Nacht is 0-6 uur, ochtend 6-12, middag 12-18 en avond 18-24.',
  'statistiek.dagdeel_nacht': 'Nacht',
  'statistiek.dagdeel_ochtend': 'Ochtend',
  'statistiek.dagdeel_middag': 'Middag',
  'statistiek.dagdeel_avond': 'Avond',
  'statistiek.dagdeel_regel_een': '{naam}: 1 keer ingediend',
  'statistiek.dagdeel_regel_meer': '{naam}: {aantal} keer ingediend',
  'statistiek.leeg_titel': 'Nog niets in deze periode',
  'statistiek.leeg_tekst': 'Kies een langere periode om eerdere weken te zien. Zodra je een weekdoel indient, verschijnen je weken en je tijdstip hier.',
  'statistiek.leeg_actie': 'Naar Vandaag',
  'statistiek.afgekapt': 'Dit is je meest recente geschiedenis; oudere weken staan hier niet volledig bij.',
  'statistiek.privacy': 'Deze pagina laat alleen jouw eigen weken zien, zonder vergelijking met anderen.',
  'statistiek.laden_mislukt': 'Je statistieken konden niet geladen worden.',
  'profiel.titel': 'Profiel',
  'instellingen.lijst_label': 'Onderdelen van je profiel',
  'instellingen.overjou_titel': 'Over jou',
  'instellingen.overjou_uitleg': 'Je naam, je profielfoto en de vragen waarmee de app je leert kennen.',
  'instellingen.voortgang_titel': 'Je voortgang',
  'instellingen.voortgang_uitleg': 'Je reeks, je statistieken en je prestaties.',
  'instellingen.account_titel': 'Account',
  'instellingen.account_uitleg': 'Uitloggen en je account verwijderen.',
  'instellingen.voorkeuren_titel': 'Taal en tijd',
  'instellingen.voorkeuren_uitleg': 'Taal, begin van je week, tijdzone en feestelijke momenten.',
  'instellingen.meldingen_uitleg': 'Wat je te horen krijgt, wanneer en hoe vaak.',
  'instellingen.privacy_titel': 'Privacy en groepen',
  'instellingen.privacy_uitleg': "Of je te vinden bent, hoe je groep je ziet, je bijdrage aan buddy's, wie je geblokkeerd hebt en je organisaties.",
  'instellingen.uiterlijk_titel': 'Uiterlijk',
  'instellingen.uiterlijk_uitleg': 'Stijl, kleur, weergave en emoji.',
  'profiel.leeg_titel': 'Geen profiel gevonden',
  'profiel.leeg_tekst': 'Dat hoort niet te kunnen. Log uit en opnieuw in; blijft het misgaan, dan ligt het aan ons.',
  'profiel.eigen_doel': 'Werkt aan een eigen doel',
  'profiel.als_buddy': 'Doet mee als buddy',
  'profiel.reeks_titel': 'Jouw reeks',
  'profiel.reeks_uitleg': 'Je reeks telt weken en staat per doel bij “Je stand” op Vandaag. Een weekpas beschermt je reeks als je een week mist. Het punt niet, want anders zegt de score niets meer.',
  // QS8-817: de vaste ingang naar de vragenlijst, op Profiel onder de kaart Reeks.
  'profiel.vragenlijst_titel': 'Zodat de app je kent',
  'profiel.vragenlijst_tekst_leeg':
    'Een paar korte vragen: waar je je op wilt richten, hoeveel tijd je hebt en wanneer het je uitkomt. Je kunt ze altijd later invullen.',
  'profiel.vragenlijst_tekst_ingevuld':
    'Je antwoorden over je focus, je tijd, je moment, wat je tegenhoudt en je gevoel. Pas ze aan wanneer je wilt.',
  'profiel.vragenlijst_knop_beantwoorden': 'Vragen beantwoorden',
  'profiel.vragenlijst_knop_aanpassen': 'Antwoorden aanpassen',
  'profiel.verwijder_titel': 'Account verwijderen',
  'profiel.verwijder_uitleg': 'Je doelen, weken, Dagzetten, weekafsluitingen, punten en lidmaatschappen verdwijnen. Ook de reacties onder jouw weekafsluitingen gaan weg, en de reacties die jij onder die van anderen schreef. Wat blijft staan zijn de bevestigingen die jij aan je buddy’s gaf en je berichten in de groepschat, zonder je naam erbij. Die zijn van hen. Ook blijft staan wat de Doelcoach kostte, zonder jou, je doel of je tekst erbij, zodat we onze kosten kunnen blijven tellen.',
  'profiel.verwijder_knop': 'Ik wil mijn account verwijderen',
  'profiel.zeker_weten': 'Zeker weten?',
  'profiel.backup_termijn': 'Je gegevens verdwijnen direct uit de app. Een kopie in onze back-up wordt na 30 dagen gewist.',
  'profiel.typ_woord': 'Typ {woord} om te bevestigen',
  'profiel.definitief': 'Definitief verwijderen',
  'profiel.toch_niet': 'Toch niet',
  'profiel.weekstart_uitleg': 'De nieuwe dag geldt meteen. Weekdoelen die je nog moet doen gaan mee naar je nieuwe week; ingediende en afgeronde weken blijven staan waar ze staan. Je punten en je reeks veranderen niet.',
  'profiel.herinnering_titel': 'Dagelijkse herinnering',
  'profiel.herinnering_uitleg': 'Eén rustig zetje per dag, alleen als je nog niets gedaan hebt. Heb je vandaag al een Dagzet geschreven of een week afgerond, dan blijft het stil.',
  'profiel.herinnering_label': 'Herinnering',
  'profiel.herinnering_hoe_laat': 'Hoe laat',
  'profiel.herinnering_om': 'Nu ingesteld op {tijd}.',
  'profiel.herinnering_hoe_laat_hint': 'In je eigen tijdzone, als 24-uursklok. Bijvoorbeeld 20:00.',
  'profiel.herinnering_toon': 'Toon',
  'profiel.herinnering_toon_hint': 'Streng is directer, nooit verwijtend. De app rekent je nergens op af.',
  'profiel.herinnering_zacht': 'Zacht',
  'profiel.herinnering_streng': 'Streng',
  'profiel.herinnering_uit_blijft_uit': 'Uit is uit. Zet je hem later weer aan, dan kies je opnieuw een tijd. Hij komt niet vanzelf terug.',
  'profiel.herinnering_bewaren': 'Herinnering bewaren',
  'profiel.herinnering_bewaard': 'Bewaard.',
  'profiel.herinnering_geen_meldingen': 'Zet meldingen hierboven aan, anders wordt er niets bezorgd.',
  'profiel.viering_titel': 'Feestelijke momenten',
  'profiel.viering_uitleg': 'Een korte felicitatie als een buddy je week bevestigt, je een mijlpaal haalt of je doel af is. Verder blijft de app rustig.',
  // ⚠️ De vier soorten die je los kunt uitzetten (QS8-92). `nudge` staat hier
  //    niet bij: die schakelaar is de herinneringkaart hierboven, en dat zegt
  //    `meldingsoort.uitleg` met zoveel woorden — zonder die zin lijkt de lijst
  //    incompleet.
  'vindbaar.titel': 'Buiten je groepen te vinden',
  'vindbaar.uitleg': 'Staat dit aan, dan kunnen mensen die zijn ingelogd je vinden op je naam. Ze zien je naam en je profielfoto.',
  'vindbaar.label': 'Vindbaar',
  'vindbaar.wat_niet': 'Verder blijft alles dicht: je doelen, je reeks, je punten, je groepen en je weken ziet niemand die geen groep met je deelt.',
  'vindbaar.terugdraaien': 'Dit staat standaard uit en je kunt het altijd terugzetten.',
  'mensen.titel': 'Mensen zoeken',
  'mensen.zoeken_mislukt': 'Zoeken lukte niet. Probeer het zo nog eens.',
  'mensen.veld': 'Naam',
  'mensen.begin': 'Typ een naam om iemand te zoeken die zichzelf vindbaar heeft gemaakt.',
  'mensen.te_kort': 'Typ minstens {aantal} tekens.',
  'mensen.niets_gevonden': 'Niemand met die naam heeft zichzelf vindbaar gemaakt.',
  'mensen.meer': 'Meer laden',
  'mensen.uitleg': 'Je zoekt op het begin van de naam. Je ziet alleen mensen die dit zelf hebben aangezet.',
  'meldingsoort.titel': 'Welke meldingen wil je?',
  'meldingsoort.uitleg':
    'De dagelijkse herinnering zet je hierboven aan of uit. Deze meldingen staan los ' +
    'daarvan.',
  'meldingsoort.approval_request': 'Een buddy wacht op jouw bevestiging',
  'meldingsoort.approval_received': 'Iemand heeft jouw week bevestigd',
  'meldingsoort.cycle_summary': 'Je weekoverzicht',
  'meldingsoort.commitment_witness': 'Een afspraak waarvan jij getuige bent',
  'meldingsoort.por_received': 'Melding bij een por',
  'meldingsoort.por_alleen_direct': 'Werkt alleen bij Direct.',
  // ⚠️ Feitelijk en niet geruststellend: dempen haalt de getuigenis niet weg,
  //    het haalt alleen de onderbreking weg. Zie domeinregel 5.
  'meldingsoort.getuige_uitleg':
    'Je blijft de afspraak zien bij Getuigenissen; je krijgt er alleen geen melding meer van.',
  'meldingsrust.titel': 'Hoe krijg je groepsnieuws?',
  'meldingsrust.uitleg':
    'Of je groepsnieuws krijgt, staat los hiervan. Hier kies je alleen hoe het binnenkomt. ' +
    'Je stille uren blijven gelden, en een verzoek om jouw bevestiging komt altijd direct.',
  'meldingsrust.label': 'Meldingsrust',
  'meldingsrust.direct': 'Direct',
  'meldingsrust.samenvatting': 'Samenvatting',
  'meldingsrust.direct_uitleg': 'Ten hoogste één melding per groep per dag.',
  'meldingsrust.samenvatting_uitleg': 'Eén melding per avond over al je groepen samen.',
  'stilteuren.titel': 'Stille uren',
  'stilteuren.uitleg':
    'In dit venster krijg je geen meldingen. Wat er tijdens de stilte binnenkomt, ' +
    'komt erna alsnog.',
  'stilteuren.label': 'Stille uren',
  'stilteuren.van': 'Van',
  'stilteuren.tot': 'Tot',
  // ⚠️ Feitelijk en geen waarschuwing: het getal komt uit dezelfde functie die
  //    de verschuiving doet, dus deze zin kan niet uit de pas lopen met wat er
  //    gebeurt. Zie `verschovenUur()` en QS8-406.
  'stilteuren.herinnering_verschoven':
    'Je herinnering van {oud} valt in je stille uren. Hij komt daarom om {nieuw}.',
  'profiel.aan': 'Aan',
  'profiel.uit': 'Uit',
  'profiel.viering_beweging': 'Vraagt je toestel om minder beweging, dan laat de app de animatie sowieso weg. De tekst blijft dan gewoon staan.',
  'profiel.bijdrage_titel': 'Buddy-bijdrage',
  'profiel.bijdrage_mislukt': 'Even niet op te halen. Je bijdrage staat er nog, hij is alleen niet te tellen.',
  'profiel.bijdrage_onbekend': 'Nog niet bekend.',
  'profiel.bijdrage_geen': 'Je hebt nog op geen week van een buddy gereageerd.',
  'profiel.bijdrage_een': 'Je hebt op één week van een buddy gereageerd.',
  'profiel.bijdrage_meer': 'Je hebt op {n} weken van buddy’s gereageerd.',
  'profiel.bijdrage_uitleg': 'Meekijken telt mee. Doorvragen levert net zoveel op als bevestigen. Het gaat om betrokkenheid, niet om ja zeggen.',
  'profiel.meldingen': 'Meldingen',
  'profiel.meldingen_aanzetten': 'Meldingen aanzetten',
  'profiel.meldingen_uitzetten': 'Meldingen uitzetten',
  'profiel.meldingen_uit_gelukt': 'Meldingen staan uit op dit apparaat.',
  'profiel.meldingen_uit_mislukt': 'Uitzetten lukte niet. Probeer het zo nog eens.',
  'profiel.meldingen_mislukt': 'Aanzetten lukte niet. Probeer het zo nog eens.',
  'push.geen_websleutels': 'Je browser gaf geen volledige aanmelding door. Zet meldingen opnieuw aan.',
  'push.te_veel_tokens': 'Je hebt vandaag te veel apparaten aangemeld. Probeer het morgen opnieuw.',
  'push.niet_ingelogd': 'Je bent niet meer ingelogd. Log opnieuw in en probeer het nog eens.',
  'push.apparaat_niet_bruikbaar': 'Dit apparaat kon niet worden aangemeld voor meldingen. Probeer het opnieuw of gebruik een ander apparaat.',
  'profiel.meldingen_aan': 'Meldingen staan aan. Je krijgt bericht als een buddy je week bevestigt of als je weekafsluiting klaarstaat.',
  'profiel.meldingen_uit': 'Krijg bericht als een buddy je week bevestigt of als je weekafsluiting klaarstaat. We vragen je browser eenmalig om toestemming.',
  'profiel.meldingen_geweigerd': 'Je hebt meldingen eerder geweigerd. Dat kan alleen in de instellingen van je browser terug; wij kunnen er niet opnieuw om vragen.',
  'profiel.meldingen_niet_ondersteund': 'Deze browser kan geen meldingen ontvangen.',
  'profiel.meldingen_geen_sleutel': 'Meldingen staan in deze omgeving nog niet klaar. Dit ligt niet aan jou.',
  'profiel.beginscherm_ios': 'Op iPhone en iPad werken meldingen alleen als de app op je beginscherm staat. Tik op Deel en kies Zet op beginscherm; open hem daarna vanaf je beginscherm.',
  'profiel.beginscherm_safari': 'Op iPhone en iPad werken meldingen alleen vanuit Safari. Open goalbuddies.q-projects.tech in Safari en zet hem daar op je beginscherm.',
  'vandaag.titel': 'Vandaag',
  // QS8-805: de kaart op Vandaag voor wie de vragenlijst oversloeg.
  'nachtuil.vraag_gisteren': 'Heb je gisteren nog iets gedaan?',
  'nachtuil.vraag_vorige_week': 'Heb je vorige week nog iets gedaan?',
  'nachtuil.toelichting': 'Tot 08:00 telt gisteren nog mee. Gisteren was {datum}.',
  'nachtuil.ja_afvinken': 'Ja, gisteren afvinken',
  'nachtuil.ja_afvinken_label': 'Gisteren afvinken voor {doel}',
  'nachtuil.afgevinkt': 'Gisteren staat afgevinkt.',
  'nachtuil.afronden': 'Deze weekdoelen van vorige week kun je nog afronden, op hun kaart hieronder:',
  'nachtuil.nee': 'Nee, niets gedaan',
  'nachtuil.klaar': 'Klaar',
  'vandaag.vragenlijst_kaart_titel': 'Zodat de app je kent',
  'vandaag.vragenlijst_kaart_tekst':
    'Een paar korte vragen: waar je je op wilt richten, hoeveel tijd je hebt en wanneer het je uitkomt. Overslaan mag; alles blijft werken.',
  'vandaag.vragenlijst_kaart_knop': 'Vragen beantwoorden',
  'vandaag.vragenlijst_kaart_niet_nu': 'Niet nu',
  'vandaag.eyebrow_week': 'Week van {datum}',
  'vandaag.eyebrow_deze': 'Deze week',
  'vandaag.coulance_titel': 'Je vorige week loopt nog even door',
  'vandaag.coulance_tekst': 'Je nieuwe week is begonnen, maar je kunt de week van {datum} nog twaalf uur lang afsluiten. Handig als je gisteravond klaar was en nu pas afvinkt.',
  // K28 (QS8-1068): een fouttekst zegt wat er nu waar is.
  'vandaag.deel_mislukt': 'Een deel van je dag kon niet geladen worden.',
  'beoordelen.niet_nagegaan': 'We konden niet nagaan of er iets op je wacht. Open Bevestigen om het zelf te zien.',
  'vandaag.leeg_titel': 'Nog geen weekdoelen',
  'vandaag.leeg_tekst': 'Een weekdoel is wat je deze week af wilt hebben. Geef het een vloer, de versie die je op je slechtste week nog haalt, en een plafond. De vloer halen telt: je reeks loopt door. Je maakt het aan op het doel waar het bij hoort.',
  'vandaag.weekdoel_toevoegen': 'Weekdoel toevoegen',
  'vandaag.toevoegen_uitleg': 'Je maakt een weekdoel aan op het doel waar het bij hoort.',
  'vandaag.stand': 'Je stand',
  'vandaag.stand_leeg': 'Zodra je eerste week is bevestigd, staan je reeks en je punten hier.',
  'vandaag.wachtend': 'Wacht nog op je buddy',
  // QS8-1017: alleen bij een week waar nu niemand is die kan goedkeuren. Belooft niets over vanzelf goedkeuren.
  'vandaag.wachtend_zonder_buddy':
    'Er is nu niemand die deze week kan bevestigen. Deel het doel weer met een groep, dan kan een buddy hem alsnog bevestigen.',
  'vandaag.wachtend_naar_doel': 'Naar het doel',
  // QS8-1053, tekst A (besluit Quinten 23-12-2026): de drempel is door een eigen handeling niet meer te halen.
  'vandaag.wachtend_zonder_termijn':
    'Door een wijziging in je groep kan deze week niet meer genoeg bevestigingen krijgen. Hij wordt daarom niet vanzelf bevestigd. Vraag een nieuwe buddy erbij of laat de groep minder bevestigingen vragen.',
  'vandaag.openstaand': 'Nog open van eerdere weken',
  'vandaag.meenemen_uitleg': 'Je kunt deze meenemen naar de week die nu loopt. De week zelf blijft gemist: meenemen verhuist het werk, het herstelt je reeks niet.',
  'vandaag.antwoord_opnieuw': 'Antwoorden en opnieuw indienen',
  'vandaag.niveau_label': 'Wat heb je gehaald?',
  'vandaag.niveau_hint': 'De vloer halen telt. Je reeks loopt door; alleen de punten verschillen.',
  'vandaag.vloer': 'De vloer',
  'vandaag.plafond': 'Het plafond',
  'vandaag.notitie_label': 'Wat heb je gedaan?',
  'vandaag.notitie_optioneel': 'Mag leeg blijven in deze groep. Eén zin geeft je buddy wel iets om op te reageren.',
  'vandaag.notitie_verplicht': 'Je groep vraagt hierom. Eén zin is genoeg.',
  'vandaag.opnieuw_indienen': 'Opnieuw indienen',
  'vandaag.indienen': 'Indienen',
  'vandaag.annuleren': 'Annuleren',
  'vandaag.afronden': 'Afronden',
  'vandaag.week_afsluiten': 'Deze week afsluiten',
  'vandaag.weggooien': 'Weggooien',
  'vandaag.weggooien_label': 'Weekdoel {titel} weggooien',
  'dagzet.titel': 'De Dagzet',
  'dagzet.uitleg': 'Eén regel over wat je vandaag gedaan hebt. Tien seconden, geen punten, niemand hoeft hem te bevestigen.',
  'dagzet.vandaag': 'Vandaag',
  'dagzet.voorbeeld': 'Twee uur aan hoofdstuk 3 gewerkt',
  'dagzet.alleen_ik': 'Alleen ik',
  'dagzet.vastleggen': 'Vastleggen',
  'dagzet.uitleg_groep': 'Je kunt je Dagzet met één groep delen. De leden lezen dan je naam, de dag en je tekst, zeven dagen lang. Wie later lid wordt, ziet alleen wat je daarna schrijft.',
  'dagzet.wie_leest': 'Wie leest je Dagzet?',
  'dagzet.nog_geen_keuze': 'Kies je niets, dan is hij alleen voor jou.',
  'dagzet.keuze_blijft': 'Je keuze staat de volgende keer klaar. Je kunt haar elke keer veranderen.',
  'dagzet.andere_groep': 'Andere groep kiezen',
  'dagzet.toch_groep': 'Met een groep delen',
  'dagzet.geen_groep': 'Alleen jij ziet je Dagzet.',
  'dagzet.geen_groep_kan_aan': 'Alleen jij ziet je Dagzet. Wil je hem met een groep delen, zet dat dan aan in Instellingen, bij Privacy en groepen.',
  'dagzet.keuze_laden': 'Je groepen konden niet geladen worden. Een nieuwe Dagzet is nu alleen voor jou.',
  'dagzet.keuze_opnieuw': 'Je groepen opnieuw laden',
  'dagzet.keuze_mislukt': 'Je Dagzet is opgeslagen, maar je keuze voor de volgende keer niet.',
  'dagzet.groep_kan_niet': 'Met deze groep kun je nu geen Dagzet delen. Er is niets opgeslagen. Kies een andere groep of alleen jezelf.',
  'dagzet.gedeeld_met': 'Gedeeld met {groep}',
  'dagzet.gedeeld_rust': 'Eerder gedeeld met een groep die hem nu niet ziet',
  'dagzet.trek_terug': 'Alleen voor mij maken',
  'dagzet.terug_mislukt': 'Dat is niet gelukt. De groep ziet je Dagzet nog. Probeer het opnieuw.',
  'dagzet.groep_kop': 'Dagzetten van de laatste 7 dagen',
  'dagzet.groep_uitleg': 'Eén regel van wie er een met deze groep deelt. Niemand hoeft er een te schrijven.',
  'dagzet.groep_laden': 'De Dagzetten konden niet geladen worden.',
  'dagzet.groep_meer': 'Meer laten zien',
  'dagzet.groep_regel': '{naam}, {dag}',
  'weekpas.titel': 'Weekpassen',
  'weekpas.gered': 'Een weekpas heeft je reeks gered.',
  'weekpas.achteraf_reeks_een': 'Vorige week is niet afgerond. Met een adempauze achteraf of een weekpas blijft je reeks van 1 week staan.',
  'weekpas.achteraf_reeks_meer': 'Vorige week is niet afgerond. Met een adempauze achteraf of een weekpas blijft je reeks van {n} weken staan.',
  'weekpas.achteraf_punt_eraf': 'Het punt voor die week blijft eraf.',
  'weekpas.achteraf_tot': 'Je hebt nog {wat}. Een weekpas inzetten kan nog tot {moment}.',
  'weekpas.achteraf_twee_routes': 'Twee manieren om die week te beschermen. Adempauze achteraf: kost geen weekpas en je krijgt het punt terug. Weekpas: je reeks loopt door, maar het punt blijft eraf.',
  'weekpas.achteraf_knop': 'Weekpas inzetten',
  'weekpas.achteraf_adempauze_knop': 'Adempauze achteraf instellen',
  'weekpas.achteraf_bevestig_titel': 'Weekpas inzetten voor vorige week?',
  'weekpas.achteraf_bevestig_reeks': 'Je reeks loopt dan door.',
  'weekpas.achteraf_na_nul': 'Je hebt daarna geen weekpas meer over.',
  'weekpas.achteraf_na_over': 'Je houdt daarna nog {wat} over.',
  'weekpas.achteraf_wat_groep_ziet': 'Een groep die meer van je mag zien en waar dit doel gekoppeld is, ziet deze week “Weekpas” bij je naam en weet dan dat je een week gemist hebt. In andere groepen staat dat er niet bij, maar ook zij kunnen zien dat je reeks doorloopt.',
  'weekpas.achteraf_bevestig_knop': 'Inzetten',
  'weekpas.achteraf_mislukt': 'De weekpas is niet ingezet. Probeer het straks nog eens.',
  'weekpas.achteraf_niet_ingelogd': 'Je bent niet ingelogd. Log opnieuw in en probeer het nog eens.',
  'weekpas.achteraf_buiten_venster': 'De tijd om die week met een weekpas te beschermen is voorbij. Je weekpas blijft bewaard voor een volgende keer.',
  'weekpas.achteraf_weekbelofte': 'Op die week ligt een weekbelofte van jou. Die beslist zelf over die week, dus hier kan geen weekpas op.',
  'weekpas.achteraf_keuring_loopt': 'Een weekdoel van die week wacht nog op bevestiging. Wordt het bevestigd, dan telt de week gewoon. Zo niet, dan kun je daarna nog een weekpas inzetten, zolang de tijd loopt.',
  'weekpas.achteraf_week_al_gedekt': 'Die week is al beschermd.',
  'weekpas.achteraf_niet_gemist': 'Die week telt al, dus je hebt hier geen weekpas voor nodig.',
  'weekpas.achteraf_geen_weekpas': 'Je hebt geen weekpas meer over. Een adempauze achteraf kan nog wel.',

  // ---------------------------------------------------------------------------
  // Voltooiingen en peer-goedkeuring — EPIC 6
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Een afgekeurde week heet hier nooit "afgekeurd". "Vertel me meer" is een
  //    vraag en geen oordeel, en dat verschil is het hele punt van peer-review in
  //    dit product: een buddy die om uitleg vraagt, helpt; een buddy die afkeurt,
  //    beoordeelt. Houd dat vast in élke vertaling.
  'voltooiing.notitie_nodig':
    'Schrijf er kort bij wat je gedaan hebt. Je buddy heeft iets nodig om op te reageren.',
  'voltooiing.week_niet_begonnen': 'Deze week is nog niet begonnen.',
  'voltooiing.geweigerd':
    'Je afronding werd geweigerd. Vraagt je groep om een notitie? Eén zin is genoeg; ' +
    'maximaal 2000 tekens.',
  'voltooiing.afronden_mislukt': 'Afronden lukte niet. Probeer het opnieuw.',
  'voltooiing.opslaan_mislukt': 'Opslaan lukte niet. Probeer het opnieuw.',
  'voltooiing.dagzet_laden': 'Je Dagzetten konden niet geladen worden.',
  'voltooiing.invoer': 'Controleer je invoer.',

  'beoordeling.laden_mislukt': 'De weken om te bevestigen konden niet geladen worden.',
  'beoordeling.vraag_nodig':
    'Stel je vraag erbij. Zonder vraag weet je buddy niet wat er aangevuld moet worden.',
  'beoordeling.al_beoordeeld': 'Je hebt al op deze week van je buddy gereageerd.',
  'beoordeling.mislukt': 'Dat lukte niet. Ververs de lijst en probeer het opnieuw.',
  'beoordeling.bijdrage_laden': 'Je buddy-bijdrage kon niet geladen worden.',

  'opnieuw.geen_niveau': 'Kies of je de vloer of het plafond gehaald hebt.',
  'opnieuw.niet_van_jou': 'Dit weekdoel is niet van jou.',
  'opnieuw.al_goedgekeurd': 'Deze week is al bevestigd. Er valt niets meer te vervangen.',
  'opnieuw.niets_ingediend': 'Er staat nog niets ingediend voor deze week.',
  'opnieuw.notitie_vereist': 'Deze groep vraagt om een korte notitie bij het afronden.',
  'opnieuw.bewijs_vereist': 'Deze groep vraagt een foto als bewijs. Stuur er een mee.',
  'opnieuw.mislukt': 'Opnieuw indienen lukte niet. Probeer het zo nog eens.',
  'opnieuw.mislukt_kort': 'Opnieuw indienen lukte niet.',

  'applaus.soort_applaus': 'Applaus',
  'applaus.soort_top': 'Top',
  'applaus.soort_sterk': 'Sterk',
  'applaus.rij_label': 'Geef applaus',
  'applaus.gegeven': 'Gegeven',
  'applaus.gegeven_door': 'Applaus van {namen}',
  'applaus.iemand': 'een groepslid',
  'applaus.niet_beschikbaar': 'Applaus is nu niet beschikbaar.',
  'applaus.fout_already': 'Dit applaus heb je al gegeven.',
  'applaus.fout_rate_limited': 'Je hebt vandaag al {aantal} keer applaus gegeven. Morgen kan het weer.',
  'applaus.fout_not_found': 'Deze week kan geen applaus meer krijgen.',
  'applaus.fout_team_off': 'In een teamgroep staat applaus uit.',
  'applaus.fout_not_member': 'Je bent geen lid meer van deze groep.',
  'applaus.fout_eigen': 'Je kunt jezelf geen applaus geven.',
  'applaus.fout_algemeen': 'Applaus geven lukte niet. Probeer het zo nog eens.',
  'intrekken.bestaat_niet': 'Deze bevestiging bestaat niet meer.',
  'intrekken.niet_van_jou': 'Alleen jij kunt je eigen bevestiging intrekken.',
  'intrekken.te_laat':
    'Het kwartier om dit terug te draaien is voorbij. Vraag je buddy om de week ' +
    'opnieuw in te dienen als er iets niet klopt.',
  'intrekken.al_gedaan': 'Je hebt deze bevestiging al ingetrokken.',
  'intrekken.mislukt': 'Intrekken lukte niet. Probeer het zo nog eens.',
  'intrekken.mislukt_kort': 'Intrekken lukte niet.',

  'validatie.notitie_lang': 'Maximaal 2000 tekens.',
  'validatie.dagzet_leeg': 'Eén regel is genoeg, maar leeg kan niet.',
  'validatie.reactie_lang': 'Hou het kort: maximaal 1000 tekens.',

  // ---------------------------------------------------------------------------
  // De Doelcoach — EPIC 3
  // ---------------------------------------------------------------------------
  'coach.bewaard': 'Bewaard',
  'coach.bewaren': 'Antwoorden bewaren',
  'coach.alle_overnemen_een': 'Overnemen',
  'coach.alle_overnemen_meer': 'Alle {aantal} overnemen',
  'avatar.kop': 'Profielfoto',
  'avatar.uitleg': 'Je groepsgenoten zien hem naast je naam. Zonder foto staan je initialen er.',
  'avatar.kiezen': 'Foto kiezen',
  'avatar.vervangen': 'Andere foto kiezen',
  'avatar.verwijderen': 'Foto weghalen',
  'avatar.bezig': 'Bezig met uploaden',
  'avatar.type_niet_toegestaan': 'Kies een JPG, PNG of WebP.',
  'avatar.te_groot': 'Die foto is groter dan 2 MB. Kies een kleinere.',
  'avatar.uploaden_mislukt': 'De foto kon niet opgeslagen worden. Probeer het opnieuw.',
  'avatar.rem_bereikt': 'Je hebt je foto vandaag vaak genoeg gewisseld. Morgen kan het weer.',
  'avatar.verwijderen_mislukt': 'De foto kon niet weggehaald worden. Probeer het opnieuw.',
  'avatar.geen_toegang': 'Zonder toegang tot je foto’s kan de app er geen kiezen.',
  'avatar.grens': 'JPG, PNG of WebP, tot {mb} MB. Alleen je groepsgenoten zien hem.',
  'coach.woord_kop': 'De Doelcoach',
  'coach.woord.at_risk':
    'Er is nog ruimte. Haal je de vloer van je weekdoel, dan telt de week gewoon mee.',
  'coach.woord.behind':
    'Een mindere week zegt niets over de weken erna. De vloer halen laat je reeks doorlopen, en een adempauze inzetten mag ook.',
  'coach.woord.unreachable':
    'Dit is een moment om je streefdatum bij te stellen, niet om te stoppen. Wat je tot nu toe deed, blijft staan.',
  'coach.titel': 'De Doelcoach',
  // Een doel uit één zin — QS8-201.
  'plan.titel': 'Wat wil je bereiken?',
  'plan.eyebrow': 'Nieuw doel',
  'plan.wat': 'Zeg het in één zin',
  'plan.wat_hint': 'Gewoon in je eigen woorden. De coach maakt er een plan van.',
  'plan.wat_voorbeeld': 'Mijn scriptie voor 1 april af',
  'plan.wanneer': 'Wanneer wil je het bereikt hebben?',
  'plan.wanneer_hint': 'Een datum. Je kunt hem later nog verzetten.',
  'plan.maak': 'Maak mijn plan',
  'plan.ontbreekt_zin': 'Schrijf minstens drie tekens.',
  'plan.ontbreekt_datum': 'Kies nog een datum.',
  // QS8-965: eerst de vraag, dan pas de AI.
  'plan.toestemming_kop': 'Mag een AI je plan maken?',
  'plan.toestemming_tekst':
    'Je zin en je datum gaan dan naar Anthropic, het bedrijf achter deze AI. Omdat dit over je gezondheid gaat, maken we dit plan alleen met AI als jij het goedvindt. Je zin en het plan bewaren we tot je je account verwijdert.',
  // Sinds QS8-974 vragen de Doelcoach en de weekdoelen het zelf ook.
  'plan.toestemming_grens':
    'Je antwoord geldt alleen voor dit plan. Andere AI-hulp in de app, zoals de Doelcoach, vraagt het je opnieuw.',
  'plan.toestemming_zonder': 'Liever niet? Dan vul je je doel zelf in. Wat je hierboven typte, nemen we mee.',
  'plan.toestemming_ja': 'Ja, maak mijn plan met AI',
  'plan.toestemming_nee': 'Nee, ik vul het zelf in',
  'plan.annuleren': 'Annuleren',
  'plan.geen_plan': 'De coach kwam er niet uit met deze zin. Probeer het iets concreter te zeggen.',
  'plan.terugval_uitleg': 'Je kunt je doel ook zelf invullen. Wat je hierboven typte, nemen we mee.',
  'plan.zelf_invullen': 'Zelf invullen',

  // ⚠️ De uitnodigingsstap aan het eind van de doelroute — QS8-229. `deling.*`
  //    en `koppel.*` worden hergebruikt waar de zin al bestaat; dezelfde belofte
  //    hoort niet in twee bewoordingen te bestaan.
  'samen.titel': 'Wie gaat dit met je meemaken?',
  'samen.eyebrow': 'Je doel staat',
  'samen.uitleg': 'Een doel dat iemand anders kent, haal je vaker. Koppel het aan een groep, of sla over. Je kunt het later altijd nog doen.',
  'samen.leeg_titel': 'Je hebt nog geen groep',
  'samen.leeg_tekst': 'Maak er een aan en stuur de link naar één of twee mensen die je vertrouwt. Met een buddy haal je je doel vaker.',
  'samen.nieuwe_groep': 'Nieuwe groep maken',
  'samen.overslaan': 'Nu even niet',
  'samen.klaar': 'Klaar',
  'samen.geen_doel_titel': 'Doel niet gevonden',
  'samen.geen_doel_tekst': 'Dit doel bestaat niet of niet meer. Kies bij je doelen het doel dat je wilt delen.',
  'samen.naar_doelen': 'Naar je doelen',
  'samen.gekoppeld': 'Gedeeld met {naam}',
  'samen.gekoppeld_tekst': 'Stuur de uitnodigingslink naar wie je erbij wilt. Wie hem opent, komt in deze groep terecht.',
  'samen.deel': 'Uitnodigingslink delen',
  'samen.link_gesloten': 'De uitnodigingslink van deze groep staat dicht. In het groepsbeheer zet je hem weer open.',
  'samen.groep_weg_titel': 'Deze groep is er niet meer',
  'samen.groep_weg_tekst': 'Je doel blijft staan. Koppel het aan een andere groep vanaf het doel zelf.',
  'plan.haalbaarheid': 'Even eerlijk',
  'plan.stappen': 'Je stappen',
  'plan.stap_regel': '{nummer}. {titel} {datum}',
  'plan.geen_stappen': 'De coach stelde geen stappen voor. Je kunt ze straks zelf toevoegen.',
  'plan.deze_week': 'Deze week',
  'plan.geen_weekdoel': 'Nog geen weekdoel. Je kiest straks zelf wat je deze week doet.',
  'plan.vloer': 'Vloer',
  'plan.vloer_uitleg': 'Het plafond is wat je wilt halen. De vloer is de versie die je op je slechtste week nóg haalt. De vloer halen telt: je reeks loopt door.',
  'plan.plafond': 'Plafond',
  // K31 (QS8-1068): geruststellend, want bewerken in dit scherm komt later.
  'plan.goed_zo': 'Zo is het goed, ik pas het straks nog aan',
  'plan.later_wijzigen': 'Je kunt elke stap later nog wijzigen.',
  'plan.anders': 'Ik wil iets anders',
  'coach.plan_zonder_mijlpalen':
    'Je doel staat, maar de stappen zijn niet opgeslagen. Voeg ze zelf toe of laat de coach het opnieuw proberen.',
  'coach.plan_zonder_weekdoel':
    'Je doel en je stappen staan. Alleen het weekdoel is niet opgeslagen. Kies zelf wat je deze week doet.',
  'aifout.vastgelopen': 'De coach kwam er even niet uit. Probeer het opnieuw, of vul je doel zelf in.',
  'aifout.zonder_toestemming': 'Geef eerst aan of dit doel over je gezondheid of een verslaving gaat. Er is niets naar de AI gestuurd.',
  'aifout.toestemming_nodig': 'Dit doel gaat over je gezondheid of een verslaving. De AI helpt alleen als jij dat goedvindt. Er is niets naar de AI gestuurd.',
  'aifout.antwoord_onleesbaar': 'We konden niet nakijken of dit doel naar de AI mag. Er is niets naar de AI gestuurd. Probeer het later opnieuw.',
  'aifout.onbekende_soort': 'Deze aanvraag hoort niet bij de Doelcoach. Er is niets naar de AI gestuurd.',
  'coach.daglimiet': 'De Doelcoach heeft vandaag genoeg voor je gedaan. Morgen kan het weer. Je kunt intussen zelf mijlpalen toevoegen.',
  'coach.eyebrow': 'Zes vragen',
  'coach.zes_vragen': 'Zes vragen, en je mag ze allemaal overslaan. Hoe meer je invult, hoe beter de mijlpalen bij jou passen, maar overslaan werkt gewoon.',
  'coach.alleen_voor_jou': 'Je antwoorden zijn alleen voor jou en de Doelcoach. Je groep ziet ze nooit.',
  'coach.bewaren_niet_nodig': 'Bewaren is niet nodig om verder te gaan; de Doelcoach gebruikt wat hier staat.',
  'wachten.denkt_na': 'De Doelcoach denkt na',
  'wachten.duurt_even': 'Dit duurt ongeveer twintig seconden.',
  'wachten.duurt_langer': 'Dit duurt langer dan gewoonlijk, maar het loopt nog.',
  'wachten.label': 'Voortgang van de Doelcoach',
  'wachten.seconden_een': '{n} seconde bezig',
  'wachten.seconden_meer': '{n} seconden bezig',
  'wachten.stap_lezen': 'Je doel lezen',
  'wachten.stap_bedenken': 'Stappen bedenken',
  'wachten.stap_nalopen': 'De planning nalopen',
  'wachten.stap_zin_lezen': 'Je zin lezen',
  'wachten.stap_doel_bedenken': 'Een doel eruit halen',
  'wachten.stap_week_lezen': 'Je mijlpaal lezen',
  'wachten.stap_week_bedenken': 'Weekstappen bedenken',
  'wachten.stap_week_nalopen': 'Vloer en plafond nalopen',
  'wachten.liever_zelf': 'Ik doe het liever zelf',
  'wachten.liever_zelf_uitleg': 'Weggaan stopt de Doelcoach niet. Hij maakt zijn werk af, en als je straks opnieuw op genereren drukt staat het antwoord er zonder dat het je een nieuwe beurt kost.',
  'coach.lukte_niet': 'Dat lukte niet',
  'coach.zelf_toevoegen': 'Zelf mijlpalen toevoegen',
  'coach.opnieuw': 'Opnieuw proberen',
  'coach.bedenking': 'De Doelcoach heeft een bedenking',
  'coach.bedenking_uitleg': 'Je kunt de mijlpalen gewoon overnemen. Je streefdatum verzetten of je doel kleiner maken kan daarna op het doelscherm.',
  'coach.neem_over': 'Neem ze over en pas ze daarna aan wat je wilt: schrappen, herschrijven en herordenen kan allemaal op het doelscherm.',
  'coach.toch_niet': 'Toch niet',
  'coach.al_mijlpalen': 'Je hebt al mijlpalen bij dit doel. Overnemen zet deze erbij en vervangt ze niet. Schrap eerst wat je niet wilt houden.',
  'coach.geen_overgenomen':
    'Er is geen enkele mijlpaal aangemaakt. {melding} Probeer het zo nog eens, of voeg ze zelf toe op het doelscherm.',
  'coach.deels_overgenomen_een':
    'De eerste mijlpaal staat er; de rest is niet aangemaakt. {melding} Sluit dit venster om te zien wat er staat en vul de rest zelf aan.',
  'coach.deels_overgenomen_meer':
    'De eerste {gelukt} van de {totaal} mijlpalen staan er; de rest is niet aangemaakt. {melding} Sluit dit venster om te zien wat er staat en vul de rest zelf aan.',
  'coach.laten_voorstellen': 'Mijlpalen laten voorstellen',
  'coach.wat_hij_doet': 'De Doelcoach knipt je doel op in mijlpalen met streefdata, op basis van wat je hierboven hebt ingevuld. Je kunt daarna alles aanpassen.',
  'coach.tien_per_dag': 'Je kunt dit tien keer per dag doen. Dezelfde vraag binnen een dag kost geen nieuwe beurt.',
  'coach.genereer': 'Genereer mijlpalen',
  'coach.starten_mislukt': 'De Doelcoach kon niet gestart worden.',
  'coach.niet_jouw_doel': 'Dit doel is niet van jou.',
  'coach.invoer_te_groot':
    'Je vraag is te lang voor de Doelcoach. Kort je omschrijving of je antwoorden wat in en probeer het opnieuw.',
  'coach.niet_ingelogd': 'Je bent niet meer ingelogd.',
  'coach.afronden_mislukt': 'De Doelcoach kon het verzoek niet afronden.',

  // ---------------------------------------------------------------------------
  // Groepen, uitnodigingen en de chat — EPIC 5 en 7
  // ---------------------------------------------------------------------------
  //
  // ⚠️ De uitnodigingsmeldingen zeggen nooit wélke groep of wie erin zit. Een
  //    onbekende code hoort geen informatie op te leveren over een groep waar je
  //    niet in zit — dat zou een uitnodigingslink tot een zoekmachine maken.
  'groep.rate_limited':
    'Je hebt vandaag te vaak een uitnodiging geprobeerd. Over 24 uur kan het weer; ' +
    'vraag je buddy intussen om de link nog eens te sturen.',
  // ⚠️ QS8-813: één neutrale tekst voor ieder `invalid`. De server geeft dat ook
  //    aan een buitenstaander met een werkende teamcode (0317); "werkt niet meer"
  //    was dan onwaar, en een eigen tekst zou de teamcode verraden.
  'groep.ongeldige_link':
    'Met deze link kun je nu niet meedoen. Hoort hij bij je werk, word dan eerst lid ' +
    'van je organisatie met de code van je werkgever.',
  'groep.vol': 'Deze groep zit vol. Drie tot vijf mensen werkt het best, dus dat is geen ramp.',
  'groep.te_veel_groepen': 'Je zit al in tien groepen. Verlaat er een om ruimte te maken.',
  'groep.naam_kort': 'Geef je groep een naam van minstens twee tekens.',
  'groep.naam_lang': 'Die naam is te lang. Maximaal 60 tekens.',
  // Onbereikbaar via de app — `groepSchema` strijkt de naam al — maar wel via
  // een rechtstreekse RPC. Zie migratie 0287 (QS8-515).
  'groep.naam_ongeldig': 'Die naam bevat tekens die niet kunnen. Probeer hem zonder onzichtbare of opmaaktekens.',
  'groep.slechte_huddledag': 'Kies een dag van de week voor de huddle.',
  'groep.daglimiet': 'Je hebt vandaag al tien groepen aangemaakt. Morgen kan het weer.',
  'groep.geen_beheerder': 'Alleen een beheerder van deze groep kan dit doen.',

  'groep.aanmaken_mislukt': 'Je groep kon niet worden aangemaakt.',
  'groep.invoer': 'Controleer je invoer.',
  'groep.opslaan_mislukt': 'Opslaan lukte niet. Alleen een beheerder kan dit wijzigen.',
  'groep.link_vernieuwen_mislukt': 'De link vernieuwen lukte niet. Probeer het opnieuw.',
  'groep.link_vernieuwen_mislukt_kort': 'De link vernieuwen lukte niet.',
  'groep.actie_mislukt': 'Dat lukte niet. Probeer het opnieuw.',
  'groep.actie_mislukt_kort': 'Dat lukte niet.',
  'groep.controleer_link': 'Controleer de link.',
  'groep.deelnemen_mislukt': 'Deelnemen lukte niet. Probeer het zo nog eens.',
  'groep.deelnemen_mislukt_link': 'Deelnemen lukte niet. Vraag je buddy om een nieuwe link.',
  'groep.uitnodiging_laden': 'Deze uitnodiging kon niet geladen worden.',
  'groep.uitnodiging_te_druk':
    'Je hebt het afgelopen uur te veel uitnodigingen geopend. Probeer het straks opnieuw; de link blijft gewoon geldig.',
  'groep.koppelen_mislukt': 'Koppelen lukte niet. Ben je lid van deze groep?',
  'groep.ontkoppelen_mislukt': 'Ontkoppelen lukte niet.',
  'groep.gekoppelde_groepen_laden': 'De gekoppelde groepen konden niet geladen worden.',
  'groep.gekoppelde_doelen_laden': 'De gekoppelde doelen konden niet geladen worden.',
  'groep.naamloos': 'Je groep',
  'groep.groepen_laden': 'Je groepen konden niet geladen worden.',
  'groep.groep_laden': 'Deze groep kon niet geladen worden.',
  'groep.lidmaatschap_laden': 'Je lidmaatschap kon niet geladen worden.',
  'groep.overzicht_laden': 'Het groepsoverzicht kon niet geladen worden.',
  'groep.aanmaken_mislukt_kort': 'Je groep kon niet worden aangemaakt. Probeer het opnieuw.',
  'naam.nog_geen': 'Nog geen naam',
  'naam.eerst_kiezen': 'Kies eerst een naam. Zonder naam doe je niet mee aan een groep.',
  'validatie.groepsnaam_lang': 'Maximaal 60 tekens.',
  'validatie.groepsnaam_link': 'Een groepsnaam is geen webadres. Laat de link of het domein weg.',
  'validatie.weekdag_kort': 'Kies een dag van de week.',
  'validatie.uitnodigingscode': 'Deze uitnodigingscode klopt niet. Controleer de link.',

  // ⚠️ De standaard is "notitie verplicht" en dat is beslispunt 3, geen detail:
  //    een duim omhoog op een bewering is een formaliteit, één zin geeft de
  //    goedkeurder iets om op te reageren.
  'bewijseis.note_required': 'Notitie verplicht',
  'bewijseis.note_and_attachment': 'Notitie én foto',
  'bewijseis.optional': 'Alles optioneel',

  // ---------------------------------------------------------------------------
  // De goedkeuringsregel van een groep — QS8-65 (PRD 6.4), migratie 0111
  // ---------------------------------------------------------------------------
  //
  // ⚠️ De uitleg noemt steeds een áántal en niet een gevoel. "Strenger" zegt de
  //    gebruiker niets; "twee van je buddy's" wel, en dat is ook precies wat de
  //    database telt.
  'goedkeuringsregel.any': 'Eén buddy',
  'goedkeuringsregel.majority': 'Een meerderheid',
  'goedkeuringsregel.quorum': 'Een vast aantal',
  'goedkeuringsregel.any_uitleg':
    'Zodra één buddy je week bevestigt, telt hij. Snel, en genoeg voor een groep ' +
    'die elkaar vertrouwt.',
  'goedkeuringsregel.majority_uitleg':
    'Meer dan de helft van je buddy\u2019s moet je week bevestigen. Het aantal ' +
    'schuift mee als de groep groeit of krimpt.',
  'goedkeuringsregel.quorum_uitleg':
    'Je kiest zelf hoeveel buddy\u2019s een week moeten bevestigen. Zijn er even ' +
    'minder mensen dan dat, dan telt iedereen die er is.',
  // ---------------------------------------------------------------------------
  // Seizoenen — QS8-79 (PRD 8.5), migratie 0112
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Badges — QS8-78 (PRD 8.4), migratie 0113
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **Badges zijn privé.** Deze teksten staan nooit op een groepsscherm; de
  //    badge die er níét staat, zou daar het signaal zijn. Zie het beslisdocument
  //    `2026-08-27-badges-zijn-prive.md`.
  //
  // ⚠️ De uitleg staat in de **verleden tijd en over jou** — "je rondde je eerste
  //    doel af", niet "rond een doel af". Een badge die je al hebt, is geen
  //    opdracht meer.
  'badge.kop': 'Wat je tot nu toe gedaan hebt',
  'badge.laden_mislukt': 'Je badges konden niet geladen worden.',
  'badge.first_goal': 'Eerste doel af',
  'badge.first_goal_uitleg': 'Je rondde je eerste doel helemaal af.',
  'badge.first_milestone': 'Eerste mijlpaal',
  'badge.first_milestone_uitleg': 'Je haalde je eerste mijlpaal binnen een doel.',
  'badge.first_review': 'Eerste bevestiging',
  // ⚠️ Deze is de enige die niet over je eigen prestatie gaat, en dat is opzet:
  //    zonder beoordelaars bestaat peer-goedkeuring niet.
  'badge.first_review_uitleg': 'Je bevestigde voor het eerst de week van een buddy.',
  'badge.streak_4': 'Vier weken op rij',
  'badge.streak_4_uitleg': 'Je hield vier weken achter elkaar vol.',
  'badge.streak_12': 'Twaalf weken op rij',
  'badge.streak_12_uitleg': 'Je hield twaalf weken achter elkaar vol: een heel kwartaal.',
  // ⚠️ Staat onder de lijst en is geen loze geruststelling: hij legt uit waaróm
  //    een badge blijft staan als je reeks breekt, en dat is precies het moment
  //    waarop iemand anders zou denken dat hij hem kwijt is.
  'badge.blijven_staan': 'Wat je verdiend hebt, blijft staan. Ook als een reeks een keer breekt.',
  'seizoen.kop': 'Hoe lang duurt een seizoen?',
  'seizoen.monthly': 'Een maand',
  'seizoen.quarterly': 'Een kwartaal',
  // ⚠️ De reden staat erbij en niet alleen de keuze. Een maand is met weekcycli
  //    maar vier datapunten; dat is de afweging uit het productvoorstel §1.5.
  'seizoen.uitleg':
    'Aan het eind van een seizoen komt er één bericht in de groep met wat jullie ' +
    'samen gedaan hebben. Omdat je per week telt, geeft een kwartaal een eerlijker beeld dan ' +
    'een maand: dat zijn er maar vier.',
  'goedkeuringsregel.kop': 'Wanneer telt een week?',
  'goedkeuringsregel.quorum_veld': 'Hoeveel bevestigingen?',
  'goedkeuringsregel.quorum_hint': 'Tussen {min} en {max}.',
  // ⚠️ Staat onder de keuze en niet in een bevestigingsstap: de regel verandert
  //    niets aan weken die al lopen, dus er valt niets te bevestigen. Dát is de
  //    geruststelling die hier hoort.
  'goedkeuringsregel.niet_terugwerkend':
    'Wat je hier kiest geldt vanaf de volgende week die iemand indient. Weken die ' +
    'al op een bevestiging wachten, houden de regel van toen.',
  'goedkeuringsregel.stand': '{gedaan} van de {nodig} bevestigingen',
  'goedkeuringsregel.nog_een': 'Er is nog één bevestiging nodig.',
  'goedkeuringsregel.nog_meer': 'Er zijn nog {aantal} bevestigingen nodig.',
  'validatie.quorum_bereik': 'Kies een aantal tussen {min} en {max}.',
  'validatie.quorum_ontbreekt': 'Kies hoeveel bevestigingen er nodig zijn.',
  'validatie.quorum_overbodig': 'Een aantal hoort alleen bij een vast aantal bevestigingen.',

  'chat.titel': 'Groepschat',
  'chat.eyebrow': 'Groepschat',
  'chat.geen_lid_titel': 'Je hebt geen toegang tot deze groep',
  'chat.geen_lid_tekst': 'Je bent geen lid van deze groep, of hij bestaat niet meer. Vraag om een nieuwe uitnodigingslink als je erbij hoort.',
  'chat.ouder_laden': 'Ouder laden',
  'chat.nog_niets': 'Nog geen berichten. Eén zin is genoeg. “Wat ga je deze week doen?” werkt beter dan een lange inleiding.',
  'chat.terug': 'Terug naar de groep',
  'chat.sessie_laadt': 'Je sessie is nog aan het laden. Probeer het over een tel opnieuw.',
  'chat.invoer_label': 'Nieuw bericht',
  'chat.invoer_hint': 'Zeg iets tegen je groep',
  'chat.versturen': 'Versturen',
  'chat.laden_mislukt': 'De berichten konden niet geladen worden.',
  'chat.controleer': 'Controleer je bericht.',
  'chat.leeg': 'Er staat nog niets in je bericht.',

  // ⚠️ Foto's in de chat — QS8-71. De grenzen hieronder zijn een kopie van de
  //    bucket uit migratie 0222; de bucket is de grendel, deze zinnen zijn het
  //    gemak. Noem het getal, niet "te groot": iemand die niet weet hoeveel te
  //    veel is, probeert het dezelfde foto nog een keer.
  'chatfoto.knop': 'Foto toevoegen',
  'chatfoto.gekozen': 'Foto klaar om te versturen',
  'chatfoto.weghalen': 'Foto weghalen',
  'chatfoto.type_niet_toegestaan': 'Kies een JPG, PNG of WebP.',
  'chatfoto.te_groot': 'Deze foto is groter dan 1 MB. Kies een kleinere of maak hem kleiner.',
  'chatfoto.uploaden_mislukt': 'De foto versturen lukte niet. Probeer het zo nog eens.',
  'chatfoto.rem_bereikt': 'Er zijn vandaag genoeg foto\u2019s in deze groep geplaatst. Morgen kan het weer.',
  'chatfoto.kiezen_mislukt': 'De fotokiezer ging niet open.',
  // ⚠️ **De reden staat erbij sinds QS8-396, en dat is geen opsmuk.** Zonder de
  //    termijn leest "niet meer beschikbaar" als een storing, en dan probeert
  //    iemand het morgen weer. Mét de termijn is het een eigenschap van de app:
  //    de server bewaart je bestanden niet. `{dagen}` komt uit
  //    `BIJLAGE_BEWAARDAGEN`, dat op zijn beurt naast `bijlage_bewaartermijn()`
  //    gelegd wordt — één getal en niet twee.
  //
  // ⚠️⚠️ **Eén sleutel voor de zin vóór het versturen, twee voor de zin erna**,
  //    en dat is geen inconsistentie. Het besluit van QS8-408 zegt: *"als de zin
  //    voor beide klopt, is één sleutel beter dan twee die hetzelfde zeggen"*.
  //    De zin vóór het versturen gaat over de server en niet over wat je koos,
  //    dus die klopt voor beide en is er één. De zin die er staat waar de bijlage
  //    stónd, noemt het ding — *"deze foto"* / *"dit document"* — en dat is echt
  //    verschillende tekst en geen duplicaat. Allebei lezen ze hetzelfde getal.
  'chatfoto.niet_beschikbaar': 'Deze foto staat er niet meer. Gedeelde bestanden blijven {dagen} dagen bewaard.',
  'bijlage.bewaartermijn': 'Gedeelde bestanden blijven {dagen} dagen op de server staan en gaan daarna weg.',
  'chatfoto.laden': 'Foto laden',
  'chatfoto.beeld': 'Foto in dit gesprek',

  // Documenten in de chat — QS8-72. Eigen sleutels en geen hergebruik van
  // `chatfoto.*`: een document opent buiten de app, en dat hoort de zin te zeggen.
  'chatdoc.knop': 'Document toevoegen',
  'chatdoc.gekozen': 'Document klaar om te versturen',
  'chatdoc.weghalen': 'Document weghalen',
  'chatdoc.type_niet_toegestaan': 'Kies een PDF.',
  'chatdoc.te_groot': 'Dit document is groter dan 5 MB. Kies een kleiner bestand.',
  'chatdoc.naam_leeg': 'Dit bestand heeft geen bruikbare naam.',
  'chatdoc.uploaden_mislukt': 'Het document versturen lukte niet. Probeer het zo nog eens.',
  'chatdoc.rem_bereikt': 'Er zijn vandaag genoeg documenten gedeeld in deze groep. Morgen kan het weer.',
  'chatdoc.kiezen_mislukt': 'De bestandskiezer ging niet open.',
  'chatdoc.niet_beschikbaar': 'Dit document staat er niet meer. Gedeelde bestanden blijven {dagen} dagen bewaard.',
  'chatdoc.openen': 'Openen',
  'chatdoc.openen_label': '{naam} openen, PDF, in een andere app',
  'chatdoc.openen_mislukt': 'Het document openen lukte niet.',
  'chatdoc.laden': 'Document openen',
  'chatdoc.soort_pdf': 'PDF',

  // Bewijs bij een voltooiing — QS8-391. Eigen sleutels en geen hergebruik van
  // `chatfoto.*`: "deze foto is niet meer beschikbaar" leest in een gesprek
  // anders dan bij een beoordeling.
  'bewijsfoto.knop': 'Foto als bewijs',
  'bewijsfoto.gekozen': 'Bewijs klaar om mee te sturen',
  'bewijsfoto.weghalen': 'Foto weghalen',
  'bewijsfoto.type_niet_toegestaan': 'Kies een JPG, PNG of WebP.',
  'bewijsfoto.te_groot': 'Deze foto is groter dan 1 MB. Kies een kleinere of maak hem kleiner.',
  'bewijsfoto.uploaden_mislukt': 'De foto versturen lukte niet. Probeer het zo nog eens.',
  'bewijsfoto.rem_bereikt': 'Je hebt vandaag genoeg foto\u2019s meegestuurd. Morgen kan het weer.',
  'bewijsfoto.kiezen_mislukt': 'De fotokiezer ging niet open.',
  'bewijsfoto.niet_beschikbaar': 'Dit bewijs is niet meer beschikbaar.',
  'bewijsfoto.laden': 'Bewijs laden',
  'bewijsfoto.beeld': 'Foto als bewijs bij deze afronding',
  'bewijsfoto.vereist': 'Deze groep vraagt een foto als bewijs bij het afronden.',

  // ─── Foto's in To-do (QS8-901) ─
  'todofoto.laden_mislukt': 'Je foto’s konden niet geladen worden. Je taken staan gewoon in je to-do.',
  'todofoto.kiezen_mislukt': 'De camera of de fotokiezer ging niet open.',
  'todofoto.type_niet_toegestaan': 'Kies een JPG, PNG of WebP.',
  'todofoto.te_groot': 'Deze foto is te groot, ook na het verkleinen. Kies een andere.',
  'todofoto.bewaren_mislukt': 'De foto bewaren lukte niet. Probeer het zo nog eens.',
  'todofoto.rem_bereikt': 'Je hebt vandaag genoeg foto\u2019s toegevoegd. Morgen kan het weer.',
  'todofoto.vol': 'Je hebt al {max} foto\u2019s bewaard. Verwijder er eerst een.',
  'todofoto.verwijderen_mislukt': 'De foto verwijderen lukte niet. Probeer het zo nog eens.',
  'todofoto.prikken_mislukt': 'De speld zetten lukte niet. Probeer het zo nog eens.',
  'todofoto.alleen_taak': 'Je actiepunt staat in To-do, maar de speld op de foto lukte niet.',
  'todofoto.losmaken_mislukt': 'De speld weghalen lukte niet. Probeer het zo nog eens.',
  'todofoto.maken': 'Foto maken',
  'todofoto.kiezen': 'Foto kiezen',
  'todofoto.strook_uitleg': 'Zet je actiepunten als spelden op een foto of moodboard. Alleen jij ziet je foto\u2019s.',
  'todofoto.laden': 'Foto\u2019s laden',
  'todofoto.open_label': 'Foto {n} openen',
  'todofoto.titel': 'Foto met actiepunten',
  'todofoto.prive': 'Alleen jij ziet deze foto en waar de spelden staan. Ook als je een taak deelt.',
  'todofoto.beeld': 'Je foto. Tik op een plek om er een actiepunt te zetten.',
  'todofoto.niet_beschikbaar': 'Deze foto is nu niet te tonen. Laad het scherm opnieuw.',
  'todofoto.weg_titel': 'Deze foto is er niet meer',
  'todofoto.weg_tekst': 'Hij is verwijderd. Je taken staan nog in je to-do.',
  'todofoto.tik_uitleg': 'Tik op de foto waar je iets wilt doen.',
  'todofoto.verplaats_uitleg': 'Tik op de nieuwe plek van speld {n}.',
  'todofoto.nieuw_label': 'Nieuw actiepunt',
  'todofoto.nieuw_hint': 'Het komt ook gewoon in je to-do.',
  'todofoto.nieuw_plaats': 'Lamp ophangen',
  'todofoto.prikken': 'Zet op de foto',
  'todofoto.bestaand_knop': 'Kies een taak uit je to-do',
  'todofoto.bestaand_titel': 'Kies een taak uit je to-do',
  'todofoto.bestaand_leeg': 'Er is geen open taak die nog niet op een foto staat.',
  'todofoto.kies_label': 'Zet "{titel}" op de foto',
  'todofoto.annuleren': 'Annuleren',
  'todofoto.spelden_titel': 'Actiepunten op deze foto',
  'todofoto.spelden_vol': 'Je ziet de eerste {max} spelden.',
  'todofoto.speld_label': 'Speld {n}: {titel}',
  'todofoto.speld_af_label': 'Speld {n}, klaar: {titel}',
  'todofoto.nummer': 'Speld {n}',
  'todofoto.verplaatsen': 'Verplaatsen',
  'todofoto.losmaken': 'Van de foto halen',
  'todofoto.verwijderen': 'Foto verwijderen',
  'todofoto.op_foto_label': 'Open de foto met "{titel}"',
  'todofoto.foto_knop': 'Foto',
  'chat.versturen_mislukt': 'Je bericht is niet verstuurd. Probeer het zo nog eens.',
  'chat.rem_bereikt':
    'Je hebt vandaag het maximum aantal berichten geplaatst. Straks kun je weer verder.',
  'chat.weghalen_mislukt': 'Weghalen lukte niet. Probeer het opnieuw.',

  'ketting.laden_mislukt': 'De Ketting kon niet geladen worden.',

  // ---------------------------------------------------------------------------
  // De weekafsluiting — EPIC 7
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **Vraag 2 is de enige plek waar tegenslag hoort**, en de hint zegt dat met
  //    zoveel woorden: de groep leest mee om te helpen, niet om te beoordelen.
  //    Dit is een van de drie routes waarlangs tegenslag de groep bereikt, en
  //    alle drie lopen ze via de gebruiker zelf (domeinregel 7). Verwater die zin
  //    niet in een vertaling.
  'weekafsluiting.titel': 'De weekafsluiting',
  'weekafsluiting.eyebrow': 'Huddledag {dag}',
  'weekafsluiting.geen_lid_titel': 'Je hebt geen toegang tot deze groep',
  'weekafsluiting.geen_lid_tekst': 'Je bent geen lid van deze groep, of hij bestaat niet meer. Vraag om een nieuwe uitnodigingslink als je erbij hoort.',
  'weekafsluiting.meer_reacties': 'Meer reacties laden',
  'weekafsluiting.niet_gedeeld': 'Je hebt tekst staan die nog niet gedeeld is. Weggaan gooit hem weg.',
  'weekafsluiting.terugknop_tegengehouden':
    'Je tekst staat er nog, dus de terugknop doet even niets. Deel hem, of gebruik de knop hieronder.',
  'weekafsluiting.toch_weg': 'Toch weg, zonder delen',
  'weekafsluiting.terug': 'Terug naar de groep',
  'weekafsluiting.sessie_laadt': 'Je sessie is nog aan het laden. Probeer het over een tel opnieuw.',
  'weekafsluiting.staat_op_kaart': 'Je antwoorden staan op de kaart hieronder. Je kunt ze bijwerken of helemaal terugnemen.',
  'weekafsluiting.terugnemen_uitleg': 'Je antwoorden verdwijnen van de kaart. Dat kun je daarna niet terughalen.',
  'weekafsluiting.terugnemen_een_reactie': 'Let op: hiermee verdwijnt ook de reactie die je groep erop gaf.',
  'weekafsluiting.terugnemen_reacties': 'Let op: hiermee verdwijnen ook de {n} reacties die je groep erop gaf.',
  'weekafsluiting.ja_terugnemen': 'Ja, terugnemen',
  'weekafsluiting.toch_niet': 'Toch niet',
  'weekafsluiting.bijwerken': 'Bijwerken',
  'weekafsluiting.terugnemen': 'Terugnemen',
  'weekafsluiting.mogen_leeg': 'Alle drie mogen leeg blijven. Wie niets invult, staat niet op de kaart; er komt geen lege regel van.',
  'weekafsluiting.delen': 'Delen met mijn groep',
  'weekafsluiting.toch_niet_bijwerken': 'Toch niet bijwerken',
  'weekafsluiting.nog_niemand': 'Nog niemand heeft deze week iets gedeeld. Wie begint, maakt het voor de rest makkelijker.',
  'weekafsluiting.weghalen': 'Weghalen',
  'weekafsluiting.reageren_op': 'Reageren op {naam}',
  'weekafsluiting.reactie_hint': 'Een reactie is niet te bewerken. Weghalen kan wel.',
  'weekafsluiting.reactie_voorbeeld': 'Mooi dat je bent doorgegaan. Wat helpt je dinsdag?',
  'weekafsluiting.reactie_versturen': 'Reactie versturen',
  'weekafsluiting.je_hebt_gedeeld': 'Je hebt deze week gedeeld',
  'weekafsluiting.drie_vragen': 'Drie vragen',
  'weekafsluiting.v1.label': 'Wat heb je gedaan?',
  'weekafsluiting.v1.hint':
    'Wat je hier zet, ziet je groep.',
  'weekafsluiting.v1.uit_dagzetten': 'Overnemen uit mijn Dagzetten',
  'weekafsluiting.v1.uit_dagzetten_uitleg': 'Je Dagzetten van deze week staan klaar. Overnemen zet ze in het veld hierboven; daarna kun je ze aanpassen of weer weghalen.',
  'weekafsluiting.v1.voorbeeld': 'Drie ochtenden geschreven, samen ongeveer vier uur.',
  'weekafsluiting.v2.label': 'Wat zat in de weg?',
  'weekafsluiting.v2.hint':
    'De enige plek waar dit hoort. Je groep leest mee om te helpen, niet om te beoordelen.',
  'weekafsluiting.v2.voorbeeld': 'Twee avonden overwerk, en daarna kwam ik er niet meer in.',
  'weekafsluiting.v3.label': 'Wat neem je je voor volgende week?',
  'weekafsluiting.v3.hint': 'Eén concrete zin is genoeg.',
  'weekafsluiting.v3.voorbeeld': 'Hoofdstuk drie af, en dinsdag een uur extra inplannen.',

  'weekafsluiting.leeg':
    'Je hebt nog niets ingevuld. Vul één vraag in om te delen, of ga terug zonder te delen.',
  'weekafsluiting.reactie_leeg': 'Er staat nog niets in je reactie.',
  'weekafsluiting.laden_mislukt': 'De weekafsluiting kon niet geladen worden.',
  'weekafsluiting.reacties_laden': 'De reacties konden niet geladen worden.',
  'weekafsluiting.invoer': 'Controleer je invoer.',
  'weekafsluiting.opslaan_mislukt': 'Opslaan lukte niet. Ben je nog lid van deze groep?',
  'weekafsluiting.weghalen_mislukt': 'Weghalen lukte niet. Probeer het opnieuw.',
  'weekafsluiting.reactie_controleer': 'Controleer je reactie.',
  'weekafsluiting.reactie_mislukt': 'Je reactie is niet verstuurd. Probeer het zo nog eens.',
  'weekafsluiting.reactie_rem_bereikt':
    'Je hebt vandaag het maximum aantal reacties geplaatst. Straks kun je weer verder.',

  // ---------------------------------------------------------------------------
  // Doelen — EPIC 2
  // ---------------------------------------------------------------------------
  'doel.doelen_laden': 'Je doelen konden niet geladen worden.',
  'doel.doel_laden': 'Dit doel kon niet geladen worden.',
  'doel.invoer': 'Controleer je invoer.',
  'doel.datum_verleden': 'Kies een streefdatum die nog moet komen.',
  'doel.opslaan_mislukt': 'Je doel kon niet worden opgeslagen. Probeer het opnieuw.',
  'doel.niets_gewijzigd': 'Er is niets gewijzigd.',
  'doel.wijzigen_mislukt': 'Opslaan lukte niet. Probeer het opnieuw.',
  'doel.streefdatum_mislukt': 'De streefdatum aanpassen lukte niet. Probeer het opnieuw.',
  'doel.actie_mislukt_kort': 'Dat lukte niet.',
  'doel.actie_mislukt': 'Dat lukte niet. Probeer het opnieuw.',
  'doel.niet_van_jou': 'Dit doel is niet van jou.',
  'doel.datum_ongeldig': 'Kies een geldige streefdatum.',

  // ⚠️ Deze zin is A7 in één regel: verschuiven kán, maar niet alleen. Hij legt
  //    uit wát er moet gebeuren in plaats van alleen te weigeren.
  'doel.groepsakkoord_nodig':
    'Dit doel deel je met een groep, dus de datum verschuif je niet alleen. ' +
    'Vraag je buddy’s om akkoord met een korte uitleg erbij.',
  'doel.straf_staat_open':
    'Je hebt zelf een afspraak aan dit doel gehangen, dus de deadline schuif je niet vooruit. Naar voren halen mag wel. Wil je de afspraak niet meer, dan kun je haar intrekken.',

  'doel.recent_ontkoppeld':
    'Je hebt dit doel net losgekoppeld van een groep. De datum zelf zetten kan zeven dagen daarna.',
  'doel.afronden_mislukt': 'Afronden lukte niet. Probeer het opnieuw.',
  'doel.al_afgerond': 'Dit doel is al afgerond.',
  'doel.gearchiveerd': 'Dit doel is gearchiveerd. Haal het eerst terug.',
  'doel.niet_ingelogd': 'Je bent niet meer ingelogd.',
  'doel.een_mijlpaal_open':
    'Er staat nog één mijlpaal open. Vink hem af, of laat hem vallen als hij niet meer nodig is.',
  'doel.meer_mijlpalen_open':
    'Er staan nog {aantal} mijlpalen open. Vink ze af, of laat vallen wat niet meer nodig is.',

  'doel.verwijderen_mislukt': 'Verwijderen lukte niet.',
  'doel.te_oud':
    'Dit doel staat er te lang om nog te verwijderen. Archiveer het; dan blijft je ' +
    'geschiedenis staan en verdwijnt het uit je lijst.',
  // QS8-772 (besluit Quinten, 21-11-2026): de tekst is van hem.
  'doel.is_aandeel': 'Een aandeel in een teamdoel kun je niet weggooien, alleen loskoppelen.',
  'doel.gedeeld_met_groep': 'Dit doel is aan een groep gekoppeld. Ontkoppel het eerst, of archiveer het.',
  'doel.heeft_weekdoelen':
    'Er hangen al weekdoelen aan dit doel. Archiveer het in plaats van het te verwijderen.',
  'doel.heeft_punten':
    'Er zijn al punten op dit doel geboekt. Archiveer het in plaats van het te verwijderen.',
  'doel.commitment_in_werking':
    'Je beloning of afspraak is al in werking getreden. Archiveer dit doel in plaats van het te verwijderen.',
  'doel.heeft_commitment':
    'Je hebt een beloning of afspraak aan dit doel gehangen. Die blijft in je geschiedenis staan, ook als je haar intrekt. Archiveer dit doel in plaats van het te verwijderen.',

  'doel.reeks_laden': 'Je reeks kon niet geladen worden.',
  'doel.weekpassen_laden': 'Je weekpassen konden niet geladen worden.',

  // ---------------------------------------------------------------------------
  // De twaalf gebieden — QS8-224, en drie families sinds A58 (migratie 0164)
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **Labels en geen omschrijvingen.** Ze staan naast elkaar in een keuzelijst,
  //    dus ze moeten op één regel passen en meteen te onderscheiden zijn. "Sport
  //    en beweging" en niet "Sport, beweging en alles wat je lichaam vraagt".
  //
  // ⚠️ **Geen emoji, ook niet als pictogram.** Een pictogram naast een label is
  //    iets anders dan een emoji in een label; dat eerste komt met QS8-255 en is
  //    geen tekst. Zie de emoji-regel in CLAUDE.md.
  'nieuwdoel.categorie_hint': 'Waar gaat dit doel over? Eén gebied per doel.',

  'pictogram.vlam': 'Vlam',
  'pictogram.ster': 'Ster',
  'pictogram.schild': 'Schild',
  'pictogram.medaille': 'Medaille',
  'pictogram.trofee': 'Trofee',
  'pictogram.ketting': 'Ketting',
  'pictogram.doel': 'Doel',
  'pictogram.kroon': 'Kroon',
  'pictogram.bliksem': 'Bliksem',
  'pictogram.hart': 'Hart',
  'pictogram.duim': 'Duim omhoog',
  'pictogram.vergrendeld': '{naam}, nog te behalen',

  'categorie.fitness': 'Sport',
  'categorie.nutrition': 'Voeding',
  'categorie.self_care': 'Zelfzorg',
  'categorie.mindfulness': 'Meditatie',
  'categorie.creativity': 'Creativiteit',
  'categorie.productivity': 'Productiviteit',
  'categorie.connection': 'Sociaal',
  'categorie.skills': 'Vaardigheden',
  'categorie.building': 'Bouwen',

  'categoriegroep.gezondheid': 'Gezondheid',
  'categoriegroep.softskills': 'Softskills',
  'categoriegroep.ambitie': 'Ambitie',

  'categorie.business': 'Werk',
  'categorie.study': 'Studie',
  'categorie.other': 'Overig',

  'validatie.doeltitel_kort': 'Geef je doel een naam van minstens drie tekens.',
  'validatie.doeltitel_lang': 'Maximaal 200 tekens.',
  'validatie.omschrijving_lang': 'Maximaal 2000 tekens.',
  'validatie.datum_vorm': 'Gebruik een bestaande datum als 2026-12-31.',
  'validatie.identiteit_lang': 'Hou het kort: één zin werkt het best.',
  'validatie.uren_max': 'Een week heeft 168 uur.',

  // ---------------------------------------------------------------------------
  // Deadline verschuiven met akkoord — A7
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // De Lijst — losse taken (QS8-379/380)
  // ---------------------------------------------------------------------------
  'lijst.taak_leeg': 'Schrijf op wat je wilt doen.',
  'lijst.taak_lang': 'Hou het kort: maximaal 500 tekens.',
  'lijst.omschrijving_lang': 'Hou de omschrijving op maximaal 2000 tekens.',
  'lijst.patch_leeg': 'Er is niets gewijzigd.',
  'lijst.titel': 'To-do',
  'lijst.veld_label': 'Nieuwe taak',
  'lijst.veld_hint': 'Iets kleins dat je vandaag wilt afvinken.',
  'lijst.veld_plaats': 'Bellen met de tandarts',
  'lijst.toevoegen': 'Toevoegen',
  'lijst.teller': '{n} van {max} tekens',
  'lijst.leeg_titel': 'Je to-do is nog leeg',
  'lijst.leeg_tekst':
    'Zet hier de dingen neer die je niet wilt vergeten. Een taak telt niet mee ' +
    'voor je punten of je reeks; dat blijft de week.',
  'lijst.prive_uitleg':
    'Een taak is privé tot je hem zelf deelt. Wat je niet deelt, ziet niemand in ' +
    'je groep.',
  'lijst.van_totaal': '{aantal} van {totaal}',
  'lijst.meer_laden': 'Meer laden',
  'lijst.meer_label': 'Meer voor "{titel}"',
  'lijst.omhoog': 'Omhoog',
  'lijst.omlaag': 'Omlaag',
  'lijst.hernoemen': 'Wijzigen',
  'lijst.omhoog_label': 'Zet "{titel}" omhoog in je to-do',
  'lijst.omlaag_label': 'Zet "{titel}" omlaag in je to-do',
  'lijst.hernoemen_label': 'Tekst van "{titel}" wijzigen',
  'lijst.verwijderen_label': '"{titel}" verwijderen',
  'lijst.hernoem_label': 'Taak',
  'lijst.hernoem_hint': 'Pas aan wat er staat. De rest van de regel blijft zoals hij is.',
  'lijst.hernoem_opslaan': 'Opslaan',
  'lijst.hernoem_annuleer': 'Annuleren',
  'lijst.laden_mislukt': 'Je to-do laden lukte niet.',
  'lijst.toevoegen_mislukt': 'De taak toevoegen lukte niet.',
  'lijst.opslaan_mislukt': 'De wijziging opslaan lukte niet.',
  'lijst.verwijderen_mislukt': 'De taak verwijderen lukte niet.',
  'lijst.bestaat_niet': 'Deze taak bestaat niet meer.',
  'lijst.verzetten_gelijk':
    'Deze twee taken staan op dezelfde plek in je to-do. Verplaats er eerst een ' +
    'andere tussenuit.',
  'lijst.delen_mislukt': 'Delen lukte niet.',
  'lijst.omschrijving_delen_mislukt': 'De omschrijving delen lukte niet. Laad je to-do opnieuw en probeer het nog eens.',
  'lijst.geen_groepsgenoot': 'Je bent geen lid meer van die groep.',
  'lijst.niet_in_teamgroep': 'In een teamgroep deel je geen to-do\'s.',
  'lijst.deel_aan': 'Gedeeld met {groep}',
  'lijst.deel_aan_onbekend': 'Gedeeld met een groep die niet meer bij je groepen staat',
  'lijst.deel_uit': 'Niet gedeeld',
  'lijst.deel_knop': 'Delen',
  'lijst.deel_met_label': 'Delen met {groep}',
  'lijst.deel_terug': 'Niet meer delen',
  'lijst.deel_kies': 'Met welke groep?',
  // ⚠️ QS8-651: geen voorgeselecteerde groep; de deelknop staat uit tot er
  //    gekozen is.
  'lijst.deel_kies_eerst': 'Kies eerst met welke groep je deelt.',
  'lijst.deel_geen_groep':
    'Je zit nog in geen enkele groep, dus er is niemand om iets mee te delen.',
  'lijst.deel_uitleg':
    'Wat je deelt, ziet alleen de groep die je kiest. De rest van je to-do blijft ' +
    'privé, en je kunt het altijd terugdraaien. ' +
    'Je datum ziet de groep nooit.',
  'lijst.omschrijving_label': 'Omschrijving',
  'lijst.omschrijving_toevoegen': 'Omschrijving',
  'lijst.omschrijving_tonen': 'Omschrijving van "{titel}" helemaal tonen',
  'lijst.omschrijving_inklappen': 'Omschrijving van "{titel}" inklappen',
  'lijst.datum_label': 'Datum',
  'lijst.datum_toevoegen': 'Datum',
  'lijst.datum_te_laat': 'Te laat',
  'lijst.datum_vandaag': 'Vandaag',
  'lijst.datum_morgen': 'Morgen',
  'lijst.datum_over': 'Over {n} dagen',
  'lijst.datum_klaar': 'Klaar op {datum}',
  'lijst.groep_datum': 'Met datum',
  'lijst.groep_zonder': 'Zonder datum',
  'lijst.groep_klaar': 'Klaar',
  'lijst.taak_half': 'De taak staat erbij, maar de datum of omschrijving is niet bewaard.',
  'lijst.omschrijving_zichtbaar': '{groep} ziet je omschrijving, ook als je hem later wijzigt.',
  'lijst.omschrijving_delen': 'Omschrijving delen met {groep}',
  'lijst.omschrijving_prive': 'In deze groep blijft je omschrijving van jou.',
  'lijst.elders_gewijzigd': 'Deze taak is ergens anders gewijzigd. Kijk wat er nu staat en probeer het opnieuw.',
  'lijst.half_bewaard': 'Een deel van je wijziging is niet bewaard. Kijk wat er nu staat.',
  'lijst.invoer': 'Controleer wat je hebt ingevuld.',
  'todovoorstel.knop': 'Splits met AI',
  'todovoorstel.vraag': 'Gaat hier iets van over je gezondheid of een verslaving?',
  'todovoorstel.vraag_uitleg': 'Bijvoorbeeld een afspraak bij de huisarts of je medicijnen ophalen.',
  'todovoorstel.toestemming_kop': 'Mag een AI je tekst splitsen?',
  'todovoorstel.toestemming_tekst':
    'Je tekst gaat dan naar Anthropic, het bedrijf achter deze AI. Omdat dit over je gezondheid gaat, doen we dat alleen als jij het goedvindt. Je antwoord geldt alleen voor deze keer. Wij wissen je tekst zodra de voorstellen klaar zijn.',
  'todovoorstel.toestemming_ja': 'Ja, splits met AI',
  'todovoorstel.toestemming_nee': 'Nee, ik doe het zelf',
  'todovoorstel.wacht_kop': 'Je tekst wordt gesplitst',
  'todovoorstel.wacht_langer': 'Dit duurt langer dan gewoonlijk. We zijn nog bezig.',
  'todovoorstel.wacht_label': 'Voortgang van het splitsen',
  'todovoorstel.stap_lezen': 'Je tekst lezen',
  'todovoorstel.stap_splitsen': 'Losse to-do\'s eruit halen',
  'todovoorstel.stap_datums': 'Datums uitrekenen',
  'todovoorstel.stoppen': 'Stoppen, ik doe het zelf',
  'todovoorstel.kop': 'Voorstellen',
  'todovoorstel.kop_uitleg': 'Vink aan wat je in je to-do wilt. Er komt niets bij zonder jouw keuze.',
  'todovoorstel.onvolledig': 'Niet alles is een voorstel geworden. Kijk of er iets ontbreekt.',
  'todovoorstel.niets_gevonden': 'Hier zat geen to-do in. Zeg het anders, of voeg hem zelf toe.',
  'todovoorstel.kies_label': 'Zet "{titel}" in je to-do',
  'todovoorstel.aanpassen_label': '"{titel}" aanpassen',
  'todovoorstel.datum_regel': 'Datum: {datum}',
  'todovoorstel.moment_zonder_datum': 'Je zei "{moment}". Kies zelf een datum als je die wilt.',
  'todovoorstel.veld_titel': 'To-do',
  'todovoorstel.veld_omschrijving': 'Omschrijving',
  'todovoorstel.veld_datum': 'Datum',
  'todovoorstel.voeg_toe': 'Voeg toe',
  'todovoorstel.weg': 'Voorstellen weggooien',
  'todovoorstel.te_lang': 'Hou je tekst op maximaal 2000 tekens.',
  'todovoorstel.daglimiet': 'Je hebt AI vandaag genoeg gebruikt. Morgen kan het weer. Zelf toevoegen kan altijd.',
  'todovoorstel.mislukt': 'Splitsen lukte niet. Je tekst staat er nog: probeer het opnieuw of voeg hem zelf toe.',
  'todovoorstel.half_bewaard': '"{titel}" staat in je to-do, maar de datum of omschrijving is niet bewaard.',
  'bevestiging.todofoto_verwijderen.titel': 'Deze foto verwijderen?',
  'bevestiging.todofoto_verwijderen.uitleg': 'De foto en de spelden zijn dan weg en komen niet terug. Je taken blijven in je to-do staan.',
  'bevestiging.todofoto_verwijderen.knop': 'Foto verwijderen',
  'bevestiging.taak_verwijderen.titel': 'Deze taak weggooien?',
  'bevestiging.taak_verwijderen.uitleg':
    'De taak verdwijnt en komt niet terug. Wil je hem alleen uit je zicht, vink ' +
    'hem dan af. Dan zakt hij naar onderen en blijft hij staan.',
  'bevestiging.taak_verwijderen.knop': 'Weggooien',
  'bevestiging.mijlpaal_verwijderen.titel': 'Deze mijlpaal weggooien?',
  'bevestiging.mijlpaal_verwijderen.uitleg':
    'De mijlpaal verdwijnt en komt niet terug. Weekdoelen die eraan hangen blijven bestaan en ' +
    'horen daarna bij het hele doel.',
  'bevestiging.mijlpaal_verwijderen.knop': 'Weggooien',
  'bevestiging.bericht_weghalen.titel': 'Dit bericht weghalen?',
  'bevestiging.bericht_weghalen.uitleg':
    'Het bericht verdwijnt voor iedereen in de groep en komt niet terug. Wil je iets rechtzetten, stuur dan een nieuw bericht.',
  'bevestiging.bericht_weghalen.knop': 'Weghalen',
  'bevestiging.dagzet_terugtrekken.titel': 'Deze Dagzet alleen voor jou maken?',
  'bevestiging.dagzet_terugtrekken.uitleg': 'De groep ziet hem dan niet meer. Terug naar de groep kan niet. Wie hem al las, heeft hem gelezen.',
  'bevestiging.dagzet_terugtrekken.knop': 'Alleen voor mij',
  'tab.lijst': 'To-do',

  'deadline.argument_kort':
    'Schrijf één zin over wat er veranderd is. Je buddy’s beslissen hierop, ' +
    'dus "geen tijd" is te weinig om ja op te zeggen.',
  'deadline.argument_lang': 'Hou het kort: maximaal 1000 tekens.',
  'deadline.geen_lid': 'Je bent geen lid van deze groep.',
  'deadline.niet_gekoppeld': 'Dit doel is niet aan deze groep gekoppeld.',
  'deadline.argument_leeg': 'Schrijf één zin over wat er veranderd is.',
  'deadline.bevestiging_nodig':
    'Bevestig eerst dat je dit doel met deze groep deelt. Tot dan ziet je groep het niet, en kan niemand erop beslissen.',
  'deadline.geen_beslisser':
    'Je bent het enige lid van deze groep, dus niemand kan akkoord geven op dit verzoek. Nodig eerst iemand uit, of kies een groep waar een buddy in zit. Koppel je dit doel los, dan kun je de datum zeven dagen later zelf zetten.',
  'deadline.datum_in_verleden': 'Die datum ligt in het verleden. Kies vandaag of later.',
  'deadline.al_open': 'Er loopt al een verzoek voor dit doel. Wacht daar eerst op.',
  'deadline.bestaat_niet': 'Dit verzoek bestaat niet meer.',
  'deadline.al_beslist': 'Hier is al over beslist.',
  'deadline.niet_zelf': 'Op je eigen verzoek kun je zelf geen akkoord geven.',
  'deadline.datum_onleesbaar':
    'Die datum kunnen we niet lezen. Kies hem opnieuw.',
  'deadline.te_veel_verzoeken':
    'Je hebt vandaag vijf verzoeken ingediend. Morgen kan er weer een.',
  'deadline.verzoek_verlopen':
    'De gevraagde datum ligt inmiddels in het verleden. Vraag de aanvrager om een nieuwe datum.',
  'deadline.niet_van_jou':
    'Dit verzoek is niet van jou.',
  'deadline.versturen_mislukt': 'Je verzoek versturen lukte niet. Probeer het opnieuw.',
  'deadline.versturen_mislukt_kort': 'Je verzoek versturen lukte niet.',
  'deadline.beslissen_mislukt': 'Beslissen lukte niet. Probeer het opnieuw.',
  'deadline.beslissen_mislukt_kort': 'Beslissen lukte niet.',
  'deadline.intrekken_mislukt': 'Intrekken lukte niet. Probeer het opnieuw.',
  'deadline.intussen_beslist': 'Er is intussen al over beslist.',
  'deadline.intrekken_mislukt_kort': 'Intrekken lukte niet.',
  'deadline.lopend_laden': 'Het lopende verzoek kon niet geladen worden.',
  'deadline.verzoeken_laden': 'De verzoeken konden niet geladen worden.',

  // ---------------------------------------------------------------------------
  // Adempauze, mijlpalen, weekdoelen en het Doelcoach-interview
  // ---------------------------------------------------------------------------
  'adempauze.laden_mislukt': 'Je adempauzes konden niet geladen worden.',
  'adempauze.inplannen_mislukt': 'De adempauze kon niet ingepland worden.',
  'adempauze.overlap': 'Er ligt al een adempauze over deze weken.',
  'adempauze.te_lang': 'Een adempauze duurt hoogstens {max} weken.',
  'adempauze.datum_ongeldig': 'Vul een datum in als jjjj-mm-dd.',
  'adempauze.geen_hele_week': 'Kies een hele week, die begint op jouw eigen startdag.',
  'adempauze.buiten_venster': 'Kies een week binnen een jaar terug of een jaar vooruit.',
  'adempauze.eind_voor_start': 'De einddatum ligt vóór de startdatum.',
  'adempauze.annuleren_mislukt': 'Annuleren lukte niet.',
  'adempauze.al_begonnen': 'Deze adempauze is al begonnen en blijft staan.',

  'mijlpaal.toevoegen_mislukt': 'De mijlpaal kon niet worden toegevoegd.',
  'mijlpaal.wijzigen_mislukt': 'De wijziging kon niet worden opgeslagen.',
  'mijlpaal.terug_verlopen': 'Terugzetten kan niet meer. Dat kan tot 24 uur na het afvinken.',
  'mijlpaal.terug_doel_afgerond': 'Je doel is afgerond, dus deze mijlpaal blijft gehaald.',
  'mijlpaal.terug_kan': 'Verkeerd getikt? Terugzetten kan tot 24 uur na het afvinken.',
  'mijlpaal.terug_kan_groep':
    'Verkeerd getikt? Terugzetten kan tot 24 uur na het afvinken. Het bericht in je groep blijft staan.',
  'mijlpaal.status_mislukt': 'De status kon niet worden aangepast.',
  'mijlpaal.verwijderen_mislukt': 'Verwijderen lukte niet.',
  'mijlpaal.gehaald_blijft': 'Deze mijlpaal is gehaald en blijft staan.',
  'mijlpaal.volgorde_mislukt': 'De volgorde kon niet worden opgeslagen.',
  'mijlpaal.lijst_veranderd':
    'De lijst is ondertussen veranderd. Ga terug naar je doel en open de belofte opnieuw.',
  'validatie.mijlpaaltitel': 'Geef je mijlpaal een naam.',

  'weekdoel.laden_mislukt': 'Je weekdoelen konden niet geladen worden.',
  'weekdoel.open_laden': 'Je openstaande weken konden niet geladen worden.',
  'weekdoel.mijlpalen_laden': 'De mijlpalen konden niet geladen worden.',
  'weekdoel.opslaan_mislukt': 'Je weekdoel kon niet worden opgeslagen.',
  'weekdoel.verwijderen_mislukt': 'Verwijderen lukte niet.',
  'weekdoel.te_oud':
    'Dit weekdoel staat er te lang om nog te verwijderen. Je kunt het wel afsluiten; ' +
    'dan telt de week als gemist.',
  'weekdoel.al_gebeurd': 'Er is al iets met dit weekdoel gebeurd, dus verwijderen kan niet meer.',
  'weekdoel.al_ingediend': 'Je hebt hier al iets voor ingediend. Verwijderen kan dan niet meer.',
  'weekdoel.afsluiten_mislukt': 'Afsluiten lukte niet.',
  'weekdoel.niet_meer_open':
    'Deze week staat niet meer open. Alleen een weekdoel waar nog niets mee gebeurd is, kun je afsluiten.',
  'weekdoel.doorschuiven_mislukt': 'Doorschuiven lukte niet.',
  'weekdoel.te_veel_deze_dag':
    'Je hebt vandaag het maximum aantal weekdoelen aangemaakt. Straks kun je weer verder.',
  'weekdoel.nog_niet_afgesloten':
    'Doorschuiven kan pas als de week is afgesloten. Dat gebeurt automatisch kort na het einde van je week.',
  'validatie.kies_doel': 'Kies een doel.',
  'validatie.weekdoeltitel': 'Wat wil je deze week af hebben?',
  'validatie.weekdoeltitel_lang': 'Maximaal 200 tekens.',
  'validatie.vloer_plafond_kort': 'Hou het kort.',

  'interview.opslaan_mislukt': 'Je antwoorden konden niet worden opgeslagen. Probeer het opnieuw.',
  'validatie.uren_min': 'Minder dan nul uur bestaat niet.',

  'interview.measurable.vraag': 'Waaraan zie je straks dat het gelukt is?',
  'interview.measurable.toelichting': 'Iets wat je kunt aanwijzen of tellen werkt beter dan een gevoel.',
  'interview.identity.vraag': 'Wie word je als dit lukt?',
  'interview.identity.toelichting':
    'Bij een doel van maanden is identiteit de brandstof die het langst meegaat.',
  'interview.deadline_reason.vraag': 'Waarom juist die datum?',
  'interview.deadline_reason.toelichting': 'Een datum met een reden erachter verschuif je minder makkelijk.',
  'interview.hours_per_week.vraag': 'Hoeveel uur per week heb je hiervoor?',
  'interview.hours_per_week.toelichting': 'Eerlijk schatten helpt meer dan hoog inzetten.',
  'interview.already_done.vraag': 'Wat heb je al gedaan?',
  'interview.already_done.toelichting': 'Je begint zelden bij nul, en dat scheelt in de planning.',
  'interview.stuck_before.vraag': 'Waar liep het eerder vast?',
  // ⚠️ Deze belofte staat er niet voor de sier: dit veld gaat naar de Doelcoach
  //    en nooit naar de groep. Verwater hem niet in een vertaling.
  'interview.stuck_before.toelichting':
    'Alleen voor jou en de Doelcoach zichtbaar. Je groep ziet dit nooit.',

  // ---------------------------------------------------------------------------
  // Een doel aanmaken — QS8-31
  // ---------------------------------------------------------------------------
  'nieuwdoel.titel': 'Nieuw doel',
  'nieuwdoel.eyebrow': 'Eén doel tegelijk',
  'nieuwdoel.wat': 'Wat wil je bereiken?',
  'nieuwdoel.wat_hint': 'Zo concreet dat een ander kan zien of het gelukt is.',
  'nieuwdoel.wat_voorbeeld': 'Mijn boek afmaken',
  // ⚠️ De identiteitsvraag staat bóven de beschrijving en niet bij de optionele
  //    velden onderaan. Dat is de vondst uit de Habit Huddle-analyse (voorstel
  //    §1.5); verplaats hem niet naar beneden omdat hij optioneel is.
  'nieuwdoel.identiteit': 'Wie word je als dit lukt?',
  'nieuwdoel.identiteit_hint':
    'Optioneel, maar dit is de vraag die je er over vier maanden nog doorheen sleept.',
  'nieuwdoel.identiteit_voorbeeld': 'Iemand die schrijft',
  'nieuwdoel.streefdatum': 'Streefdatum',
  'nieuwdoel.streefdatum_hint':
    'Moet in de toekomst liggen. Je kunt hem later verzetten, maar dat wordt bijgehouden.',
  'nieuwdoel.categorie': 'Categorie',
  'nieuwdoel.meer_details': 'Meer details',
  'nieuwdoel.meer_details_uitleg':
    'Allebei optioneel. De Doelcoach gebruikt ze straks om beter te splitsen.',
  'nieuwdoel.beschrijving': 'Beschrijving',
  'nieuwdoel.beschrijving_voorbeeld': 'Waar gaat het over, en wat heb je al gedaan?',
  'nieuwdoel.uren': 'Uren per week',
  'nieuwdoel.uren_hint':
    'Hoeveel tijd heb je hier realistisch voor? Zo kunnen we je waarschuwen als het krap wordt.',
  'mijlpaalbewerken.titel': 'Titel',
  'mijlpaalbewerken.omschrijving': 'Omschrijving',
  'mijlpaalbewerken.streefdatum': 'Streefdatum',
  'mijlpaalbewerken.streefdatum_hint':
    'Optioneel. Leeg laten mag; deze datum is van jou en verschuift zonder overleg.',
  'mijlpaalbewerken.bewaren': 'Bewaren',
  'mijlpaalbewerken.annuleren': 'Annuleren',
  'mijlpalenblok.bewerken_label': 'Mijlpaal {titel} bewerken',
  'commitmentspoor.toon': 'Toon het spoor',
  'commitmentspoor.verberg': 'Verberg het spoor',
  'commitmentspoor.leeg_titel': 'Nog geen gebeurtenissen',
  'commitmentspoor.leeg_tekst':
    'Zodra er iets met deze afspraak gebeurt, staat het hier. Alleen jij ziet dit.',
  'commitmentspoor.created': 'Aangemaakt',
  'commitmentspoor.confirmed': 'Door jou bevestigd',
  'commitmentspoor.edited': 'Aangepast',
  'commitmentspoor.triggered': 'Aan de beurt gekomen',
  'commitmentspoor.posted': 'Gedeeld met de groep',
  'commitmentspoor.resolved': 'Afgehandeld',
  'commitmentspoor.cancelled': 'Ingetrokken',
  'doelbewerken.titel': 'Doel bewerken',
  'doelbewerken.eyebrow': 'Jouw doel',
  'doelbewerken.bewaren': 'Wijzigingen bewaren',
  'doelbewerken.annuleren': 'Terug zonder bewaren',
  'doelbewerken.leeg_titel': 'Dit doel bestaat niet meer',
  'doelbewerken.leeg_tekst':
    'Misschien is het verwijderd, of hoort het bij iemand anders. Ga terug naar je doelen.',
  'doelbewerken.streefdatum_kop': 'Streefdatum',
  'doelbewerken.streefdatum_uitleg':
    'Je streefdatum staat op {datum} en verandert hier niet. Een datum verschuiven vraag je aan een buddy; anders is een afspraak eenzijdig op te rekken. Dat doe je op het doel zelf.',
  'doelbewerken.knop': 'Doel bewerken',
  'gevoelig.vraag': 'Gaat dit doel over je gezondheid of een verslaving?',
  'gevoelig.uitleg': 'Andere gebruikers zien je antwoord niet. Kies je ja, dan vragen we per groep of je dit doel daar wilt delen. Kies je "liever niet", dan behandelen we het als een gewoon doel.',
  'gevoelig.ja': 'Ja',
  'gevoelig.nee': 'Nee',
  'gevoelig.liever_niet': 'Zeg ik liever niet',
  'gevoelig.bewaren': 'Antwoord bewaren',
  'gevoelig.gegeven_ja': 'Je hebt aangegeven dat dit doel over je gezondheid of een verslaving gaat.',
  'gevoelig.gegeven_nee': 'Je hebt aangegeven dat dit doel niet over je gezondheid of een verslaving gaat.',
  'gevoelig.gegeven_liever_niet': 'Je zei dit liever niet. We behandelen dit als een gewoon doel.',
  'gevoelig.wijzigen': 'Antwoord wijzigen',
  // QS8-974: de Doelcoach en de weekdoelen vragen het eerst. Tekst akkoord van Quinten, 22-12-2026.
  'aipoort.kop': 'Mag een AI je hierbij helpen?',
  'aipoort.coach':
    'Je doel, je streefdatum en wat je bij dit doel over jezelf hebt ingevuld gaan dan naar Anthropic, het bedrijf achter deze AI.',
  'aipoort.weekdoelen':
    'Je doel, je mijlpaal, je streefdatum en wat je bij dit doel over jezelf hebt ingevuld gaan dan naar Anthropic, het bedrijf achter deze AI.',
  'aipoort.waarom': 'Dit kan over je gezondheid of een verslaving gaan. Daarom doen we dit alleen als jij het goedvindt.',
  'aipoort.bewaren': 'We bewaren wat we versturen en het antwoord tot je je account verwijdert.',
  'aipoort.ja': 'Ja, vraag het de AI',
  'aipoort.nee': 'Nee, ik doe het zelf',
  'gevoelig.kies_eerst': 'Kies eerst of dit doel over je gezondheid of een verslaving gaat.',
  'gevoelig.opslaan_mislukt': 'Je antwoord is niet bewaard. Probeer het opnieuw.',
  'gevoelig.eerst_beantwoorden': 'Beantwoord eerst of dit doel over je gezondheid of een verslaving gaat.',
  'gevoelig.eerst_bevestigen': 'Dit doel gaat over je gezondheid of een verslaving. Bevestig eerst dat je het met deze groep wilt delen.',
  'gevoelig.teamgroep': 'Een doel over je gezondheid of een verslaving kun je niet delen met een team van een organisatie.',
  'gevoelig.teamgroep_gekoppeld': 'Dit doel gaat over je gezondheid of een verslaving en staat nog in dit team. Zo\u2019n doel kun je niet nieuw met een team delen. Het blijft hier staan tot je stopt met delen.',
  'gevoelig.groep_gewijzigd': 'Deze groep is intussen veranderd van beschermd naar open, of andersom. Lees opnieuw wat de groep ziet en kies dan.',
  'gevoelig.niet_nodig': 'Dit doel is een gewoon doel. Je kunt het delen zonder extra bevestiging.',
  'gevoelig.bevestig_beschermd': 'Dit doel gaat over je gezondheid of een verslaving. Leden van {naam} zien de titel, de omschrijving, je mijlpalen, je streefdatum, je weken en je reeks, ook als die op nul staat. Wacht een week op een oordeel, dan zien ze ook je notitie en foto.',
  'gevoelig.bevestig_open': 'Dit doel gaat over je gezondheid of een verslaving. Leden van {naam} zien de titel, de omschrijving, je mijlpalen, je streefdatum, je weken, ook de weken die je niet haalt, en je reeks, ook als die op nul staat. Wacht een week op een oordeel, dan zien ze ook je notitie en foto.',
  'gevoelig.staat_al': 'Dit doel staat al in deze groep. Wil je dat zo houden?',
  'gevoelig.wil_delen': 'Ik wil dit doel met {naam} delen',
  'gevoelig.wil_niet_delen': 'Ik wil dit doel niet delen',
  'gevoelig.keuze_vastleggen': 'Mijn keuze vastleggen',
  // QS8-980: de titel verandert, dus het vorige antwoord geldt niet meer.
  'titelvraag.uitleg_nee': 'Je verandert de titel. Daarom vragen we dit opnieuw. Je vorige antwoord was "nee". Andere gebruikers zien je antwoord niet.',
  'titelvraag.uitleg_liever_niet': 'Je verandert de titel. Daarom vragen we dit opnieuw. Je vorige antwoord was "zeg ik liever niet". Andere gebruikers zien je antwoord niet.',
  'titelvraag.groepen': 'Dit doel staat in {groepen}. De leden zien de nieuwe titel zodra je bewaart. Daarna kies je per groep of je dit doel daar laat staan.',
  // QS8-982 (V5): de straf of belofte liep al toen het doel "ja" kreeg. Zonder reactie blijft ze gelden.
  'strafvraag.straf.kop': 'Op dit doel staat al een afspraak',
  'strafvraag.straf.uitleg': 'Je hebt aangegeven dat dit doel over je gezondheid of een verslaving gaat. Haal je je streefdatum niet, dan kan {getuige} je naam en deze tekst lezen:',
  'strafvraag.straf.vraag': 'Wil je je afspraak zo houden?',
  'strafvraag.straf.geen_reactie': 'Kies je niets, dan blijft je afspraak gelden.',
  'strafvraag.straf.houden': 'Ik houd mijn afspraak zo',
  'strafvraag.straf.intrekken': 'Ik trek mijn afspraak in',
  'strafvraag.belofte.kop': 'Op dit doel loopt al een weekbelofte',
  'strafvraag.belofte.uitleg': 'Je hebt aangegeven dat dit doel over je gezondheid of een verslaving gaat. Houd je je belofte niet, dan kan {getuige} je naam en deze tekst lezen:',
  'strafvraag.belofte.vraag': 'Wil je je weekbelofte zo houden?',
  'strafvraag.belofte.geen_reactie': 'Kies je niets, dan blijft je weekbelofte gelden.',
  'strafvraag.belofte.houden': 'Ik houd mijn weekbelofte zo',
  'strafvraag.belofte.intrekken': 'Ik trek mijn weekbelofte in',
  'strafvraag.je_getuige': 'je getuige',
  'strafvraag.mislukt': 'Je keuze is niet vastgelegd. Probeer het opnieuw.',
  'teamdoel.gevoelig_uitleg': 'Andere gebruikers zien je antwoord niet. Een aandeel staat meteen in je team; met een doel over je gezondheid of een verslaving kan dat niet. Kies je "liever niet", dan behandelen we het als een gewoon doel.',
  'teamdoel.gevoelig': 'Een aandeel staat meteen in je team. Met een doel over je gezondheid of een verslaving kan dat niet, dus we maken geen aandeel aan. Je antwoord bewaren we niet. Je kunt er wel een eigen doel van maken dat alleen jij ziet.',
  'buddyzoek.gevoelig': 'Buddy\u2019s zoeken kan nog niet met een doel over je gezondheid of een verslaving. Je kunt het wel delen met een groep die je zelf kiest.',
  'buddyzoek.eerst_beantwoorden': 'Buddy\u2019s zoeken kan zodra je hebt aangegeven of dit doel over je gezondheid of een verslaving gaat.',
  'nieuwdoel.aanmaken': 'Doel aanmaken',
  'nieuwdoel.annuleren': 'Annuleren',

  // ---------------------------------------------------------------------------
  // Het doelscherm — QS8-32 en verder
  // ---------------------------------------------------------------------------
  'doelscherm.titel': 'Doel',
  // ⚠️ "Bestaat niet" en niet "geen toegang", en dat is geen slordige tekst maar
  //    het scherm dat doet wat de database doet: RLS geeft nul rijen terug of je
  //    nu naar een verwijderd doel kijkt of naar dat van iemand anders. Zou hier
  //    "je mag dit niet zien" staan, dan verraadt de melding dát het bestaat.
  'doelscherm.leeg_titel': 'Dit doel bestaat niet',
  'doelscherm.leeg_body': 'Of het is verwijderd, of het is niet van jou. Controleer de link.',
  'doelscherm.buddyzoek_geen': 'Je zoekt nog geen buddy\u2019s voor dit doel.',
  'doelscherm.buddyzoek_wachtend': 'We zoeken buddy\u2019s voor dit doel.',
  'doelscherm.buddyzoek_verlopen': 'We zijn gestopt met zoeken. Bekijk wat je nu kunt doen.',
  'doelscherm.buddyzoek_knop': 'Bekijk',
  'doelscherm.streefdatum': 'Streefdatum {datum}',
  'doelscherm.weekdoelen_afgerond_een': '{gedaan} van {totaal} weekdoel afgerond',
  'doelscherm.weekdoelen_afgerond_meer': '{gedaan} van {totaal} weekdoelen afgerond',

  'deadline.verzoek_loopt': 'Je verzoek loopt',
  'deadline.verzoek_uitleg': 'Je vroeg om {oud} te verzetten naar {nieuw}.',
  'deadline.buddy_beslist':
    'Een van je buddy’s beslist hierover. Zolang dat niet gebeurd is, blijft de datum ' +
    'staan zoals hij was.',
  'deadline.verzoek_intrekken': 'Verzoek intrekken',
  'deadline.kop': 'Deadline',
  'deadline.akkoord': 'Je buddy ging akkoord: de datum staat nu op {datum}.',
  'deadline.afgewezen': 'Je buddy vond het nog te vroeg om te verzetten. De datum is niet veranderd.',
  'deadline.opnieuw_vragen': 'Je kunt het opnieuw vragen als er iets veranderd is.',
  'deadline.gedeeld_uitleg':
    'Je deelt dit doel met je groep, dus de datum verzet je samen. Schrijf erbij wat er ' +
    'veranderd is; een buddy beslist erover.',
  'deadline.alleen_uitleg':
    'Verzetten mag. Het wordt wel bijgehouden, zodat je later eerlijk kunt terugkijken.',
  'deadline.vraag_knop': 'Vraag om te verzetten',
  'deadline.verzet_knop': 'Deadline verzetten',
  'deadline.nieuwe_datum': 'Nieuwe streefdatum',
  'deadline.datum_label': 'Datum',
  // ⚠️ "Wat is er veranderd" en niet "waarom haal je het niet". De vraag gaat over
  //    de omstandigheid en niet over de persoon — dezelfde toon als vraag 2 van de
  //    weekafsluiting, en om dezelfde reden. Houd dat vast in élke vertaling.
  'deadline.wat_veranderd': 'Wat is er veranderd?',
  'deadline.wat_veranderd_hint':
    'Je buddy’s in {groep} lezen dit en beslissen erop. Eén eerlijke zin is genoeg.',
  'deadline.jouw_groep': 'je groep',
  // ⚠️ QS8-56. Tot dan koos het scherm stilzwijgend de eerste groep uit de lijst,
  //    en die lijst had niet eens een vaste volgorde. Zolang een doel maar in één
  //    groep kón staan viel dat niemand op; met PRD 5.5 is het de vraag zelf.
  'deling.welke_groep': 'Welke groep beslist hierover?',
  'deling.welke_groep_hint':
    'Dit doel staat in meer dan één groep. Alleen de groep die je hier kiest, leest je ' +
    'uitleg en beslist over de nieuwe datum.',
  'deling.kies_eerst': 'Kies eerst welke groep erover beslist.',
  'deadline.argument_voorbeeld':
    'Het project op mijn werk is met zes weken uitgelopen en dat eet mijn avonden op.',
  'deadline.nog_tekens_een': 'Nog 1 teken te gaan.',
  'deadline.nog_tekens_meer': 'Nog {aantal} tekens te gaan.',
  'deadline.lang_genoeg': 'Lang genoeg.',
  // ⚠️ QS8-370. Staat vlak boven de verzendknop. Het verzoek opent een
  //    oppervlak dat niet meer sluit, en dat hoor je te weten vóór je drukt.
  'deadline.straf_wordt_zichtbaar':
    'Je groep ziet dat er een afspraak op dit doel staat zodra je dit verzoek verstuurt, en blijft dat zien zolang je het doel met ze deelt. Wat er in je afspraak staat, deelt dit verzoek niet.',
  'deadline.versturen': 'Verzoek versturen',
  'deadline.vastleggen': 'Vastleggen',
  'deadline.annuleren': 'Annuleren',

  // ---------------------------------------------------------------------------
  // Beloning en straf op het doelscherm — QS8-34, QS8-35 en QS8-85
  // ---------------------------------------------------------------------------
  'commitment.stand': '{titel}: {uitleg}',
  // ⚠️ QS8-85, acceptatiecriterium 2: deze belofte moet er letterlijk staan.
  //    Iemand die "ik trakteer op een etentje" invult, hoort niet te hoeven raden
  //    of de app zijn rekening gaat plunderen. Er staat een test op deze sleutel
  //    die hem in béide talen nakijkt — verwater hem niet in een vertaling.
  'commitment.geen_afrekening': 'De app rekent niets af. Dit wordt alleen bijgehouden.',

  'beloning.jouw': 'Je beloning',
  'beloning.vastgelegd_op': 'Vastgelegd op {datum}.',
  'beloning.kop': 'Beloning',
  'beloning.uitleg': 'Wat gun je jezelf als dit lukt? Optioneel, maar het werkt.',
  'beloning.veld': 'Mijn beloning',
  'beloning.voorbeeld': 'Een weekend weg zonder laptop',
  'beloning.vastleggen': 'Vastleggen',

  'straf.jouw': 'Je afspraak',
  'straf.intrekken': 'Intrekken',
  // ⚠️ QS8-800: alleen voor de eigenaar, op zijn eigen strafkaart. De naam komt
  //    uit een bron die hij al mocht lezen; zonder leesrecht noemt de kaart
  //    alleen de soort, en bij een storing zegt hij dat.
  'straf.begunstigde.groep': 'Getuige: de groep {groep}',
  'straf.begunstigde.persoon': 'Getuige: {naam}',
  // ⚠️ QS8-820 (0343): de tweede zin is de belofte, en die houdt de database
  //    (`commitments_select` tak 2). Woordelijk uit het issue.
  'straf.begunstigde.groep_onzichtbaar':
    'Getuige: een groep waar je geen lid meer van bent. Zolang dat zo is, krijgt die groep je afspraak niet te zien.',
  // ⚠️ Niet alleen "wie": de persoonstak van `commitments_select` eist een
  //    gedeelde groep (0183), dus zolang die er niet is ziet de getuige de straf
  //    óók bij `due` niet. Een kaart die dan alleen "Getuige: …" zegt, belooft
  //    een getuige die er niet is (security-ronde QS8-800).
  'straf.begunstigde.persoon_onzichtbaar':
    'Getuige: iemand met wie je geen groep meer deelt. Zolang dat zo is, krijgt die je afspraak niet te zien.',
  'straf.begunstigde.fout': 'De getuige kon niet worden geladen.',
  'straf.kop': 'Straf',
  // ⚠️ **Uitleg én een uitweg, geen dood veld** (acceptatiecriterium van
  //    QS8-228). Wie hier komt heeft geen groep en dus ook geen groepsgenoot om
  //    als getuige te kiezen; een keuzelijst tonen die leeg is, is een knop die
  //    niets doet.
  'straf.geen_groep':
    'Een afspraak heeft een getuige nodig: een groep, of één iemand met wie je een groep deelt. Je zit nog nergens in, dus begin daar.',
  'straf.naar_groepen': 'Naar je groepen',
  // ⚠️ **Ook hier: uitleg in plaats van een knop die de server afwijst.** Sinds
  //    migratie 0170 weigert `commitments_insert` een straf op een doel waarvan
  //    de streefdatum al voorbij is — die zou bij de eerstvolgende rollover
  //    meteen verschuldigd zijn, en dat was de spamvector van QS8-293. De uitweg
  //    is de streefdatum, en die staat een kaart hoger op ditzelfde scherm.
  'straf.datum_voorbij':
    'De streefdatum van dit doel is voorbij, dus een afspraak zou meteen gelden. Verzet eerst je streefdatum als je er nog aan wilt werken.',
  'straf.zeker': 'Leg je deze afspraak vast?',
  'straf.bevestig_uitleg':
    'Als {groep} dit te zien krijgt, is dat omdat je streefdatum verstreken is zonder dat ' +
    'je doel af was.',
  'straf.dan_geldt': 'Dan geldt: {tekst}',
  // ⚠️ Domeinregel 11 in één zin: de groep krijgt pas leesrecht op het moment dat
  //    de straf verschuldigd wordt. Tot dan is dit van jou alleen.
  'straf.tot_dan':
    'Tot dat moment ziet niemand dit, ook je getuige niet. Intrekken kan zolang het niet in ' +
    'werking is getreden.',
  'straf.ja_vastleggen': 'Ja, afspraak vastleggen',
  'straf.terug': 'Terug',
  'straf.uitleg':
    'Wat gebeurt er als je je streefdatum niet haalt? Optioneel, en je kunt de afspraak intrekken zolang ze niet in werking is.',
  'straf.geen_geld':
    'De app rekent niets af en verwerkt geen geld. Je legt hier vast wat je afspreekt; ' +
    'het uitvoeren doen jullie zelf.',
  'straf.veld': 'Mijn afspraak',
  'straf.voorbeeld': 'Ik trakteer de groep op een etentje',
  'straf.welke_groep': 'Welke groep is je getuige?',
  'straf.wie_getuige': 'Wie is je getuige?',
  'straf.een_groep': 'Een hele groep',
  'straf.een_persoon': 'Eén persoon',
  'straf.welke_persoon': 'Wie is je getuige?',
  // ⚠️ QS8-651: zit je in twee groepen, dan kiest de app er geen voor je — ook
  //    niet als voorselectie. Een straf naar de verkeerde groep is erger dan een
  //    straf die nog niet vastligt.
  'straf.kies_groep_eerst': 'Kies eerst welke groep je getuige is.',
  'straf.kies_persoon_eerst': 'Kies eerst wie je getuige is.',
  // ⚠️ De keerzijde van "één persoon": het is een kleinere kring, niet géén
  //    kring. Wie dat niet weet, kiest een persoon in de veronderstelling dat
  //    het onzichtbaar blijft.
  // ⚠️ **Geen belofte over een melding, en dat is met opzet.** Deze persoon
  //    krijgt leesrecht op het moment dat de straf verschuldigd wordt — maar er
  //    is nog geen scherm of bericht waar hij het tegenkomt (QS8-292). "Ziet je
  //    straf" zou dus iets beloven wat de app niet levert, en dat is bij een
  //    commitment device domeinregel 5. Zeg wat waar is: vertel het hem zelf.
  'straf.persoon_uitleg':
    'Tot je streefdatum verstrijkt ziet deze persoon niets. Daarna mag deze persoon je afspraak lezen en krijgt er een melding van, tenzij dat soort meldingen uit staat.',
  'straf.verder': 'Verder',
  'straf.jouw_groep': 'je groep',
  // QS8-698, besluit van Quinten 20-11-2026: drie vaste regels en één knop, in de vorm van de weekbelofte.
  'straf.team.kop': 'Lees dit voordat je deze afspraak vastlegt',
  'straf.team.haal_niet_groep':
    'Haal je je streefdatum niet, dan zien je collega\u2019s in {groep} deze afspraak met je naam erbij.',
  'straf.team.haal_niet_persoon':
    'Haal je je streefdatum niet, dan kan {naam} deze afspraak met je naam erbij lezen.',
  'straf.team.gevolg': 'De afspraak: {tekst}',
  'straf.team.wie_groep':
    'Je collega\u2019s in {groep} zien je naam en deze tekst. Dat zijn ook collega\u2019s die later bij het team komen.',
  'straf.team.wie_persoon': '{naam} ziet je naam en deze tekst, en verder niemand.',
  'straf.team.wanneer':
    'Dit wordt pas zichtbaar als je streefdatum voorbij is en je doel dan niet af is. Tot dat moment ziet niemand dit, ook {wie} niet.',
  'straf.team.collegas': 'je collega\u2019s',
  'straf.team.niet_zien':
    'Welk doel het is, staat niet in deze afspraak. Zet dat doel daarom ook niet zelf in je tekst.',
  'straf.team.intrekken':
    'Tot je streefdatum voorbij is, kun je intrekken. Daarna blijft de afspraak staan. Er gaat nooit geld mee gemoeid.',

  // ⚠️ **De weekbelofte — QS8-761.** De bevestigstap noemt drie dingen (§4 van
  //    de poort QS8-744): het gevolg, de periode, en wie het ziet en wanneer. Geen
  //    geld (domeinregel 5), geen emoji, en geen woord dat iets afdwingt wat de app
  //    niet doet. "Gebroken" is de definitie van domeinregel 11 (0313), in gewone
  //    taal: een gemiste week zonder weekpas, en niets afgerond.
  'belofte.knop': 'Een weekbelofte doen',
  'belofte.bekijk': 'Bekijk je weekbelofte',
  // QS8-762 — de verwijzing boven de doelenlijst. Een uitnodiging en geen verzoek: ze
  // zegt dat er een keuze is, niet dat er iets moet, en ze belooft niets over wat er daarna gebeurt.
  'belofte.verwijzing.tekst':
    'Wil je een weekbelofte aan dit doel koppelen, met een groep of getuige die je zelf kiest? Pas na je eigen bevestiging gaat er iets in.',
  'belofte.verwijzing.link': 'Naar de weekbelofte',
  'belofte.verwijzing.sluit': 'Niet nu',
  'belofte.titel': 'Weekbelofte',
  'belofte.uitleg':
    'Beloof dat je deze week minstens één weekdoel van dit doel haalt, en spreek zelf af wat je doet als dat niet lukt. Alleen je getuige kan het ooit zien, en alleen als je je belofte niet houdt.',
  'belofte.geen_getuige_titel': 'Nog geen getuige',
  'belofte.geen_getuige':
    'Een weekbelofte heeft een getuige nodig: een groep waar je in zit, of één iemand met wie ' +
    'je zo’n groep deelt. Een groep die de app voor je samenstelde telt niet, want die ' +
    'mensen ken je nog niet.',
  'belofte.doel_niet_actief': 'Dit doel is niet actief, dus er valt deze week niets aan te beloven.',
  'belofte.datum_voorbij':
    'De streefdatum van dit doel is voorbij. Verzet eerst je streefdatum op het doelscherm als ' +
    'je er nog aan werkt.',
  'belofte.doelstraf': 'Op dit doel staat al een afspraak. Zolang die staat, kan er geen weekbelofte bij.',
  'belofte.deze_week_al': 'Je belofte voor deze week staat al vast. Volgende week kun je een nieuwe doen.',
  'belofte.veld': 'Wat doe je als je je belofte niet houdt?',
  'belofte.voorbeeld': 'Ik trakteer mijn groep op koffie',
  'belofte.welke_groep': 'Welke groep is je getuige?',
  'belofte.welke_persoon': 'Wie is je getuige?',
  'belofte.kies_soort_eerst': 'Kies eerst of een groep of één persoon je getuige is.',
  'belofte.kies_groep_eerst': 'Kies eerst welke groep je getuige is.',
  'belofte.kies_persoon_eerst': 'Kies eerst wie je getuige is.',
  'belofte.bevestig_kop': 'Lees dit voordat je belooft',
  'belofte.bevestig_gevolg': 'Je afspraak: {tekst}',
  'belofte.bevestig_periode': 'De week: van {start} tot en met {einde}. Je belofte begint nu.',
  'belofte.bevestig_wanneer':
    'Mis je in die week een weekdoel van dit doel zonder weekpas, en rond je er geen enkele af, dan ' +
    'gaat je belofte na het einde van de week in werking. Een week met een adempauze of zonder ' +
    'weekdoelen telt niet als gemist.',
  'belofte.bevestig_wie':
    'Pas dan kan {getuige} lezen dat je je belofte niet hield, met je eigen tekst erbij. Tot dat moment ziet niemand dat er een belofte is, ook {getuige} niet. Houd je ' +
    'je belofte, dan ziet niemand er iets van.',
  'belofte.bevestig_intrekken': 'Tot dat moment kun je je belofte intrekken. Daarna blijft ze staan.',
  'belofte.bevestig_punten': 'De belofte kost je geen extra punten: een gemiste week telt zoals altijd.',
  'belofte.bevestig_startdag': 'Zolang je belofte loopt, kun je je week-startdag niet veranderen.',
  'belofte.ja': 'Ja, ik beloof dit voor deze week',
  'belofte.jouw': 'Je weekbelofte',
  'belofte.week': 'Week van {start} tot en met {einde}',
  'belofte.stand.set.titel': 'Loopt',
  'belofte.stand.set.uitleg':
    'Je belofte geldt voor deze week. Na het einde van de week kijkt de app of je haar gehouden hebt.',
  'belofte.stand.due.titel': 'In werking',
  'belofte.stand.due.uitleg': 'Je hebt deze belofte niet gehouden. Je getuige kan haar nu lezen.',
  'belofte.stand.resolved.titel': 'Afgehandeld',
  'belofte.stand.resolved.uitleg': 'Deze belofte is afgehandeld.',
  'belofte.stand.cancelled.titel': 'Vervallen',
  'belofte.stand.cancelled.uitleg': 'Deze belofte gaat niet meer in werking.',
  'belofte.fout.laden': 'De gegevens voor je belofte konden niet geladen worden.',
  'belofte.fout.week_voorbij': 'Je week is intussen voorbij. Ga terug en bevestig de nieuwe week.',
  'belofte.fout.startdag': 'Je week-startdag is intussen veranderd. Ververs het scherm en probeer het opnieuw.',
  'belofte.fout.doelstraf': 'Op dit doel staat al een afspraak. Zolang die staat, kan er geen weekbelofte bij.',
  'belofte.fout.plafond':
    'Je hebt al drie lopende weekbeloftes. Een nieuwe kan zodra er een afgelopen of ingetrokken is.',
  'belofte.fout.al_deze_week': 'Op dit doel staat al een belofte voor deze week.',
  'belofte.fout.geweigerd':
    'Deze belofte kon niet vastgelegd worden. Misschien is je getuige of je doel intussen ' +
    'veranderd: ga terug naar je doel en open de belofte opnieuw.',
  'belofte.iedereen_in': 'iedereen in {groep}',
  'belofte.week_voorbij_wacht':
    'De week van deze belofte is voorbij. Bij de volgende ronde kijkt de app of je haar gehouden ' +
    'hebt; tot dan kun je haar nog intrekken.',
  'belofte.vorige_kop': 'Je belofte van een vorige week',
  'straf.belofte_nog_open':
    'Je hebt een weekbelofte op dit doel niet gehouden. Daarom kan er op dit doel geen afspraak meer bij.',
  'straf.na_de_belofte':
    'Er loopt een weekbelofte op dit doel. Zolang die loopt, kan er geen afspraak bij.',
  'straf.belofte_loopt': 'Op dit doel loopt een weekbelofte. Zolang die loopt, kan er geen afspraak bij.',
  'belofte.niet_gevonden_titel': 'Doel niet gevonden',
  'belofte.niet_gevonden': 'Dit doel bestaat niet of is niet van jou.',

  // QS8-799: intrekken vraagt een tweede bevestiging, een korte week wordt genoemd,
  // en de melding bij een belofte die al in werking ging zegt "belofte".
  'belofte.bevestig_kort':
    'Let op: je week eindigt over minder dan een dag. Deze belofte geldt alleen voor die laatste uren, ' +
    'niet voor je volgende week. Wil je een hele week beloven, doe dat dan als je nieuwe week begonnen is.',
  'belofte.intrekken_kop': 'Je belofte intrekken?',
  'belofte.intrekken_gevolg':
    'Je belofte vervalt en gaat niet meer in werking, ook niet als je die week niet haalt.',
  'belofte.intrekken_getuige': 'Je getuige krijgt hier niets van te zien: geen bericht en geen melding.',
  'belofte.intrekken_ja': 'Ja, trek mijn belofte in',
  'belofte.intrekken_nee': 'Nee, laat haar staan',
  'belofte.intrekken_uitslag': 'Bekijk de uitslag',
  'belofte.fout.al_afgegaan': 'Deze belofte kan niet meer worden ingetrokken: ze is intussen beslist.',
  // QS8-815, besluit Quinten 23-11 (V3 = A en V4 = A): één regel met de uitslag van de
  // nieuwste besliste belofte, en een vaste melding na intrekken.
  'belofte.uitslag.gehouden':
    'Je hebt je belofte voor de week van {start} tot en met {einde} gehouden. Ze gaat niet in werking.',
  'belofte.uitslag.in_werking':
    'Je hebt je belofte voor de week van {start} tot en met {einde} niet gehouden. Ze is in werking en je getuige kan haar lezen.',
  'belofte.uitslag.ingetrokken':
    'Je hebt je belofte voor de week van {start} tot en met {einde} ingetrokken. Ze gaat niet in werking.',
  'belofte.ingetrokken_melding': 'Je belofte is ingetrokken.',

  // QS8-814: een doelstraf intrekken vraagt dezelfde bevestiging als een belofte
  // (besluit Quinten 23-11-2026, 16:55 UTC). De uitstelregel staat er alleen als er
  // een uitstelverzoek op dit doel loopt.
  'straf.intrekken_kop': 'Je afspraak intrekken?',
  'straf.intrekken_gevolg':
    'Je afspraak vervalt en gaat niet meer in werking, ook niet als je je streefdatum niet haalt.',
  'straf.intrekken_getuige': 'Je getuige krijgt hier niets van te zien: geen bericht en geen melding.',
  'straf.intrekken_uitstel':
    'De groep die je om uitstel vroeg, ziet dan niet meer dat er een afspraak op dit doel staat.',
  'straf.intrekken_ja': 'Ja, trek mijn afspraak in',
  'straf.intrekken_nee': 'Nee, laat haar staan',
  'straf.intrekken_uitslag': 'Bekijk de uitslag',
  'straf.fout.al_afgegaan': 'Deze afspraak kan niet meer worden ingetrokken: ze is intussen beslist.',

  // ---------------------------------------------------------------------------
  // Afronden, archiveren en herplannen — QS8-83, QS8-32 en QS8-96
  // ---------------------------------------------------------------------------
  'afronden.afgerond': 'Afgerond',
  'afronden.afgerond_uitleg':
    'Je hebt dit doel afgerond. Je groepen hebben het gezien en je beloning is vrijgekomen.',
  'afronden.kop': 'Afronden',
  // ⚠️ Twee sleutels en geen ternair in de zin. Zie de meervoudsafspraak boven in
  //    dit bestand: een taal met drie meervoudsvormen kan met een ternair niets.
  'afronden.een_open':
    'Er staat nog één mijlpaal open. Vink hem af, of laat hem vallen als hij niet meer nodig ' +
    'is. Dan kun je dit doel afronden.',
  'afronden.meer_open':
    'Er staan nog {aantal} mijlpalen open. Vink ze af, of laat vallen wat niet meer nodig ' +
    'is. Dan kun je dit doel afronden.',
  'afronden.alles_af':
    'Alle mijlpalen staan af. Rond je doel af, dan weet je groep het en komt je beloning vrij.',
  'afronden.knop_label': 'Doel {titel} afronden',
  'afronden.knop': 'Dit doel is af',

  'archief.terughalen_kop': 'Uit het archief halen',
  'archief.kop': 'Archiveren',
  'archief.terughalen_uitleg': 'Het doel komt weer op je dashboard en in je groepsoverzicht.',
  'archief.uitleg':
    'Het doel verdwijnt van je dashboard en uit groepsoverzichten. Je geschiedenis blijft volledig staan: voltooiingen, bevestigingen en punten. Je kunt dit altijd terugdraaien.',
  'archief.terughalen': 'Terughalen',
  'archief.archiveren': 'Archiveren',

  // ⚠️ **Toon: nuchter en behulpzaam, geen verwijt** — acceptatiecriterium 6 van
  //    QS8-96. Er staat nergens dat je iets fout hebt gedaan. Een deadline die
  //    niet meer klopt is informatie en geen oordeel; dit is het blok dat mensen
  //    de app laat houden in plaats van weggooien. Vertaal het niet strenger.
  'herplannen.kop': 'Deze datum gaat niet meer lukken',
  'herplannen.stand_1_1': 'Er staat nog één mijlpaal open en er is nog één week. ',
  'herplannen.stand_1_n': 'Er staat nog één mijlpaal open en er zijn nog {weken} weken. ',
  'herplannen.stand_n_1': 'Er staan nog {open} mijlpalen open en er is nog één week. ',
  'herplannen.stand_n_n': 'Er staan nog {open} mijlpalen open en er zijn nog {weken} weken. ',
  'herplannen.geen_ramp':
    'Dat is geen ramp en het zegt niets over jou. Het zegt dat het plan niet meer klopt. ' +
    'Een doel bijstellen werkt beter dan het stilletjes laten doodbloeden.',
  'herplannen.drie_dingen': 'Drie dingen die je kunt doen:',
  'herplannen.datum_kop': 'Verzet je streefdatum',
  'herplannen.datum_uitleg':
    'Hierboven bij “Deadline”. Deel je dit doel met een groep, dan vraag je er akkoord ' +
    'voor. Dat kost je geen punten.',
  'herplannen.mijlpalen_kop': 'Laat mijlpalen vallen',
  'herplannen.mijlpalen_uitleg':
    'Bij “Mijlpalen”. Wat je laat vallen telt niet meer mee, en je geschiedenis blijft staan.',
  'herplannen.kleiner_kop': 'Maak het doel kleiner',
  'herplannen.kleiner_uitleg':
    'Pas de mijlpalen aan naar wat er wél in past. Liever een doel dat je haalt dan een plan ' +
    'dat klopte in maart.',
  // ⚠️ Acceptatiecriterium 5 van QS8-96, en het hangt aan domeinregel 11: een
  //    straf treedt in werking bij een verstreken deadline, dus de datum verzetten
  //    is precies de handeling die dat moment verschuift. Dat mag geen verrassing
  //    zijn.
  'herplannen.let_op_straf':
    'Let op: je hebt een afspraak vastgelegd op dit doel. Die treedt in werking als je streefdatum verstrijkt zonder dat het doel af is. Verzet je de datum, dan verschuift dat moment mee.',
  'herplannen.reeks_blijft': 'Je reeks en je geschiedenis blijven bij alle drie gewoon staan.',

  // ---------------------------------------------------------------------------
  // De hulpvraag en de Risico-radar op het doelscherm — QS8-94 en QS8-95
  // ---------------------------------------------------------------------------
  // ⚠️ Dit is een van de drie routes waarlangs tegenslag de groep bereikt, en
  //    hij loopt via de gebruiker zelf (domeinregel 7). De teksten zeggen daarom
  //    op elke stap wat er gebeurt en wanneer: "je ziet precies wat je verstuurt
  //    voordat het weggaat". Verwater dat niet — zonder die zin is het een knop
  //    die iets over je naar de groep stuurt.
  'hulpvraag.verstuurd_kop': 'Je vraag staat in de groep',
  'hulpvraag.verstuurd_uitleg':
    'Je buddy’s kunnen erop reageren in de groepschat. Dat is precies waar ze voor zijn.',
  'hulpvraag.kop': 'Vastgelopen? Vraag je groep',
  'hulpvraag.uitleg':
    'Je loopt achter op dit doel. Daar is je groep voor: twee zinnen en iemand denkt met je ' +
    'mee. Je ziet precies wat je verstuurt voordat het weggaat.',
  'hulpvraag.vraag_knop': 'Vraag om hulp',
  'hulpvraag.niet_nu': 'Nu even niet',
  'hulpvraag.wat_vragen': 'Wat wil je vragen?',
  'hulpvraag.bericht': 'Je bericht',
  'hulpvraag.bericht_hint': 'Pas het gerust aan. Dit gaat als jouw bericht naar de groepschat.',
  'hulpvraag.welke_groep': 'Naar welke groep?',
  // ⚠️ QS8-651: dit is een van de drie routes waarlangs tegenslag de groep
  //    bereikt (domeinregel 7). Bij twee of meer groepen is er geen standaard;
  //    de verstuurknop staat uit tot de gebruiker er een aanwijst.
  'hulpvraag.kies_eerst': 'Kies eerst naar welke groep je vraag gaat.',
  'hulpvraag.gaat_naar': 'Gaat naar {groep}.',
  'hulpvraag.versturen': 'Versturen',
  'hulpvraag.annuleren': 'Annuleren',

  'radar.kop': 'Haalbaarheid',
  'radar.verbergen': 'Verbergen',
  'radar.waarom': 'Waarom?',
  // ⚠️ Deze zin staat er omdat de gebruiker anders moet raden hoeveel hij deelt.
  //    Een risicostand is een afgeleide van gemiste weken — precies waar
  //    domeinregel 7 over gaat, en de reden dat migratie 0050 `goal_risk`
  //    eigenaar-only maakte. De belofte moet in élke taal even hard staan.
  'radar.alleen_jij': 'Alleen jij ziet dit. Je groep krijgt je haalbaarheid nooit te zien.',

  // ---------------------------------------------------------------------------
  // Het mijlpalenblok op het doelscherm — QS8-39
  // ---------------------------------------------------------------------------
  'mijlpalenblok.kop': 'Mijlpalen',
  'mijlpalenblok.leeg':
    'Nog geen mijlpalen. Knip je doel op in tussenresultaten die je kunt aanwijzen; dan weet ' +
    'je elke week waar je aan werkt.',
  'mijlpalenblok.coach': 'Laat de Doelcoach ze voorstellen',
  'mijlpalenblok.gehaald': 'Gehaald',
  'mijlpalenblok.stap': 'Stap {nummer} van {totaal}',
  'mijlpalenblok.streefdatum': 'Streefdatum {datum}',
  // ⚠️ "Toch niet gehaald" en niet "ongedaan maken": op gehaald zetten plaatst een
  //    systeembericht in elke gekoppelde groep, en een chatbericht is een
  //    onveranderlijke kopie. Terugzetten haalt dat bericht niet weg. De knop zegt
  //    wat de handeling is, niet dat hij de vorige uitwist.
  'mijlpalenblok.toch_niet': 'Toch niet gehaald',
  'mijlpalenblok.zet_gehaald': 'Gehaald',
  'mijlpalenblok.weekstappen': 'Weekstappen',
  'mijlpalenblok.weekstappen_label': 'Laat de coach weekstappen bedenken voor {titel}',
  'mijlpalenblok.omhoog_label': '{titel} omhoog',
  'mijlpalenblok.omlaag_label': '{titel} omlaag',
  'mijlpalenblok.verwijderen_label': '{titel} verwijderen',
  'mijlpalenblok.nieuwe': 'Nieuwe mijlpaal',
  'mijlpalenblok.nieuwe_hint':
    'Een tussenresultaat dat je kunt aanwijzen. Bijvoorbeeld: eerste tienduizend woorden.',
  'mijlpalenblok.nieuwe_voorbeeld': 'Eerste tienduizend woorden',
  'mijlpalenblok.omschrijving_hint':
    'Optioneel. Wat houdt deze stap precies in? Je kunt hem later nog bijwerken.',
  'mijlpalenblok.toevoegen': 'Toevoegen',
  'mijlpalenblok.annuleren': 'Annuleren',
  'mijlpalenblok.toevoegen_knop': 'Mijlpaal toevoegen',

  // ---------------------------------------------------------------------------
  // Weekdoel toevoegen, adempauze en weggooien — QS8-43, QS8-82 en QS8-105
  // ---------------------------------------------------------------------------
  'weekcoach.titel': 'Weekstappen',
  'weekcoach.eyebrow': 'De doelcoach',
  'weekcoach.uitleg':
    'De coach kent je doel "{doel}" en deze mijlpaal, en stelt weekstappen voor die er samen naartoe leiden. Elke stap komt met een vloer en een plafond.',
  'weekcoach.zelfde_tien':
    'Dit telt mee in dezelfde tien AI-aanvragen per dag als het opsplitsen van een doel.',
  'weekcoach.terug': 'Terug naar het doel',
  'weekcoach.leeg_titel': 'Geen mijlpaal gekozen',
  'weekcoach.leeg_tekst':
    'Open dit scherm vanaf een mijlpaal op je doel, dan weet de coach waar hij stappen voor moet bedenken.',
  'weekcoach.wat_gebeurt_er':
    'De coach kijkt naar deze mijlpaal, naar hoeveel weken je nog hebt en naar wat je bij het interview hebt ingevuld.',
  'weekcoach.genereer': 'Genereer weekstappen',
  'weekcoach.duurt_even': 'Dit duurt ongeveer twintig seconden. Blijf even op dit scherm.',
  'weekcoach.lukte_niet': 'Dat lukte niet',
  'weekcoach.geen_weekdoelen':
    'De coach kwam niet met bruikbare stappen. Elke stap moet een vloer én een plafond hebben, en die waren er niet.',
  'weekcoach.te_lang': 'Dit duurt langer dan verwacht. Probeer het zo nog eens.',
  'weekcoach.zelf_toevoegen': 'Zelf een weekdoel maken',
  'weekcoach.opnieuw': 'Opnieuw proberen',
  'weekcoach.klaar': 'Klaar',
  'weekcoach.voorstellen_een': '1 weekstap',
  'weekcoach.voorstellen_meer': '{aantal} weekstappen',
  'weekcoach.een_per_week':
    'Deze stappen zijn bedoeld voor opeenvolgende weken. Voeg nu de stap toe waar je deze week aan werkt; volgende week kom je terug voor de volgende.',
  'weekcoach.vloer': 'Vloer: {tekst}',
  'weekcoach.plafond': 'Plafond: {tekst}',
  'weekcoach.voeg_toe': 'Voeg toe als weekdoel',
  'weekcoach.toegevoegd': 'Toegevoegd aan deze week.',
  'weekdoelform.coach': 'Laat de coach weekstappen bedenken',
  'weekdoelform.knop': 'Weekdoel toevoegen',
  'weekdoelform.kop': 'Wat wil je deze week af hebben?',
  'weekdoelform.titel': 'Weekdoel',
  'weekdoelform.titel_hint': 'Eén ding, deze week. Bijvoorbeeld: drie klantgesprekken voeren.',
  'weekdoelform.titel_voorbeeld': '3 klantgesprekken voeren',
  // ⚠️ De vloer staat vóór het plafond en krijgt de uitleg — domeinregel 8. Hij is
  //    optioneel, dus moedigt de UI hem actief aan; doet ze dat niet, dan vult
  //    niemand hem in en is een slechte week weer een verloren week. Houd die
  //    aanmoediging in élke vertaling.
  'weekdoelform.vloer': 'De vloer (aanbevolen)',
  'weekdoelform.vloer_hint':
    'Wat haal je ook in een rotweek? Dit halen laat je reeks doorlopen; alleen de punten ' +
    'verschillen.',
  'weekdoelform.vloer_voorbeeld': '1 gesprek ingepland',
  'weekdoelform.plafond': 'Het plafond',
  'weekdoelform.plafond_hint': 'Waar ga je voor als de week meezit?',
  'weekdoelform.plafond_voorbeeld': '3 gesprekken gevoerd',

  // ⚠️ QS8-260, besluit A53. **De kop vraagt naar déze week en niet naar het
  //    doel**, en dat is geen woordkeus maar de hele scheiding uit 0140: het
  //    ritme van het doel stuurt het voorstel, `ceiling_days` op de weekrij ís
  //    het oordeel. Zou de tekst hier "hoe vaak werk je aan dit doel" zeggen,
  //    dan verwacht de gebruiker dat hij zijn doel aanpast — en verandert in zijn
  //    beleving de uitslag van weken die er al staan.
  'weekdoelform.ritme': 'Hoe telt deze week?',
  'weekdoelform.ritme_hint':
    'Begint op wat je bij dit doel hebt gekozen. Wijzig je het hier, dan geldt dat voor deze week. Je doel blijft staan zoals het staat.',
  'weekdoelform.plafond_dagen': 'Op hoeveel dagen ga je voor?',
  'weekdoelform.plafond_dagen_hint': 'Als de week meezit.',
  'weekdoelform.vloer_dagen': 'En op je slechtste week? (aanbevolen)',
  'weekdoelform.vloer_dagen_hint':
    'Het aantal dagen dat je ook haalt als het tegenzit. Haal je dat, dan telt de week gewoon mee.',
  'weekdoelform.geen_vloer': 'Geen vloer',
  'weekdoelform.dagen_aantal_een': '1 dag',
  'weekdoelform.dagen_aantal_meer': '{aantal} dagen',
  'weekdoelform.geen_plafond': 'Geen plafond',
  'weekdoelform.vloer_dagen_nodig': 'Kies hoeveel dagen je minstens wilt halen.',
  'weekdoelform.vloer_dagen_minstens': 'Hoeveel dagen wil je minstens halen?',
  // ⚠️ De zin over het ene punt hoort erbij (QS8-991, besluit V1): 2 punten zijn zonder plafond niet te halen.
  'weekdoelform.dagen_zonder_plafond':
    'Vanaf {vloer} telt je week mee en loopt je reeks door. Zonder plafond levert de week 1 punt op, ook als je meer dagen afvinkt.',
  /**
   * ⚠️ **Deze twee zinnen zeggen wat het kóst en niet wat het is.** Zonder vloer
   *    is één dag te weinig een gemiste week, en dat is precies de situatie
   *    waarvoor domeinregel 8 bestaat. De gebruiker hoort dat te lezen vóórdat
   *    hij op toevoegen drukt, niet op zondagavond.
   */
  'weekdoelform.dagen_zonder_vloer_een':
    'Je haalt deze week als je 1 dag afvinkt. Vink je niets af, dan telt het als een gemiste week.',
  'weekdoelform.dagen_zonder_vloer_meer':
    'Je haalt deze week als je {plafond} dagen afvinkt. Eén dag minder telt als een gemiste week.',
  'weekdoelform.dagen_met_vloer_een':
    'Vanaf 1 dag telt je week mee en loopt je reeks door; bij {plafond} dagen haal je je plafond.',
  'weekdoelform.dagen_met_vloer_meer':
    'Vanaf {vloer} dagen telt je week mee en loopt je reeks door; bij {plafond} dagen haal je je plafond.',
  'weekdoelform.dagen_vloer_en_plafond_een': 'Bij 1 dag haal je je vloer en je plafond.',

  'weekdoelform.mijlpaal': 'Hoort dit bij een mijlpaal?',
  'weekdoelform.mijlpaal_hint': 'Mag ook los onder je doel hangen.',
  'weekdoelform.los': 'Los onder dit doel',
  'weekdoelform.toevoegen': 'Toevoegen',
  'weekdoelform.annuleren': 'Annuleren',

  'adempauze.kop': 'Adempauze',
  'adempauze.uitleg':
    'Ga je op vakantie, ben je ziek, of is het gewoon een gekke maand? Zet die weken dan stil. ' +
    'Ze kosten je geen punt en je reeks blijft staan waar hij staat; hij groeit alleen niet mee. ' +
    'Je kiest zelf hoe lang, je mag er meerdere naast elkaar hebben, en achteraf mag alleen de ' +
    'afgelopen week nog.',
  // ⚠️ QS8-958 (besluit Quinten 22-12-2026): een groep die meer van je mag zien, ziet dát er een pauze loopt en verder
  //    niets. `groep_pauzes()` (0375) geeft geen datum en geen doel, en over een pauze achteraf zwijgt ze: die zou een
  //    gemiste week verraden. Verandert daar iets aan, dan is deze zin onwaar. Rij 71 in 002.
  'adempauze.groep_ziet': 'Loopt je adempauze, dan staat er “Adempauze” bij je naam in elke groep die meer van je mag zien (Instellingen, bij Privacy en groepen) en waar dit doel gekoppeld is. Ook als je andere doelen gewoon doorlopen. Data en je reden staan er niet bij. In andere groepen staat het er niet bij; een open groep ziet je weken wel, ook een vrijgestelde. Een adempauze achteraf over een week die al voorbij is, komt er niet bij te staan. Je groep kan wel zien dat je reeks herstelt.',
  'adempauze.week_van': 'Week van {datum}',
  'adempauze.tot_en_met': ' tot en met de week van {datum}',
  'adempauze.voorbij': 'Voorbij',
  'adempauze.achteraf_ingesteld': 'Achteraf ingesteld',
  'adempauze.gelukt': 'Je adempauze staat.',
  'adempauze.route': 'Die week kun je nog als adempauze instellen. Dan gaat het minpunt eraf.',
  'adempauze.route_pas_terug': 'Die week kun je nog als adempauze instellen. Dan gaat het minpunt eraf en krijg je de weekpas terug.',
  'adempauze.gelukt_minpunt_terug': 'Het minpunt voor die week is teruggedraaid.',
  'adempauze.gelukt_weekpas_terug': 'De weekpas die voor die week gebruikt is, heb je terug.',
  'adempauze.loopt': 'Loopt nu',
  'adempauze.ingepland': 'Ingepland',
  'adempauze.annuleren': 'Annuleren',
  'adempauze.vanaf': 'Vanaf',
  'adempauze.vanaf_hint': 'Als jjjj-mm-dd. Achteraf kan alleen de afgelopen week.',
  'adempauze.tot': 'Tot en met',
  'adempauze.tot_hint': 'Leeg laten betekent één week.',
  // ⚠️ **Deze zin is het halve punt van de vrije datums.** De rollover werkt
  //    per hele week, dus wat je intypt wordt afgerond. Zonder dat hier te
  //    tonen doet het scherm stilzwijgend iets anders dan je vroeg, en dan is
  //    de eerste keer dat je het merkt je puntentotaal.
  'adempauze.weekpas_komt_terug': 'De weekpas die voor die week gebruikt is, krijg je terug.',
  'adempauze.weekpas_komt_niet_terug': 'De weekpas voor die week komt niet terug: je hebt er al het maximum.',
  'adempauze.wordt_een_week': 'Dit wordt de week van {van}.',
  'adempauze.wordt_meer_weken': 'Dit wordt {weken} weken: van {van} tot en met de week van {tot}.',
  // ⚠️ QS8-770 (besluit Quinten, 20-11-2026): de rem op een pauze achteraf, tekst van hem.
  'adempauze.te_ver_terug': 'Een adempauze achteraf kan alleen de afgelopen week dekken.',
  'adempauze.niets_vrij': 'In die week staat geen gemist weekdoel, dus een adempauze zou niets doen. Er is niets ingesteld.',
  'adempauze.terugwerkend':
    'Deze weken zijn al voorbij. Gemiste weken erin worden alsnog vrijgesteld en het minpunt ' +
    'wordt teruggedraaid.',
  'adempauze.inplannen': 'Inplannen',
  'adempauze.inplannen_knop': 'Adempauze inplannen',
  // ⚠️ QS8-753 (besluit Quinten 19-11-2026): bij het inplannen mag het lid zijn groep
  //    laten weten dat hij rust neemt. Standaard uit, nooit voorgeselecteerd, de
  //    tekst is aanpasbaar of te wissen, en het gaat pas weg na 'Inplannen'. Het is
  //    een gewoon chatbericht van het lid; geen systeemtype en geen migratie.
  'adempauze.bericht_vraag': 'Wil je je groep laten weten dat je even rust neemt?',
  'adempauze.bericht_nee': 'Nee',
  'adempauze.bericht_ja': 'Ja, stuur een bericht',
  'adempauze.bericht_label': 'Je bericht',
  'adempauze.bericht_hint':
    'Pas het gerust aan of wis het. Je mag er zelf bij typen voor welk doel of hoe lang. Het gaat als jouw bericht naar de groepschat, pas als je op Inplannen drukt. Laat je het leeg, dan wordt er niets verstuurd.',
  'adempauze.bericht_niet_ingelogd': 'Je bent niet ingelogd, dus je bericht kon niet worden verstuurd.',
  'adempauze.bericht_voorstel': 'Ik neem even een adempauze. Ik ben er daarna weer bij.',
  'adempauze.bericht_welke_groep': 'Naar welke groep?',
  'adempauze.bericht_gaat_naar': 'Gaat naar {groep}.',
  'adempauze.bericht_kies_eerst': 'Kies eerst naar welke groep je bericht gaat, of kies Nee.',
  'adempauze.bericht_verstuurd': 'Je adempauze staat gepland en je bericht staat in de groep.',
  'adempauze.bericht_mislukt':
    'Je adempauze staat gepland, maar je bericht is niet verstuurd. {reden}',
  'adempauze.bericht_opnieuw': 'Bericht opnieuw versturen',
  'adempauze.bericht_laat_maar': 'Laat maar',

  'weggooien.label': 'Doel {titel} weggooien',
  'weggooien.knop': 'Per ongeluk aangemaakt? Weggooien',

  // ---------------------------------------------------------------------------
  // Resten die de uitgebreide tekstcontrole vond — QS8-115
  // ---------------------------------------------------------------------------
  // ⚠️ Deze zeventien zinnen stonden in mappen die al "af" heetten. Ze zaten
  //    achter een openingstag op dezelfde regel, en die vorm zag de controle in
  //    zijn eerste drie versies niet. Ze staan hier bij elkaar omdat ze één ding
  //    gemeen hebben: ze zijn gevonden door de meter scherper te zetten nadat hij
  //    groen stond, niet door beter te kijken.
  'laden.kop_mislukt': 'Dit kon niet geladen worden.',
  'ketting.kop': 'De Ketting',
  'lid.adempauze': 'Adempauze',
  'lid.weekpas': 'Weekpas',
  'lid.niveau': 'Niveau {niveau} · {xp} XP',
  'leden.week_rond': 'Week rond',
  'leden.week_rond_uitleg': '‘Week rond’ betekent: deze groepsweek de weekafsluiting ingevuld of een weekdoel bevestigd gekregen. Staat het er niet, dan nog niet, meer niet.',
  'naindienen.meldingen_kop': 'Hoor het meteen',
  'naindienen.meldingen_tekst': 'Krijg een melding als je buddy je week bevestigt of je aanmoedigt. Je kiest zelf wanneer.',
  'naindienen.meldingen_aanzetten': 'Meldingen aanzetten',
  'naindienen.niet_nu': 'Niet nu',
  'naindienen.geen_buddy_tekst': 'Wie bevestigt je week? Vraag een vriend om je buddy te zijn.',
  'naindienen.uitnodigen': 'Vriend uitnodigen',
  'naindienen.eerste_week_tekst': 'Je eerste week staat. Wie zou je erbij willen?',
  'naindienen.link_laden': 'Uitnodiging ophalen...',
  'lid.afgerond': 'heeft deze periode afgerond',
  'lid.deze_week_bezig': 'Al iets gedaan',
  'lid.deze_week_nog_niet': 'Nog niets gedaan',
  'vandaag.reeks_telt_weken': 'Je reeks telt weken, geen dagen.',
  'vandaag.meenemen_knop': 'Meenemen naar deze week',
  'vandaag.buddy_vraag': 'Je buddy heeft een vraag',
  'profiel.naam_titel': 'Je naam',
  'profiel.naam_uitleg': 'Dit is de naam die je buddy\u2019s zien. Je kunt hem altijd wijzigen.',
  'profiel.naam_label': 'Weergavenaam',
  'profiel.naam_hint': 'Een voornaam is genoeg.',
  'profiel.naam_bewaren': 'Naam bewaren',
  'profiel.naam_bewaard': 'Je naam is bijgewerkt.',
  'profiel.uitloggen_kop': 'Uitloggen',
  'profiel.uitloggen_uitleg': 'Je blijft lid van je groepen. Je doelen blijven staan.',
  'profiel.uitloggen_knop': 'Uitloggen',
  'beoordelen.verouderd': 'Er is intussen iets veranderd in de lijst.',
  'beoordelen.verversen': 'Lijst verversen',
  'beoordelen.vorige': 'Vorige',
  'beoordelen.meer_laden': 'Volgende',
  'groepscherm.wie_meedoen': 'Wie er meedoen',
  'groepscherm.meer_tijd': 'Een buddy vraagt om meer tijd',
  'coach.poging_telt': 'Elke poging telt mee in wat de Doelcoach vandaag nog voor je kan doen.',
  'weekafsluiting.wat_gedeeld': 'Wat de groep deelde',

  // ---------------------------------------------------------------------------
  // De taalkeuze — QS8-115
  // ---------------------------------------------------------------------------
  'taal.label': 'Taal',
  'taal.hint': 'De app én je meldingen. Je kunt dit altijd omzetten.',
  // ⚠️ Deze zin is er omdat de meldingen server-side worden opgesteld, in een
  //    Edge Function zonder apparaat in de buurt (migratie 0061). Zonder de
  //    keuze hier is iemand Engels in de app en Nederlands in elke nudge.
  'taal.uitleg':
    'Je keuze geldt ook voor de meldingen die je krijgt, want die worden op de ' +
    'server opgesteld en niet op je telefoon.',
  'validatie.taal': 'Kies een taal uit de lijst.',

  // ---------------------------------------------------------------------------
  // Wat de controle miste — QS8-115, ronde 24-08-2026
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Deze sleutels komen niet uit een nieuwe feature maar uit een blinde vlek
  //    in `npm run tekst:controle`. Vijf vormen kwamen er niet doorheen: een prop
  //    met één woord, een prop die over meerdere regels loopt, een tekstsleutel
  //    in een objectliteraal, JSX-tekst met een accolade erin, en een kale zin in
  //    `setMelding(...)`. Zie de kop van dat script.
  'algemeen.laden': 'Laden',
  'algemeen.streefdatum': 'Streefdatum {datum}',
  // ⚠️ Mét eenheid. Naast "3 weken op rij" van de reeksteller las "Beste
  //    reeks: 7" als zeven wat — critical-user-ronde 24-08.
  'reeks.beste_een': 'Beste tot nu toe: 1 week',
  'reeks.beste_meer': 'Beste tot nu toe: {aantal} weken',
  'weekdoel.vloer_regel': 'Vloer · {tekst}',
  'weekdoel.plafond_regel': 'Plafond · {tekst}',
  'ketting.a11y': 'De Ketting: {stand}',
  'risico.a11y': 'Status: {label}',
  'coach.leeg_titel': 'Dit doel bestaat niet',
  'coach.leeg_tekst': 'Of het is verwijderd, of het is niet van jou.',
  'coach.geen_mijlpalen': 'De Doelcoach gaf geen bruikbare mijlpalen terug.',
  'coach.te_lang':
    'Het duurde te lang. Probeer het zo nog eens, of voeg je mijlpalen zelf toe.',
  'coach.n_voorgesteld_een': '1 mijlpaal voorgesteld',
  'coach.n_voorgesteld_meer': '{aantal} mijlpalen voorgesteld',
  'beheer.melding_opgeslagen': 'Opgeslagen. Lopende kettingschakels blijven staan waar ze staan.',
  'beheer.melding_huddledag': 'De huddledag staat nu op {{dag}}. De week die nu loopt is meeverhuisd; wat er al afgesloten was blijft afgesloten.',
  'beheer.huddledag_te_snel': 'De huddledag is vandaag al verzet. Morgen kan het weer.',
  'beheer.huddledag_ongeldig': 'Dat is geen geldige weekdag.',
  'beheer.huddledag_verlopen': 'De week is intussen opgeschoven. Ververs het scherm en probeer het opnieuw.',
  'beheer.melding_nieuwe_link': 'Nieuwe link. De oude werkt vanaf nu niet meer.',
  'beheer.leeg_titel': 'Deze groep is er niet, of niet voor jou',
  'beheer.leeg_tekst': 'Je bent geen lid van deze groep, of hij bestaat niet meer.',
  'beheer.huddledag_label': 'Huddledag',
  'beheer.huddledag_hint':
    'De gedeelde dag van de groep. Verandert niets aan wanneer jouw eigen weekdoelen resetten. Dat blijft je persoonlijke week-startdag.',
  'beheer.voorlezen': 'Voorlezen kan ook: {code}',
  'beoordelen.bevestigd': 'Je hebt de week van {naam} bevestigd.',
  'beoordelen.sessie_laadt': 'Je sessie is nog aan het laden. Probeer het over een tel opnieuw.',
  'dashboard.week_van': 'Week van {datum}',


  // ---------------------------------------------------------------------------
  // De tijdzone met de hand zetten — QS8-27, criterium 1
  // ---------------------------------------------------------------------------
  'tijdzone.label': 'Tijdzone',
  'tijdzone.nu': 'Nu ingesteld: {zone}',
  'tijdzone.van_het_apparaat':
    'Deze komt uit je apparaat en wordt automatisch bijgewerkt als je verhuist of reist.',


  // ---------------------------------------------------------------------------
  // De weektip — besluit A48, variant 3 (QS8-110)
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Vijf per categorie. Ze gaan over de wéék die je net gehaald hebt, niet over
  //    het leven in het algemeen — dat was het bezwaar tegen de wijze quotes. En
  //    geen enkele noemt een tegenvaller; er staat een test op.
  'weektip.lichaam.1': 'Je lichaam onthoudt de weken die je wél kwam opdagen. Deze was er een.',
  'weektip.lichaam.2': 'Wat deze week goed voelde, is de versie die je volhoudt. Onthoud die.',
  'weektip.lichaam.3': 'Rust hoort erbij en telt mee. Plan hem net zo bewust als de rest.',
  'weektip.lichaam.4': 'Deze week hoefde niet zwaar te zijn om te tellen. Hij telde.',
  'weektip.lichaam.5': 'Leg alvast klaar wat je volgende week nodig hebt. Dat scheelt de helft van het besluit.',
  'weektip.mensen.1': 'Wat je deze week voor iemand deed, blijft langer hangen dan je denkt.',
  'weektip.mensen.2': 'Een week waarin je contact zocht, is een week die iemand anders ook merkte.',
  'weektip.mensen.3': 'Maken en delen kost dezelfde week. Deze week deed je het allebei.',
  'weektip.mensen.4': 'Vertel iemand wat je deze week gemaakt of gedaan hebt. Het maakt het echt.',
  'weektip.mensen.5': 'Zet nu vast wie je volgende week spreekt. Dan hoeft dat besluit er niet meer bij.',
  'weektip.werk.1': 'Wat je deze week op orde bracht, hoeft volgende week niet opnieuw.',
  'weektip.werk.2': 'Deze week gedaan krijgen is iets anders dan deze week druk zijn. Dit was het eerste.',
  'weektip.werk.3': 'Schrijf op welke aanpak deze week wérkte. Dat is je handleiding voor de drukke weken.',
  'weektip.werk.4': 'Een week volhouden is de vaardigheid; de rest is uitvoering. Deze week ging het.',
  'weektip.werk.5': 'Kies nu je eerste stap voor volgende week, nu je nog weet waar je gebleven was.',
  'weektip.business.1': 'Eén afgeronde week is een week waarin iemand anders nog aan het plannen was.',
  'weektip.business.2': 'Wat je deze week af kreeg, hoeft volgende week niet meer bedacht te worden.',
  'weektip.business.3': 'Schrijf op wat deze week wérkte. Dat is je eigen handleiding voor de drukke weken.',
  'weektip.business.4': 'Klein en af verslaat groot en half. Dat is deze week bewezen.',
  'weektip.business.5': 'De volgende stap is meestal kleiner dan hij eruitziet. Kies hem nu je op dreef bent.',
  'weektip.study.1': 'Een week doorgezet telt zwaarder dan een dag hard werken. Dit was de week.',
  'weektip.study.2': 'Wat je deze week begreep, hoef je nooit meer voor het eerst te leren.',
  'weektip.study.3': 'Herhaal morgen kort wat je deze week deed. Twintig minuten scheelt straks een avond.',
  'weektip.study.4': 'Vaste tijden verslaan lange sessies. Deze week is daar het bewijs van.',
  'weektip.study.5': 'Zet nu vast wanneer je volgende week begint. Dan hoef je het niet meer te besluiten.',
  'weektip.other.1': 'Opdagen is het hele kunstje. Deze week is dat gelukt.',
  'weektip.other.2': 'Wat je deze week deed, telt ook als niemand het gezien heeft.',
  'weektip.other.3': 'Eén week is geen toeval meer. Twee is een gewoonte die begint.',
  'weektip.other.4': 'Maak volgende week net zo makkelijk als deze: leg klaar wat je nodig hebt.',
  'weektip.other.5': 'De weken die tellen zien er zelden bijzonder uit. Deze telde.',

  // ---------------------------------------------------------------------------
  // Wat de controle miste — QS8-115, ronde 28-08-2026
  // ---------------------------------------------------------------------------
  //
  // ⚠️ Vier plekken, en alle vier dezelfde vorm: kale tekst tussen de kinderen
  //    van een tag. Twee ervan liepen over twee regels, en dan brak de
  //    heuristiek op allebei zijn eisen tegelijk — de eerste helft eindigt op
  //    een komma, de tweede begint klein. Zie `binnenJsxTekst()` in
  //    `scripts/tekst-controle.mjs`.
  'ketting.opdagen_uitleg':
    'Eén schakel per lid dat deze week afsluit. Het gaat om opdagen, ' +
    'niet om hoeveel je haalde.',
  'chat.uit_cache':
    'Je leest de bewaarde berichten van deze week. Zodra er weer verbinding is, ' +
    'vult de rest zich aan.',
  // ⚠️ Twee sleutels en geen samenstelling met een streepje in de code. Het
  //    scheidingsteken is leesteken en dus taal: een vertaler die er een
  //    dubbele punt van wil maken, moet dat kunnen.
  'beoordelen.week_afgerond': 'Week afgerond',
  'beoordelen.week_afgerond_met': 'Week afgerond: “{gehaald}”',
  'groepscherm.leden_van_totaal': '{getoond} van {totaal} leden.',


  // ---------------------------------------------------------------------------
  // Het weekplan — QS8-203, migratie 0138
  // ---------------------------------------------------------------------------
  //
  // ⚠️ De copy moet op twee plekken zeggen dat een geplande stap niets kost.
  //    Wie zes stappen ziet en denkt dat het zes weekdoelen zijn, denkt ook dat
  //    hij er vijf gaat missen — en dat is precies de verwarring die dit hele
  //    ontwerp voorkomt.
  'weekplan.kop': 'Je weekplan',
  'weekplan.uitleg':
    'Deze stappen staan klaar voor de weken hierna. Elke week schuift de bovenste er vanzelf in als weekdoel.',
  'weekplan.kost_niets':
    'Een geplande stap telt nog niet mee: hij levert geen punten op en kan geen minpunt kosten. Dat begint pas als hij je weekdoel wordt.',
  'weekplan.leeg':
    'Er staat nog geen plan klaar. Laat de coach weekstappen bedenken onder een mijlpaal, dan komt de rest hier te staan.',
  'weekplan.eerstvolgende': 'Schuift als eerste in',
  'weekplan.over_weken_een': 'Over 1 week',
  'weekplan.over_weken_meer': 'Over {weken} weken',
  'weekplan.start_nu_label': 'Start "{titel}" deze week',
  'weekplan.bijstellen_label': 'Stel "{titel}" bij',
  'weekplan.bewerken_kop': 'Deze stap bijstellen',
  'weekplan.titel': 'Wat ga je doen?',
  'weekplan.vloer': 'De vloer: wat je op je slechtste week nog haalt',
  'weekplan.plafond': 'Het plafond: wat je wilt halen',
  'weekplan.bewaren': 'Bewaren',
  'weekplan.dagen_nodig': 'Kies op hoeveel dagen je hieraan werkt.',
  'weekplan.dagen_regel': 'Plafond: {plafond}, vloer: {vloer}',
  'weekplan.dagen_regel_zonder_plafond': 'Vloer: {vloer}, geen plafond',
  'weekplan.dagen_regel_zonder_vloer': 'Plafond: {plafond}',
  'weekplan.annuleren': 'Laat maar',
  'weekplan.verwijder_label': 'Haal "{titel}" uit het plan',
  'weekplan.omhoog_label': 'Zet "{titel}" eerder in het plan',
  'weekplan.omlaag_label': 'Zet "{titel}" later in het plan',
  'weekplan.laden_mislukt': 'Het plan kon niet geladen worden.',
  'weekplan.opslaan_mislukt': 'Het plan kon niet opgeslagen worden.',
  'weekplan.verwijderen_mislukt': 'Die stap kon niet weggehaald worden.',
  'weekplan.starten_mislukt': 'Die stap kon niet gestart worden.',
  'weekplan.al_ingeschoven': 'Die stap is al een weekdoel geworden.',
  'weekplan.deze_week_al': 'Voor dit doel is deze week al een stap ingeschoven.',
  'weekplan.doel_niet_actief': 'Dit doel loopt niet meer, dus er schuift niets meer in.',
  'weekplan.geen_stap': 'Er staat geen stap meer klaar.',
  'weekplan.te_veel_deze_dag': 'Je hebt vandaag te veel weekdoelen gemaakt. Probeer het morgen weer.',
  'weekplan.niet_ingelogd': 'Log opnieuw in en probeer het nog eens.',
  'weekplan.niet_van_jou': 'Deze stap is niet van jou.',
  'weekplan.lijst_veranderd': 'Het plan is intussen veranderd. Laad het opnieuw.',
  'weekplan.ingeschoven_kop': 'Er staat een nieuw weekdoel klaar',
  'weekplan.ingeschoven_tekst':
    'De volgende stap uit je plan is deze week je weekdoel geworden. Dat verhoogt je puntenplafond met deze week.',
  'weekplan.neem_over': 'Zet het hele plan klaar',
  'weekplan.neem_over_uitleg':
    'De eerste stap wordt je weekdoel voor deze week. De rest komt in je plan te staan en schuift er elke week vanzelf één in.',
  'weekplan.overgenomen': 'Het plan staat klaar. Stap 1 is je weekdoel voor deze week.',
  'validatie.weekplan_leeg': 'Een plan zonder stappen is geen plan.',
  'validatie.weekplan_lang': 'Een plan reikt hoogstens een jaar vooruit.',
  'coach.al_ingevuld': 'Dit had je al ingevuld bij je doel; je kunt het hier bijstellen.',
  'coach.uit_vragenlijst':
    'Dit komt uit je vragenlijst, omgerekend van minuten per dag naar uren per week; je kunt het hier bijstellen.',
  'coach.eerder_genoemd': 'Bij de vragenlijst noemde je: {valkuilen}.',

  // ---------------------------------------------------------------------------
  // Het ritme van een doel — besluit A53, migratie 0140
  // ---------------------------------------------------------------------------
  //
  // ⚠️ De uitleg zegt wat de keuze kóst en niet wat hij is. "Dagelijks" klinkt
  //    als de serieuze optie, en dan kiest iedereen hem — terwijl het de enige is
  //    die zeven momenten per week van je vraagt.
  'ritme.weekly': 'Ik kijk naar de week',
  'ritme.weekly_uitleg':
    'Aan het eind van de week rond je af. Hoe je er komt, is aan jou; er is niets af te vinken.',
  'ritme.times_per_week': 'Een paar keer per week',
  'ritme.times_per_week_uitleg':
    'Je vinkt de dagen af waarop je eraan gewerkt hebt. De week telt zodra je je vloer haalt.',
  'ritme.daily': 'Elke dag',
  'ritme.daily_uitleg':
    'Voor iets wat je dagelijks doet. Vraagt het meest van je, dus kies dit alleen als het echt elke dag is.',
  'ritme.kop': 'Hoe vaak werk je hieraan?',
  'ritme.dagen_gehaald_een': '{gehaald} van {plafond} dag',
  'ritme.dagen_gehaald_meer': '{gehaald} van {plafond} dagen',
  'ritme.dagen_zonder_plafond': '{dagen} afgevinkt. Je vloer is {vloer}.',
  'ritme.vloer_gehaald': 'Je vloer is gehaald. Deze week telt.',
  'ritme.vloer_nog_niet_een': 'Nog 1 dag tot je vloer.',
  'ritme.vloer_nog_niet_meer': 'Nog {aantal} dagen tot je vloer.',
  'ritme.plafond_gehaald': 'Plafond gehaald.',
  'ritme.strook_af': '{datum}: afgevinkt',
  'ritme.strook_open': '{datum}: nog niet afgevinkt',
  'weekstrook.titel': 'Je week',
  'weekstrook.dag': '{datum}: {staat}',
  'weekstrook.dag_vandaag': 'Vandaag, {datum}: {staat}',
  'weekstrook.dag_actief': 'iets gedaan',
  'weekstrook.dag_rustig': 'niets afgevinkt',
  'weekstrook.leeg': 'Hier verschijnt wat je deze week doet.',
  'weekstrook.fout': 'Je week kon niet volledig geladen worden.',
  'tellers.titel': 'Vangnet, reeks en punten',
  'tellers.vangnet': 'Vangnet',
  'tellers.vangnet_uitleg': 'weekpassen, over al je doelen',
  'tellers.vangnet_uitleg_nul': 'nog geen weekpas',
  'tellers.vangnet_uitleg_een': 'weekpas, over al je doelen',
  'tellers.reeks': 'Reeks',
  'tellers.reeks_uitleg': 'weken op rij',
  'tellers.reeks_uitleg_een': 'week',
  'tellers.punten': 'Punten deze week',
  'tellers.punten_uitleg': 'alleen zichtbaar voor jou',
  'tellers.label_vangnet': 'Vangnet: {aantal} weekpassen beschikbaar, verdeeld over je doelen. Een weekpas beschermt je reeks, niet je punten.',
  'tellers.label_vangnet_een': 'Vangnet: 1 weekpas beschikbaar. Een weekpas beschermt je reeks, niet je punten.',
  'tellers.label_vangnet_nul': 'Vangnet: nog geen weekpas. Een weekpas beschermt je reeks, niet je punten.',
  'tellers.label_reeks': 'Reeks: {aantal} weken op rij',
  'tellers.label_reeks_een': 'Reeks: 1 week',
  'tellers.label_punten': 'Punten deze week: {aantal}. Alleen zichtbaar voor jou.',
  'tellers.onbekend': '–',
  'tellers.fout': 'Je tellers konden niet geladen worden. Wat je deze week deed, telt gewoon mee.',
  'tellers.punten_laden': 'Je punten van deze week konden niet geladen worden.',
  'afvinkcirkel.staat_leeg': 'Vloer nog niet gehaald.',
  'afvinkcirkel.staat_vloer': 'Vloer gehaald: je week telt.',
  'afvinkcirkel.staat_plafond': 'Plafond gehaald.',
  'afvinkcirkel.staat_uitgeschakeld': 'Niet beschikbaar.',
  'ritme.vink_af_label': 'Vink vandaag af voor "{titel}"',
  'ritme.maak_ongedaan_label': 'Maak de afvinking van vandaag ongedaan voor "{titel}"',
  'ritme.afvinken_mislukt': 'Dat afvinken lukte niet.',
  'ritme.dag_niet_begonnen': 'Deze dag is nog niet begonnen.',
  'ritme.buiten_de_week': 'Die dag hoort niet bij deze week.',
  'ritme.onder_de_vloer': 'Deze week haalt de vloer nog niet, dus er valt nog niets af te ronden.',
  'ritme.te_veel_deze_dag': 'Je hebt vandaag te veel afgevinkt. Probeer het morgen weer.',
  // ---------------------------------------------------------------------------
  // Het klassement en de teller — QS8-254, besluit A54
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **Geen enkele zin hier noemt een minpunt, een gemiste week of een laatste
  //    plaats.** Dat is niet alleen toon: de RPC's uit 0141 hebben geen kolom
  //    voor een delta en geen kolom voor een datum, dus er valt hier ook niets
  //    over te zeggen. Als je merkt dat je zo'n zin nodig hebt, is er iets aan
  //    de database veranderd en niet aan de copy.
  //
  // ⚠️ **De teller zwijgt bij nul.** "Samen 0 weken afgerond" is een
  //    tegenslagbericht met een vrolijke kop erop — dezelfde afweging die de
  //    seizoensrecap in 0112 maakte, en om precies dezelfde reden.
  'klassement.kop': 'Het klassement',
  'klassement.uitleg':
    'De punten die ieder in deze groep verdiend heeft. Een gemiste week kost hier geen punten.',
  // QS8-959 (0377): erin staat wie ja zei, vanaf dat ja. `jij_niet` is de zin van besluit MC4 en gaat alleen over de lezer zelf.
  'klassement.uitleg_ja':
    'Punten uit deze groep van wie ze deelt, geteld vanaf het moment van delen. Een gemiste week kost hier geen punten.',
  'klassement.jij_niet': 'Jij staat er niet in, want je deelt dit niet met de groep.',
  'klassement.niemand':
    'Het klassement staat aan, maar er staat nog niemand in. Wie zegt dat de groep meer mag zien, komt erin met de punten vanaf dat moment.',
  'klassement.vindbaar': 'Een groep die vindbaar is of was, of die iemand vanaf een profiel uitnodigde, kan geen klassement hebben.',
  'klassement.punten_een': '1 punt',
  'klassement.punten_meer': '{n} punten',
  'klassement.rij_label': 'Plek {positie}: {naam}, {punten}',
  // ⚠️ QS8-666 (3b-2): de uitnodigingskaart voor een beheerder. Belooft niet meer dan besluit 2: alleen "een gemiste week komt
  //    er nooit in voor". De punten van vóór vandaag staan in het bevestigingsblad van de schakelaar, niet hier.
  'klassement.uitnodiging_titel': 'Een klassement voor deze groep',
  'klassement.uitnodiging_tekst':
    'Het klassement staat uit. Zet je het aan, dan zien leden een lijst met punten uit deze groep. Een gemiste week komt er nooit in voor.',
  'klassement.uitnodiging_knop': 'Zet het klassement aan',
  // ⚠️ QS8-666 (A57b, 3c-ui): het scherm "Alle klassementen". Niets over verlies, dalen of laatste plaats, en geen tekst over een gemiste week: dat staat
  //    in de bevestiging van de schakelaar en op de groepspagina, niet hier.
  'klassementen.titel': 'Alle klassementen',
  'klassementen.uitleg': 'Per groep de bovenste vijf en jouw plek.',
  'klassementen.filter_label': 'Toon',
  'klassementen.filter_alle': 'Alle ({n})',
  'klassementen.jij': 'jij',
  'klassementen.rij_label_jij': 'Plek {positie}: {naam} (jij), {punten}',
  'klassementen.alle_leden': 'Alle {n} op de lijst',
  // ⚠️ QS8-851: de lege staat belooft niets. Een teamgroep en een automatisch samengestelde groep krijgen nooit een klassement (CHECK's
  //    `groups_team_geen_klassement` en `groups_automatisch_geen_klassement`); voor de rest zegt hij wie het aanzet en waar.
  'klassementen.leeg_titel': 'Geen klassement om te tonen',
  'klassementen.leeg_tekst':
    'Een beheerder van een groep kan het klassement aanzetten op de pagina van die groep. Erin staat wie zegt dat de groep meer mag zien. Een groep van een organisatie, een groep die automatisch is samengesteld en een groep die ooit vindbaar was, hebben nooit een klassement.',
  'klassementen.naar_groepen': 'Naar je groepen',
  'klassementen.laden_mislukt': 'De klassementen konden niet geladen worden.',
  'klassementen.meer_groepen': 'Meer groepen laden',
  'klassementen.meer_mislukt': 'Meer groepen laden lukte niet.',
  // QS8-784: wegklikken per beheerder. "Niet meer tonen" en geen "sluiten": hij blijft weg tot het klassement aan en
  //    weer uit is gezet, en dat zegt de toelichting eronder.
  'klassement.uitnodiging_weg_knop': 'Niet meer tonen',
  'klassement.uitnodiging_weg_uitleg': 'Alleen voor jou. Zet iemand het klassement aan en weer uit, dan komt deze kaart terug.',
  'klassement.uitnodiging_weg_mislukt': 'De kaart kon niet weggeklikt worden. Probeer het opnieuw.',
  'klassement.leeg': 'Er staan hier nog geen punten. De eerste afgeronde week zet hem in gang.',
  'klassement.van_totaal': '{getoond} van {totaal} op de lijst',
  'klassement.laden_mislukt': 'Het klassement kon niet geladen worden.',
  'klassement.teller_mislukt': 'De teller kon niet geladen worden.',
  // De schakelaar in Groepsbeheer en zijn weigerredenen — QS8-666 (A57, 0336).
  'klassement.beheer_titel': 'Klassement',
  'klassement.beheer_aan': 'Staat aan. Leden zien een lijst met punten uit deze groep.',
  'klassement.beheer_uit': 'Staat uit. Leden zien geen punten van elkaar.',
  'klassement.beheer_label': 'Klassement',
  'klassement.melding_aan': 'Het klassement staat nu aan.',
  'klassement.melding_uit': 'Het klassement staat nu uit.',
  'klassement.niet_bevestigd': 'Bevestig eerst dat je dit wilt.',
  'klassement.teamgroep': 'Een groep van een organisatie heeft nooit een klassement.',
  'klassement.automatisch': 'Een groep die automatisch is samengesteld heeft nooit een klassement.',
  'klassement.gearchiveerd': 'Deze groep is gearchiveerd. Daar valt niets meer aan te veranderen.',
  'klassement.ongewijzigd': 'Het klassement stond al zo.',
  'klassement.onbekend': 'Deze groep bestaat niet meer.',

  // De schakelaar "goedkeuring door een buddy" — QS8-926 (B66), RPC uit 0387.
  'goedkeuring.beheer_titel': 'Bevestiging door een buddy',
  'goedkeuring.beheer_label': 'Bevestiging door een buddy',
  'goedkeuring.beheer_aan': 'Staat aan. Een afgeronde week telt zodra een buddy hem bevestigt.',
  'goedkeuring.beheer_uit': 'Staat uit. Een week die je zelf afrondt telt meteen.',
  'goedkeuring.melding_aan': 'Bevestiging door een buddy staat nu aan.',
  'goedkeuring.melding_uit': 'Bevestiging door een buddy staat nu uit.',
  'goedkeuring.telt_meteen': 'Telt meteen: je groep vraagt geen bevestiging door een buddy.',
  'goedkeuring.zelf_bevestigd': '{wat}: telt meteen',
  'goedkeuring.niet_bevestigd': 'Bevestig eerst dat je dit wilt.',
  'goedkeuring.teamgroep': 'Een groep van een organisatie vraagt altijd bevestiging door een buddy.',
  'goedkeuring.automatisch': 'Een groep die automatisch is samengesteld vraagt altijd bevestiging door een buddy.',
  'goedkeuring.gearchiveerd': 'Deze groep is gearchiveerd. Daar valt niets meer aan te veranderen.',
  'goedkeuring.ongewijzigd': 'Dat stond al zo.',
  'goedkeuring.onbekend': 'Deze groep bestaat niet meer.',
  'goedkeuring.vindbaar':
    'Een groep die te vinden is voor onbekenden vraagt altijd bevestiging door een buddy. Zet eerst het vindbaar zijn uit.',
  'goedkeuring.met_onbekenden':
    'Er kunnen mensen in deze groep zitten die elkaar niet kennen. Daarom vraagt ze altijd bevestiging door een buddy.',
  'goedkeuring.straf_loopt':
    'Iemand in deze groep heeft een afspraak of belofte lopen die op bevestiging door een buddy rekent. Zolang die loopt, blijft bevestigen aan.',
  'goedkeuring.straf_zonder_goedkeuring':
    'Een afspraak of belofte past niet bij een groep waar een voltooiing geen bevestiging door een buddy vraagt.',
  // De groepsuitdaging (QS8-935). ⚠️ Nooit een woord voor wat niet gelukt is (domeinregel 7); de vaste zin zegt dat de app niets afdwingt.
  'uitdaging.kop': 'Uitdaging',
  'uitdaging.laden': 'Uitdaging laden',
  'uitdaging.laden_mislukt': 'De uitdaging kon niet geladen worden.',
  'uitdaging.begint_morgen': 'Begint morgen',
  'uitdaging.begint_over': 'Begint over {n} dagen',
  'uitdaging.laatste_dag': 'Vandaag is de laatste dag',
  'uitdaging.nog_dagen': 'Nog {n} dagen',
  'uitdaging.week_van': 'Week {week} van {weken}. Loopt tot en met {datum}.',
  'uitdaging.van_tot': 'Van {van} tot en met {tot}.',
  'uitdaging.voorbij': 'De uitdaging is voorbij',
  'uitdaging.uitslag_volgt': 'Weekdoelen die nog op bevestiging wachten tellen mee. Vanaf {datum} staat de uitslag hier.',
  'uitdaging.afgerond': 'De uitdaging is afgerond',
  'uitdaging.uitslag_een': 'Samen 1 weekdoel gehaald',
  'uitdaging.uitslag_meer': 'Samen {n} weekdoelen gehaald',
  'uitdaging.liep': 'Jullie uitdaging liep van {van} tot en met {tot}.',
  'uitdaging.afspraak': 'Jullie afspraak',
  'uitdaging.geschreven_door': 'Geschreven door {naam}',
  'uitdaging.melden_knop': 'Afspraak melden',
  'uitdaging.meld_uitleg': 'Je melding gaat naar een andere beheerder van deze groep. Is er niemand anders die hem kan beoordelen, dan komt hij bij ons terecht. Er is nog geen team dat meldingen beoordeelt, dus we zeggen niet dat dat gebeurt. De schrijver ziet nooit dat je dit gedaan hebt.',
  'uitdaging.meld_toelichting_hint': 'Optioneel. Wat je hier schrijft, leest wie de melding beoordeelt.',
  'uitdaging.gemeld': 'Je melding staat er. De schrijver ziet nooit dat je dit gedaan hebt.',
  'uitdaging.vaste_zin': 'Dit is een afspraak van jullie groep. De app houdt niets bij en dwingt niets af. Zet er geen geldbedrag in.',
  'uitdaging.beheer_uitleg': 'Een periode van 4 tot 13 weken met een aftelling boven de groep. Aan het eind staat er één getal: hoeveel weekdoelen jullie samen haalden, zonder namen.',
  'uitdaging.wanneer': 'Wanneer begint hij?',
  'uitdaging.volgende_week': 'Volgende groepsweek ({datum})',
  'uitdaging.deze_week': 'Deze groepsweek (sinds {datum})',
  'uitdaging.hoe_lang': 'Hoe lang duurt hij?',
  'uitdaging.n_weken': '{n} weken',
  'uitdaging.regels_label': 'Jullie afspraak (mag leeg blijven)',
  'uitdaging.regels_hint': 'Bijvoorbeeld: wie meedoet, plant elke week één weekdoel. Iedereen in de groep leest dit.',
  'uitdaging.start_knop': 'Uitdaging starten',
  'uitdaging.stop_knop': 'Uitdaging stoppen',
  'uitdaging.staat_vast': 'De datums en de afspraak staan vast. Stoppen kan wel.',
  'uitdaging.gestart': 'De uitdaging staat boven de groep.',
  'uitdaging.gestopt': 'De uitdaging is gestopt.',
  'uitdaging.teamgroep': 'Een groep van een organisatie heeft geen uitdaging.',
  'uitdaging.automatisch': 'Een groep die automatisch is samengesteld heeft geen uitdaging.',
  'uitdaging.duur_ongeldig': 'Kies een lengte van 4 tot 13 weken.',
  'uitdaging.regels_ongeldig': 'De afspraak mag hoogstens 280 tekens en tien regeleinden hebben, zonder onzichtbare tekens.',
  'uitdaging.start_ongeldig': 'De groepsweek is intussen gewisseld. Open dit scherm opnieuw en kies nog eens.',
  'uitdaging.loopt_al': 'Er loopt al een uitdaging, of de vorige eindigde in deze groepsweek. Kies de volgende groepsweek.',
  'uitdaging.loopt_niet': 'Er loopt geen uitdaging meer.',
  'uitdaging.al_voorbij': 'De uitdaging is al voorbij. De uitslag blijft staan.',

  // De heldenlijst van een open groep — QS8-493, RPC uit 0268/0279.
  // ⚠⚠ **De kop noemt de held en niet de persoon**, want de rij doet dat ook.
  //    Met de naam voorop las "Wie er langs is geweest → Anna" als het
  //    tegendeel van wat er bedoeld is. Gevonden in de gebruikersreview.
  // ⚠️ **"zeven dagen" en niet "de afgelopen week".** Het venster van de RPC is
  //    rollend en op UTC; het volgt noch je eigen week-startdag noch de
  //    huddledag. "Week" is in deze app een geladen woord (domeinregel 1).
  // ⚠️ De uitleg begint niet met dezelfde bijzin als `klassement.uitleg`. Twee
  //    kaarten onder elkaar die allebei met "Jullie hebben afgesproken open te
  //    zijn" beginnen, lezen als een sjabloon.
  'groepstaken.titel': 'Gedeelde to-do\'s',
  'groepstaken.uitleg': 'Hier staat alleen wat iemand zelf met deze groep deelt.',
  'groepstaken.jij': 'Jij',
  'groepstaken.oud_lid': 'Een oud-lid',
  'groepstaken.van_klaar': '{naam} · Klaar',
  'groepstaken.alles': 'Alles bekijken',
  'groepstaken.meer_laden': 'Meer laden',
  'groepstaken.leeg_titel': 'Nog niets gedeeld',
  'groepstaken.leeg_tekst': 'Deel een to-do met deze groep vanaf To-do, dan staat hij hier.',
  'groepstaken.leeg_team_titel': 'Hier staan geen to-do\'s',
  'groepstaken.leeg_team_tekst': 'Je eigen to-do\'s staan bij To-do.',
  'groepstaken.laden_mislukt': 'De gedeelde to-do\'s laden lukte niet.',
  'groepshelden.kop': 'Welke held er langskwam',
  'groepshelden.uitleg':
    'In deze groep zie je van elkaar welke held er de afgelopen zeven dagen langskwam.',
  'groepshelden.rij': 'Bij {naam} kwam {held} langs',
  'groepshelden.leeg': 'Deze zeven dagen kwam er bij niemand een held langs.',
  'groepshelden.laden_mislukt': 'De heldenlijst kon niet geladen worden.',

  'teller.weken_een': '1 week afgerond',
  'teller.weken_meer': '{n} weken afgerond',
  'teller.mijlpalen_een': '1 mijlpaal gehaald',
  'teller.mijlpalen_meer': '{n} mijlpalen gehaald',

  'groepskaart.kop': 'Jouw groep',
  'groepskaart.nog_niets': 'Jullie eerste afgeronde week komt hier te staan.',
  'groepskaart.nog_geen_weken': 'Nog geen week afgerond',
  'groepskaart.leden_een': '1 lid',
  'groepskaart.leden_meer': '{n} leden',
  'groepskaart.alleen': 'Een groep wordt leuker met een buddy. Nodig iemand uit om samen te beginnen.',
  'groepskaart.uitnodigen_uit': 'Uitnodigen staat nu uit voor deze groep.',
  'groepskaart.uitnodigen': 'Nodig iemand uit',
  'groepskaart.a11y': 'Jouw groep: {teller}. {leden}.',
  'groepskaart.a11y_teller_weg': 'Jouw groep: de teller kon niet geladen worden. {leden}.',

  // ---------------------------------------------------------------------------
  // Het persoonlijke overzicht — QS8-256
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **Geen enkele zin hier noemt een gemiste week als verwijt.** Dit scherm
  //    toont je eigen terugblik, en CLAUDE.md staat dat toe ("eigen tegenvallers
  //    zijn privé zichtbaar voor jezelf") — maar de toon van domeinregel 7 geldt
  //    ook voor tekst die alleen jij leest. "Niet afgerond" en niet "gemist".
  'overzicht.titel': 'Je overzicht',
  'overzicht.eyebrow': 'De afgelopen twaalf weken',
  'overzicht.open': 'Bekijk je overzicht',
  'overzicht.laden_mislukt': 'Je overzicht kon niet geladen worden.',

  'overzicht.weken_kop': 'Twaalf weken',
  'overzicht.weken_leeg': 'Zodra je je eerste week afrondt, komt hij hier te staan.',
  'overzicht.week_label': 'Week van {datum}: {stand}',
  'weekstand.plafond': 'plafond gehaald',
  'weekstand.vloer': 'vloer gehaald: deze week telt',
  'weekstand.ingediend': 'ingediend, wacht op je buddy',
  'weekstand.gemist': 'niet afgerond',
  'weekstand.leeg': 'geen weekdoel',

  'overzicht.kalender_kop': 'Je dagen',
  'overzicht.kalender_uitleg': 'Alleen de doelen waar je meerdere keren per week aan werkt.',
  'overzicht.kalender_leeg': 'Nog geen dagen afgevinkt.',
  'overzicht.dag_label': '{datum}: {aantal} afgevinkt',
  'overzicht.dag_leeg_label': '{datum}: niets afgevinkt',

  'overzicht.reeks_kop': 'Je langste reeks',
  'overzicht.reeks_weken': '{n} weken',
  'overzicht.reeks_week': '1 week',
  'overzicht.reeks_nu': 'Nu {n}',
  'overzicht.punten_kop': 'Je punten',
  'overzicht.punten_prive': 'Alleen jij ziet dit getal.',

  'overzicht.gebieden_kop': 'Waar je doelen over gaan',
  'overzicht.gebieden_leeg': 'Je hebt nog geen doelen.',
  'overzicht.gebied_label': '{gebied}: {aantal}',

  'overzicht.groep_kop': 'Je groepen',
  'overzicht.groep_uitleg': 'De stand van een groep staat op het groepsscherm zelf. Daar weet de app om welke groep het gaat.',
  'overzicht.groep_open': 'Naar je groepen',

  // ---------------------------------------------------------------------------
  // De korte vragenlijst — QS8-257, besluit A56
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **Vraag 4 gaat over eerdere mislukking en de toon moet dat dragen.** Niet
  //    "wat doe jij fout" maar "wat laat gewoontes normaal gesproken stuklopen" —
  //    het onderwerp is de gewoonte en niet de persoon. Domeinregel 7 gaat over
  //    wat de groep ziet; deze zin ziet alleen de gebruiker zelf, en juist daar
  //    telt de toon.
  'vragenlijst.titel': 'Een paar korte vragen',
  'vragenlijst.eyebrow': 'Zodat de app je kent',
  'vragenlijst.overslaan': 'Naar het overzicht',
  'vragenlijst.volgende': 'Volgende',
  'vragenlijst.vorige': 'Terug',
  'vragenlijst.alles_overslaan': 'Alles overslaan kan ook. Je verliest er niets mee en je kunt het later invullen.',

  'vragenlijst.focus.vraag': 'Waar wil je je op richten?',
  'vragenlijst.focus.toelichting': 'Kies er hoogstens drie. Ze sturen wat de app je voorstelt en waar je groepen vindt.',
  'vragenlijst.focus.vol': 'Je hebt er drie. Tik er een uit om te wisselen.',

  'vragenlijst.tijd.vraag': 'Hoeveel tijd kun je eerlijk geven?',
  'vragenlijst.tijd.toelichting': 'Op een gewone dag, niet je beste dag.',
  'vragenlijst.minuten.5': '5 minuten',
  'vragenlijst.minuten.15': '15 minuten',
  'vragenlijst.minuten.30': '30 minuten',
  'vragenlijst.minuten.60': 'Een uur of meer',
  'vragenlijst.uren_per_week': 'Dat is ongeveer {uren} uur per week. Dat vullen we straks voor je in, en je kunt het wijzigen.',

  'vragenlijst.moment.vraag': 'Wanneer ga je het echt doen?',
  'vragenlijst.moment.toelichting': 'Een vast moment houdt het vol; een vage bedoeling niet.',
  'vragenlijst.moment.morning': "'s Ochtends",
  'vragenlijst.moment.workday': 'Ergens op de werkdag',
  'vragenlijst.moment.evening': "'s Avonds",
  'vragenlijst.moment.varies': 'Dat wisselt sterk',

  'vragenlijst.valkuil.vraag': 'Wat laat jouw gewoontes normaal gesproken stuklopen?',
  'vragenlijst.valkuil.toelichting': 'Vink er zoveel aan als kloppen. Hier is de app voor gebouwd.',
  'valkuil.forget': 'Ik vergeet het gewoon',
  'valkuil.forget.antwoord': 'Daar is de dagelijkse herinnering voor: één rustig zetje, alleen als je die dag nog niets deed. Je zet hem aan op je profiel.',
  'valkuil.motivation_drops': 'Motivatie zakt na week één',
  'valkuil.motivation_drops.antwoord': 'Daar is de weekpas voor: een gemiste week kost je je reeks niet. En je vloer zorgt dat een matige week nog steeds telt.',
  'valkuil.all_or_nothing': 'Alles of niets: één dag mis en ik stop',
  'valkuil.all_or_nothing.antwoord': 'Daarom heeft elk weekdoel een vloer naast zijn plafond. Vloer gehaald betekent dat de week telt: dezelfde reeks, dezelfde bevestiging.',
  'valkuil.nobody_notices': 'Niemand merkt het als ik stop',
  'valkuil.nobody_notices.antwoord': 'Je week wordt door een buddy bevestigd, niet door jezelf. Dat is waar deze app om draait.',
  'valkuil.life_chaotic': 'Mijn leven wordt soms chaotisch',
  'valkuil.life_chaotic.antwoord': 'Dan zet je een adempauze. Je reeks blijft staan. Je groep ziet het alleen als die meer van je mag zien, of als je het zelf vertelt.',
  'valkuil.bekijk': 'Laat zien',

  'vragenlijst.samenvatting.kop': 'Dit heb je me verteld',
  'vragenlijst.samenvatting.uitleg': 'Tik een antwoord aan om het hier te wijzigen.',
  'vragenlijst.samenvatting.leeg': 'Je hebt alles overgeslagen. Dat mag, en je kunt het later alsnog invullen.',
  'vragenlijst.samenvatting.niets': 'Overgeslagen',
  'vragenlijst.samenvatting.bewaren': 'Bewaren en verder',
  'vragenlijst.samenvatting.dit_helpt': 'Wat de app hiermee doet',

  'validatie.focus_te_veel': 'Kies er hoogstens drie.',


  // ---------------------------------------------------------------------------
  // Groepen ontdekken — QS8-231, migratie 0144
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **De toon van dit scherm is de helft van het issue.** Wie hier komt, kent
  //    niemand. Elke zin die belooft dat het wel goed komt, is een zin die
  //    teleurstelt als een beheerder niet reageert — en een aanvraag die
  //    nergens op antwoord krijgt is de eerste ervaring van een nieuwe
  //    gebruiker. De teksten zeggen daarom wat er gebeurt en niet wat er hoort
  //    te gebeuren.
  //
  // ⚠️ **En geen enkele zin hier zegt iets over een persoon.** Wat een
  //    buitenstaander te zien krijgt, staat in de kolomlijst van
  //    `ontdek_groepen()` — niet in dit bestand. Deze teksten mogen die grens
  //    beschrijven maar nooit verruimen.

  'ontdek.titel': 'Een groep vinden',
  'ontdek.eyebrow': 'Zoeken',
  'ontdek.uitleg':
    'Dit zijn groepen die zich hebben laten vinden. Je ziet waar ze het over hebben en hoeveel mensen erin zitten. Meer laat een groep aan iemand van buiten niet zien.',
  'ontdek.filter_categorie': 'Waar gaat het over',
  'ontdek.filter_taal': 'Taal',
  'ontdek.alles': 'Alles',
  'ontdek.laden_mislukt': 'De groepen konden niet geladen worden.',
  'ontdek.leeg_titel': 'Nog geen groep gevonden',
  'ontdek.leeg_tekst':
    'Er is nog geen vindbare groep in deze combinatie. Probeer een ander onderwerp of een andere taal. Of begin er zelf een en zet hem open.',
  'ontdek.leden': '{aantal} leden',
  'ontdek.leden_een': '1 lid',
  'ontdek.huddledag': 'Huddle op {dag}',
  'ontdek.meer': 'Meer groepen',
  'ontdek.zelf_beginnen': 'Zelf een groep beginnen',

  'ontdek.aanvragen': 'Vraag lidmaatschap aan',
  'ontdek.bericht_label': 'Stel jezelf voor',
  'ontdek.bericht_hint':
    'Optioneel. Eén of twee zinnen over waar je aan werkt. De beheerder van deze groep ziet je naam en leest dit.',
  'ontdek.versturen': 'Versturen',
  'ontdek.annuleren': 'Laat maar',
  /**
   * ⚠️ **"Verstuurd" en niet "je hoort snel iets".** Er is geen enkele garantie
   *    dat een beheerder antwoordt, en een belofte die de app niet kan nakomen
   *    is erger dan geen belofte. De zin zegt precies wat er gebeurd is.
   */
  'ontdek.verzonden': 'Je aanvraag staat bij de beheerder van deze groep. Of en wanneer die reageert, bepaalt die zelf.',
  'ontdek.over_nog_een': 'Je kunt vandaag nog 1 groep aanschrijven.',
  'ontdek.over_nog_meer': 'Je kunt vandaag nog {aantal} groepen aanschrijven.',
  'ontdek.over_op': 'Je hebt vandaag tien groepen aangeschreven. Morgen kan het weer.',

  'ontdek.te_veel_aanvragen': 'Je hebt vandaag tien groepen aangeschreven. Morgen kan het weer.',
  'ontdek.al_lid': 'Je zit al in deze groep.',
  'ontdek.niet_open': 'Deze groep is niet meer te vinden. Misschien heeft de beheerder hem net verborgen.',
  'ontdek.geen_beheerder': 'Alleen een beheerder van deze groep kan dit doen.',
  'ontdek.niet_bevestigd': 'Deze wijziging is niet bevestigd.',
  'ontdek.niet_beschermd':
    'Een open groep kan niet vindbaar zijn: dan zouden onbekenden elkaars tegenslag zien. Bescherm de groep eerst.',
  'ontdek.geen_categorie': 'Kies eerst waar deze groep over gaat. Zonder onderwerp is hij niet te vinden.',
  'ontdek.goedkeuring_uit': 'Een groep die te vinden is vraagt altijd bevestiging door een buddy. Zet die eerst weer aan.',
  'ontdek.al_beslist': 'Over deze aanvraag is al beslist.',
  'ontdek.ongewijzigd': 'Dat stond al zo.',
  'ontdek.mislukt': 'Dat lukte niet. Probeer het opnieuw.',
  'ontdek.verzoeken_mislukt': 'De aanvragen konden niet geladen worden.',
  'ontdek.onbekend_lid': 'Iemand',
  // Intrekken — QS8-1028, besluit Quinten 23-12-2026. ⚠️ Tekst wacht nog op Quintens akkoord (MC).
  'ontdek.intrekken': 'Aanvraag intrekken',
  'ontdek.intrekken_vraag':
    'De beheerder ziet je naam en je bericht dan niet meer. Je kunt later opnieuw aanvragen; dat telt als een nieuwe aanvraag.',
  'ontdek.intrekken_ja': 'Ja, trek in',
  'ontdek.ingetrokken': 'Je aanvraag is ingetrokken. De beheerder ziet je naam niet meer.',
  'ontdek.niet_meer_open': 'Deze aanvraag staat niet meer open. Misschien heeft de beheerder al beslist.',
  'ontdek.aanvrager_zonder_naam': 'Deze persoon heeft nog geen naam. Aannemen kan zodra die er is.',

  // De kant van de beheerder
  'ontdek.beheer_titel': 'Gevonden worden',
  'ontdek.beheer_aan': 'Deze groep is te vinden voor mensen die je nog niet kent.',
  'ontdek.beheer_uit': 'Deze groep is alleen te bereiken met een uitnodigingslink.',
  'ontdek.beheer_uitleg':
    'Wie zoekt ziet de naam, het onderwerp, de omschrijving, de voertaal, de huddledag en het aantal leden. Niet wie erin zitten, niet de doelen, niet de chat, niet De Ketting en niet iemands reeks.',
  'ontdek.beheer_moet_beschermd_zijn':
    'Alleen een beschermde groep kan vindbaar zijn. In een open groep zien leden elkaars tegenslag, en dat gaat een vreemde niet aan.',
  'ontdek.beheer_aanzetten': 'Maak deze groep vindbaar',
  'ontdek.beheer_uitzetten': 'Haal hem uit de zoeklijst',
  'ontdek.melding_ontdekbaar': 'Deze groep is nu te vinden. Je groep heeft er een bericht van gekregen.',
  'ontdek.melding_verborgen': 'Deze groep staat niet meer in de zoeklijst.',

  'ontdek.categorie_label': 'Waar gaat deze groep over',
  'ontdek.categorie_hint': 'Dit is waarop mensen je groep kunnen vinden.',
  'ontdek.omschrijving_label': 'Omschrijving',
  'ontdek.omschrijving_hint': 'Eén of twee zinnen. Dit is het enige wat een vreemde over jullie leest.',
  'ontdek.voertaal_label': 'Voertaal',
  'ontdek.voertaal_hint': 'Waarin praten jullie met elkaar? Dit verandert niets aan de taal van de app.',
  'ontdek.geen_keuze': 'Niet gekozen',

  'ontdek.verzoeken_titel': 'Aanvragen',
  'ontdek.verzoeken_leeg': 'Er staan nu geen aanvragen open.',
  'ontdek.verzoeken_uitleg':
    'Wie je aanneemt komt in de groep en ziet vanaf dat moment alles wat een lid ziet. Wie je afwijst krijgt daar geen bericht van, en de groep ook niet.',
  'ontdek.aannemen': 'Aannemen',
  'ontdek.afwijzen': 'Afwijzen',
  'ontdek.aangenomen': 'Aangenomen.',
  'ontdek.afgewezen': 'Afgewezen.',
  'ontdek.eerder_lid': 'Was eerder lid van deze groep.',
  'ontdek.eerder_verwijderd': 'Was eerder lid van deze groep en is op {datum} uit de groep gezet.',
  'ontdek.eerder_vertrokken': 'Was eerder lid van deze groep en is op {datum} zelf vertrokken.',
  'ontdek.zonder_bericht': 'Zonder bericht',

  // Buddy's zoeken via de wachtrij — QS8-233, migraties 0299 en 0300.
  'buddyzoek.titel': 'Buddy\u2019s zoeken',
  'buddyzoek.uitleg':
    'We zoeken mensen met een doel in dezelfde categorie, een vergelijkbare streefdatum en dezelfde week-startdag. Zodra er genoeg zijn, maken we samen een groep.',
  'buddyzoek.knop': 'Zoek buddy\u2019s voor mij',
  'buddyzoek.leeg': 'Je zoekt nu geen buddy\u2019s.',

  'buddyzoek.bevestig_titel': 'Voordat we gaan zoeken',
  'buddyzoek.bevestig_onbekenden':
    'Je komt in een groep met mensen die je niet kent. Zij zien je naam, je profielfoto, de titel \u00e9n de notitie van dit doel, je streefdatum en de weekdoelen eronder.',
  'buddyzoek.bevestig_bescherming':
    'Zo\u2019n groep is altijd beschermd: een gemiste week of een achterstand van jou is er nooit te zien. Je huidige reeks ziet de groep wel, en die kan dus ook op nul staan.',
  'buddyzoek.bevestig_lopende_week':
    'Let op: zodra je gekoppeld bent, telt de week die nu loopt mee. Haal je die niet, dan kost dat een punt \u2014 ook als je al halverwege was toen je je aanmeldde.',
  'buddyzoek.bevestig_weekstart':
    'We koppelen je alleen aan mensen met dezelfde week-startdag als jij, anders lopen jullie weken uit de pas.',
  'buddyzoek.bevestig_stoppen':
    'Je kunt altijd stoppen met zoeken. Dat kost niets en niemand ziet het.',
  'buddyzoek.bevestig_knop': 'Ja, zoek buddy\u2019s',

  'buddyzoek.wachtend': 'We zoeken buddy\u2019s voor je.',
  'buddyzoek.nog_nodig_een': 'Er is nog \u00e9\u00e9n iemand nodig.',
  'buddyzoek.nog_nodig_meer': 'Er zijn nog {aantal} mensen nodig.',
  // ⚠️ QS8-852: geen tijdsbelofte. `nog_nodig` telt blokkades niet mee (0306), en dat mag hij ook niet: anders verraadt een getal wie wie
  //    geblokkeerd heeft. Dus kan "genoeg" waar zijn zonder dat er ooit een groep met jou komt.
  'buddyzoek.nog_nodig_genoeg': 'Er zijn mogelijk genoeg mensen. We maken een groep zodra het past.',
  'buddyzoek.zoeken_tot': 'We zoeken tot {datum}.',
  'buddyzoek.stop_knop': 'Stop met zoeken',
  'buddyzoek.gekoppeld': 'Je hebt buddy\u2019s. Je doel staat nu in een groep.',
  'buddyzoek.naar_groep': 'Naar de groep',
  'buddyzoek.over_vandaag_een': 'Je kunt vandaag nog 1 keer zoeken.',
  'buddyzoek.over_vandaag_meer': 'Je kunt vandaag nog {aantal} keer zoeken.',

  'buddyzoek.te_veel': 'Je hebt vandaag al vaak gezocht. Probeer het morgen opnieuw.',
  'buddyzoek.niet_gevonden': 'Dit doel bestaat niet of is niet van jou.',
  'buddyzoek.niet_bevestigd': 'Lees eerst wat er gebeurt, en bevestig daarna.',
  'buddyzoek.doel_niet_actief': 'Dit doel loopt niet meer, dus we zoeken er geen buddy\u2019s bij.',
  'buddyzoek.geen_streefdatum':
    'Dit doel heeft nog geen streefdatum. Kies er eerst een: we zoeken buddy\u2019s met een vergelijkbare datum.',
  'buddyzoek.datum_verstreken': 'De streefdatum van dit doel is verstreken. Zet er een nieuwe voordat je buddy\u2019s zoekt.',
  'buddyzoek.te_veel_open': 'Je zoekt al voor drie doelen tegelijk. Stop er eerst \u00e9\u00e9n.',
  'buddyzoek.te_veel_groepen': 'Je zit al in het maximale aantal groepen.',
  'buddyzoek.al_gekoppeld': 'Je bent al gekoppeld. Wil je eruit, dan verlaat je de groep.',
  'buddyzoek.mislukt': 'Dat lukte niet. Probeer het zo nog eens.',

  // Na veertien dagen zonder buddy's — QS8-643, migratie 0306.
  'buddyzoek.verlopen': 'We hebben tot {datum} gezocht en nog geen buddy\u2019s voor je gevonden.',
  'buddyzoek.alternatief_uitleg': 'Deze groepen zoeken leden. Je kunt lidmaatschap aanvragen; de beheerder beslist.',
  'buddyzoek.alternatief_geen_titel': 'Er is nu geen groep die bij dit doel past en leden zoekt.',
  'buddyzoek.alternatief_geen_tekst': 'Je kunt opnieuw zoeken, of zelf rondkijken tussen alle groepen.',
  'buddyzoek.ontdekken_knop': 'Alle groepen bekijken',
  'buddyzoek.opnieuw_knop': 'Zoek opnieuw',

  'voertaal.nl': 'Nederlands',
  'voertaal.en': 'Engels',

  'validatie.groepsomschrijving_lang': 'Hou het bij 280 tekens.',


  // ---------------------------------------------------------------------------
  // Melden en blokkeren — QS8-232, migratie 0145
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **De copy belooft precies wat er gebeurt en geen woord meer.** Er is geen
  //    moderatieproces — dat staat als `phase:v3` op het bord — dus de eerlijke
  //    zin is: de beheerder van deze groep ziet het, en wij kunnen het uitlezen.
  //    "Wordt beoordeeld" terwijl er niemand kijkt, is erger dan geen meldknop:
  //    dan wacht iemand op een uitkomst die nooit komt en doet in de tussentijd
  //    niets anders om zichzelf te helpen.
  //
  // ⚠️ **Geen enkele zin hier bevestigt of ontkent dat iemand geblokkeerd is.**
  //    Er is geen scherm dat "je bent geblokkeerd" zegt, en er is er ook geen dat
  //    "deze persoon heeft jou geblokkeerd" zegt. Zou die zin bestaan, dan is
  //    blokkeren iets wat je je twee keer bedenkt.

  'leden.titel': 'Wie er meedoen',
  'leden.eyebrow': 'Groep',
  'leden.leeg_titel': 'Nog niemand',
  'leden.leeg_tekst': 'Zodra er iemand meedoet, staat die hier.',
  'leden.beheerder': 'Beheerder',
  'leden.jijzelf': 'Dit ben jij.',
  'profiel_ander.titel': 'Profiel',
  'profiel_ander.eyebrow': 'Groepsgenoot',
  'profiel_ander.titel_zelf': 'Je profiel zoals een groepsgenoot het opent',
  'profiel_ander.eyebrow_zelf': 'Jouw profiel',
  'profiel_ander.tabs_label': 'Wat wil je zien?',
  'profiel_ander.tab_voltooiingen': 'Doelen',
  'profiel_ander.tab_groepen': 'Groepen',
  'profiel_ander.tab_statistieken': 'Statistieken',
  'profiel_ander.tab_prestaties': 'Prestaties',
  'profiel_ander.uitleg_ander': 'Je ziet alleen wat in groepen staat die jullie delen.',
  'profiel_ander.uitleg_zelf': 'Dit is wat dit profiel toont, en niet alles wat een groepsgenoot elders in de app kan zien. Elke groep ziet alleen de doelen die in die groep staan; hier staat alles bij elkaar.',
  'profiel_ander.leeg_doelen_titel': 'Nog niets te laten zien',
  'profiel_ander.leeg_doelen_tekst': 'Doelen die in een groep staan die jullie delen, komen hier.',
  'profiel_ander.leeg_groepen_titel': 'Geen gedeelde groepen',
  'profiel_ander.leeg_groepen_tekst': 'Hier staan de groepen waar jullie allebei in zitten.',
  'profiel_ander.niet_beschikbaar_titel': 'Dit profiel is niet te zien',
  'profiel_ander.niet_beschikbaar_tekst': 'Je kunt alleen het profiel zien van mensen met wie je een groep deelt.',
  'profiel_ander.deze_week': 'Deze week',
  'profiel_ander.voltooid': 'Afgerond',
  'profiel_ander.laden_mislukt': 'Laden lukte niet. Probeer het zo nog eens.',
  'profiel_ander.eigen_tab_uitleg': 'Dit staat op een eigen scherm.',
  'profiel_ander.eigen_tab_open': 'Openen',
  'profiel_ander.ingang_knop': 'Bekijk profiel',
  'profiel_ander.ingang_zelf': 'Bekijk je profiel',
  'groepdetail.naar_leden': 'Alle leden',

  'melden.persoon_knop': 'Deze persoon melden',
  'melden.bericht_knop': 'Dit bericht melden',
  'melden.reden_label': 'Wat is er aan de hand?',
  'melden.toelichting_label': 'Toelichting',
  'melden.toelichting_hint': 'Optioneel. Wat je hier schrijft, leest de beheerder van deze groep.',
  'melden.versturen': 'Melding versturen',
  'melden.annuleren': 'Laat maar',

  /**
   * ⚠️ **De belangrijkste twee zinnen van dit issue.** Ze staan zowel vóór het
   *    versturen als erna, want dit is wat iemand moet weten om te beslissen of
   *    hij hier iets aan heeft. Alles wat hier bij zou komen — "we nemen het
   *    serieus", "je hoort van ons" — is een belofte die niemand nakomt.
   */
  'melden.wat_gebeurt_er':
    'Je melding gaat naar de beheerder van deze groep, en wij kunnen hem uitlezen. Er is nog geen team dat meldingen beoordeelt, dus we zeggen niet dat dat gebeurt. Zit je ergens mee waar je nu vanaf wilt, blokkeer die persoon dan ook.',
  'melden.verzonden':
    'Je melding staat er. De beheerder van deze groep kan hem zien; de gemelde persoon niet.',
  'melden.niet_zichtbaar': 'De persoon over wie je meldt, ziet nooit dat je dit gedaan hebt.',

  'melden.reden.harassment': 'Intimidatie of pesten',
  'melden.reden.spam': 'Spam of reclame',
  'melden.reden.inappropriate': 'Ongepaste inhoud',
  'melden.reden.impersonation': 'Doet zich voor als iemand anders',
  'melden.reden.other': 'Iets anders',

  'melden.te_veel': 'Je hebt vandaag twintig meldingen gedaan. Morgen kan het weer.',
  'melden.geen_lid': 'Je zit niet in deze groep.',
  'melden.bericht_weg': 'Dit bericht bestaat niet meer.',
  'melden.afspraak_weg': 'Deze afspraak staat er niet meer.',
  'melden.zin_weg': 'Deze zin staat er niet meer.',
  'melden.onbekend': 'Deze persoon zit niet in deze groep.',
  'melden.jezelf': 'Je kunt jezelf niet melden.',
  'melden.mislukt': 'Dat lukte niet. Probeer het opnieuw.',

  // Blokkeren
  'melden.blokkeer_kort': 'Blokkeren',
  'melden.blokkeer_kort_label': '{naam} blokkeren',
  'melden.blokkeer_klaar': 'Geblokkeerd. Deze persoon komt niet meer bij je in een groep en krijgt daar geen bericht van. Opheffen kan in Instellingen, bij Privacy en groepen.',
  'melden.blokkeer_knop': 'Deze persoon blokkeren',
  'melden.deblokkeer_knop': 'Blokkade opheffen',
  'melden.geblokkeerd_fout': 'De lijst met geblokkeerde mensen laden lukte niet.',
  'melden.geblokkeerd_leeg': 'Je hebt niemand geblokkeerd.',
  'instellingen.meldingen_titel': 'Meldingen en herinneringen',
  'instellingen.installeren_titel': 'App installeren',
  'instellingen.installeren_uitleg': 'GoalBuddies als app op je beginscherm of startmenu.',
  'installeren.uitleg_knop': 'Installeer GoalBuddies als app. Je opent hem dan vanaf je beginscherm of startmenu, zonder adresbalk.',
  'installeren.knop': 'App installeren',
  'installeren.afgebroken': 'Je hebt het installeren afgebroken. Open dit onderdeel later opnieuw om het nog eens te proberen.',
  'installeren.mislukt': 'Installeren is niet gelukt. Probeer het later opnieuw.',
  'installeren.geinstalleerd': 'GoalBuddies staat al als app op dit toestel.',
  'installeren.niet_beschikbaar': 'Je browser biedt op dit moment geen installatie aan. Staat de app al op je toestel, open hem dan vanaf je beginscherm of startmenu.',
  'installeren.ios_titel': 'Zet GoalBuddies op je beginscherm',
  'installeren.ios_stappen': 'Tik op Deel en kies Zet op beginscherm. Open GoalBuddies daarna vanaf je beginscherm.',
  'installeren.ios_sluit': 'Uitleg sluiten',
  'melden.geblokkeerd_titel': 'Geblokkeerd',
  'melden.geblokkeerd_zonder_naam': 'Iemand die je blokkeerde',
  'melden.geblokkeerd_op': 'Geblokkeerd op {datum}',
  'melden.blokkades_mislukt': 'Je blokkades konden niet geladen worden.',
  // ⚠️ Een eigen zin en niet `melden.te_veel`: die noemt twintig meldingen, en
  //    dit gaat over blokkades met een heel ander getal. Zie 0276 en QS8-496.
  'melden.te_veel_blokkades':
    'Je hebt vandaag heel veel mensen geblokkeerd. Morgen kan het weer. Gaat het om iemand die je nu lastigvalt? Meld hem dan; dat kan wel.',
  /**
   * ⚠️ **Deze zin zegt met zoveel woorden wat blokkeren níét doet**, en dat is
   *    het belangrijkste eraan. Wie denkt dat de knop iemand uit zijn groep zet,
   *    drukt hem in en concludeert daarna dat de app stuk is.
   */
  'melden.blokkeer_stil': 'Deze persoon krijgt hier geen bericht van en kan het nergens zien.',
  'melden.geblokkeerd': 'Dit kan niet.',
  'meldingen.laden_mislukt': 'Wat gemeld is, kon niet geladen worden.',
  'meldingen.afhandelen_mislukt': 'Afhandelen lukte niet.',
  'meldingen.niet_van_jou': 'Deze melding is niet van jou om te beoordelen.',
  'meldingen.al_afgehandeld': 'Deze melding is al door iemand afgehandeld.',

  // Het beheerscherm — QS8-586. De lezer van `reports`.
  'meldingen.titel': 'Gemeld',
  'meldingen.ingang_kop': 'Er wacht een melding',
  'meldingen.ingang_tekst': 'Iemand heeft iets gemeld dat jij kunt beoordelen.',
  'meldingen.ingang_knop': 'Bekijk wat gemeld is',
  'meldingen.ingang_storing': 'We konden niet ophalen of er iets voor je klaarstaat.',
  'meldingen.leeg_titel': 'Niets gemeld',
  'meldingen.leeg_tekst':
    'Er staat geen melding open. Komt er een binnen, dan verschijnt hij hier.',
  'meldingen.over': 'Over {naam}',
  'meldingen.in_groep': 'In {groep}',
  'meldingen.gemeld_op': 'Gemeld op {datum}',
  'meldingen.escalatie_afspraak': 'Niemand anders in de groep kan deze melding beoordelen.',
  'meldingen.escalatie':
    'Deze melding gaat over een beheerder van de groep, dus de groep kan hem niet zelf beoordelen.',
  'meldingen.toelichting_kop': 'Toelichting van de melder',
  'meldingen.geen_toelichting': 'De melder heeft geen toelichting meegegeven.',
  'meldingen.bericht_kop': 'Het gemelde bericht',
  'meldingen.afspraak_kop': 'De gemelde afspraak',
  'meldingen.zin_kop': 'De gemelde zin terug',
  'meldingen.vaker': 'Er staan {aantal} meldingen open over deze persoon.',
  'meldingen.melder_onbekend':
    'Wie de melding deed, staat er met opzet niet bij. Je beoordeelt wat er gebeurd is, niet wie het aankaartte.',
  'meldingen.actie_knop': 'Ik heb actie ondernomen',
  'meldingen.geen_actie_knop': 'Hier hoeft niets te gebeuren',
  'meldingen.acties_uitleg':
    'Allebei sluiten de melding, met jouw naam en het moment erbij. Een lid uit de groep zetten of blokkeren doe je op het groepsscherm.',
  'meldingen.meer_laden': 'Meer laden',

  // Een lid verwijderen
  'melden.verwijder_knop': 'Uit de groep zetten',
  'melden.geen_beheerder': 'Alleen een beheerder van deze groep kan dit doen.',
  'melden.niet_bevestigd': 'Deze handeling is niet bevestigd.',
  'melden.al_verwijderd': 'Deze persoon zit al niet meer in de groep.',
  'melden.laatste_beheerder':
    'Dit is de enige beheerder van deze groep. Maak eerst iemand anders beheerder.',
  'melden.verwijderd': 'Dit lid zit niet meer in de groep.',
  'melden.verwijderd_doelen_een': 'Dit lid zit niet meer in de groep. 1 doel is ontkoppeld.',
  'melden.verwijderd_doelen_meer': 'Dit lid zit niet meer in de groep. {aantal} doelen zijn ontkoppeld.',

  'bevestiging.lid_verwijderen.titel': 'Dit lid uit de groep zetten?',
  'bevestiging.lid_verwijderen.uitleg':
    'Deze persoon kan de groep niet meer openen: niet de chat, niet de weekafsluitingen, niet De Ketting. De doelen van deze persoon gaan uit deze groep en een openstaand verzoek om een streefdatum te verschuiven vervalt. Wat deze persoon heeft opgebouwd, blijft bewaard: de punten, de reeks en de voltooiingen. Terugkomen met de uitnodigingslink kan niet. De groep krijgt hier geen bericht van, maar het staat wel in de groepsgeschiedenis.',
  'bevestiging.lid_verwijderen.knop': 'Ja, zet dit lid eruit',

  'bevestiging.persoon_blokkeren.titel': 'Deze persoon blokkeren?',
  'bevestiging.persoon_blokkeren.uitleg':
    'Deze persoon komt hierna niet meer bij je in een groep terecht: niet via een uitnodigingslink, niet via zoeken en niet via het automatisch koppelen. Groepen waar jullie nu samen in zitten veranderen niet: daaraan zou deze persoon merken dat je dit gedaan hebt. Deze persoon krijgt geen bericht en ziet nergens dat jij het was. Wie je blokkeert, kan je nog vinden zolang je vindbaar aan hebt. Zet vindbaar uit als je dat niet wilt. Je kunt de blokkade altijd opheffen.',
  'bevestiging.persoon_blokkeren.knop': 'Ja, blokkeer',

  'validatie.dagen_heel': 'Vul een heel aantal dagen in.',
  'validatie.dagen_bereik': 'Een week heeft zeven dagen.',
  'validatie.vloer_boven_plafond': 'Je vloer kan niet boven je plafond liggen.',

  // ---------------------------------------------------------------------------
  // De zes helden — QS8-469, epic QS8-468
  // ---------------------------------------------------------------------------
  //
  // ⚠️ De naam is eigen IP; de historische figuur staat alleen onder de quote.
  //    Besluit 1 en 3 van 14-09-2026, zie
  //    docs/decisions/2026-09-14-zes-helden-en-de-zeven-besluiten-eronder.md
  //
  // ⚠️ De namen zijn in élke taal gelijk — Strix blijft Strix. Alleen de
  //    ondertitel, de persoonlijkheid en de quotetekst vertalen mee. Dat is geen
  //    vergeten vertaling: een personagenaam vertalen maakt er zes andere
  //    personages van.
  //
  //
  // ⚠️ **De interpunctie van de citaten is aangepast en de tekst niet.** QS8-218
  //    verbiedt het lange gedachtestreepje in app-tekst; waar een origineel er
  //    een had, staat hier een puntkomma of een komma. Dat is een bewuste keuze
  //    van 14-09-2026 en geen slordige overname: de woorden, de volgorde en de
  //    bron kloppen, de streepjes zijn vervangen. Wie een citaat naast zijn bron
  //    legt en verschil ziet, ziet dít verschil.
  // ⚠️ Welke sleutels hier horen te staan, bepaalt `modules/helden`. Een quote
  //    erbij is daar een regel in het rooster, niet hier een sleutel erbij —
  //    `src/modules/helden/quotes.test.ts` wordt rood als die twee uit elkaar
  //    lopen, in beide richtingen.

  'held.strix.naam': 'Strix',
  'held.strix.ondertitel': 'De Wijze',
  'held.strix.persoonlijkheid':
    'Kalm, droog en scherp. Zegt weinig, maar wat hij zegt zet je aan het denken. Geen schouderklopjes. Wel het soort zin waar je een week later nog aan terugdenkt.',
  'held.strix.quote1':
    'Als iets buiten uzelf u pijn doet, is het niet het ding zelf dat u kwelt; het is uw eigen oordeel erover.',
  'held.strix.quote1.bron': 'Marcus Aurelius · Meditations, boek 8.47 · vert. George Long, 1862',
  'held.strix.quote2': 'Beperk uzelf tot het huidige moment.',
  'held.strix.quote2.bron': 'Marcus Aurelius · Meditations, boek 8.36 · vert. George Long, 1862',
  'held.strix.quote3': 'Praat niet langer over hoe een goed mens zou moeten zijn; wees er een.',
  'held.strix.quote3.bron': 'Marcus Aurelius · Meditations, boek 10.16 · vert. George Long, 1862',
  'held.strix.quote4':
    'Begin de ochtend met tegen uzelf te zeggen: ik zal vandaag mensen tegenkomen die zich onwetend gedragen; laat dat mij niet uit balans brengen.',
  'held.strix.quote4.bron': 'Marcus Aurelius · Meditations, vrij naar boek 2.1',

  'held.ignis.naam': 'Ignis',
  'held.ignis.ondertitel': 'De Strijder',
  'held.ignis.persoonlijkheid':
    'Kort, hard, warm vanbinnen. Praat tegen je zoals een coach die in je gelooft ook als je net verloren hebt. Geen medelijden. Wel vuur.',
  'held.ignis.quote1':
    'Ik haatte elke minuut van het trainen, maar ik zei: geef niet op. Lijd nu, en leef de rest van je leven als een kampioen.',
  'held.ignis.quote1.bron': 'Muhammad Ali · Muhammad Ali Center, geverifieerde uitspraken',
  'held.ignis.quote2':
    'Het gevecht wordt gewonnen of verloren ver weg van het publiek, achter de schermen, in de sportschool, op de weg, lang voordat ik onder die lichten dans.',
  'held.ignis.quote2.bron': 'Muhammad Ali · Muhammad Ali Center, geverifieerde uitspraken',
  'held.ignis.quote3':
    'Als mijn geest het kan bedenken en mijn hart het kan geloven, dan kan ik het bereiken.',
  'held.ignis.quote3.bron': 'Muhammad Ali · Muhammad Ali Center, geverifieerde uitspraken',
  'held.ignis.quote4':
    'Alleen wie weet hoe het is om verslagen te worden, kan diep in zijn ziel graven naar die laatste hoeveelheid kracht die nodig is om te winnen wanneer de strijd gelijk opgaat.',
  'held.ignis.quote4.bron': 'Muhammad Ali · Muhammad Ali Center, geverifieerde uitspraken',

  'held.meridian.naam': 'Meridian',
  'held.meridian.ondertitel': 'De Ontdekkingsreiziger',
  'held.meridian.persoonlijkheid':
    'Energiek en ongeduldig in de goede zin. Duwt je net over de rand van je comfortzone en staat al te wapperen vanaf de andere kant.',
  'held.meridian.quote1':
    'Voorbereiding is, zoals ik vaak zeg, terecht tweederde van elk avontuur.',
  'held.meridian.quote1.bron': 'Amelia Earhart · Last Flight, 1937, p. 51',
  'held.meridian.quote2': 'Hoe meer je doet, ziet en voelt, hoe meer je in staat bent te doen.',
  'held.meridian.quote2.bron': 'Amelia Earhart · Soaring Wings, 1939, p. 83',
  'held.meridian.quote3':
    'Bij solovluchten, net als bij andere dingen, is het veel makkelijker om ergens aan te beginnen dan het af te maken.',
  'held.meridian.quote3.bron': 'Amelia Earhart · 20 Hrs., 40 Min., 1928, p. 16',
  'held.meridian.quote4':
    'Vrouwen moeten proberen dingen te doen zoals mannen het geprobeerd hebben. Als ze falen, moet hun falen slechts een uitdaging zijn voor anderen.',
  'held.meridian.quote4.bron': 'Amelia Earhart · Last Flight, 1937',

  'held.forge.naam': 'Forge',
  'held.forge.ondertitel': 'De Bouwer',
  'held.forge.persoonlijkheid':
    'Nuchter en precies. Geen pep talk. Wel de vraag die je nodig had: wat is hier het echte probleem, en hoe bouwen we eromheen?',
  'held.forge.quote1':
    'Zoals ijzer roest van onbruik en stilstaand water verrot, of water bevriest tot ijs, zo verkwijnt ons verstand als het niet gebruikt wordt.',
  'held.forge.quote1.bron':
    'Leonardo da Vinci · Codex Atlanticus 289v, in Richter & Wells, Notebooks',
  'held.forge.quote2':
    'Wie de praktijk liefheeft zonder de theorie, is als een zeeman die aan boord gaat zonder roer of kompas en niet weet waarheen hij reist.',
  'held.forge.quote2.bron':
    'Leonardo da Vinci · The Literary Works of Leonardo da Vinci, 1883',
  'held.forge.quote3': 'Arm is de leerling die zijn meester niet overtreft.',
  'held.forge.quote3.bron':
    'Leonardo da Vinci · Aphorisms, Notebooks · vert. E. MacCurdy, 1938',

  'held.lucerna.naam': 'Lucerna',
  'held.lucerna.ondertitel': 'De Verzorger',
  'held.lucerna.persoonlijkheid':
    'Zacht op de persoon, streng op de excuses. Geeft je rust om op adem te komen én een duidelijke reden om morgen weer te beginnen.',
  'held.lucerna.quote1':
    'Ik dank mijn succes hieraan: ik heb nooit een excuus gegeven of aanvaard.',
  'held.lucerna.quote1.bron':
    'Florence Nightingale · brief aan Miss H. Bonham Carter, 1861',
  'held.lucerna.quote2': 'Wanneer een ramp gebeurt, handel ik; zij verzinnen excuses.',
  'held.lucerna.quote2.bron':
    'Florence Nightingale · brief aan Miss H. Bonham Carter, 1861',
  'held.lucerna.quote3':
    'Gevoelens verspillen zich in woorden; ze zouden allemaal vertaald moeten worden in daden; daden die resultaat opleveren.',
  'held.lucerna.quote3.bron': 'Florence Nightingale · brief aan Mary Clarke, 1844',
  'held.lucerna.quote4':
    'Verplegen is een kunst: en als het een kunst moet zijn, vergt het een even exclusieve toewijding als het werk van een schilder of beeldhouwer.',
  'held.lucerna.quote4.bron': 'Florence Nightingale · Good Words, 1868',

  'held.quip.naam': 'Quip',
  'held.quip.ondertitel': 'De Nar',
  'held.quip.persoonlijkheid':
    'Droge humor, een scheve grijns, altijd een tegendraadse opmerking klaar. Haalt de druk eraf zonder het doel belachelijk te maken.',
  'held.quip.quote1':
    'Moed is weerstand tegen angst, beheersing van angst; niet de afwezigheid van angst.',
  'held.quip.quote1.bron':
    'Mark Twain · Pudd’nhead Wilson’s Calendar, in Following the Equator, 1897',
  'held.quip.quote2':
    'Wanneer je jezelf aan de kant van de meerderheid vindt, is het tijd om stil te staan en na te denken.',
  'held.quip.quote2.bron':
    'Mark Twain · Pudd’nhead Wilson’s Calendar, in Following the Equator, 1897',
  'held.quip.quote3':
    'Gewoonte is gewoonte, en die gooi je niet zomaar het raam uit bij een mens; je lokt haar stap voor stap de trap af.',
  'held.quip.quote3.bron':
    'Mark Twain · Pudd’nhead Wilson’s Calendar, in Following the Equator, 1897',

  // ---------------------------------------------------------------------------
  // De vier heldenvragen — QS8-474, epic QS8-468
  // ---------------------------------------------------------------------------
  //
  // ⚠️ **De opties staan hier in de volgorde van het brondocument en dat is een
  //    besluit.** `HELDVRAAGOPTIES` in `src/modules/helden/quiz.ts` bepaalt de
  //    volgorde op het scherm; deze sleutels dragen alleen de tekst. Elke vraag
  //    noemt alle zes de helden precies één keer, en `quiz.test.ts` toetst dat
  //    in beide richtingen — valt er een held uit een vraag weg, dan scoort hij
  //    structureel lager en ziet niemand dat aan de uitslag.
  //
  // ⚠️ Het brondocument nummert de opties A t/m F. Dat is een scoringshulp en
  //    geen UI-vorm: de letters staan niet in deze teksten en niet op het
  //    scherm.

  'heldvraag.aantrekking.vraag': 'Wat trekt je het meest aan bij een nieuw doel?',
  'heldvraag.aantrekking.toelichting': 'Eén antwoord. Ga af op wat je als eerste denkt.',
  'heldvraag.aantrekking.optie.meridian': 'De eerste sprong wagen',
  'heldvraag.aantrekking.optie.forge': 'Een plan uitstippelen',
  'heldvraag.aantrekking.optie.strix': 'Het einddoel scherp voor ogen houden',
  'heldvraag.aantrekking.optie.ignis': 'Het gewoon aanpakken, winnen of verliezen',
  'heldvraag.aantrekking.optie.lucerna': 'Er iemand bij betrekken',
  'heldvraag.aantrekking.optie.quip': 'Er vooral plezier in houden',

  'heldvraag.tegenslag.vraag': 'Een tegenslag: wat is je eerste reactie?',
  'heldvraag.tegenslag.toelichting': 'Niet wat je zou moeten doen, maar wat je dóét.',
  'heldvraag.tegenslag.optie.ignis': 'Doorzetten, tanden op elkaar',
  'heldvraag.tegenslag.optie.quip': 'Er even bij stilstaan en het relativeren met humor',
  'heldvraag.tegenslag.optie.forge': 'Teruggaan naar de basis en het plan herzien',
  'heldvraag.tegenslag.optie.lucerna': 'Rust nemen en mezelf niet te hard beoordelen',
  'heldvraag.tegenslag.optie.strix': 'Erover nadenken wat dit me leert',
  'heldvraag.tegenslag.optie.meridian': 'Een nieuwe route bedenken',

  'heldvraag.motivatie.vraag': 'Wat motiveert je het meest om door te gaan?',
  'heldvraag.motivatie.toelichting': 'Waar je het op een matige dag nog voor doet.',
  'heldvraag.motivatie.optie.ignis': 'Bewijzen dat het kan',
  'heldvraag.motivatie.optie.meridian': 'Nieuwsgierigheid naar wat er nog meer mogelijk is',
  'heldvraag.motivatie.optie.forge': 'Het gevoel dat ik iets moois bouw',
  'heldvraag.motivatie.optie.strix': 'Innerlijke rust en overzicht',
  'heldvraag.motivatie.optie.lucerna': 'Steun van en voor anderen',
  'heldvraag.motivatie.optie.quip': 'Dat het simpelweg leuk moet blijven',

  'heldvraag.viering.vraag': 'Hoe vier je een overwinning het liefst?',
  'heldvraag.viering.toelichting': 'De laatste vraag. Daarna zie je alles op een rij.',
  'heldvraag.viering.optie.quip': 'Met een grap of een feestje',
  'heldvraag.viering.optie.strix': 'Rustig reflecteren op wat je geleerd hebt',
  'heldvraag.viering.optie.meridian': 'Meteen doorpakken naar het volgende doel',
  'heldvraag.viering.optie.lucerna': 'Delen met wie je gesteund hebben',
  'heldvraag.viering.optie.ignis': 'Trots zijn dat je het gevecht gewonnen hebt',
  'heldvraag.viering.optie.forge': 'Kijken hoe je het systeem verder kunt verbeteren',

  'vragenlijst.held.vraag': 'Je held',
  'vragenlijst.held.kop': 'Wie er met je meeloopt',
  'vragenlijst.held.een':
    'Je antwoorden wijzen naar één held. Die neemt straks het woord bij je check-ins.',
  'vragenlijst.held.gelijk':
    'Je antwoorden wijzen even hard naar {aantal} helden. Kies zelf wie er met je meeloopt.',
  'vragenlijst.held.geen':
    'Je hebt de heldenvragen overgeslagen. Dat mag: je krijgt dan geen vaste held, en de rest van de app werkt gewoon.',
  'vragenlijst.held.gekozen': 'Dit is je held. Tik een andere aan om te wisselen.',
  'vragenlijst.held.blijft':
    'Dit is nu je held. Beantwoord de vier heldenvragen opnieuw om te wisselen.',
  'vragenlijst.held.laadt': 'Even kijken welke held je nu hebt.',
  'vragenlijst.held.fout':
    'Je huidige held kon niet opgehaald worden. Beantwoord de vier vragen om er een te kiezen.',
  'vragenlijst.held.kies_een': 'Kies er een',
  'vragenlijst.held.opslaan_mislukt': 'Je held kon niet bewaard worden. Probeer het zo nog eens.',
  // Hoe wil je je voelen — QS8-733. Alleen voor jezelf; zie migratie 0311.
  'vragenlijst.stap_van': 'Vraag {stap} van {totaal}',
  'vragenlijst.gevoel.vraag': 'Hoe wil je je voelen?',
  'vragenlijst.gevoel.toelichting':
    'Kies wat het beste past, of omschrijf het zelf. Dit blijft van jou: je groep ziet het nooit.',
  'vragenlijst.gevoel.calm': 'Rustig',
  'vragenlijst.gevoel.motivated': 'Gemotiveerd',
  'vragenlijst.gevoel.proud': 'Trots',
  'vragenlijst.gevoel.supported': 'Gesteund',
  'vragenlijst.gevoel.energetic': 'Energiek',
  'vragenlijst.gevoel.focused': 'Gefocust',
  'vragenlijst.gevoel.eigen_label': 'Of in je eigen woorden',
  'vragenlijst.gevoel.eigen_hint':
    'Alleen jij ziet dit, op je profiel bij Dagelijkse herinnering. Het komt nooit in een melding.',
  'vragenlijst.gevoel.eigen_plaatshouder': 'Bijvoorbeeld: stap voor stap',
  'vragenlijst.gevoel.eigen_teller': '{aantal} van {max} tekens',
  'vragenlijst.gevoel.eigen_te_lang': 'Maximaal {max} tekens.',
  'vragenlijst.gevoel.regel': 'Hoe je je wilt voelen',
  'vragenlijst.voorbeeld.vraag': 'Zo ziet je herinnering eruit',
  'vragenlijst.voorbeeld.toelichting':
    'Dit is het zetje dat je krijgt als je meldingen aanzet: één per dag, alleen voor jou, en alleen als je die dag nog niets deed. Je zet meldingen aan of uit op je profiel.',
  'vragenlijst.voorbeeld.a11y': 'Voorbeeld van je herinnering',
  'profiel.motto': 'Hoe je je wilt voelen: {tekst}',
  // Organisaties en teams — QS8-657
  'organisatie.ingang_kop':
    'Organisaties',
  'organisatie.ingang_uitleg':
    'Voor de teams op je werk. Je buddy-groepen blijven er los van.',
  'organisatie.ingang_leeg':
    'Je zit nog in geen enkele organisatie.',
  'organisatie.ingang_storing':
    'Je organisaties konden niet geladen worden.',
  'organisatie.ingang_aanmaken':
    'Organisatie aanmaken',
  'organisatie.ingang_deelnemen':
    'Lid worden met een code',
  'organisatie.eyebrow':
    'Organisatie',
  'organisatie.rol_beheerder':
    'beheerder',
  'organisatie.jouw_rol_beheerder':
    'Je bent beheerder van deze organisatie.',
  'organisatie.jouw_rol_lid':
    'Je bent lid van deze organisatie.',
  'organisatie.nieuw_titel':
    'Organisatie aanmaken',
  'organisatie.naam_label':
    'Naam van de organisatie',
  'organisatie.naam_hint':
    'Zo staat de organisatie bij je collega’s. Je wordt zelf beheerder.',
  'organisatie.naam_teller':
    '{aantal} van {max} tekens',
  'organisatie.nieuw_knop':
    'Organisatie aanmaken',
  'organisatie.naam_leeg':
    'Geef de organisatie een naam.',
  'organisatie.naam_lang':
    'Die naam is te lang. Maximaal 80 tekens.',
  'organisatie.naam_ongeldig':
    'Die naam bevat tekens die niet kunnen. Probeer hem zonder onzichtbare of opmaaktekens.',
  'organisatie.aanmaken_mislukt':
    'De organisatie kon niet worden aangemaakt. Probeer het opnieuw.',
  'organisatie.rate_limited_aanmaken':
    'Je hebt vandaag al drie organisaties aangemaakt. Morgen kan het weer.',
  'organisatie.te_veel':
    'Je zit al in tien organisaties. Verlaat er een om ruimte te maken.',
  'organisatie.naam_ontbreekt': 'Kies eerst een naam. Zonder naam doe je niet mee aan een organisatie.',
  'organisatie.niet_toegelaten':
    'Een organisatie aanmaken kan nog niet. Je komt een organisatie binnen met een uitnodiging of een code.',
  'organisatie.deelnemen_titel':
    'Lid worden van een organisatie',
  'organisatie.code_label':
    'Uitnodigingscode',
  'organisatie.code_hint':
    'De code krijg je van een beheerder van de organisatie.',
  'organisatie.deelnemen_knop':
    'Lid worden',
  'organisatie.deelnemen_mislukt':
    'Lid worden lukte niet. Probeer het zo nog eens.',
  'organisatie.code_ongeldig':
    'Deze code werkt niet. Hij is ingetrokken of hij klopt niet; vraag een beheerder om een nieuwe.',
  'organisatie.rate_limited_deelnemen':
    'Je hebt vandaag te vaak een code geprobeerd. Probeer het morgen opnieuw.',
  'organisatie.niet_gevonden_titel':
    'Organisatie niet gevonden',
  'organisatie.niet_gevonden_tekst':
    'Deze organisatie bestaat niet of je hebt er geen toegang toe.',
  'organisatie.leden_kop':
    'Leden',
  'organisatie.leden_laden':
    'De leden konden niet geladen worden.',
  'organisatie.leden_leeg_titel':
    'Geen leden te tonen',
  'organisatie.leden_leeg_tekst':
    'Er zijn nu geen leden om te laten zien.',
  'organisatie.meer_laden':
    'Meer laden',
  'organisatie.meer_mislukt': 'Meer laden lukte niet. Wat hierboven staat, klopt.',
  'organisatie.acties_label': 'Acties voor {naam}',
  'organisatie.uitzetten_label': '{naam} uit de organisatie zetten',
  'organisatie.uitzetten_knop':
    'Uitzetten',
  'organisatie.uitzetten_titel':
    'Dit lid uitzetten?',
  'organisatie.uitzetten_uitleg':
    '{naam} verliest de toegang tot deze organisatie en kan er niet met de code terugkomen. Om te zorgen dat de oude code ook niet meer werkt, krijgt de organisatie daarna een nieuwe code.',
  'organisatie.uitzetten_bevestig':
    'Ja, zet {naam} uit',
  'organisatie.uitzetten_mislukt':
    'Uitzetten lukte niet. Probeer het opnieuw.',
  'organisatie.benoemen_knop':
    'Beheerder maken',
  'organisatie.benoemen_label': '{naam} beheerder maken',
  'organisatie.benoemen_titel':
    'Dit lid beheerder maken?',
  'organisatie.benoemen_uitleg':
    '{naam} kan daarna hetzelfde als jij: leden uitnodigen en uitzetten, de code beheren en teams aanmaken, en beheert ook elk team van de organisatie. Jij kunt dat daarna niet meer terugdraaien; alleen {naam} kan zelf terugtreden. Van de voortgang van collega’s ziet een beheerder niets meer dan een lid.',
  'organisatie.benoemen_bevestig':
    'Ja, maak beheerder',
  'organisatie.benoemen_mislukt':
    'Beheerder maken lukte niet. Probeer het opnieuw.',
  'organisatie.rate_limited_rollen':
    'Vandaag zijn de rollen in deze organisatie al twintig keer gewijzigd. Morgen kan het weer.',
  'organisatie.eigen_acties_label': 'Acties voor jezelf',
  'organisatie.terugtreden_knop':
    'Terugtreden als beheerder',
  'organisatie.terugtreden_titel':
    'Terugtreden als beheerder?',
  'organisatie.terugtreden_uitleg':
    'Je wordt weer gewoon lid. Je kunt dan geen leden meer uitnodigen of uitzetten, de code niet meer zien, geen teams meer aanmaken en de teams van de organisatie niet meer beheren. Alleen een andere beheerder kan je opnieuw beheerder maken.',
  'organisatie.terugtreden_bevestig':
    'Ja, treed terug',
  'organisatie.terugtreden_mislukt':
    'Terugtreden lukte niet. Probeer het opnieuw.',
  'organisatie.terugtreden_laatste_beheerder':
    'Je bent de enige beheerder, dus terugtreden kan nu niet. Maak eerst een ander lid beheerder met de knop met drie puntjes naast de naam; daarna kun je terugtreden. Is er nog niemand anders, nodig dan eerst een collega uit met de code.',
  'organisatie.teams_kop':
    'Teams',
  'organisatie.teams_laden':
    'De teams konden niet geladen worden.',
  'organisatie.teams_uitleg':
    'Je ziet hier alleen de namen van de teams. Wat er in een team gebeurt, zien alleen de leden van dat team.',
  'organisatie.teams_leeg_titel':
    'Deze organisatie heeft nog geen teams',
  'organisatie.teams_leeg_tekst':
    'Een beheerder kan een team aanmaken.',
  'organisatie.team_nieuw_knop':
    'Team aanmaken',
  'organisatie.team_naam_label':
    'Naam van het team',
  'organisatie.team_naam_hint':
    'Minstens twee tekens, maximaal 60.',
  'organisatie.team_annuleren': 'Annuleren',
  'organisatie.team_opslaan':
    'Aanmaken',
  'organisatie.team_aanmaken_mislukt':
    'Het team kon niet worden aangemaakt. Probeer het opnieuw.',
  'organisatie.team_gemaakt':
    'Het team is aangemaakt.',
  'organisatie.code_kop':
    'Uitnodigingscode',
  'organisatie.code_uitleg':
    'Deel deze code met collega’s zodat ze lid kunnen worden. Alleen beheerders zien hem.',
  'organisatie.code_ingetrokken':
    'De code is ingetrokken. Niemand kan er nu lid mee worden.',
  'organisatie.code_laden':
    'De code kon niet geladen worden.',
  'organisatie.code_leeg_titel':
    'Geen code beschikbaar',
  'organisatie.code_leeg_tekst':
    'Alleen een beheerder kan de code zien.',
  'organisatie.code_vernieuwen_knop':
    'Nieuwe code maken',
  'organisatie.code_vernieuwen_titel':
    'Een nieuwe code maken?',
  'organisatie.code_vernieuwen_uitleg':
    'De huidige code werkt daarna niet meer. Wie hem al heeft, heeft de nieuwe code nodig. Huidige leden blijven lid.',
  'organisatie.code_vernieuwen_bevestig':
    'Ja, nieuwe code',
  'organisatie.code_intrekken_knop':
    'Code intrekken',
  'organisatie.code_intrekken_titel':
    'De code intrekken?',
  'organisatie.code_intrekken_uitleg':
    'Daarna kan niemand meer lid worden met een code, tot je een nieuwe code maakt. Huidige leden blijven lid.',
  'organisatie.code_intrekken_bevestig':
    'Ja, intrekken',
  'organisatie.rate_limited_code':
    'Je hebt vandaag al tien keer de code aangepast. Morgen kan het weer.',
  'organisatie.actie_mislukt':
    'Dat lukte niet. Probeer het opnieuw.',
  'organisatie.niet_toegestaan':
    'Alleen een beheerder van deze organisatie kan dit doen.',
  'organisatie.geen_lid':
    'Je bent geen lid van deze organisatie.',
  'organisatie.verlaten_knop':
    'Organisatie verlaten',
  'organisatie.verlaten_titel':
    'Deze organisatie verlaten?',
  'organisatie.verlaten_uitleg':
    'Je verliest de toegang tot de organisatie en stapt uit haar teams. Met de code kom je er niet meer in terug. Je andere groepen blijven zoals ze zijn.',
  'organisatie.verlaten_bevestig':
    'Ja, verlaten',
  'organisatie.verlaten_mislukt':
    'Verlaten lukte niet. Probeer het opnieuw.',
  // Een organisatie archiveren — QS8-880
  'organisatie.archief_kop':
    'Organisatie archiveren',
  'organisatie.archief_uitleg':
    'Stopt deze organisatie? Dan sluit je haar hiermee af voor iedereen. Er wordt niets gewist.',
  'organisatie.archiveren_knop':
    'Deze organisatie archiveren',
  'organisatie.archiveren_titel':
    '{naam} archiveren?',
  'organisatie.archiveren_uitleg':
    'Dit kun je niet terugdraaien. Daarna gebeurt dit:\n- De organisatie verdwijnt voor iedereen, ook voor jou. De code werkt niet meer.\n- De teams gaan het archief in. Leden kunnen de chat en de weekafsluitingen nog teruglezen, maar er niets meer in doen.\n- Lopende teamdoelen stoppen. Een afronding die nog op bevestiging wacht, vervalt, en er komt geen teambonus voor.\n- Ieders eigen aandeel blijft een eigen doel en kan aan een buddygroep worden gekoppeld.\n- Verdiende punten blijven staan.\nIn elk team komt een bericht dat jij de organisatie hebt gearchiveerd.',
  'organisatie.archiveren_bevestig':
    'Ja, archiveer {naam}',
  'organisatie.archiveren_mislukt':
    'Archiveren lukte niet. Probeer het opnieuw.',
  'organisatie.gearchiveerd_melding':
    'De organisatie is gearchiveerd. De teams staan in het archief.',
  'teamdoel.los_aandeel':
    'Het teamdoel waar dit doel bij hoorde, is gearchiveerd. Je doel en je weken blijven van jou. Koppel het hieronder aan een buddygroep, dan kan een buddy je weken weer bevestigen.',
  'organisatie.laatste_beheerder':
    'Je bent de enige beheerder van deze organisatie, dus je kunt hem nog niet verlaten. Maak eerst een ander lid beheerder met de knop met drie puntjes naast de naam; daarna kun je vertrekken. Stopt de organisatie, archiveer haar dan.',
  'organisatie.verwijder_waarschuwing':
    'Ben je de enige beheerder van {naam}? Maak dan eerst een ander lid beheerder: open de organisatie en kies Beheerder maken bij de naam. Anders kan na het verwijderen niemand daar nog nieuwe leden uitnodigen. Wie er al in zit, houdt alles.',
  'organisatie.verwijder_waarschuwing_storing':
    'We konden niet nagaan of je beheerder bent van een organisatie. Ben je dat en ben je de enige, maak dan eerst een ander lid beheerder: open de organisatie en kies Beheerder maken bij de naam. Anders kan daarna niemand nog nieuwe leden uitnodigen.',
  // Teamdoelen en de teambalk — QS8-658
  'teamdoel.ingang_kop':
    'Teamdoelen',
  'teamdoel.ingang_uitleg':
    'Dit is een groep van je organisatie. Hier staan de doelen die jullie samen halen.',
  'teamdoel.ingang_knop':
    'Teamdoelen',
  'teamdoel.ingang_storing':
    'We konden niet nagaan of dit een teamgroep is.',
  'teamdoel.lijst_titel':
    'Teamdoelen',
  'teamdoel.lijst_eyebrow':
    'Team',
  'teamdoel.lijst_laden':
    'De teamdoelen konden niet geladen worden.',
  'teamdoel.lijst_leeg_titel':
    'Nog geen teamdoel',
  'teamdoel.lijst_leeg_tekst':
    'Elk lid van het team kan een teamdoel aanmaken.',
  'teamdoel.meer_laden':
    'Meer teamdoelen tonen',
  // QS8-883: het label in de lijst met teamdoelen (0365). Noemt niemand.
  'teamdoel.wacht_op_goedkeuring':
    'Wacht op bevestiging',
  'teamdoel.meer_mislukt': 'Meer teamdoelen laden lukte niet. De teamdoelen hierboven kloppen.',
  'teamdoel.aanmaken_knop':
    'Teamdoel aanmaken',
  'teamdoel.nieuw_titel':
    'Nieuw teamdoel',
  'teamdoel.titel_label':
    'Wat willen jullie samen halen?',
  'teamdoel.titel_hint':
    'Eén regel. Collega\'s zien deze titel.',
  'teamdoel.titel_teller':
    '{aantal} van {max} tekens',
  'teamdoel.beschrijving_label':
    'Beschrijving (optioneel)',
  'teamdoel.beschrijving_teller':
    '{aantal} van {max} tekens',
  'teamdoel.datum_label':
    'Streefdatum',
  'teamdoel.datum_hint':
    'Wie een aandeel neemt, krijgt dezelfde streefdatum.',
  'teamdoel.opslaan':
    'Teamdoel opslaan',
  'teamdoel.titel_leeg':
    'Geef het teamdoel een titel.',
  'teamdoel.titel_lang':
    'De titel is te lang: houd hem op 200 tekens of minder.',
  'teamdoel.titel_ongeldig':
    'Geef het teamdoel een titel van 1 tot 200 tekens.',
  'teamdoel.beschrijving_lang':
    'De beschrijving is te lang: houd haar op 2000 tekens of minder.',
  'teamdoel.datum_ongeldig':
    'Kies een streefdatum.',
  'teamdoel.datum_voorbij':
    'De streefdatum is al voorbij. Kies een datum vanaf vandaag.',
  'teamdoel.tekst_ongeldig':
    'Er staan tekens in de tekst die we niet kunnen opslaan. Haal ze weg en probeer het opnieuw.',
  'teamdoel.daglimiet':
    'Je hebt vandaag al tien teamdoelen aangemaakt. Morgen kan het weer.',
  'teamdoel.niet_toegestaan':
    'Dit lukt niet. Je zit niet in dit team, of het teamdoel bestaat niet.',
  'teamdoel.aanmaken_mislukt':
    'Het teamdoel aanmaken lukte niet. Probeer het opnieuw.',
  'teamdoel.niet_gevonden_titel':
    'Teamdoel niet gevonden',
  'teamdoel.niet_gevonden_tekst':
    'Dit teamdoel bestaat niet, of je hebt er geen toegang toe.',
  'teamdoel.laden_mislukt':
    'Het teamdoel kon niet geladen worden.',
  'teamdoel.streefdatum':
    'Streefdatum {datum}',
  'teamdoel.loopt_nog':
    'Dit teamdoel loopt nog.',
  'teamdoel.afgerond':
    'Dit teamdoel is afgerond.',
  'teamdoel.balk_kop':
    'Teambalk',
  'teamdoel.balk_een':
    '1 mijlpaal behaald',
  'teamdoel.balk_meer':
    '{n} mijlpalen behaald',
  'teamdoel.balk_uitleg':
    'De teller telt alleen op: samen behaalde mijlpalen van het team.',
  'teamdoel.aandeel_kop':
    'Jouw aandeel',
  'teamdoel.aandeel_uitleg':
    'Een aandeel is een persoonlijk doel; je collega\'s zien niet hoe ver je bent.',
  'teamdoel.aandeel_nemen':
    'Neem een aandeel',
  'teamdoel.aandeel_bekijk':
    'Naar jouw aandeel',
  'teamdoel.aandeel_heb':
    'Je hebt een aandeel in dit teamdoel.',
  'teamdoel.aandeel_mislukt':
    'Het aandeel nemen lukte niet. Probeer het opnieuw.',
  'teamdoel.niet_actief':
    'Dit teamdoel is niet meer actief, dus je kunt er geen aandeel in nemen.',
  'teamdoel.al_aandeel':
    'Je hebt al een aandeel in dit teamdoel.',
  'teamdoel.streefdatum_verstreken':
    'De streefdatum van dit teamdoel is voorbij, dus je kunt er geen aandeel meer in nemen.',
  // QS8-878: een teamdoel afronden en goedkeuren (0326, 0359).
  'teamdoel.afronden_kop':
    'Afronden',
  'teamdoel.afronden_uitleg':
    'Is het teamdoel af? Vraag de afronding aan. Een teamgenoot bevestigt hem; je eigen aanvraag bevestigen kan niet.',
  'teamdoel.afronden_bonus':
    'Wie bij de afronding een gekoppeld aandeel heeft, krijgt eenmalig 2 punten, hoogstens één keer per kwartaal.',
  'teamdoel.afronden_aanvragen':
    'Afronding aanvragen',
  'teamdoel.afronden_geen_stap':
    'Afronden kan zodra het team een eerste mijlpaal heeft behaald.',
  'teamdoel.afronden_gevraagd':
    'Je hebt de afronding aangevraagd.',
  'teamdoel.afronden_wacht':
    'Een teamgenoot bevestigt hem. Je eigen aanvraag bevestigen kan niet. Daarna is het teamdoel afgerond.',
  'teamdoel.afronden_ander':
    'Een teamgenoot vraagt om dit teamdoel af te ronden.',
  'teamdoel.afronden_definitief':
    'Bevestig je, dan is het teamdoel afgerond. Dat is definitief.',
  'teamdoel.afronden_goedkeuren':
    'Afronding bevestigen',
  'teamdoel.afronden_bevestig_titel':
    'Teamdoel afronden?',
  'teamdoel.afronden_bevestig_uitleg':
    'Na je bevestiging is het teamdoel afgerond voor het hele team. Terugdraaien kan niet.',
  'teamdoel.afronden_bevestig_knop':
    'Bevestigen en afronden',
  'teamdoel.afronden_eigen':
    'Dit is je eigen aanvraag. Een teamgenoot bevestigt hem, niet jij.',
  'teamdoel.afronden_niet_actief':
    'Dit teamdoel loopt niet meer. Afronden kan alleen bij een lopend teamdoel.',
  'teamdoel.afronden_al_gevraagd':
    'Een teamgenoot heeft de afronding al aangevraagd.',
  'teamdoel.afronden_niet_gevraagd':
    'Er staat geen aanvraag meer open. Vraag de afronding opnieuw aan.',
  'teamdoel.afronden_mislukt':
    'De afronding aanvragen lukte niet. Probeer het opnieuw.',
  'teamdoel.goedkeuren_mislukt':
    'Bevestigen lukte niet. Probeer het opnieuw.',
  'teamdoel.afgerond_kop':
    'Afgerond',
  'teamdoel.afgerond_tekst':
    'Het team heeft dit teamdoel afgerond.',
  'teamdoel.afgerond_uitleg':
    'Een teamgenoot bevestigde de afronding.',
  'teamdoel.intrekken':
    'Aanvraag intrekken',
  'teamdoel.intrekken_titel':
    'Aanvraag intrekken?',
  'teamdoel.intrekken_uitleg':
    'Je teamgenoten kunnen de afronding dan niet meer bevestigen. Je kunt later opnieuw aanvragen.',
  'teamdoel.intrekken_knop':
    'Intrekken',
  'teamdoel.intrekken_niet_eigen':
    'Alleen wie de afronding aanvroeg, kan de aanvraag intrekken.',
  'teamdoel.intrekken_mislukt':
    'Intrekken lukte niet. Probeer het opnieuw.',
  // QS8-825: het scherm voor een adres dat niet bestaat (app/+not-found.tsx).
  'nietgevonden.titel': 'Niet gevonden',
  'nietgevonden.kop': 'Deze pagina bestaat niet',
  'nietgevonden.tekst': 'Het adres klopt niet, of de pagina is er niet meer.',
  'nietgevonden.naar_begin': 'Naar het begin',
  // QS8-916: de balk bovenaan als de app zonder verbinding opent of er een nieuwe versie is.
  'toelichting.label': 'Uitleg over {onderwerp}',
  'verbinding.offline_kop': 'Geen verbinding',
  'verbinding.offline_tekst': 'GoalBuddies opent zonder internet, maar je doelen, groepen en berichten laden pas als je weer online bent.',
  'verbinding.nieuwe_versie': 'Er is een nieuwe versie van GoalBuddies.',
  'verbinding.vernieuwen': 'Vernieuwen',

  'toestemming.afleiden_klassement': 'Heeft de groep een klassement, dan zien anderen meteen dat je er niet in staat.',
  'toestemming.oud_klassement': 'Het klassement van deze groep bestond al. Daar sta je in, ook als je nee zegt.',
  'doelen.sjablonen': 'Kies een kant-en-klaar doel',
  'sjablonen.titel': 'Kant-en-klare doelen',
  'sjablonen.eyebrow': 'Sjablonen',
  'sjablonen.zoek': 'Zoek een doel',
  'sjablonen.zoek_hint': 'Zoek op een woord uit de titel, de omschrijving, de vloer of het plafond.',
  'sjablonen.start_label': 'Start het doel {titel}',
  'sjablonen.streef': 'Streefdatum {datum}',
  'sjablonen.geen_resultaat_titel': 'Niets gevonden',
  'sjablonen.geen_resultaat_tekst': 'Geen kant-en-klaar doel past bij "{term}". Laat de Doelcoach een plan maken of vul zelf een doel in.',
  'sjablonen.naar_coach': 'Laat de Doelcoach een plan maken',
  'sjablonen.zelf': 'Liever zelf invullen',
  'sjablonen.wacht': 'Je profiel wordt geladen.',
  'sjablonen.uitleg': 'Eén tik maakt een gewoon doel met drie mijlpalen en een eerste weekdoel. Je kunt daarna alles aanpassen.',
  'sjablonen.hardlopen_5k.titel': 'Je eerste 5 kilometer hardlopen',
  'sjablonen.hardlopen_5k.omschrijving': 'Van de bank naar een rustige 5 kilometer, in kleine stappen.',
  'sjablonen.hardlopen_5k.mijlpaal_1': 'Drie keer per week 20 minuten wisselen tussen lopen en rennen',
  'sjablonen.hardlopen_5k.mijlpaal_2': 'Twee keer per week 30 minuten aaneengesloten rennen',
  'sjablonen.hardlopen_5k.mijlpaal_3': 'Een rustige 5 kilometer uitlopen',
  'sjablonen.hardlopen_5k.weekdoel': 'Drie keer per week hardlopen',
  'sjablonen.hardlopen_5k.vloer': 'Eén keer rustig 20 minuten buiten bewegen',
  'sjablonen.hardlopen_5k.plafond': 'Drie keer hardlopen, samen minstens 90 minuten',
  'sjablonen.groente_dagelijks.titel': 'Elke dag groente bij de warme maaltijd',
  'sjablonen.groente_dagelijks.omschrijving': 'Een bord waar groente een vaste plek op heeft.',
  'sjablonen.groente_dagelijks.mijlpaal_1': 'Twee weken lang een vaste groente per dag',
  'sjablonen.groente_dagelijks.mijlpaal_2': 'Drie nieuwe groentegerechten uitproberen',
  'sjablonen.groente_dagelijks.mijlpaal_3': 'Groente staat bij bijna elke warme maaltijd',
  'sjablonen.groente_dagelijks.weekdoel': 'Groente bij je warme maaltijd',
  'sjablonen.groente_dagelijks.vloer': 'Groente bij vier warme maaltijden',
  'sjablonen.groente_dagelijks.plafond': 'Groente bij elke warme maaltijd',
  'sjablonen.slaapritme.titel': 'Een vast slaapritme',
  'sjablonen.slaapritme.omschrijving': 'Elke dag rond dezelfde tijd naar bed en weer op.',
  'sjablonen.slaapritme.mijlpaal_1': 'Een vaste opstaftijd, zeven dagen op rij',
  'sjablonen.slaapritme.mijlpaal_2': 'Een avondroutine zonder scherm van een half uur',
  'sjablonen.slaapritme.mijlpaal_3': 'Je slaaptijd schommelt minder dan een uur',
  'sjablonen.slaapritme.weekdoel': 'Vier avonden voor middernacht naar bed',
  'sjablonen.slaapritme.vloer': 'Twee avonden een half uur zonder scherm voor het slapen',
  'sjablonen.slaapritme.plafond': 'Alle zeven avonden op je vaste tijd naar bed',
  'sjablonen.meditatie.titel': 'Dagelijks een paar minuten stilte',
  'sjablonen.meditatie.omschrijving': 'Een korte, vaste ademruimte in je dag.',
  'sjablonen.meditatie.mijlpaal_1': 'Een week lang elke dag vijf minuten zitten',
  'sjablonen.meditatie.mijlpaal_2': 'Een vast moment in de dag voor stilte kiezen',
  'sjablonen.meditatie.mijlpaal_3': 'Tien minuten zitten zonder afleiding',
  'sjablonen.meditatie.weekdoel': 'Drie dagen vijf minuten stilte',
  'sjablonen.meditatie.vloer': 'Vijf dagen vijf minuten stilte',
  'sjablonen.meditatie.plafond': 'Zeven dagen tien minuten stilte',
  'sjablonen.schrijfgewoonte.titel': 'Elke week schrijven',
  'sjablonen.schrijfgewoonte.omschrijving': 'Een schrijfgewoonte waar je blijvend zin in houdt.',
  'sjablonen.schrijfgewoonte.mijlpaal_1': 'Vier weken lang elke week één pagina schrijven',
  'sjablonen.schrijfgewoonte.mijlpaal_2': 'Eén tekst van een paar pagina\'s afmaken',
  'sjablonen.schrijfgewoonte.mijlpaal_3': 'Een tekst aan iemand laten lezen',
  'sjablonen.schrijfgewoonte.weekdoel': 'Eén keer een halve pagina schrijven',
  'sjablonen.schrijfgewoonte.vloer': 'Twee keer een halve pagina schrijven',
  'sjablonen.schrijfgewoonte.plafond': 'Drie keer een hele pagina schrijven',
  'sjablonen.weekplanning.titel': 'Een vaste weekplanning',
  'sjablonen.weekplanning.omschrijving': 'Elke week je drie belangrijkste dingen vooraf kiezen.',
  'sjablonen.weekplanning.mijlpaal_1': 'Vier weken lang een planmoment op een vaste dag',
  'sjablonen.weekplanning.mijlpaal_2': 'Drie dingen per week uit je planning afronden',
  'sjablonen.weekplanning.mijlpaal_3': 'Je planning past in een kwartier',
  'sjablonen.weekplanning.weekdoel': 'Eén planmoment van tien minuten',
  'sjablonen.weekplanning.vloer': 'Een planmoment en twee dingen afgerond',
  'sjablonen.weekplanning.plafond': 'Een planmoment en drie dingen afgerond',
  'sjablonen.vrienden_contact.titel': 'Vaste aandacht voor vrienden',
  'sjablonen.vrienden_contact.omschrijving': 'Contact met mensen die je belangrijk vindt, zonder dat het een klus wordt.',
  'sjablonen.vrienden_contact.mijlpaal_1': 'Vijf mensen kiezen die je wilt blijven spreken',
  'sjablonen.vrienden_contact.mijlpaal_2': 'Elke twee weken een afspraak of een belletje',
  'sjablonen.vrienden_contact.mijlpaal_3': 'Drie keer samen iets gedaan hebben',
  'sjablonen.vrienden_contact.weekdoel': 'Eén bericht aan iemand sturen',
  'sjablonen.vrienden_contact.vloer': 'Twee mensen spreken of zien',
  'sjablonen.vrienden_contact.plafond': 'Vier mensen spreken of zien, waarvan één live',
  'sjablonen.boek_per_maand.titel': 'Een boek per maand',
  'sjablonen.boek_per_maand.omschrijving': 'Elke dag een stukje lezen, tot het boek uit is.',
  'sjablonen.boek_per_maand.mijlpaal_1': 'Twee weken lang elke dag tien pagina\'s',
  'sjablonen.boek_per_maand.mijlpaal_2': 'Het eerste boek uit hebben',
  'sjablonen.boek_per_maand.mijlpaal_3': 'Drie boeken in drie maanden',
  'sjablonen.boek_per_maand.weekdoel': 'Twee keer twintig minuten lezen',
  'sjablonen.boek_per_maand.vloer': 'Vier keer twintig minuten lezen',
  'sjablonen.boek_per_maand.plafond': 'Zes keer twintig minuten lezen',
  'sjablonen.nieuwe_taal.titel': 'Een nieuwe taal leren',
  'sjablonen.nieuwe_taal.omschrijving': 'Genoeg woorden en zinnen voor een eenvoudig gesprek.',
  'sjablonen.nieuwe_taal.mijlpaal_1': 'De eerste driehonderd woorden kennen',
  'sjablonen.nieuwe_taal.mijlpaal_2': 'Een eerste gesprek van vijf minuten voeren',
  'sjablonen.nieuwe_taal.mijlpaal_3': 'Een eenvoudig gesprek van een kwartier',
  'sjablonen.nieuwe_taal.weekdoel': 'Twee keer tien minuten oefenen',
  'sjablonen.nieuwe_taal.vloer': 'Vier keer tien minuten oefenen',
  'sjablonen.nieuwe_taal.plafond': 'Vijf keer tien minuten oefenen en één keer hardop praten',
  'sjablonen.eerste_klant.titel': 'Je eerste betalende klant',
  'sjablonen.eerste_klant.omschrijving': 'Van idee naar iemand die voor je werk wil betalen.',
  'sjablonen.eerste_klant.mijlpaal_1': 'Het aanbod in drie zinnen opschrijven',
  'sjablonen.eerste_klant.mijlpaal_2': 'Met tien mensen over je aanbod praten',
  'sjablonen.eerste_klant.mijlpaal_3': 'De eerste opdracht afgerond hebben',
  'sjablonen.eerste_klant.weekdoel': 'Je aanbod in drie zinnen opschrijven',
  'sjablonen.eerste_klant.vloer': 'Twee mensen over je aanbod spreken',
  'sjablonen.eerste_klant.plafond': 'Vijf mensen over je aanbod spreken',
  'sjablonen.project_afmaken.titel': 'Dat ene project afmaken',
  'sjablonen.project_afmaken.omschrijving': 'Een project dat al te lang half af ligt eindelijk klaar.',
  'sjablonen.project_afmaken.mijlpaal_1': 'Alles wat nog moet in een lijst van tien stappen zetten',
  'sjablonen.project_afmaken.mijlpaal_2': 'De helft van de stappen afronden',
  'sjablonen.project_afmaken.mijlpaal_3': 'Het project afronden en laten zien',
  'sjablonen.project_afmaken.weekdoel': 'Eén stap uit de lijst afronden',
  'sjablonen.project_afmaken.vloer': 'Twee stappen uit de lijst afronden',
  'sjablonen.project_afmaken.plafond': 'Vier stappen uit de lijst afronden',
  'sjablonen.instrument_leren.titel': 'Een instrument leren spelen',
  'sjablonen.instrument_leren.omschrijving': 'Een eerste nummer dat je helemaal kunt spelen.',
  'sjablonen.instrument_leren.mijlpaal_1': 'Elke week drie keer oefenen op de basis',
  'sjablonen.instrument_leren.mijlpaal_2': 'Een eerste liedje in stukken kunnen spelen',
  'sjablonen.instrument_leren.mijlpaal_3': 'Een eerste liedje van begin tot eind spelen',
  'sjablonen.instrument_leren.weekdoel': 'Twee keer tien minuten oefenen',
  'sjablonen.instrument_leren.vloer': 'Drie keer tien minuten oefenen',
  'sjablonen.instrument_leren.plafond': 'Vier keer vijftien minuten oefenen',

  // Zelf een notitie of foto van één week delen (QS8-962).
  'delen.kop': 'Delen met je groep',
  'delen.uitleg': 'Standaard deel je niets. Zet je iets aan, dan ziet de groep het 7 dagen, zodra je week is bevestigd.',
  'delen.gevoelig': 'Dit doel gaat over je gezondheid of een verslaving. Wat je hier aanzet, lezen en zien de leden van die groep.',
  'delen.meer_laden': 'Meer laden',
  'delen.met': 'Met {groep}',
  'delen.notitie': 'Je notitie',
  'delen.foto': 'Je foto',
  'delen.notitie_label': 'Je notitie delen met {groep}',
  'delen.foto_label': 'Je foto delen met {groep}',
  'delen.eerst': 'Schrijf een notitie of kies een foto om iets te kunnen delen.',
  'delen.niets': 'Deze week heeft geen notitie of foto om te delen.',
  'delen.niet_bevestigd': 'Wil je met {groep} delen, bevestig dan eerst op de pagina van het doel dat {groep} het mag zien.',
  'delen.niet_bevestigd_met_reden':
    'Dit doel gaat over je gezondheid of een verslaving. Wil je met {groep} delen, bevestig dan eerst op de pagina van het doel dat {groep} het mag zien.',
  'delen.geen_ja': '{groep} ziet niet meer van je. Wil je kunnen delen, zet dat dan aan in Instellingen, bij Privacy en groepen.',
  'delen.geen_groep': 'Dit doel hangt niet aan een groep waarmee je kunt delen.',
  'delen.terug': 'Uitzetten werkt meteen. Wat iemand al gezien heeft, haal je niet terug.',
  'delen.open': 'Delen met je groep',
  'delen.dicht': 'Klaar',
  'delen.laden_mislukt': 'Wat je deelt kon niet geladen worden.',
  'delen.opslaan_mislukt': 'Je keuze om te delen is niet opgeslagen. Probeer het opnieuw.',
  'delen.vooraf_mislukt': 'Je week is ingediend, maar het delen is niet helemaal gelukt. Kijk bij deze week wat je nu deelt.',
  'delen.blok_kop': 'Gedeeld in deze groep',
  'delen.blok_uitleg': 'Notities en foto’s die leden zelf deelden, van de laatste 7 dagen.',
  'delen.blok_leeg': 'Hier komt wat jullie zelf delen.',
  'delen.blok_mislukt': 'Wat er gedeeld is kon niet geladen worden.',
  'delen.stop': 'Niet meer delen',
  'delen.stop_label': '{titel} niet meer delen',
  'delen.foto_beeld': 'Foto die {naam} deelde',
  'delen.foto_laden': 'Foto laden',
  'delen.foto_weg': 'Deze foto is niet meer beschikbaar.',

  // Toestemming per lid (QS8-925). Elk punt hieronder hoort bij tekstversie 1; een nieuw oppervlak is een nieuwe versie.
  'toestemming.titel': 'Mag de groep meer van je zien?',
  'toestemming.titel_standaard': 'Wat de groep van je gaat zien',
  'toestemming.lijst_inleiding': 'Je groepsgenoten gaan dit zien. Het komt stap voor stap in de app:',
  'toestemming.punt_week': 'Vanaf nu ziet je groep of je deze week al iets hebt afgevinkt of ingediend, of nog niet. Wat je eerder deze week deed, telt hier niet mee.',
  'toestemming.punt_pauze': 'of je een adempauze hebt, en of er een weekpas is ingezet. Aan een weekpas ziet je groep dat je een week gemist hebt',
  'toestemming.punt_reeks': 'je reeks, ook als die terugvalt, en je niveau en je XP. Die tellen al je doelen mee, ook doelen die deze groep niet ziet. Teamdoelen van je werk tellen daar niet mee',
  'toestemming.punt_doel': 'titel, vloer en plafond van de doelen die je aan deze groep koppelt',
  'toestemming.punt_dagzet': 'een nieuwe Dagzet van jou',
  'toestemming.punt_klassement': 'je punten in het klassement, als de groep dat heeft',
  'toestemming.punt_porren': 'en ze mogen je een porretje geven',
  'toestemming.afleiden': 'Wie het niet deelt, ziet de groep niet anders dan nu. In een open groep verdwijnt alleen de held die na drie stille dagen langskwam. Na een tijd kunnen anderen wel vermoeden dat je het niet deelt.',
  'toestemming.niet': 'Je notities en foto’s ziet de groep alleen zolang een week op een oordeel wacht, of als je er zelf een deelt. Je persoonlijke puntentotaal blijft altijd van jou.',
  'toestemming.dagzet_terug': 'Zeg je later opnieuw ja, dan ziet de groep ook weer de Dagzetten van de laatste zeven dagen die je eerder met haar deelde.',
  'toestemming.vraag_uitleg': 'Zeg je nee, dan ziet de groep niets extra. In een open groep ziet ze dan ook niet meer welke held er na drie stille dagen langskwam. Je antwoord wordt niet aan de groep gemeld. Intrekken kan altijd in Instellingen, bij Privacy en groepen.',
  'toestemming.standaard_uitleg': 'Dit hoort bij deze groep, bovenop de keuze hierboven. Wil je het niet, zet het dan uit in Instellingen, bij Privacy en groepen.',
  'toestemming.standaard_missen_ruim': 'Een week missen kost een punt en verder niets. Je groepsgenoten gaan wel zien of je deze week al iets gedaan hebt, hoe je reeks staat, en of er na een gemiste week een weekpas is ingezet.',
  'toestemming.ja': 'Ja, dat mag',
  'toestemming.nee': 'Nee, houd het zo',
  'toestemming.instelling_titel': 'Wat je groepen van je zien',
  'toestemming.instelling_uitleg': 'Per groep kies je of de groep meer van je ziet. Wat iemand al gezien heeft, kun je niet terughalen. Zet je het uit en later weer aan, dan begint je stand in het klassement opnieuw.',
  'toestemming.instelling_leeg': 'Je zit nog in geen groep waarvoor je dit kunt kiezen.',
  'toestemming.stand_ja': 'Deze groep ziet meer van je',
  'toestemming.stand_nee': 'Deze groep ziet niet meer van je',
  'toestemming.stand_open': 'Nog niet geantwoord. De groep ziet niet meer van je.',
  'toestemming.schakel': 'Meer laten zien aan {groep}',
  'toestemming.laden_mislukt': 'Je keuzes konden niet geladen worden.',
  'toestemming.opslaan_mislukt': 'Je antwoord is niet opgeslagen. Probeer het opnieuw.',
  'toestemming.te_vaak': 'Je hebt dit vandaag te vaak omgezet. Morgen kan het weer.',
  'toestemming.niet_hier': 'In deze groep kan dat niet.',
  'zichtbaarheid.beschermd_uitleg_ruim': 'De groep ziet de titel en voortgang van wat je koppelt, je ingediende en bevestigde weken en je huidige reeks. Ze ziet ook of je deze week al iets gedaan hebt, of je een adempauze hebt, of er na een gemiste week een weekpas is ingezet en of je reeks terugvalt; een reeks die op nul staat, ziet de groep wel. Ook je niveau en je XP ziet ze. De app stuurt geen bericht over een gemiste week. Heeft de groep een klassement, dan ziet iedereen de punten die je in deze groep verdiende vanaf het moment dat je dit deelt, nooit je persoonlijke totaal.',
  'koppel.uitleg_beschermd_ruim': 'Zolang je niets koppelt, ziet niemand hier waar je aan werkt. Koppelen deelt de titel, vloer en plafond, je mijlpaalvoortgang, je ingediende en bevestigde weken, of je deze week al iets hebt afgevinkt of ingediend, of je een adempauze hebt, of er na een gemiste week een weekpas is ingezet, en je huidige reeks. Een reeks die op nul staat, ziet de groep wel. Ook je niveau en je XP ziet ze dan. Heeft de groep een klassement, dan staan de punten die je in deze groep verdient daarin zolang je dit deelt. Je notities en foto’s alleen zolang een week op een oordeel wacht, of als je er zelf een deelt. Niet je persoonlijke puntentotaal. Je kunt het altijd weer ongedaan maken.',

  // De sociale lus (QS8-1065): K07, K48 en K35.
  'zin_terug.label': 'Eén zin terug (mag leeg)',
  'zin_terug.voorbeeld': 'Goed bezig, die drie ochtenden!',
  'zin_terug.teller': '{aantal} van {max}',
  'zin_terug.te_lang': 'Maximaal {max} tekens.',
  'zin_terug.gezien': 'Bevestigd. {naam} ziet het meteen.',
  'bevestigd.titel': 'Je week is bevestigd',
  'bevestigd.door': '{naam} heeft je week bevestigd. Die telt.',
  'zin_melden.knop': 'Meld deze zin',
  'zin_melden.knop_label': 'Meld de zin van {naam}',
  'zin_melden.uitleg': 'Een beheerder van je groep leest deze zin. Is er niemand anders die hem kan beoordelen, dan komt hij bij ons terecht. Alleen jij kunt deze zin melden, dus wie hem beoordeelt, weet dat de melding van jou komt. De schrijver ziet nooit dat je dit gedaan hebt.',
  'zin_melden.toelichting_hint': 'Optioneel. Wat je hier schrijft, leest wie de melding beoordeelt.',
  'zin_melden.gemeld': 'Je melding staat er. Je ziet deze zin niet meer, en de schrijver ziet nooit dat je dit gedaan hebt.',
  'zin_melden.ook_blokkeren': 'Ook blokkeren?',
  'zin_melden.niet_nu': 'Niet nu',
  'feedback.titel': 'Feedback',
  'feedback.ingang': 'Feedback geven',
  'feedback.uitleg': 'Wat werkt niet, of wat mis je? Je kunt er geen antwoord op verwachten.',
  'feedback.veld': 'Je feedback',
  'feedback.teller': '{aantal} van {max}',
  'feedback.versturen': 'Versturen',
  'feedback.verstuurd': 'Bedankt, je feedback is verstuurd.',
  'feedback.leeg': 'Schrijf eerst iets.',
  'feedback.te_lang': 'Maximaal {max} tekens.',
  'feedback.limiet': 'Je hebt vandaag al genoeg feedback gestuurd. Morgen kan het weer.',
  'feedback.mislukt': 'Versturen is niet gelukt. Probeer het opnieuw.',
  'feedback.lijst_titel': 'Ingestuurde feedback',
  'feedback.bekijken': 'Ingestuurde feedback bekijken',
  'groepslijst.nieuw_in_chat': 'Nieuw in de chat',
  'groepslijst.applaus': 'Applaus voor jou',

  // QS8-1065 (K39): uitnodigen vanaf een profiel (0442).
  'groepsuitnodiging.knop': 'Uitnodigen voor een groep',
  'groepsuitnodiging.verstuur': 'Uitnodigen',
  'groepsuitnodiging.verstuur_voor': 'Uitnodigen voor {groep}',
  'groepsuitnodiging.sluiten': 'Sluiten',
  'groepsuitnodiging.verstuurd': 'Je uitnodiging is verstuurd.',
  'groepsuitnodiging.leeg_titel': 'Geen groep om voor uit te nodigen',
  'groepsuitnodiging.leeg_tekst': 'Uitnodigen kan alleen vanuit een beschermde groep waar je beheerder van bent, nooit vanuit een teamgroep. Een groep die vol is, of waar deze persoon al in zit, staat er niet bij. Iemand die niet vindbaar is, kun je niet uitnodigen.',
  'groepsuitnodiging.jezelf': 'Jezelf uitnodigen kan niet.',
  'groepsuitnodiging.groep_kan_niet': 'Vanuit deze groep kun je nu niet uitnodigen. Dat kan alleen vanuit een beschermde groep waar je beheerder van bent, niet vanuit een teamgroep, en niet als de uitnodigingslink is ingetrokken.',
  'groepsuitnodiging.niet_beschikbaar': 'Deze persoon kun je nu niet uitnodigen.',
  'groepsuitnodiging.al_lid': 'Deze persoon zit al in de groep.',
  'groepsuitnodiging.verwijderd_lid': 'Deze persoon is uit de groep gezet en kan niet opnieuw worden uitgenodigd.',
  'groepsuitnodiging.goedkeuring_uit': 'Zet eerst bevestiging door een buddy aan in deze groep. Een groep met onbekenden vraagt die altijd.',
  'groepsuitnodiging.eerst_bevestigen': 'Bevestig eerst: met deze uitnodiging ligt de groep vast.',
  'groepsuitnodiging.daglimiet': 'Je hebt vandaag al vijf uitnodigingen verstuurd. Over 24 uur kan het weer.',
  'groepsuitnodiging.versturen_mislukt': 'Versturen lukte niet. Probeer het zo nog eens.',
  'groepsuitnodiging.inbox_titel': 'Uitnodigingen voor jou',
  'groepsuitnodiging.inbox_leeg_titel': 'Geen uitnodigingen',
  'groepsuitnodiging.inbox_leeg_tekst': 'Er staat niets open.',
  'groepsuitnodiging.van': 'Van {naam}',
  'groepsuitnodiging.ja': 'Meedoen',
  'groepsuitnodiging.nee': 'Nee, bedankt',
  'groepsuitnodiging.ja_voor': 'Meedoen met {groep}',
  'groepsuitnodiging.nee_voor': 'Nee tegen {groep}',
  'groepsuitnodiging.niet_meer_geldig': 'Deze uitnodiging geldt niet meer.',
  'groepsuitnodiging.te_vaak_geprobeerd': 'Je hebt vandaag te vaak geprobeerd mee te doen. Over 24 uur kan het weer.',
  'groepsuitnodiging.kan_niet_meedoen': 'Met deze uitnodiging kun je nu niet meedoen.',
  'groepsuitnodiging.zelf_verwijderd': 'Je bent eerder uit deze groep gezet en kunt er niet opnieuw bij.',
  'groepsuitnodiging.antwoord_mislukt': 'Antwoorden lukte niet. Probeer het zo nog eens.',
  'bevestiging.uitnodigen_legt_vast.titel': 'Uitnodigen en de groep vastleggen?',
  'bevestiging.uitnodigen_legt_vast.uitleg': 'Daarna ligt deze groep vast als groep met onbekenden: ze kan niet meer open, het klassement gaat uit en kan niet meer aan, en wat leden extra laten zien (XP, weekpas, adempauze) valt terug naar beschermd. Dit geldt ook als de ander nee zegt.',
  'bevestiging.uitnodigen_legt_vast.knop': 'Ja, nodig uit',
  'zichtbaarheid.met_onbekenden': 'Deze groep kan niet open: er kunnen mensen in zitten die elkaar niet kennen.',

  // QS8-1062 Vandaag
  'vandaag.zone_nu': 'Nu doen',
  'vandaag.zone_week': 'Jouw week',
  'vandaag.zone_meer': 'Meer',
  'vandaag.meer_open': 'Toon meer',
  'vandaag.meer_dicht': 'Verberg meer',
  'vandaag.meer_leeg': 'Hier komen je held, je prestaties en je getuigenissen te staan.',
  'vandaag.huddle_kop': 'Huddledag bij {groep}',
  'vandaag.huddle_zin': 'Drie vragen, twee minuten. Wie begint, maakt het voor de rest makkelijker.',
  'vandaag.huddle_knop': 'Naar de weekafsluiting',
  'duwtje.vloer_genoeg': 'Je vloer is genoeg vandaag.',
  'duwtje.dagen_over_een': 'Nog {n} dag in je week. Eén zet telt.',
  'duwtje.dagen_over_meer': 'Nog {n} dagen in je week. Eén zet telt.',
  'duwtje.klein_beginnen': 'Klein beginnen is ook beginnen.',
  'duwtje.tien_minuten': 'Tien minuten vandaag is al een stap.',
  'duwtje.een_ding': 'Je hoeft niet alles te doen. Kies één ding.',
} as const;

export type Sleutel = keyof typeof nl;
