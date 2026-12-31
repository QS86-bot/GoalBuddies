import type { Sleutel } from './nl';

/**
 * The English catalogue — QS8-113.
 *
 * ⚠️ Elke sleutel uit `nl.ts` moet hier staan; `catalogus.test.ts` wordt rood
 *    zodra er één ontbreekt of één te veel is. Vandaar het type: een ontbrekende
 *    sleutel is al een typefout, en de test vangt de omgekeerde kant (een sleutel
 *    die hier wél staat en in `nl.ts` niet meer).
 *
 * ⚠️ De teksten zijn vertaald, niet letterlijk overgezet. "De vloer halen telt
 *    volledig mee" is Nederlands voor een idee dat in het Engels anders loopt;
 *    waar dat speelt staat de bedoeling voorop en niet de woordvolgorde.
 */
export const en: Record<Sleutel, string> = {
  'systeembericht.member_joined': '{naam} joined.',
  'systeembericht.completion_pending': '{naam} finished a week and is waiting for confirmation.',
  'systeembericht.completion_approved': '{actor} confirmed {naam}’s week.',
  'systeembericht.member_joined_gevouwen': '{namen} joined.',
  'systeembericht.completion_pending_gevouwen':
    '{namen} finished a week and are waiting for confirmation.',
  'systeembericht.completion_approved_gevouwen': '{actor} confirmed the weeks of {namen}.',
  'systeembericht.milestone_done': '{naam} reached a milestone.',
  'systeembericht.goal_completed': '{naam} completed a goal.',
  'systeembericht.commitment_unlocked': '{naam} unlocked a reward.',
  'systeembericht.commitment_due': 'The agreement {naam} set for themselves is up now.',
  'systeembericht.deadline_requested': '{naam} is asking the group to move a target date.',
  'systeembericht.group_sleeping': 'This group has gone quiet. One message wakes it up again.',
  'systeembericht.chain_milestone': 'The Chain of this group now counts {aantal} links.',
  'systeembericht.season_recap':
    'The season is done. Together you finished {weken}, reached {mijlpalen} ' +
    'and added {schakels} to the Chain.',
  'systeembericht.group_opened':
    '{naam} opened up this group. From now on members also see each other’s setbacks.',
  'systeembericht.group_protected':
    '{naam} made this group protected again. Other people’s setbacks are no longer visible.',
  'systeembericht.group_discoverable':
    '{naam} made this group discoverable. People you don’t know yet can see the name, the topic, the description and the number of members. Nothing else.',
  'systeembericht.huddle_day_changed':
    '{naam} moved the huddle day. The week that\'s running moved along with it; anything already closed stays closed.',
  'systeembericht.team_goal_created': 'There\'s a new team goal. Take your share if you want to join in.',
  // ⚠️ Migration 0333 (QS8-666, A57). About the group: no {naam}, no points.
  'systeembericht.leaderboard_enabled': 'The leaderboard is on in this group.',
  'systeembericht.leaderboard_disabled': 'The leaderboard is off in this group.',
  // ⚠️ Migration 0387 (QS8-926, B66). About the group: no {naam}, no title, no week.
  'systeembericht.approval_required_on': 'A completion in this group needs a buddy to confirm it again.',
  'systeembericht.approval_required_off': 'A completion in this group no longer needs a buddy to confirm it.',
  'systeembericht.approval_rule_changed':
    '{naam} changed this group\'s confirmation rule. A week that was already submitted keeps the rule it had then.',
  'systeembericht.organisatie_gearchiveerd': '{actor} archived the organisation.',
  'systeembericht.organisatie_gearchiveerd_zonder_naam': 'An admin archived the organisation.',
  'systeembericht.team_goal_completed': 'The team completed a team goal.',

  'systeembericht.prestatie_gedeeld': '{naam} shares an achievement: {prestatie}.',
  'systeembericht.prestatie_gedeeld_zonder_prestatie': '{naam} shares an achievement.',

  'algemeen.oud_lid': 'A former member',
  'algemeen.en': 'and',

  'auth.fout.ongeldig': 'This email address and password don\'t match.',
  'auth.fout.bestaat_al':
    'An account with this address already exists. Log in or recover your password.',
  'auth.fout.niet_bevestigd': 'Confirm your email address first. Check your inbox.',
  'auth.fout.te_vaak': 'Too many attempts. Wait a moment and try again.',
  'auth.fout.zwak_wachtwoord': 'This password isn\'t accepted. Use a longer phrase.',
  'auth.inbox.kop': 'Check your inbox.',
  'auth.inbox.tekst': 'We sent a link to {email}. Tap it and you\'re in.',
  'auth.inbox.opnieuw': 'Resend email',
  'auth.inbox.ander_adres': 'Use a different address',
  'auth.inbox.wacht': 'Hold on: you can resend in a minute.',
  'auth.inbox.opnieuw_gedaan': 'If that was possible, a new email is on its way. Nothing there? Check your spam too.',
  'auth.fout.geen_verbinding': 'No connection. Check your internet and try again.',
  'auth.fout.algemeen': 'Something went wrong. Please try again.',
  'auth.fout.invoer': 'Check what you entered.',
  'auth.fout.uitloggen': 'Logging out didn\'t work. Please try again.',
  'auth.link.bevestigd': 'Your address {email} is confirmed.',
  'auth.link.mislukt': "This link doesn't work anymore. It was already used or has expired. If your address is already confirmed, just sign in.",
  'auth.link.elders':
    'This link only works in the browser where you requested it. If it was your confirmation email, your address is confirmed: sign in here.',
  // Wachtwoord vergeten — QS8-1059.
  'auth.herstel.vergeten_link': 'Forgot password?',
  'auth.herstel.titel': 'Forgot password',
  'auth.herstel.uitleg': "Enter your email address. We'll send you a link to set a new password.",
  'auth.herstel.knop': 'Send the link',
  'auth.herstel.bevestiging': "If this address is registered, you'll get an email with a link.",
  'auth.herstel.geen_mail': 'No email within a few minutes? Check your spam folder, or request a new link in an hour.',
  'auth.herstel.wacht': 'You just requested a link. Wait a minute before trying again.',
  'auth.herstel.te_vaak': "You've tried a few times already. Try again in an hour.",
  'auth.herstel.terug_inloggen': 'Back to sign in',
  'auth.herstel.nieuw_titel': 'New password',
  'auth.herstel.nieuw_uitleg': 'Choose a new password for your account.',
  'auth.herstel.voor_account': 'For the account {email}.',
  'auth.herstel.nieuw_label': 'New password',
  'auth.herstel.nieuw_knop': 'Save password',
  'auth.herstel.gelukt': 'Your password has been changed. You\'re signed in.',
  'auth.herstel.naar_app': 'Go to the app',
  'auth.herstel.verlopen_kop': 'This link no longer works',
  'auth.herstel.verlopen_tekst': 'The link has expired or was already used. Request a new one.',
  'auth.herstel.geen_link_kop': 'Open the link from your email',
  'auth.herstel.geen_link_tekst': 'You set a new password here through the link in the recovery email.',
  'auth.herstel.elders_kop': 'Open the link in the same browser',
  'auth.herstel.elders_tekst':
    'A recovery link only works in the browser where you requested it. Request a new one here and open it on this device.',
  'auth.herstel.nieuwe_link': 'Request a new link',
  'auth.herstel.zelfde': 'Choose a password different from your previous one.',

  'auth.verwijder.verlopen': 'Your session has expired. Log in again and then try once more.',
  'auth.verwijder.enige_beheerder':
    'You\'re the only admin of a group that still has other people in it. Make someone else an admin first. Otherwise that group is left behind with nobody able to manage it.',
  'auth.verwijder.mislukt': 'Deleting your account didn\'t work. Please try again.',
  'auth.verwijder.mislukt_kort': 'Deleting your account didn\'t work.',

  'auth.oauth.alleen_browser':
    'Signing in with Google only works in the browser for now. Use your email address for the time being.',
  'auth.oauth.mislukt': 'Signing in with this provider didn\'t work. Try your email address.',

  'profiel.laden_mislukt': 'Your profile couldn\'t be loaded.',
  'profiel.opslaan_mislukt': 'Saving didn\'t work. Please try again.',
  'profiel.weekbelofte_loopt': "Your week start can't change while your weekly promise is running. Once that week is over, you can change it again.",

  'validatie.wachtwoord_kort': 'Use at least 8 characters. A short phrase works fine.',
  'validatie.wachtwoord_lang':
    'This password is too long. It can be at most 72 bytes: a plain letter counts as 1, an accented letter as 2 or 3, an emoji as 3 or more. Shorten the phrase.',
  'validatie.email': 'This doesn\'t look like an email address.',
  'validatie.wachtwoord_leeg': 'Enter your password.',
  'validatie.weekdag': 'A week starts on a day between Sunday and Saturday.',
  'validatie.tijdzone': 'Unknown time zone.',
  'validatie.naam_leeg': 'Enter a name.',
  'validatie.naam_lang': 'At most 80 characters.',
  'validatie.tijd': 'Use a time like 20:00.',

  'commitment.reward.set.titel': 'Ready',
  'commitment.reward.set.uitleg': 'This reward is released as soon as you finish this goal on time.',
  'commitment.reward.unlocked.titel': 'Unlocked',
  'commitment.reward.unlocked.uitleg': 'You reached your goal. Your group has seen it.',
  'commitment.reward.cancelled.titel': 'Expired',
  'commitment.reward.cancelled.uitleg': 'This reward no longer applies.',

  'commitment.penalty.set.titel': 'Set',
  'commitment.penalty.set.uitleg':
    'This takes effect if your target date passes and the goal isn\'t done. Missing a week doesn\'t change it.',
  'commitment.penalty.due.titel': 'Up now',
  'commitment.penalty.due.uitleg':
    'Your target date has passed. The group you chose can read this now.',
  'commitment.penalty.due.uitleg_groep_verlaten':
    'Your target date has passed. The group you had chosen won\'t see this as long as you aren\'t a member.',
  'commitment.penalty.resolved.titel': 'Done',
  'commitment.penalty.resolved.uitleg': 'You kept this agreement.',
  'commitment.penalty.cancelled.titel': 'Expired',
  'commitment.penalty.cancelled.uitleg':
    'You finished your goal, so this agreement won\'t take effect.',

  'getuigenis.titel': 'You\'re the witness',
  'getuigenis.uitleg':
    'These people chose you as the witness to an agreement. Their target date has passed.',
  'getuigenis.van': '{naam} has an agreement with you as witness: {tekst}',
  'getuigenis.herinner': 'Give {naam} a friendly reminder.',
  'getuigenis.afgehandeld': 'Done',
  'getuigenis.verschuldigd': 'Up now',

  'commitment.onbekend.titel': 'Unknown',
  'commitment.onbekend.uitleg': 'The state of this agreement can\'t be determined.',

  'commitment.fout.geen_begunstigde':
    'First pick who the witness is: a group or one person.',
  'commitment.begunstigde.naamloos': 'A group member',
  'commitment.fout.invoer': 'Check what you entered.',
  'commitment.fout.vastleggen': 'Saving didn\'t work. Please try again.',
  'commitment.fout.teamstraf':
    'An agreement on a team share can only have your team or a teammate as its witness. ' +
    'And a team can only witness a team share. Choose another witness.',
  'commitment.fout.intrekken': 'Withdrawing didn\'t work.',
  'commitment.fout.laden': 'The reward and the agreement couldn\'t be loaded.',
  'stuurloos.kop': 'Your witness is gone',
  'stuurloos.uitleg':
    'The person you named as your witness has closed their account. Your agreement is still open. Name someone else, or mark it done if you\'ve kept it.',
  'stuurloos.kop_groep': 'You\'re no longer in your witness group',
  'stuurloos.uitleg_groep':
    'Your agreement is still open, but you\'re no longer a member of the group you chose as your witness. As long as that\'s the case, that group won\'t see it. Name someone else, or mark it done if you\'ve kept it.',
  'stuurloos.wie': 'Who watches from now on?',
  'stuurloos.aanwijzen': 'Name this person',
  'stuurloos.kies_eerst': 'First pick who watches from now on.',
  'stuurloos.niemand':
    'There\'s nobody in your groups to name right now. Once someone joins, you can do it here.',
  'stuurloos.afwikkelen': 'I\'ve kept it',
  'stuurloos.zeker': 'Mark this agreement as done?',
  'stuurloos.afwikkelen_uitleg':
    'This notes that you kept your agreement. There\'s no witness left to confirm it, so it rests on your word alone. It can\'t be undone.',
  'stuurloos.ja_afwikkelen': 'Yes, mark it done',
  'stuurloos.terug': 'Back',
  'commitment.fout.herstel': 'That didn\'t work. Please try again.',
  'commitment.herstel.heeft_getuige':
    'This agreement still has a witness. You can only hand it over once your witness has closed their account.',
  'commitment.herstel.niet_verschuldigd':
    'This agreement isn\'t up yet. Until then, you can simply withdraw it.',
  'commitment.herstel.getuige_leest_hem_niet':
    'This person can\'t see your agreement, because you\'re no longer in the team. Mark it done if you\'ve kept it.',
  'commitment.herstel.geen_groepsgenoot':
    'You can only pick someone you share a group with.',
  'commitment.herstel.niet_jezelf': 'You can\'t be your own witness.',
  'commitment.fout.spoor': 'The history couldn\'t be loaded.',

  'validatie.commitment_kort': 'Write down what you\'re holding yourself to.',
  'validatie.commitment_lang': 'At most 500 characters.',
  'validatie.link': 'This isn\'t a valid link.',
  'validatie.link_https': 'An image link has to start with https://.',

  'bevestiging.annuleren': 'Cancel',
  'bevestiging.weekdoel_afsluiten.titel': 'Close this week?',
  'bevestiging.weekdoel_afsluiten.uitleg':
    'The weekly goal stays, and counts as a missed week once your week is over. ' +
    'That costs one point and breaks your streak, unless you spend a week pass on it. ' +
    'You can carry it over to next week afterwards.',
  'bevestiging.weekdoel_afsluiten.knop': 'Close',

  'bevestiging.weekdoel_verwijderen.titel': 'Delete this weekly goal?',
  'bevestiging.weekdoel_verwijderen.uitleg':
    'Only meant for a mistake: a duplicate entry, or a weekly goal under the wrong goal. The row disappears and nothing is kept. Only possible shortly after creating it, and as long as you haven\'t submitted anything.',
  'bevestiging.weekdoel_verwijderen.knop': 'Delete',

  'bevestiging.weekdoel_doorschuiven.titel': 'Carry over to this week?',
  'bevestiging.weekdoel_doorschuiven.uitleg':
    'You get the same weekly goal again in the week that\'s running now. ⚠️ The missed week stays missed: the point is already booked and your streak is already broken. Carrying over moves the work, it doesn\'t repair your streak.',
  'bevestiging.weekdoel_doorschuiven.knop': 'Carry over',

  'bevestiging.doel_verwijderen.titel': 'Delete this goal?',
  'bevestiging.doel_verwijderen.uitleg':
    'Only meant for a goal you just created by accident. It works as long as nothing ' +
    'hangs off it: no weekly goals, no points, not shared with a group. ' +
    'Does your goal have history? Archive it instead. Then everything is kept.',
  'bevestiging.doel_verwijderen.knop': 'Delete',

  'bevestiging.doel_afronden.titel': 'Complete this goal?',
  'bevestiging.doel_afronden.uitleg':
    'Every group this goal is linked to gets a message that you completed it, and a chat message can\'t be taken back. Finish on time and your reward is released and an agreement you\'d set expires. Finish after the target date and your reward lapses while your agreement stands: it\'s up then. This can\'t be undone.',
  'bevestiging.doel_afronden.knop': 'Complete',

  'viering.weekdoel.titel': 'Your week is confirmed',
  'viering.weekdoel.tekst': 'A buddy confirmed your week. It counts.',
  'viering.zelfbevestigd.titel': 'Your week is in',
  'viering.zelfbevestigd.tekst': 'Your group doesn\'t ask for a buddy\'s confirmation, so your week counts straight away.',
  'viering.mijlpaal.titel': 'Milestone reached',
  'viering.mijlpaal.tekst': 'A piece of your goal is done. This one is worth pausing for.',
  'viering.doel.titel': 'Your goal is done',
  'viering.doel.tekst': 'You saw this through from start to finish. Most people don\'t.',
  'viering.wissel.week_binnen': 'Another week in.',
  'viering.wissel.staat': 'That one stands.',
  'viering.wissel.op_rij': "That's week {n} in a row.",
  'viering.prestatie': 'You earned a new achievement.',
  'viering.prestatie_bekijken': 'View',

  'hulpvraag.opening': 'I\'m behind on "{doel}".',
  'hulpvraag.tijd_een_week': ' I have 1 week left.',
  'hulpvraag.tijd_weken': ' I have {weken} weeks left.',
  'hulpvraag.slot': ' Any ideas?',

  'risico.label.on_track': 'On track',
  'risico.label.at_risk': 'Watch out',
  'risico.label.behind': 'Behind',
  'risico.label.unreachable': 'Deadline out of reach',

  'eenheid.mijlpaal_een': '1 milestone',
  'eenheid.mijlpaal_meer': '{n} milestones',
  'eenheid.dag_een': '1 day',
  'eenheid.dag_meer': '{n} days',
  'eenheid.week_een': '1 week',
  'eenheid.week_meer': '{n} weeks',
  'eenheid.schakel_een': '1 link',
  'eenheid.schakel_meer': '{n} links',

  'risico.unreachable.datum_is_er_een':
    'Your target date is here, and {mijlpalen} is still open. Move your date or take work out.',
  'risico.unreachable.datum_is_er_meer':
    'Your target date is here, and {mijlpalen} are still open. Move your date or take work out.',
  'risico.unreachable.te_veel_werk_een':
    '{mijlpalen} is still open and {tijd}. Even at one milestone a week you wouldn\'t make it.',
  'risico.unreachable.te_veel_werk_meer':
    '{mijlpalen} are still open and {tijd}. Even at one milestone a week you wouldn\'t make it.',
  'risico.tijd_over_een': 'there is 1 week left',
  'risico.tijd_over_meer': 'there are {n} weeks left',
  'risico.unreachable.kaal': 'There\'s more work left than there\'s time until your target date.',

  'risico.behind.niets_afgerond':
    'You haven\'t finished a week in the last {weken_bekeken}, and there\'s still work open. This is the moment to make your goal smaller or move your date.',
  'risico.behind.tempo':
    'You made {gehaald} of your last {weken_bekeken}. Finishing {mijlpalen} in {weken} needs a higher pace than that.',
  'risico.behind.kaal': 'You need a higher pace than you managed these last weeks.',

  'risico.at_risk.vloer':
    'You\'re making your weeks, but almost always at the minimum. That counts in full. It just keeps pushing your stretch goal further away.',
  'risico.at_risk.deels':
    'You finish something every week, but none of the last {weken_bekeken} completely. Plan less per week, or set a minimum for what keeps slipping.',
  'risico.at_risk.tempo':
    'You have {mijlpalen} to go in {weken}. That asks {benodigd} per week; you\'re at {tempo} now.',
  'risico.at_risk.kaal': 'You\'re still inside the lines, but there\'s little room left.',

  'risico.on_track.geen_geschiedenis':
    'No history to go on yet, and that\'s fine. A new goal starts on track.',
  'risico.on_track.tempo_een':
    'You made last week, with {mijlpalen} to go in {weken}. That will work out.',
  'risico.on_track.tempo_meer':
    'You made {gehaald} of your last {weken_bekeken}, with {mijlpalen} to go in {weken}. That will work out.',
  'risico.on_track.kaal': 'Your pace is enough for what\'s left.',

  'weekdoel.adempauze': 'Breather',
  'weekdoel.meegenomen': 'Carried into this week',
  'weekdoel.afgesloten': 'Closed',
  'weekdoel.niet_afgerond': 'Not finished',
  'weekdoel.nog_te_doen': 'Still to do',
  'weekdoel.plafond_gehaald': 'Stretch reached',
  'weekdoel.vloer_gehaald': 'Minimum reached',
  'weekdoel.gehaald': 'Done',
  'weekdoel.wacht_op_buddy': '{wat}: waiting for your buddy',
  'weekdoel.niemand_kan_goedkeuren': '{wat}. Share it with a group so a buddy can confirm it.',
  'weekdoel.delen_met_groep': 'Share with a group',
  'weekdoel.wacht_op_bevestigingen': '{wat}: {gedaan} of {nodig} confirmed',

  'paginakop.voortgang': 'Progress',
  'paginakop.meldingen_een': 'To confirm, {aantal} waiting',
  'paginakop.meldingen_meer': 'To confirm, {aantal} waiting',
  'reeks.geen': 'No streak yet',
  'reeks.een': '1 week in a row',
  'reeks.meer': '{n} weeks in a row',

  'ketting.niemand': 'Nobody is in yet',
  'ketting.net_begonnen': 'The week has just started',
  'ketting.jij_alleen': 'Your link is in',
  'ketting.voltallig': 'Everyone is in: the chain is closed',
  'ketting.schakels_een': '1 link this week',
  'ketting.schakels_meer': '{n} links this week',

  'weekpas.geen': 'No week pass yet',
  'weekpas.een': '1 week pass',
  'weekpas.meer': '{n} week passes',
  'weekpas.van_maximum': '{wat} of {maximum}',

  'punten.uitleg': 'Stretch reached +2, minimum reached +1, week missed −1, breather 0.',

  'weekpas.uitleg': 'A week pass keeps your streak alive when you miss a week. You still lose a point for that week; a pass protects your streak, not your points. You don\'t have to do anything: miss a week and we spend one automatically. Week passes are saved per goal. If your pass arrived later, you can still use it yourself for 48 hours. A group that may see more of you (Settings, under Privacy and groups) sees “Week pass” next to your name in the week after, and then knows you missed a week.',

  'weekpas.vol':
    'You have {voorraad}, and you can\'t hold more at once. Earn one while you\'re full and it comes free as soon as you use one.',
  'weekpas.nog_een_week': 'One more completed week',
  'weekpas.nog_weken': '{n} more completed weeks',
  'weekpas.eerste': '{nog} and your first week pass is ready.',
  'weekpas.volgende': '{nog} until the next one.',

  'chat.van_jou': 'You: {tekst}',
  'chat.van_ander': '{naam}: {tekst}',
  'chat.weghalen_label': 'Remove message: {tekst}',

  'delen.gekopieerd': 'Copied. Paste it into your chat',
  'delen.mislukt': 'Sharing doesn\'t work here. Select the link above',
  'delen.uitnodiging_onderwerp': '{naam} invites you to GoalBuddies',
  'delen.uitnodiging_onderwerp_zonder_naam': 'You\'re invited to GoalBuddies',
  'delen.uitnodiging_tekst': '{naam} invites you to the group “{groep}” on GoalBuddies, an app for working on your goals together with others. Open the link to see the group and join:\n{link}',
  'delen.uitnodiging_tekst_zonder_naam': 'You\'re invited to the group “{groep}” on GoalBuddies, an app for working on your goals together with others. Open the link to see the group and join:\n{link}',
  'linkvoorbeeld.titel': 'GoalBuddies',
  'linkvoorbeeld.beschrijving': 'Work on your goals together.',

  'stand.punten': 'Points',
  'stand.langste_reeks': 'Longest streak',

  'mijlpalen.geen': 'No milestones yet',
  'mijlpalen.voortgang_een': '{done} of {total} milestone',
  'mijlpalen.voortgang_meer': '{done} of {total} milestones',

  'keuzelijst.kies': 'Choose',
  'keuzelijst.niets_gekozen': 'nothing chosen yet',
  'keuzelijst.veld': '{label}: {keuze}',

  'datumkeuze.kies': 'Pick a date',
  'datumkeuze.niets_gekozen': 'no date yet',
  'datumkeuze.wissen': 'No date',
  'datumkeuze.vorige_maand': 'Previous month',
  'datumkeuze.volgende_maand': 'Next month',

  'weekstart.label': 'My week starts on',
  'weekstart.hint':
    'Decides when your weekly goals start over and when your points count. ' +
    'Changeable later; weekly goals you still have to do come along.',

  'weekpas.punt_toch_af': 'Last week wasn\'t completed, but your streak continues. One point did come off for that week.',
  'laden.mislukt': 'Nothing is lost: what you saved before is still there. If this keeps happening, it\'s on us.',
  'laden.opnieuw': 'Try again',
  'mijlpaal.procent': '{procent}%',
  'mijlpaal.voortgang_label_een': '{gehaald} of {totaal} milestone reached',
  'mijlpaal.voortgang_label_meer': '{gehaald} of {totaal} milestones reached',
  'privacy.kop_ziet': 'This group sees',
  'privacy.kop_nooit': 'This group never sees',
  'privacy.alles_tonen': 'Show all',
  'privacy.minder_tonen': 'Show less',
  'privacy.ziet.naam': 'Your name and your profile photo.',
  'privacy.ziet.doelen': 'The goals you link to the group, and how far you are with the milestones.',
  'privacy.ziet.reeks': 'Your streak per goal, also when it starts over. Anyone who keeps looking can tell which goal had a week that didn\'t work out.',
  'privacy.ziet.gemist': 'Also which weeks didn\'t work out.',
  'privacy.ziet.deze_week': 'Whether you did something this week, and "Week pass" or "Breather" by your name.',
  'privacy.ziet.xp': 'Your XP and your level.',
  'privacy.ziet.klassement': 'Your points in this group, on the leaderboard.',
  'privacy.ziet.berichten': 'What you write in the chat, and your weekly wrap-up.',
  'privacy.ziet.straf': 'An agreement or weekly promise you tie to this group yourself, once it\'s up: for which goal and which week.',
  'privacy.nooit.gemist': 'The weekly goal of a week you missed, and what you wrote with it.',
  'privacy.nooit.punten': 'Your points total and the points you lost.',
  'privacy.nooit.xp': 'Your XP and your level.',
  'privacy.nooit.aandeel': 'How far you are with your share of a team goal.',
  'privacy.nooit.losse_doelen': 'Goals you don\'t link to the group.',
  'privacy.nooit.dagzet': 'Your Daily Move, unless you pick this group for it.',
  'privacy.nooit.straf': 'What your agreement says, until it\'s up.',
  'privacy.samenvatting.beschermd': 'Protected: your group sees your progress and your streak, never the weekly goal you missed.',
  'privacy.samenvatting.beschermd_ja': 'Protected: your group sees your progress and your streak. After a missed week they see \'Week pass\', never the weekly goal itself.',
  'privacy.samenvatting.open': 'Open: your group also sees your missed weeks.',
  'privacy.deze_groep_kop': 'What this group sees of you',
  'privacy.groepen_kop': 'What each group sees of you',
  'privacy.groepen_leeg': 'You\'re not in a group yet.',
  'privacy.laden_mislukt': 'What your groups see couldn\'t be loaded.',
  'uitnodiging.doe_mee': 'Join {groep}',
  'uitnodiging.kern_beschermd': 'This group is protected: the others see your progress and your streak, never the weekly goal you missed. You can choose later what you share.',
  'uitnodiging.kern_open': 'This group is open: the others also see which weeks didn\'t work out.',
  'uitnodiging.wat_ziet_de_groep': 'What exactly does the group see?',
  'aanmelden.nog_een_stap': 'One more step and you are in {groep}.',
  'uitnodiging.open_waarschuwing': 'If you join, this group also sees your missed weeks.',
  'uitnodiging.titel': 'You\'ve been invited',
  'uitnodiging.titel_verlopen': 'This link no longer works',
  'uitnodiging.eyebrow': 'Buddy group',
  'uitnodiging.leeg_titel': 'This invitation no longer works',
  'uitnodiging.leeg_tekst': 'The link was withdrawn or replaced by a new one. Ask whoever invited you to send it again. Then you\'ll get the valid one straight away.',
  'uitnodiging.leden_een': '{n} member · huddle day {dag}',
  'uitnodiging.leden_meer': '{n} members · huddle day {dag}',
  'uitnodiging.leden_onbekend': 'Huddle day {dag}',
  'uitnodiging.geen_gedeeld_doel': 'Not working on a shared goal yet',
  'uitnodiging.pas_bij_meedoen': 'You\'ll see who is in and what they\'re working on once you join. That\'s deliberate: what people share here, they share with their group and not with everyone who gets the link.',
  'uitnodiging.wat_je_doet': 'What you\'ll be doing here',
  'uitnodiging.uitleg_kern': 'You pick one goal with a date on it. Each week you decide what you want to finish, and one of your buddies confirms that you did. That\'s all.',
  'uitnodiging.uitleg_missen_beschermd': 'Missing a week costs one point and nothing else. The group doesn\'t see the missed week, only that your streak starts again, unless you later choose to share more with your group.',
  'uitnodiging.uitleg_missen_open': 'Missing a week costs one point and nothing else. In this group the others do see it. That\'s what “open” above means.',
  'uitnodiging.al_lid': 'You\'re in the group',
  'uitnodiging.doorsturen': 'You\'re being taken to the group.',
  'uitnodiging.eerst_profiel': 'Finish your profile first. The group will be waiting for you.',
  'uitnodiging.naar_groep': 'Go to the group',
  'uitnodiging.profiel_afmaken': 'Finish profile',
  'uitnodiging.al_lid_titel': 'You\'re already in this group',
  'uitnodiging.al_lid_tekst': 'You\'re already a member with this account. You don\'t need to join again. To invite someone else, forward this link.',
  'uitnodiging.lid_onbekend': 'We couldn\'t check whether you\'re already in this group. Check above which account you\'re joining with.',
  'uitnodiging.controleren': 'Checking whether you\'re already in this group.',
  'account.ingelogd_als': 'Signed in as {naam}',
  'account.ingelogd_adres': 'Account: {adres}',
  'account.niet_ingelogd': 'You aren\'t signed in.',
  'account.verkeerd_account': 'Not right? Sign out on your profile and open the link again with the correct account.',
  'uitnodiging.deelnemen': 'Join this group',
  'uitnodiging.inloggen': 'Sign in or create an account',
  'uitnodiging.blijft_bewaard': 'Your invitation is kept on this device. Even if you have to confirm your email first, you\'ll come back here afterwards. You only join when you tap Join yourself.',
  'uitnodiging.van_ander': 'This invitation was opened on this device with a different account. You only join if you want to.',
  'uitnodiging.niet_nu': 'Not now',
  'uitnodiging.rondkijken': 'Just have a look around',
  'uitnodiging.deelnemen_mislukt': 'Joining didn\'t work. Please try again in a moment.',
  'veld.wachtwoord_tonen': 'Show',
  'veld.wachtwoord_verbergen': 'Hide',
  'spraak.starten': 'Speak',
  'spraak.stoppen': 'Stop',
  'spraak.luistert': 'Listening',
  'spraak.uitleg_titel': 'Your voice goes to the browser',
  'spraak.uitleg_body': 'To turn your words into text, your browser sends the recording to its own speech service. In Chrome and Edge that\'s a server run by the browser maker. So what you say leaves your device. If you\'d rather it didn\'t, just type; that works the same everywhere.',
  'spraak.uitleg_akkoord': 'Got it, start speaking',
  'spraak.uitleg_annuleren': 'I will type',
  'spraak.fout_geweigerd': 'The microphone is blocked for this site. Turn it on in your browser settings and try again.',
  'spraak.fout_verbinding': 'The speech service couldn\'t be reached. Check your connection and try again.',
  'spraak.fout_niets_verstaan': 'Nothing was picked up. Try again, a bit closer to the microphone.',
  'spraak.fout_algemeen': 'Speaking didn\'t work. Try again in a moment, or type your text.',
  'aanmelden.titel_nieuw': 'Create account',
  'aanmelden.titel_terug': 'Welcome to GoalBuddies',
  'aanmelden.eyebrow': 'GoalBuddies',
  'welkom.afscheid': 'Your account has been deleted.',
  'welkom.kop': 'Goals are better together.',
  'welkom.belofte': 'Pick one goal, share your week with your buddies, and celebrate what works.',
  'welkom.begin': 'Start with your first goal',
  'aanmelden.email': 'Email address',
  'aanmelden.email_hint': 'you@example.com',
  'aanmelden.wachtwoord': 'Password',
  'aanmelden.wachtwoord_hint': 'At least 8 characters. A short sentence works well and is easier to remember.',
  'aanmelden.knop_nieuw': 'Create account',
  'aanmelden.knop_inloggen': 'Sign in',
  'aanmelden.heb_al_account': 'I already have an account',
  'aanmelden.ben_nieuw': 'I\'m new here',
  'proefplan.titel': 'Build your weekly plan',
  'proefplan.eyebrow': 'Free, no account needed',
  'proefplan.intro': 'Type a goal and say what your week looks like. You get a four-week plan with a stretch goal and a minimum straight away. The minimum is the version you can still reach in your worst week.',
  'proefplan.doel_label': 'Your goal',
  'proefplan.doel_placeholder': 'For example: run every week',
  'proefplan.dagen_label': 'On how many days a week do you want to work on it?',
  'proefplan.dagen_optie': '{aantal}',
  'proefplan.drukte_label': 'How busy is your life right now?',
  'proefplan.drukte_rustig': 'Calm',
  'proefplan.drukte_gewoon': 'Normal',
  'proefplan.drukte_vol': 'Packed',
  'proefplan.ervaring_label': 'How often did this work for you before?',
  'proefplan.ervaring_nieuw': 'Never yet',
  'proefplan.ervaring_opnieuw': 'A few times',
  'proefplan.ervaring_gewend': 'It\'s a habit',
  'proefplan.leeg': 'Fill in your goal and your plan appears here.',
  'proefplan.plan_kop': 'Your plan for {doel}',
  'proefplan.week': 'Week {nummer}',
  'proefplan.plafond': 'Stretch: {aantal} days',
  'proefplan.plafond_een': 'Stretch: 1 day',
  'proefplan.vloer': 'Minimum: {aantal} days',
  'proefplan.vloer_een': 'Minimum: 1 day',
  'proefplan.vloer_uitleg': 'Reach the minimum and the week still counts.',
  'proefplan.privacy': 'Nothing is stored or sent while you type. That only happens when you tap the save button.',
  'proefplan.privacy_ingelogd': 'Nothing is stored or sent. Close this screen and your input is gone.',
  'proefplan.mee_kop': 'Take this plan to your account',
  'proefplan.mee_tekst': 'We then keep your goal and your three choices on our server, without your name or email address. We delete them after {dagen} days, or sooner if you turn the plan into a goal or discard it.',
  'proefplan.mee_toestemming': 'Because this is about your health, we only keep your plan if you agree.',
  'proefplan.mee_knop': 'Save and create an account',
  'proefplan.mee_knop_ja': 'Yes, save and create an account',
  'proefplan.mee_zonder': 'Continue without this plan',
  'proefplan.mee_mislukt': 'Your plan couldn\'t be saved. Try again, or continue without this plan.',
  'proefplan.mee_vol': 'We can\'t save plans right now. Try again later, or continue without this plan.',
  'proefplan.aanmelden_kop': 'Your plan comes with you',
  'proefplan.aanmelden_tekst': 'Create your account below or sign in. Your plan will then be waiting on Today. Don\'t reload or close this page before that, or the plan loses its link to your account.',
  'proefplan.wacht_kop': 'Your plan is ready',
  'proefplan.wacht_tekst': 'You made a plan for {doel}. We keep it until {datum}.',
  'proefplan.wacht_knop': 'View your plan',
  'proefplan.wacht_laden': 'Your plan couldn\'t be loaded.',
  'proefplan.wacht_wissen_mislukt': 'Your plan couldn\'t be discarded. Try again.',
  'proefplan.wacht_leeg_titel': 'No plan is waiting',
  'proefplan.wacht_leeg_tekst': 'Your plan has become a goal, was discarded or has expired.',
  'proefplan.wacht_leeg_knop': 'Create a goal',
  'proefplan.over_titel': 'Your plan',
  'proefplan.over_eyebrow': 'Brought to your account',
  'proefplan.over_uitleg': 'Turn this into a goal and week 1 starts now. Weeks 2, 3 and 4 are ready in your weekly plan.',
  'proefplan.over_maak': 'Turn this into a goal',
  'proefplan.over_weg': 'Discard this plan',
  'proefplan.dag_een': '1 day',
  'proefplan.dagen': '{aantal} days',
  'proefplan.knop_ingelogd': 'Make this plan in the app',
  'proefplan.eerlijk': 'This example doesn\'t carry over. In the app you type your goal again and adjust it as you like.',
  'aanmelden.proef_ingang': 'Try it without an account first',
  'aanmelden.bestaand_account': 'Or use an existing account',
  'aanmelden.alleen_browser': 'Signing in with Google currently only works in the browser.',
  // Second entry: work — QS8-663
  'aanmelden.positionering': 'Reach your goals with people in your corner. One step a week, and no one keeping score on you.',
  'aanmelden.werk_link': 'Here through work?',
  'aanmelden.werk_kop': 'I\u2019m joining through work',
  'aanmelden.werk_tekst': 'Got an invitation link or a code from your employer? Create an account first; then you join your team. Your team sees the team bar and your own share, never how far anyone else is.',
  'aanmelden.werk_knop': 'Save code',
  'aanmelden.werk_onthouden': 'Code saved. Create or pick your account above, then join with one tap.',
  'beoordeling.titel': 'Confirm',
  'beoordeling.leeg_titel': 'Nothing to confirm',
  'beoordeling.leeg_tekst': 'As soon as a buddy finishes a week, it shows up here. One line back is enough. That\'s the point.',
  'beoordeling.terugdraai_venster': 'Wrong buddy? You can still undo this for {minuten} minutes.',
  'beoordeling.terugdraaien': 'Undo',
  'beoordeling.klopt_zo': 'Looks right',
  'beoordeling.vraag_titel': 'What would you like to know?',
  'beoordeling.vraag_uitleg': 'A question, not a judgement. Most confusion is just confusion.',
  'beoordeling.vraag_hint': 'How far did you get with the second chapter?',
  'beoordeling.vraag_versturen': 'Send question',
  'beoordeling.toch_niet': 'Never mind',
  'beoordeling.goedkeuren': 'Confirm',
  'beoordeling.vertel_meer': 'Tell me more',
  'beheer.titel': 'Manage group',
  'beheer.eyebrow': 'Admins only',
  'beheer.geen_beheerder_titel': 'Only an admin can set up this group',
  'beheer.geen_beheerder_tekst': 'You\'re a member of this group, but not an admin. Ask whoever created the group to change the name, the huddle day or the invite link.',
  'beheer.naam': 'Group name',
  'beheer.naam_hint': 'The Thursday club',
  'beheer.huddledag_uitleg': 'Changing this doesn\'t break a running chain: a link carries the week it was made in, and that\'s never recalculated.',
  'beheer.bewijs_label': 'How much proof does this group ask for?',
  'beheer.bewijs_hint': 'A thumbs up on a claim is a formality. One sentence costs ten seconds and gives your buddy something to respond to. That\'s what gets the conversation going.',
  'beheer.bewijs_wijzigen': 'Changing this doesn\'t affect existing completions.',
  'beheer.opslaan': 'Save',
  'beheer.link_titel': 'Invite link',
  'beheer.link_uitleg': 'Whoever opens this link sees the group and how many people are in it, even without an account. What you share in goals is only visible after joining. Still, only share the link with people you want in.',
  'beheer.deel': 'Share the invitation',
  'deelkaart.toon': 'Show the share card',
  'deelkaart.verberg': 'Hide the share card',
  'deelkaart.doe_mee': 'Join us',
  'deelkaart.qr_label': 'QR code to the invitation for {groep}',
  'deelkaart.bewaar': 'Save as image',
  'deelkaart.bewaard': 'The image is saved',
  'deelkaart.mislukt': 'Saving doesn\'t work here. Take a screenshot',
  'deelkaart.deel': 'Share as image',
  'deelkaart.deel_mislukt': 'Sharing doesn\'t work here. Take a screenshot',
  'deelkaart.uitleg': 'The card itself names only the group, no members. Whoever scans the code sees and gets what any invitation link gives, so share it only where you\'d share the link. A saved image outlives the link; closing the link kills the code, not the image.',
  'beheer.kopieer': 'Or copy it by hand',
  'beheer.link_gesloten': 'The link is closed. Nobody can get in with it right now.',
  'beheer.nieuwe_link': 'Create a new link',
  'beheer.link_openzetten': 'Open the link again',
  'beheer.link_sluiten': 'Close the link',
  'beheer.sluiten_uitleg': 'Closing keeps the code but refuses everyone. Creating a new link replaces the code, and then the old one is dead for good. That\'s what you do when a link ended up somewhere it shouldn\'t have.',
  'beheer.terug': 'Back to the group',
  'beheer.melding_gesloten': 'The link is closed.',
  'beheer.melding_open': 'The link is open again.',
  'onboarding.profiel_leeg_titel': 'We can\'t load your details right now.',
  'onboarding.profiel_leeg_tekst': 'Nothing is lost: your goals and groups are still there.',
  'onboarding.profiel_fout_tekst': 'Your account is there. Try again in a moment; if it still doesn\'t work, it\'s on us.',
  'onboarding.uitleg.kop': 'One goal, with a date on it',
  'onboarding.uitleg.doel': 'You start with one goal that has to be finished on a day you pick. Not five goals. One.',
  'onboarding.uitleg.week': 'Each week you decide what you want to finish. At the end of your week you tick off what worked.',
  'onboarding.verder': 'Next',
  'onboarding.account_ingang': 'Sign out or delete your account',

  // Navigation — QS8-211. Deliberately separate from any one screen.
  'knop.verwijderen': 'Delete',
  'knop.weghalen': 'Remove',
  'nav.terug': 'Back',
  'nav.naar_overzicht': 'Done, to my overview',
  'onboarding.profiel_titel': 'A bit about you',
  'onboarding.naam': 'What\'s your name?',
  'onboarding.naam_hint': 'This is what your buddies see. A first name is enough.',
  'onboarding.naam_plaatshouder': 'For example, Sam',
  'onboarding.naam_opnieuw_titel': 'What should we call you?',
  'onboarding.naam_opnieuw_uitleg': 'You hadn\'t picked a name yet. Pick one now: this is what your buddies see, also in a group with people you don\'t know yet. Until you pick one, it says “No name yet”.',
  'onboarding.tijdzone_van_telefoon': 'Time zone: {zone}, from your phone.',
  'onboarding.waarvoor': 'What brings you here?',
  'onboarding.waarvoor_hint': 'Did you come in to help a friend? Then you don\'t need a goal yourself. You can always make one later.',
  'onboarding.zelf_doel': 'I want a goal of my own',
  'onboarding.kom_helpen': 'I\u2019m here to help a friend',
  'onboarding.klaar': 'Done',
  'groepdetail.zichtbaarheid': 'This group’s visibility: {stand}',
  'groepdetail.titel': 'Your group',
  'groepdetail.titel_naam': 'Your group: {naam}',
  'groepdetail.titel_zonder_groep': 'Group',
  'groepdetail.inhoud': 'On this page you\'ll find, among others: {onderdelen}',
  'groepdetail.eyebrow': 'Huddle day {dag}',
  'groepdetail.eyebrow_vandaag': 'Today is the huddle day',
  'groepdetail.geen_lid_titel': 'You don\'t have access to this group',
  'groepdetail.geen_lid_tekst': 'You aren\'t a member of this group, or it no longer exists. Ask for a new invite link if you belong here.',
  'groepdetail.slaapt': 'This group is asleep: nothing has happened for a while, so the reminders stopped. As soon as someone finishes a week, it wakes right up.',
  'groepdetail.ketting_mislukt': 'The Chain couldn\'t be loaded.',
  'groepdetail.deze_week_uitleg': 'For members who share this with the group, you also see whether they have ticked off or submitted something this week for a goal in this group. It doesn\'t say which day or how often. The group week starts on {dag}. If there\'s nothing next to a name, that says nothing about their week.',
  'groepdetail.pauze_uitleg': '“Breather” means that at least one goal is on hold right now; there\'s no ‘Week done’ then. “Week pass” means that a week pass is protecting someone’s streak after a missed week.',
  'groepdetail.deel_mislukt': 'Part of this group couldn\'t be loaded.',
  'groepdetail.deze_week_mislukt': 'Who has done something this week or is taking a breather couldn\'t be loaded.',
  // QS8-1066 (K34): het blok bovenaan het groepsscherm.
  'groepdetail.nu_kop': 'Now',
  'groepdetail.gesprek_uitleg': 'The weekly wrap-up is the fixed moment on the huddle day: three questions, and everyone’s answers on one card. The chat is for the rest of the week.',
  'groepdetail.naar_weekafsluiting': 'The weekly wrap-up',
  'groepdetail.naar_chat': 'Group chat',
  'groepdetail.link_uitleg': 'Whoever opens this link sees the group and how many people are in it, even without an account. Only share it with people you want in.',
  'demping.titel': 'Mute group',
  'demping.uitleg_uit': 'Muting turns off notifications from this group: you won\'t be notified when a buddy is waiting for your confirmation.',
  'demping.uitleg_aan': 'This group is muted: you won\'t be notified when a buddy is waiting for your confirmation.',
  'demping.blijft': 'Anything about your own work still comes through, such as a buddy confirming it. Your membership, points, streak and right to confirm don\'t change; you can still confirm in the app.',
  'demping.privacy': 'Only you can see that you muted. The group gets no message about it and can\'t see it anywhere.',
  'demping.dempen': 'Mute group',
  'demping.opheffen': 'Unmute',
  'demping.dempen_label': 'Mute notifications from this group',
  'demping.opheffen_label': 'Unmute this group',
  'demping.laden_mislukt': 'The mute setting couldn\'t be loaded.',
  'demping.zetten_mislukt': 'The mute setting couldn\'t be changed. Please try again shortly.',
  'porren.instelling_titel': 'Nudges from group members',
  'porren.instelling_uitleg': 'When this is on, group members you share more with can give you a nudge. Turn it off and it applies to everyone, in all your groups. Nobody is told, but your group members will no longer see the nudge button next to your name.',
  'porren.instelling_schakel': 'Nudges from group members',
  'porren.instelling_aan': 'Nobody can nudge you.',
  'porren.instelling_uit': 'Group members you share more with can nudge you.',
  'porren.instelling_laden_mislukt': 'Your nudge setting couldn\'t be loaded.',
  'porren.knop': 'Nudge',
  'porren.knop_label': 'Nudge {naam}',
  'porren.klaar': 'Sent.',
  'porren.gepord_vandaag': 'Already nudged today',
  'porren.dagmax': 'You have used all your nudges for today. You can nudge again tomorrow.',
  'porren.nu_niet': 'Nudging isn\'t possible right now.',
  'porren.mislukt': 'That didn\'t work. Please try again in a moment.',
  'porren.laden_mislukt': 'Your nudges couldn\'t be loaded.',
  'porren.ontvangen': '{naam} is thinking of you.',
  'porren.gezien_knop': 'Got it',
  'porren.antwoord.ik_ga_ervoor': "I'm on it",
  'porren.antwoord.bedankt': 'Thanks',
  'porren.antwoord_label': 'Reply to {naam}: {antwoord}',
  'porren.antwoord_verstuurd': 'Your reply was sent.',
  'porren.antwoord_uitleg': 'Only {naam} sees your reply.',
  'porren.antwoord_ontvangen.ik_ga_ervoor': '{naam} is on it.',
  'porren.antwoord_ontvangen.bedankt': '{naam} says thanks for your nudge.',
  'groepdetail.beheren': 'Manage group',
  'groepdetail.naar_groepen': 'Go to my groups',
  'deadlineverzoek.leeg_titel': 'Nothing to decide',
  'deadlineverzoek.leeg_tekst': 'As soon as someone asks for a new target date, it shows up here.',
  'deadlineverzoek.van_naar': 'From {oud} to {nieuw}.',
  'deadlineverzoek.reden_label': 'Would you like to add anything?',
  'deadlineverzoek.reden_hint': 'May be empty. One sentence helps your buddy more than a bare refusal.',
  'deadlineverzoek.reden_voorbeeld': 'Shall we first see whether we can make it workable together?',
  'deadlineverzoek.versturen': 'Send',
  'deadlineverzoek.toch_niet': 'Never mind',
  'deadlineverzoek.akkoord': 'Agreed',
  'deadlineverzoek.liever_niet': 'Rather not',
  'deadlineverzoek.straf_staat_erop':
    'This goal carries an agreement its owner set for themselves. If you agree, the date it comes up moves along with it.',
  'deadlineverzoek.straf_onbekend':
    'We couldn\'t check whether this goal carries an agreement.',
  'koppel.ontkoppel': 'Stop sharing with this group',
  'koppel.titel': 'Share your goal with this group',
  'koppel.uitleg_beschermd': 'As long as you link nothing, nobody here sees what you\'re working on. Linking shares the title, your milestone progress, your submitted and confirmed weeks and your current streak. Your notes and photos only while a week is waiting for a verdict, or when you share one yourself. Not your personal point total. The app doesn\'t show the group a missed week or a week carried over, unless this group sees more of you (Settings, under Privacy and groups). Then it also sees whether you have ticked off or submitted something this week, whether you have a breather and whether a week pass was used after a missed week. It then sees your level and XP too. The group does see a streak that stands at zero. If the group has a leaderboard, the points you earn in this group can appear there. You can always undo it.',
  'koppel.uitleg_open': 'As long as you link nothing, nobody here sees what you\'re working on. This group is open: linking shares the title, your milestone progress and your weeks, including the weeks you didn\'t make. Your notes and photos only while a week is waiting for a verdict, or when you share one yourself. Your personal point total stays yours. You can always undo it.',
  'koppel.geen_doel_titel': 'You don\'t have a goal to share yet',
  'koppel.geen_doel_tekst': 'Start with one goal with a date on it. After that you can link it to this group here.',
  // QS8-1058: all your active goals are already linked to this group.
  'koppel.alles_gekoppeld_titel': 'All your goals are in this group',
  'koppel.alles_gekoppeld_tekst': 'Make a new goal and you can link it here too.',
  'koppel.nieuw_doel': 'New goal',
  'deling.kop': 'Shared with',
  'deling.uitleg':
    'One goal may sit in more than one group. Each group is a separate permission: you ' +
    'link and unlink them independently.',
  'deling.nergens': 'You aren\'t sharing this goal with anyone yet. It\'s only on your screen.',
  'deling.geen_groepen':
    'You aren\'t in a group yet. As soon as you have one, you can link this goal to it here.',
  'deling.overal': 'This goal is in all of your groups.',
  'deling.koppel_kop': 'Also share with',
  'deling.koppel': 'Share with {naam}',
  'deling.uitleg_beschermd':
    'Protected. This group sees the title, your milestone progress, your submitted and confirmed weeks and your current streak. Your notes and photos only while a week is waiting for a verdict, or when you share one yourself. Not your personal point total. The app doesn\'t show the group a missed week or a week carried over, unless this group sees more of you (Settings, under Privacy and groups). Then it also sees whether you have ticked off or submitted something this week, whether you have a breather and whether a week pass was used after a missed week. It then sees your level and XP too. The group does see a streak that stands at zero. If the group has a leaderboard, it can see points there that you earn in this group.',
  'deling.uitleg_open':
    'Open. This group sees the title, your milestone progress and your weeks, including the weeks you didn\'t make. Your notes and photos only while a week is waiting for a verdict, or when you share one yourself. Your personal point total stays yours.',
  'deling.welke_groep': 'Which group decides?',
  'deling.welke_groep_hint':
    'This goal sits in more than one group. Only the group you pick here reads your ' +
    'explanation and decides on the new date.',
  'deling.kies_eerst': 'First pick which group decides.',
  'deelnemen.titel': 'Join',
  'deelnemen.eyebrow': 'With a code',
  'deelnemen.code_label': 'Invite code or link',
  'deelnemen.code_hint': 'Twelve characters. Dashes, spaces and the whole link are fine; we strip those ourselves.',
  'deelnemen.herkend': 'Recognised as: {code}',
  'deelnemen.nog_niet_herkend': 'No valid code recognised yet.',
  'deelnemen.knop': 'Join this group',
  'deelnemen.werkt_niet': 'Code not working?',
  'deelnemen.werkt_niet_uitleg': 'A link may have been withdrawn, or replaced by a new one. Ask whoever invited you to send the link again. That one will be valid.',
  'deelnemen.terug': 'Back',
  'groepnieuw.titel': 'New group',
  'groepnieuw.eyebrow': 'New group',
  // QS8-1066 (K37): de huddledag ingeklapt, standaard je eigen week-start.
  'groepnieuw.huddledag_samenvatting': 'Huddle day: {dag}',
  'groepnieuw.huddledag_standaard': 'The same day your own week starts. You can still change it later.',
  'groepnieuw.wijzigen': 'Change',
  'groepnieuw.huddledag_wijzigen_label': 'Change huddle day',
  'groepnieuw.naam': 'What\'s your group called?',
  'groepnieuw.naam_hint': 'Two to sixty characters. Something you\'ll recognise in a WhatsApp message.',
  'groepnieuw.naam_voorbeeld': 'The Thursday club',
  'groepnieuw.huddledag': 'Huddle day',
  'groepnieuw.huddledag_hint': 'The day you come together. It decides the weekly wrap-up, The Chain and the group overview. Not when your own weekly goals reset: that stays your personal week start day.',
  'groepnieuw.later_wijzigen': 'Changeable later. A running chain doesn\'t break from it: links stay in the week they were made.',
  'groepnieuw.wat_daarna': 'What happens next',
  'groepnieuw.wat_daarna_a': 'You get an invite link you can share. Whoever opens it sees the group and how many people are in it, even without an account. What you share about your goals is only visible after joining. You can always refresh or close the link.',
  'groepnieuw.wat_daarna_b': 'You become the admin. A group can hold twelve people, but three to five works best in practice.',
  'groepnieuw.aanmaken': 'Create group',
  'groepnieuw.annuleren': 'Cancel',
  'tab.vandaag': 'Today',
  'tab.doelen': 'Goals',
  'tab.groep': 'Group',
  'tab.profiel': 'Me',
  'tab.melding_wacht': 'a notification is waiting',
  'tab.navigatie': 'Main menu',
  'startmelding.kop': 'The app hasn\'t started yet',
  'startmelding.tekst': 'Reload the page. If that doesn\'t help, check your internet connection.',
  'startmelding.knop': 'Reload',
  'vangnet.kop': 'The app couldn\'t continue',
  'vangnet.tekst': 'Something went wrong while building this screen. Go back to the start screen. If it keeps failing, restart the app.',
  'vangnet.opnieuw': 'Go to the start screen',
  'tab.fout_kop': 'This screen couldn\'t be shown',
  'tab.fout_tekst': 'Your data wasn\'t touched, and the menu still works.',
  'doelen.titel': 'Goals',
  'doelen.leeg_titel': 'Start with one goal',
  'doelen.leeg_tekst': 'Say in one sentence what you want to achieve. The Goal Coach turns it into milestones and a first week.',
  'doelen.leeg_coach': 'Create a goal with the Goal Coach',
  'groepen.heb_link': 'I have an invite link',
  'vandaag.eerste_titel': 'Start with one goal',
  'vandaag.eerste_tekst': 'Say in one sentence what you want to achieve. The Goal Coach turns it into milestones and a first week.',
  'vandaag.eerste_knop': 'Create my first goal',
  'doelen.van_totaal': '{aantal} of {totaal} goals.',
  'doelen.nieuw': 'New goal',
  'doelen.zelf_invullen': 'Rather fill it in myself',
  'doelen.meer_laden': 'Load more goals',
  'doelen.doel': 'Goal',
  'doelen.streefdatum': 'Target date {datum}',
  'doelen.datum_verstreken': 'Date passed',
  'doelen.weken_afgerond_een': '1 week completed',
  'doelen.weken_afgerond_meer': '{n} weeks completed',
  'groepen.titel': 'Your groups',
  'groepen.leeg_titel': 'No buddy group yet',
  'groepen.leeg_tekst': 'Three people is the best size: big enough that someone always responds, small enough that you really know each other. Create a group, or open the invite link you were sent.',
  'groepen.uitleg_kop': 'Your group has your back',
  'groepen.uitleg_ziet': "Your group sees your progress and your streak, never a weekly goal you missed. If you tie an agreement to the group yourself, it only sees it once it's up.",
  'groepen.uitleg_goedkeuren': 'In most groups a buddy confirms your week. You can never confirm your own week. A group can also choose to let your check-off count straight away.',
  'groepen.uitleg_link': 'What does my group see?',
  'groepen.aanmaken': 'Create group',
  'groepen.nieuw': 'New group',
  'groepen.heb_code': 'I have an invite',
  'groepen.ontdekken': 'Find a group to join',
  'groepen.mensen_zoeken': 'Find someone by name',
  'groepen.wachten_onbekend': 'Are buddies waiting on you?',
  'groepen.wacht_een': 'One buddy is waiting on you',
  'groepen.wachten_meer': '{n} buddies are waiting on you',
  'groepen.week_afgerond': 'They finished their week. One line back is enough. That\'s the whole point.',
  'groepen.beoordelen': 'Confirm',
  'groepen.slaapt': 'This group is asleep. As soon as someone finishes a week, it wakes right up.',
  'groepen.huddledag': 'Huddle day: {dag}',
  'groepen.huddledag_vandaag': 'Huddle day: today',
  'groepen.sectie_prive': 'Personal',
  'groepen.sectie_werk': 'Work',
  'groepen.sectie_werk_naam': 'Work · {naam}',
  'uiterlijk.laden': 'Loading your choices.',
  'uiterlijk.stijl_kop': 'Style',
  'uiterlijk.stijl_uitleg': 'Choose your style. Classic is the default.',
  'uiterlijk.stijl_a': 'Calm',
  'uiterlijk.stijl_b': 'Classic',
  'uiterlijk.stijl_c': 'Colourful',
  'uiterlijk.variant_kop': 'Colour variant',
  'uiterlijk.variant_baai': 'Bay',
  'uiterlijk.variant_avondgloed': 'Afterglow',
  'uiterlijk.variant_bosrand': 'Forest edge',
  'uiterlijk.variant_pruim': 'Plum',
  'uiterlijk.variant_koraal': 'Coral',
  'uiterlijk.weergave_kop': 'Mode',
  'uiterlijk.weergave_uitleg': 'If you pick System, the app follows your device setting, including when it switches in the evening.',
  'uiterlijk.weergave_donker': 'Dark',
  'uiterlijk.weergave_licht': 'Light',
  'uiterlijk.weergave_systeem': 'System',
  'uiterlijk.emoji_kop': 'Emoji on achievements',
  'uiterlijk.emoji_uitleg': 'Only affects the emoji on your achievement cards. Emoji you type yourself always stay.',
  'uiterlijk.emoji_aan': 'On',
  'uiterlijk.emoji_uit': 'Off',
  'uiterlijk.voorvertoning_label': 'Preview of your appearance',
  'uiterlijk.voorvertoning_kop': 'This is how it looks',
  'uiterlijk.voorvertoning_gehaald': 'Done',
  'uiterlijk.voorvertoning_bezig': 'In progress',
  'uiterlijk.voorvertoning_knop': 'Finish weekly goal',
  'uiterlijk.voorvertoning_stijl': 'Appearance: {naam}',
  'uiterlijk.privacy': 'Your appearance belongs to your account.',
  'uiterlijk.alleen_lokaal': 'Your choice is saved on this device and not yet on your account. It\'s reconciled the next time the app starts.',
  'statistiek.titel': 'Your statistics',
  'prestaties.titel': 'Your achievements',
  'prestaties.ingang_titel': 'Your achievements',
  'prestaties.ingang_uitleg': 'Your level, your XP and everything you have earned.',
  'prestaties.ingang_knop': 'View achievements',
  'prestaties.niveau': 'Level {niveau}',
  'prestaties.niveau_nul': 'No level yet',
  'prestaties.xp_laden': 'Loading your level.',
  'prestaties.xp_niet_beschikbaar': 'Your level can\'t be shown right now. Your achievements below are still there.',
  'prestaties.xp_voortgang': 'Level {niveau}: {xp} XP, the next level starts at {volgende} XP.',
  'prestaties.xp_hoogste': 'Level {niveau}: {xp} XP. This is the highest level.',
  'prestaties.xp_begin': '{xp} XP. Your first level starts at {volgende} XP.',
  'prestaties.categorie_eerste_stappen': 'First steps',
  'prestaties.categorie_reeksen': 'Streaks',
  'prestaties.zeldzaamheid_gewoon': 'Common',
  'prestaties.zeldzaamheid_ongewoon': 'Uncommon',
  'prestaties.zeldzaamheid_zeldzaam': 'Rare',
  'prestaties.zeldzaamheid_xp': '{zeldzaamheid}, worth {xp} XP',
  'prestaties.behaald_op': 'Earned on {datum}',
  'prestaties.nog_te_behalen': 'Still to earn',
  'prestaties.rij_label': '{naam}. {zeldzaamheid}, {xp} XP. {status}.',
  'prestaties.leeg_titel': 'No achievements yet',
  'prestaties.leeg_tekst': 'Your achievements will show up here. The ones marked "Still to earn" are what you can still earn; your first comes sooner than you think.',
  'prestaties.privacy': 
    'Only you can see your achievements, except an achievement you share yourself. A group you show more to also sees your level and XP. What you earned stays.',
  'prestaties.deel_knop': 'Share with a group',
  'prestaties.deel_knop_label': '{naam}: share with a group',
  'prestaties.deel_uitleg': 'Pick one group. Everyone in that group will then see in the chat that you have this achievement: only its name, no XP or level. You can share each achievement once per group, and only a limited number a day. A shared message can\'t be taken back.',
  'prestaties.deel_groep': 'Share with {groep}',
  'prestaties.deel_geen_groep': 'You aren\'t in a group to share with yet.',
  'prestaties.deel_geen_groep_uitleg': 'Create or join a group in the Group tab first. Then you can share here.',
  'prestaties.deel_groep_label': '{naam}: share with {groep}',
  'prestaties.deel_sluiten': 'Close',
  'prestaties.deel_gelukt': 'Shared with {groep}.',
  'prestaties.deel_al': 'You already shared this achievement in {groep}.',
  'prestaties.deel_limiet': 'You have reached today’s maximum of shared achievements. Tomorrow you can share more.',
  'prestaties.deel_team_uit': 'You can\'t share achievements in this group.',
  'prestaties.deel_niet_mogelijk': 'Sharing didn\'t work: you\'re no longer a member of this group.',
  'prestaties.deel_niet_deelbaar': 'You can\'t share this achievement.',
  'prestaties.deel_niet_behaald': 'Sharing didn\'t work: this achievement isn\'t on your account yet. Reload the screen.',
  'prestaties.deel_log_in': 'You\'re signed out. Sign in again and try once more.',
  'prestaties.deel_fout': 'Sharing didn\'t work. Please try again in a moment.',
  'statistiek.ingang_titel': 'Your statistics',
  'statistiek.ingang_uitleg': 'Your weeks and the time of day you submit.',
  'statistiek.ingang_knop': 'View statistics',
  'statistiek.periode_kop': 'Period',
  'statistiek.periode_30': '30 days',
  'statistiek.periode_90': '90 days',
  'statistiek.periode_jaar': 'A year',
  'statistiek.periode_alles': 'All time',
  'statistiek.weken_kop': 'Your weeks',
  'statistiek.weken_uitleg': 'One mark per week, following your week start. A filled block is a week in which you submitted something; a small open circle is a week without a submission. A hatched block is a protected week.',
  'statistiek.week': 'Week of {datum}: {staat}',
  'statistiek.week_huidig': 'This week, from {datum}: {staat}',
  'statistiek.week_actief': 'something submitted',
  'statistiek.week_met_pauze': 'protected',
  'statistiek.week_rustig': 'quiet',
  'statistiek.week_loopt': 'This week, from {datum}: still running',
  'statistiek.legenda_actief': 'Filled block: a week with a submission. A thick border is the current week.',
  'statistiek.legenda_pauze': 'Hatched block: a protected week, covered by a breather or a week pass. It doesn\'t count as a submission.',
  'statistiek.legenda_rustig': 'Small open circle: a quiet week.',
  'statistiek.tijdstip_kop': 'When you submit',
  'statistiek.tijdstip_uitleg': 'How many completions you submitted in which part of the day, in your time zone. Night is 0-6, morning 6-12, afternoon 12-18 and evening 18-24.',
  'statistiek.dagdeel_nacht': 'Night',
  'statistiek.dagdeel_ochtend': 'Morning',
  'statistiek.dagdeel_middag': 'Afternoon',
  'statistiek.dagdeel_avond': 'Evening',
  'statistiek.dagdeel_regel_een': '{naam}: submitted 1 time',
  'statistiek.dagdeel_regel_meer': '{naam}: submitted {aantal} times',
  'statistiek.leeg_titel': 'Nothing in this period yet',
  'statistiek.leeg_tekst': 'Pick a longer period to see earlier weeks. Once you submit a weekly goal, your weeks and your time of day appear here.',
  'statistiek.leeg_actie': 'Go to Today',
  'statistiek.afgekapt': 'This is your most recent history; older weeks aren\'t fully shown here.',
  'statistiek.privacy': 'This page shows only your own weeks, with no comparison to others.',
  'statistiek.laden_mislukt': 'Your statistics couldn\'t be loaded.',
  'profiel.titel': 'Profile',
  'instellingen.lijst_label': 'Parts of your profile',
  'instellingen.overjou_titel': 'About you',
  'instellingen.overjou_uitleg': 'Your name, your profile photo and the questions that help the app get to know you.',
  'instellingen.voortgang_titel': 'Your progress',
  'instellingen.voortgang_uitleg': 'Your streak, your statistics and your achievements.',
  'instellingen.account_titel': 'Account',
  'instellingen.account_uitleg': 'Signing out and deleting your account.',
  'instellingen.voorkeuren_titel': 'Language and time',
  'instellingen.voorkeuren_uitleg': 'Language, start of your week, time zone and celebratory moments.',
  'instellingen.meldingen_uitleg': 'What you hear about, when and how often.',
  'instellingen.privacy_titel': 'Privacy and groups',
  'instellingen.privacy_uitleg': 'Whether you can be found, how your group sees you, your contribution to buddies, who you blocked and your organisations.',
  'instellingen.uiterlijk_titel': 'Appearance',
  'instellingen.uiterlijk_uitleg': 'Style, colour, mode and emoji.',
  'profiel.leeg_titel': 'No profile found',
  'profiel.leeg_tekst': 'That shouldn\'t be possible. Sign out and back in; if it keeps failing, it\'s on us.',
  'profiel.eigen_doel': 'Working on a goal of their own',
  'profiel.als_buddy': 'Taking part as a buddy',
  'profiel.reeks_titel': 'Your streak',
  'profiel.reeks_uitleg': 'Your streak counts weeks and appears per goal under “Your progress” on Today. A week pass protects your streak if you miss a week. Not the point, because otherwise the score means nothing.',
  // QS8-817: the fixed entry to the questionnaire, on Profile below Settings.
  'profiel.vragenlijst_titel': 'So the app knows you',
  'profiel.vragenlijst_tekst_leeg':
    'A few short questions: what you want to focus on, how much time you have and when it suits you. You can always fill them in later.',
  'profiel.vragenlijst_tekst_ingevuld':
    'Your answers about your focus, your time, your moment, what holds you back and how you feel. Change them whenever you like.',
  'profiel.vragenlijst_knop_beantwoorden': 'Answer the questions',
  'profiel.vragenlijst_knop_aanpassen': 'Change your answers',
  'profiel.verwijder_titel': 'Delete account',
  'profiel.verwijder_uitleg': 'Your goals, weeks, Daily Moves, weekly wrap-ups, points and memberships disappear. The replies to your weekly wrap-ups go too, and so do the replies you wrote on other people’s. What stays are the confirmations you gave your buddies and your messages in the group chat, without your name on them. Those are theirs. We also keep what the Goal Coach cost, without you, your goal or your text, so we can keep counting our costs.',
  'profiel.verwijder_knop': 'I want to delete my account',
  'profiel.zeker_weten': 'Are you sure?',
  'profiel.backup_termijn': 'Your data disappears from the app immediately. A copy in our backup is deleted after 30 days.',
  'profiel.typ_woord': 'Type {woord} to confirm',
  'profiel.definitief': 'Delete permanently',
  'profiel.toch_niet': 'Never mind',
  'profiel.weekstart_uitleg': 'The new day applies immediately. Weekly goals you still have to do move along to your new week; submitted and completed weeks stay where they are. Your points and streak don\'t change.',
  'profiel.herinnering_titel': 'Daily reminder',
  'profiel.herinnering_uitleg': 'One quiet nudge a day, and only if you haven\'t done anything yet. Wrote a Daily Move today or closed a week? Then it stays silent.',
  'profiel.herinnering_label': 'Reminder',
  'profiel.herinnering_hoe_laat': 'What time',
  'profiel.herinnering_om': 'Currently set to {tijd}.',
  'profiel.herinnering_hoe_laat_hint': 'In your own time zone, on a 24-hour clock. For example 20:00.',
  'profiel.herinnering_toon': 'Tone',
  'profiel.herinnering_toon_hint': 'Firm is more direct, never accusing. The app doesn\'t hold anything against you.',
  'profiel.herinnering_zacht': 'Gentle',
  'profiel.herinnering_streng': 'Firm',
  'profiel.herinnering_uit_blijft_uit': 'Off means off. Turn it back on later and you pick a time again. It doesn\'t return on its own.',
  'profiel.herinnering_bewaren': 'Save reminder',
  'profiel.herinnering_bewaard': 'Saved.',
  'profiel.herinnering_geen_meldingen': 'Turn notifications on above, otherwise nothing gets delivered.',
  'profiel.viering_titel': 'Celebratory moments',
  'profiel.viering_uitleg': 'A short congratulation when a buddy confirms your week, you reach a milestone or your goal is done. Otherwise the app stays quiet.',
  'vindbaar.titel': 'Findable outside your groups',
  'vindbaar.uitleg': 'With this on, people who are signed in can find you by your name. They see your name and your profile photo.',
  'vindbaar.label': 'Findable',
  'vindbaar.wat_niet': 'Everything else stays closed: nobody outside your groups sees your goals, your streak, your points, your groups or your weeks.',
  'vindbaar.terugdraaien': 'This is off by default and you can always switch it back.',
  'mensen.titel': 'Find people',
  'mensen.zoeken_mislukt': 'The search didn\'t work. Try again in a moment.',
  'mensen.veld': 'Name',
  'mensen.begin': 'Type a name to look for someone who has made themselves findable.',
  'mensen.te_kort': 'Type at least {aantal} characters.',
  'mensen.niets_gevonden': 'Nobody with that name has made themselves findable.',
  'mensen.meer': 'Load more',
  'mensen.uitleg': 'You search the start of the name. You only see people who switched this on themselves.',
  'meldingsoort.titel': 'Which notifications do you want?',
  'meldingsoort.uitleg':
    'The daily reminder is switched on or off above. These are separate.',
  'meldingsoort.approval_request': 'A buddy is waiting for your confirmation',
  'meldingsoort.approval_received': 'Someone confirmed your week',
  'meldingsoort.cycle_summary': 'Your week in review',
  'meldingsoort.commitment_witness': 'An agreement you\'re a witness to',
  'meldingsoort.por_received': 'Notify me about nudges',
  'meldingsoort.por_alleen_direct': 'Only works with Right away.',
  'meldingsoort.getuige_uitleg':
    'You\'ll still see the agreement under Witness statements; you just won\'t be notified.',
  'meldingsrust.titel': 'How do you get group news?',
  'meldingsrust.uitleg':
    'Whether you get group news is a separate setting. Here you only choose how it arrives. Your quiet hours still apply, and a request for your confirmation always arrives right away.',
  'meldingsrust.label': 'Notification calm',
  'meldingsrust.direct': 'Right away',
  'meldingsrust.samenvatting': 'Summary',
  'meldingsrust.direct_uitleg': 'At most one notification per group per day.',
  'meldingsrust.samenvatting_uitleg': 'One notification each evening about all your groups together.',
  'stilteuren.titel': 'Quiet hours',
  'stilteuren.uitleg':
    "You get no notifications in this window. Anything that arrives during the quiet " +
    'hours still comes through afterwards.',
  'stilteuren.label': 'Quiet hours',
  'stilteuren.van': 'From',
  'stilteuren.tot': 'Until',
  'stilteuren.herinnering_verschoven':
    'Your {oud} reminder falls inside your quiet hours, so it arrives at {nieuw}.',
  'profiel.aan': 'On',
  'profiel.uit': 'Off',
  'profiel.viering_beweging': 'If your device asks for reduced motion, the app leaves out the animation anyway. The text simply stays.',
  'profiel.bijdrage_titel': 'Buddy contribution',
  'profiel.bijdrage_mislukt': 'Can\'t fetch that right now. Your contribution is still there, it just can\'t be counted.',
  'profiel.bijdrage_onbekend': 'Not known yet.',
  'profiel.bijdrage_geen': 'You haven\'t responded to a buddy’s week yet.',
  'profiel.bijdrage_een': 'You\'ve responded to one week of a buddy.',
  'profiel.bijdrage_meer': 'You\'ve responded to {n} weeks of buddies.',
  'profiel.bijdrage_uitleg': 'Looking in counts. Asking a question is worth just as much as confirming. It\'s about being involved, not about saying yes.',
  'profiel.meldingen': 'Notifications',
  'profiel.meldingen_aanzetten': 'Turn on notifications',
  'profiel.meldingen_uitzetten': 'Turn off notifications',
  'profiel.meldingen_uit_gelukt': 'Notifications are off on this device.',
  'profiel.meldingen_uit_mislukt': 'Turning them off didn\'t work. Try again in a moment.',
  'profiel.meldingen_mislukt': 'Turning it on didn\'t work. Please try again in a moment.',
  'push.geen_websleutels': 'Your browser didn\'t pass on a complete subscription. Turn notifications on again.',
  'push.te_veel_tokens': 'You have registered too many devices today. Try again tomorrow.',
  'push.niet_ingelogd': 'You\'re no longer signed in. Sign in again and try once more.',
  'push.apparaat_niet_bruikbaar': 'This device couldn\'t be registered for notifications. Try again or use another device.',
  'profiel.meldingen_aan': 'Notifications are on. You get a message when a buddy confirms your week or when your wrap-up is ready.',
  'profiel.meldingen_uit': 'Get a message when a buddy confirms your week or when your wrap-up is ready. We ask your browser for permission once.',
  'profiel.meldingen_geweigerd': 'You refused notifications earlier. That can only be undone in your browser settings; we can\'t ask again.',
  'profiel.meldingen_niet_ondersteund': 'This browser can\'t receive notifications.',
  'profiel.meldingen_geen_sleutel': 'Notifications aren\'t ready in this environment yet. This isn\'t on you.',
  'profiel.beginscherm_ios': 'On iPhone and iPad, notifications only work when the app is on your home screen. Tap Share and choose Add to Home Screen; then open it from there.',
  'profiel.beginscherm_safari': 'On iPhone and iPad, notifications only work from Safari. Open goalbuddies.q-projects.tech in Safari and add it to your home screen there.',
  'vandaag.titel': 'Today',
  // QS8-805: the card on Today for whoever skipped the questionnaire.
  'nachtuil.vraag_gisteren': 'Did you do anything yesterday?',
  'nachtuil.vraag_vorige_week': 'Did you do anything last week?',
  'nachtuil.toelichting': 'Until 08:00, yesterday still counts. Yesterday was {datum}.',
  'nachtuil.ja_afvinken': 'Yes, check off yesterday',
  'nachtuil.ja_afvinken_label': 'Check off yesterday for {doel}',
  'nachtuil.afgevinkt': 'Yesterday is checked off.',
  'nachtuil.afronden': 'You can still finish these weekly goals from last week, on their card below:',
  'nachtuil.nee': 'No, nothing',
  'nachtuil.klaar': 'Done',
  'vandaag.vragenlijst_kaart_titel': 'So the app knows you',
  'vandaag.vragenlijst_kaart_tekst':
    'A few short questions: what you want to focus on, how much time you have and when it suits you. Skipping is fine; everything keeps working.',
  'vandaag.vragenlijst_kaart_knop': 'Answer the questions',
  'vandaag.vragenlijst_kaart_niet_nu': 'Not now',
  'vandaag.eyebrow_week': 'Week of {datum}',
  'vandaag.eyebrow_deze': 'This week',
  'vandaag.coulance_titel': 'Your previous week is still running',
  'vandaag.coulance_tekst': 'Your new week has started, but you have twelve more hours to wrap up the week of {datum}, in case you finished last night and are only logging it now.',
  'vandaag.deel_mislukt': 'Part of your day couldn\'t be loaded.',
  'beoordelen.niet_nagegaan': 'We couldn\'t check whether anything is waiting for you. Open Confirm to see for yourself.',
  'vandaag.leeg_titel': 'No weekly goals yet',
  'vandaag.leeg_tekst': 'A weekly goal is what you want to finish this week. Give it a minimum, the version you still manage on your worst week, and a stretch goal. Reaching the minimum counts: your streak continues. You create it on the goal it belongs to.',
  'vandaag.weekdoel_toevoegen': 'Add weekly goal',
  'vandaag.toevoegen_uitleg': 'You create a weekly goal on the goal it belongs to.',
  'vandaag.stand': 'Your progress',
  'vandaag.stand_leeg': 'As soon as your first week is confirmed, your streak and your points appear here.',
  'vandaag.wachtend': 'Still waiting for your buddy',
  'vandaag.wachtend_zonder_buddy':
    'Right now nobody can confirm this week. Share the goal with a group again, and a buddy can still confirm it.',
  'vandaag.wachtend_naar_doel': 'Go to the goal',
  'vandaag.wachtend_zonder_termijn':
    'Because of a change in your group, this week can no longer get enough confirmations. That\'s why it won\'t be confirmed automatically. Ask a new buddy to join, or let the group ask for fewer confirmations.',
  'vandaag.openstaand': 'Still open from earlier weeks',
  'vandaag.meenemen_uitleg': 'You can carry these into the week that\'s running now. The week itself stays missed: carrying moves the work, it doesn\'t restore your streak.',
  'vandaag.antwoord_opnieuw': 'Answer and submit again',
  'vandaag.niveau_label': 'What did you reach?',
  'vandaag.niveau_hint': 'Reaching the minimum counts. Your streak continues; only the points differ.',
  'vandaag.vloer': 'The minimum',
  'vandaag.plafond': 'The stretch goal',
  'vandaag.notitie_label': 'What did you do?',
  'vandaag.notitie_optioneel': 'May stay empty in this group. One sentence does give your buddy something to respond to.',
  'vandaag.notitie_verplicht': 'Your group asks for this. One sentence is enough.',
  'vandaag.opnieuw_indienen': 'Submit again',
  'vandaag.indienen': 'Submit',
  'vandaag.annuleren': 'Cancel',
  'vandaag.afronden': 'Complete',
  'vandaag.week_afsluiten': 'Close this week',
  'vandaag.weggooien': 'Discard',
  'vandaag.weggooien_label': 'Discard weekly goal {titel}',
  'dagzet.titel': 'Daily Move',
  'dagzet.uitleg': 'One line about what you did today. Ten seconds, no points, nobody has to confirm it.',
  'dagzet.vandaag': 'Today',
  'dagzet.voorbeeld': 'Worked two hours on chapter 3',
  'dagzet.alleen_ik': 'Only me',
  'dagzet.vastleggen': 'Record',
  'dagzet.uitleg_groep': 'You can share your Daily Move with one group. Its members then read your name, the day and your text, for seven days. Anyone who joins later only sees what you write after that.',
  'dagzet.wie_leest': 'Who reads your Daily Move?',
  'dagzet.nog_geen_keuze': 'If you choose nothing, it\'s only for you.',
  'dagzet.keuze_blijft': 'Your choice will be ready next time. You can change it every time.',
  'dagzet.andere_groep': 'Choose another group',
  'dagzet.toch_groep': 'Share with a group',
  'dagzet.geen_groep': 'Only you see your Daily Move.',
  'dagzet.geen_groep_kan_aan': 'Only you see your Daily Move. To share it with a group, turn that on in Settings, under Privacy and groups.',
  'dagzet.keuze_laden': 'Your groups couldn\'t be loaded. A new Daily Move is only for you for now.',
  'dagzet.keuze_opnieuw': 'Load your groups again',
  'dagzet.keuze_mislukt': 'Your Daily Move was saved, but your choice for next time wasn\'t.',
  'dagzet.groep_kan_niet': 'You can\'t share a Daily Move with this group right now. Nothing was saved. Choose another group or only yourself.',
  'dagzet.gedeeld_met': 'Shared with {groep}',
  'dagzet.gedeeld_rust': 'Shared earlier with a group that can\'t see it now',
  'dagzet.trek_terug': 'Make it only for me',
  'dagzet.terug_mislukt': 'That didn\'t work. The group can still see your Daily Move. Try again.',
  'dagzet.groep_kop': 'Daily Moves of the last 7 days',
  'dagzet.groep_uitleg': 'One line from whoever shares one with this group. Nobody has to write one.',
  'dagzet.groep_laden': 'Daily Moves couldn\'t be loaded.',
  'dagzet.groep_meer': 'Show more',
  'dagzet.groep_regel': '{naam}, {dag}',
  'weekpas.titel': 'Week passes',
  'weekpas.gered': 'A week pass saved your streak.',
  'weekpas.achteraf_reeks_een': 'Last week wasn\'t completed. A breather or a week pass keeps your 1-week streak intact.',
  'weekpas.achteraf_reeks_meer': 'Last week wasn\'t completed. A breather or a week pass keeps your {n}-week streak intact.',
  'weekpas.achteraf_punt_eraf': 'You still lose the point for that week.',
  'weekpas.achteraf_tot': 'You have {wat} left. You can use a week pass until {moment}.',
  'weekpas.achteraf_twee_routes': 'Two ways to protect that week. A breather for last week: costs no week pass and you get the point back. A week pass: your streak keeps going, but you still lose the point.',
  'weekpas.achteraf_knop': 'Use a week pass',
  'weekpas.achteraf_adempauze_knop': 'Set a breather for last week',
  'weekpas.achteraf_bevestig_titel': 'Use a week pass for last week?',
  'weekpas.achteraf_bevestig_reeks': 'Your streak then continues.',
  'weekpas.achteraf_na_nul': 'You\'ll have no week pass left afterwards.',
  'weekpas.achteraf_na_over': 'You\'ll have {wat} left.',
  'weekpas.achteraf_wat_groep_ziet': 'A group that may see more of you and that this goal is linked to sees “Week pass” next to your name this week, and then knows you missed a week. Other groups aren\'t shown that, but they too can see that your streak continues.',
  'weekpas.achteraf_bevestig_knop': 'Use it',
  'weekpas.achteraf_mislukt': 'The week pass wasn\'t used. Please try again in a moment.',
  'weekpas.achteraf_niet_ingelogd': 'You aren\'t signed in. Sign in again and try once more.',
  'weekpas.achteraf_buiten_venster': 'The time to protect that week with a week pass has passed. Your week pass is kept for next time.',
  'weekpas.achteraf_weekbelofte': 'A weekly promise of yours covers that week, so you can\u2019t use a week pass on it.',
  'weekpas.achteraf_keuring_loopt': 'A weekly goal from that week is still waiting for confirmation. If it\'s confirmed, the week counts. If not, you can still use a week pass afterwards, while there\'s time.',
  'weekpas.achteraf_week_al_gedekt': 'That week is already protected.',
  'weekpas.achteraf_niet_gemist': 'That week already counts, so you don\'t need a week pass for it.',
  'weekpas.achteraf_geen_weekpas': 'You have no week pass left. A breather for last week is still possible.',

  'voltooiing.notitie_nodig':
    'Add a short note about what you did. Your buddy needs something to respond to.',
  'voltooiing.week_niet_begonnen': "This week hasn't started yet.",
  'voltooiing.geweigerd':
    'Your submission was refused. Does your group ask for a note? One sentence is enough; ' +
    'at most 2000 characters.',
  'voltooiing.afronden_mislukt': 'Submitting didn\'t work. Please try again.',
  'voltooiing.opslaan_mislukt': 'Saving didn\'t work. Please try again.',
  'voltooiing.dagzet_laden': 'Your Daily Moves couldn\'t be loaded.',
  'voltooiing.invoer': 'Check what you entered.',

  'beoordeling.laden_mislukt': 'The weeks to confirm couldn\'t be loaded.',
  'beoordeling.vraag_nodig':
    'Add your question. Without one your buddy doesn\'t know what to add.',
  'beoordeling.al_beoordeeld': 'You\'ve already responded to this week of your buddy\'s.',
  'beoordeling.mislukt': 'That didn\'t work. Refresh the list and try again.',
  'beoordeling.bijdrage_laden': 'Your buddy contribution couldn\'t be loaded.',

  'opnieuw.geen_niveau': 'Choose whether you reached the minimum or the stretch goal.',
  'opnieuw.niet_van_jou': 'This weekly goal isn\'t yours.',
  'opnieuw.al_goedgekeurd': 'This week is already confirmed. There\'s nothing left to replace.',
  'opnieuw.niets_ingediend': 'Nothing has been submitted for this week yet.',
  'opnieuw.notitie_vereist': 'This group asks for a short note when you submit.',
  'opnieuw.bewijs_vereist': 'This group asks for a photo as proof. Send one along.',
  'opnieuw.mislukt': 'Resubmitting didn\'t work. Please try again in a moment.',
  'opnieuw.mislukt_kort': 'Resubmitting didn\'t work.',

  'applaus.soort_applaus': 'Applause',
  'applaus.soort_top': 'Great',
  'applaus.soort_sterk': 'Strong',
  'applaus.rij_label': 'Give applause',
  'applaus.gegeven': 'Given',
  'applaus.gegeven_door': 'Applause from {namen}',
  'applaus.iemand': 'a group member',
  'applaus.niet_beschikbaar': 'Applause isn\'t available right now.',
  'applaus.fout_already': 'You already gave this applause.',
  'applaus.fout_rate_limited': 'You have given applause {aantal} times today. You can again tomorrow.',
  'applaus.fout_not_found': 'This week can no longer receive applause.',
  'applaus.fout_team_off': 'Applause is off in a team group.',
  'applaus.fout_not_member': 'You\'re no longer a member of this group.',
  'applaus.fout_eigen': 'You can\'t give yourself applause.',
  'applaus.fout_algemeen': 'Giving applause didn\'t work. Please try again in a moment.',
  'intrekken.bestaat_niet': 'This confirmation no longer exists.',
  'intrekken.niet_van_jou': 'Only you can withdraw your own confirmation.',
  'intrekken.te_laat':
    'The fifteen minutes to undo this have passed. Ask your buddy to submit the week ' +
    'again if something is off.',
  'intrekken.al_gedaan': 'You\'ve already withdrawn this confirmation.',
  'intrekken.mislukt': 'Withdrawing didn\'t work. Please try again in a moment.',
  'intrekken.mislukt_kort': 'Withdrawing didn\'t work.',

  'validatie.notitie_lang': 'At most 2000 characters.',
  'validatie.dagzet_leeg': 'One line is enough, but it can\'t be empty.',
  'validatie.reactie_lang': 'Keep it short: at most 1000 characters.',

  'coach.bewaard': 'Saved',
  'coach.bewaren': 'Save answers',
  'coach.alle_overnemen_een': 'Take it',
  'coach.alle_overnemen_meer': 'Take all {aantal}',
  'avatar.kop': 'Profile picture',
  'avatar.uitleg': 'Your buddies see it next to your name. Without one, your initials show.',
  'avatar.kiezen': 'Choose a photo',
  'avatar.vervangen': 'Choose another photo',
  'avatar.verwijderen': 'Remove photo',
  'avatar.bezig': 'Uploading',
  'avatar.type_niet_toegestaan': 'Choose a JPG, PNG or WebP.',
  'avatar.te_groot': 'That photo is larger than 2 MB. Choose a smaller one.',
  'avatar.rem_bereikt': 'You have changed your photo enough times today. Tomorrow you can again.',
  'avatar.uploaden_mislukt': 'The photo couldn\'t be saved. Please try again.',
  'avatar.verwijderen_mislukt': 'The photo couldn\'t be removed. Please try again.',
  'avatar.geen_toegang': 'Without access to your photos the app can\'t pick one.',
  'avatar.grens': 'JPG, PNG or WebP, up to {mb} MB. Only your buddies see it.',
  'coach.woord_kop': 'The Goal Coach',
  'coach.woord.at_risk':
    'There\'s still room. Reach the minimum of your weekly goal and the week still counts.',
  'coach.woord.behind':
    'A weaker week says nothing about the weeks after it. Reaching the minimum keeps your streak going, and taking a breather is fine too.',
  'coach.woord.unreachable':
    'This is a moment to adjust your target date, not to stop. What you have done so far stays.',
  'coach.titel': 'The Goal Coach',
  // A goal from one sentence — QS8-201.
  'plan.titel': 'What do you want to achieve?',
  'plan.eyebrow': 'New goal',
  'plan.wat': 'Say it in one sentence',
  'plan.wat_hint': 'Just in your own words. The coach turns it into a plan.',
  'plan.wat_voorbeeld': 'Finish my thesis by April 1',
  'plan.wanneer': 'When do you want to have it done?',
  'plan.wanneer_hint': 'A date. You can still move it later.',
  'plan.maak': 'Make my plan',
  'plan.ontbreekt_zin': 'Write at least three characters.',
  'plan.ontbreekt_datum': 'Pick a date first.',
  'plan.toestemming_kop': 'May an AI make your plan?',
  'plan.toestemming_tekst':
    'Your sentence and your date then go to Anthropic, the company behind this AI. Because this is about your health, we only make this plan with AI if you agree. We keep your sentence and the plan until you delete your account.',
  'plan.toestemming_grens':
    'Your answer only covers this plan. Other AI help in the app, such as the Goal Coach, asks you again.',
  'plan.toestemming_zonder': 'Rather not? Then you fill in your goal yourself. We keep what you typed above.',
  'plan.toestemming_ja': 'Yes, make my plan with AI',
  'plan.toestemming_nee': 'No, I will fill it in myself',
  'plan.annuleren': 'Cancel',
  'plan.geen_plan': 'The coach couldn\'t work with that sentence. Try saying it a bit more concretely.',
  'plan.terugval_uitleg': 'You can also fill in your goal yourself. What you typed above comes along.',
  'plan.zelf_invullen': 'Fill it in myself',

  // ⚠️ See nl.ts: the invite step at the end of the goal route (QS8-229).
  'samen.titel': 'Who is doing this with you?',
  'samen.eyebrow': 'Your goal is set',
  'samen.uitleg': 'A goal someone else knows about is a goal you keep. Link it to a group, or skip. You can always do it later.',
  'samen.leeg_titel': 'You don\'t have a group yet',
  'samen.leeg_tekst': 'Create one and send the link to one or two people you trust. With a buddy, you reach your goal more often.',
  'samen.nieuwe_groep': 'Create a group',
  'samen.overslaan': 'Not right now',
  'samen.klaar': 'Done',
  'samen.geen_doel_titel': 'Goal not found',
  'samen.geen_doel_tekst': 'This goal doesn\'t exist, or no longer does. Pick the goal you want to share from your goals.',
  'samen.naar_doelen': 'Go to your goals',
  'samen.gekoppeld': 'Shared with {naam}',
  'samen.gekoppeld_tekst': 'Send the invite link to whoever you want along. Whoever opens it lands in this group.',
  'samen.deel': 'Share invite link',
  'samen.link_gesloten': 'This group\'s invite link is closed. You can reopen it in group settings.',
  'samen.groep_weg_titel': 'This group is gone',
  'samen.groep_weg_tekst': 'Your goal is still there. Link it to another group from the goal itself.',
  'plan.haalbaarheid': 'Honestly',
  'plan.stappen': 'Your steps',
  'plan.stap_regel': '{nummer}. {titel} {datum}',
  'plan.geen_stappen': 'The coach didn\'t suggest any steps. You can add them yourself.',
  'plan.deze_week': 'This week',
  'plan.geen_weekdoel': 'No weekly goal yet. You\'ll pick what you do this week.',
  'plan.vloer': 'Minimum',
  'plan.vloer_uitleg': 'The stretch goal is what you want to reach. The minimum is the version you still manage on your worst week. Reaching the minimum counts: your streak continues.',
  'plan.plafond': 'Stretch',
  'plan.goed_zo': 'Looks good, I\'ll tweak it later',
  'plan.later_wijzigen': 'You can still change every step later.',
  'plan.anders': 'I want something else',
  'coach.plan_zonder_mijlpalen':
    'Your goal is saved, but the steps aren\'t. Add them yourself, or let the coach try again.',
  'coach.plan_zonder_weekdoel':
    'Your goal and steps are saved. Only the weekly goal is missing. Pick what you\'ll do this week.',
  'aifout.vastgelopen': 'The coach got stuck for a moment. Try again, or fill in your goal yourself.',
  'aifout.zonder_toestemming': 'First say whether this goal is about your health or an addiction. Nothing was sent to the AI.',
  'aifout.toestemming_nodig': 'This goal is about your health or an addiction. The AI only helps if you agree. Nothing was sent to the AI.',
  'aifout.antwoord_onleesbaar': 'We couldn\'t check whether this goal may go to the AI. Nothing was sent to the AI. Try again later.',
  'aifout.onbekende_soort': 'This request doesn\'t belong to the Goal Coach. Nothing was sent to the AI.',
  'coach.daglimiet': 'The Goal Coach has done enough for you today. It resets tomorrow. In the meantime you can add milestones yourself.',
  'coach.eyebrow': 'Six questions',
  'coach.zes_vragen': 'Six questions, and you may skip every one of them. The more you fill in, the better the milestones fit you, but skipping works fine.',
  'coach.alleen_voor_jou': 'Your answers are only for you and the Goal Coach. Your group never sees them.',
  'coach.bewaren_niet_nodig': 'Saving isn\'t needed to continue; the Goal Coach uses what\'s here.',
  'wachten.denkt_na': 'The Goal Coach is thinking',
  'wachten.duurt_even': 'This takes about twenty seconds.',
  'wachten.duurt_langer': 'This is taking longer than usual. It\'s still working.',
  'wachten.label': 'Goal Coach progress',
  'wachten.seconden_een': '{n} second in',
  'wachten.seconden_meer': '{n} seconds in',
  'wachten.stap_lezen': 'Reading your goal',
  'wachten.stap_bedenken': 'Working out the steps',
  'wachten.stap_nalopen': 'Checking the plan',
  'wachten.stap_zin_lezen': 'Reading your sentence',
  'wachten.stap_doel_bedenken': 'Turning it into a goal',
  'wachten.stap_week_lezen': 'Reading your milestone',
  'wachten.stap_week_bedenken': 'Working out weekly steps',
  'wachten.stap_week_nalopen': 'Checking minimum and stretch goal',
  'wachten.liever_zelf': 'I would rather do it myself',
  'wachten.liever_zelf_uitleg': 'Leaving doesn\'t stop the Goal Coach. It finishes its work, and when you press generate again the answer is there without costing you another turn.',
  'coach.lukte_niet': 'That didn\'t work',
  'coach.zelf_toevoegen': 'Add milestones yourself',
  'coach.opnieuw': 'Try again',
  'coach.bedenking': 'The Goal Coach has a reservation',
  'coach.bedenking_uitleg': 'You can simply take the milestones. Moving your target date or making your goal smaller can be done afterwards on the goal screen.',
  'coach.neem_over': 'Take them over and adjust them afterwards however you like: deleting, rewriting and reordering can all be done on the goal screen.',
  'coach.toch_niet': 'Never mind',
  'coach.al_mijlpalen': 'You already have milestones on this goal. Taking these over adds them and doesn\'t replace them. Delete what you don\'t want to keep first.',
  'coach.geen_overgenomen':
    'No milestone was created. {melding} Try again in a moment, or add them yourself on the goal screen.',
  'coach.deels_overgenomen_een':
    'The first milestone is there; the rest weren\'t created. {melding} Close this window to see what\'s there and add the rest yourself.',
  'coach.deels_overgenomen_meer':
    'The first {gelukt} of the {totaal} milestones are there; the rest weren\'t created. {melding} Close this window to see what\'s there and add the rest yourself.',
  'coach.laten_voorstellen': 'Have milestones suggested',
  'coach.wat_hij_doet': 'The Goal Coach cuts your goal into milestones with target dates, based on what you filled in above. You can change everything afterwards.',
  'coach.tien_per_dag': 'You can do this ten times a day. The same question within a day doesn\'t cost a new turn.',
  'coach.genereer': 'Generate milestones',
  'coach.starten_mislukt': 'The Goal Coach couldn\'t be started.',
  'coach.niet_jouw_doel': 'This goal isn\'t yours.',
  'coach.invoer_te_groot':
    'Your request is too long for the Goal Coach. Shorten your description or answers and try again.',
  'coach.niet_ingelogd': 'You\'re no longer signed in.',
  'coach.afronden_mislukt': 'The Goal Coach couldn\'t finish the request.',

  'groep.rate_limited':
    'You have tried an invitation too often today. In 24 hours it works again; ' +
    'meanwhile, ask your buddy to send the link once more.',
  'groep.ongeldige_link':
    'You can\'t join with this link right now. If it\'s from your work, first join your organisation with your employer\'s code.',
  'groep.vol': 'This group is full. Three to five people works best, so that\'s no disaster.',
  'groep.te_veel_groepen': 'You\'re already in ten groups. Leave one to make room.',
  'groep.naam_kort': 'Give your group a name of at least two characters.',
  'groep.naam_lang': 'That name is too long. At most 60 characters.',
  'groep.naam_ongeldig': 'That name contains characters that won\'t work. Try it without invisible or formatting characters.',
  'groep.slechte_huddledag': 'Choose a day of the week for the huddle.',
  'groep.daglimiet': 'You\'ve already created ten groups today. Tomorrow it works again.',
  'groep.geen_beheerder': 'Only an admin of this group can do this.',

  'groep.aanmaken_mislukt': 'Your group couldn\'t be created.',
  'groep.invoer': 'Check what you entered.',
  'groep.opslaan_mislukt': 'Saving didn\'t work. Only an admin can change this.',
  'groep.link_vernieuwen_mislukt': 'Refreshing the link didn\'t work. Please try again.',
  'groep.link_vernieuwen_mislukt_kort': 'Refreshing the link didn\'t work.',
  'groep.actie_mislukt': 'That didn\'t work. Please try again.',
  'groep.actie_mislukt_kort': 'That didn\'t work.',
  'groep.controleer_link': 'Check the link.',
  'groep.deelnemen_mislukt': 'Joining didn\'t work. Please try again in a moment.',
  'groep.deelnemen_mislukt_link': 'Joining didn\'t work. Ask your buddy for a new link.',
  'groep.uitnodiging_laden': 'This invitation couldn\'t be loaded.',
  'groep.uitnodiging_te_druk':
    'You have opened too many invitations in the past hour. Try again shortly; the link is still valid.',
  'groep.koppelen_mislukt': 'Linking didn\'t work. Are you a member of this group?',
  'groep.ontkoppelen_mislukt': 'Unlinking didn\'t work.',
  'groep.gekoppelde_groepen_laden': 'The linked groups couldn\'t be loaded.',
  'groep.gekoppelde_doelen_laden': 'The linked goals couldn\'t be loaded.',
  'groep.naamloos': 'Your group',
  'groep.groepen_laden': 'Your groups couldn\'t be loaded.',
  'groep.groep_laden': 'This group couldn\'t be loaded.',
  'groep.lidmaatschap_laden': 'Your membership couldn\'t be loaded.',
  'groep.overzicht_laden': 'The group overview couldn\'t be loaded.',
  'groep.aanmaken_mislukt_kort': 'Your group couldn\'t be created. Please try again.',
  'naam.nog_geen': 'No name yet',
  'naam.eerst_kiezen': 'Pick a name first. Without a name you can\'t join a group.',
  'validatie.groepsnaam_lang': 'At most 60 characters.',
  'validatie.groepsnaam_link': 'A group name isn\'t a web address. Leave out the link or domain.',
  'validatie.weekdag_kort': 'Choose a day of the week.',
  'validatie.uitnodigingscode': 'This invitation code isn\'t right. Check the link.',

  'bewijseis.note_required': 'Note required',
  'bewijseis.note_and_attachment': 'Note and photo',
  'bewijseis.optional': 'Everything optional',
  'goedkeuringsregel.any': 'One buddy',
  'goedkeuringsregel.majority': 'A majority',
  'goedkeuringsregel.quorum': 'A fixed number',
  'goedkeuringsregel.any_uitleg':
    'As soon as one buddy confirms your week, it counts. Fast, and enough for a ' +
    'group that trusts each other.',
  'goedkeuringsregel.majority_uitleg':
    'More than half of your buddies have to confirm your week. The number moves ' +
    'along as the group grows or shrinks.',
  'goedkeuringsregel.quorum_uitleg':
    'You pick how many buddies have to confirm a week. If there are fewer people ' +
    'than that for a while, everyone present counts.',
  'badge.kop': 'What you have done so far',
  'badge.laden_mislukt': 'Your badges couldn\'t be loaded.',
  'badge.first_goal': 'First goal done',
  'badge.first_goal_uitleg': 'You finished your first goal all the way.',
  'badge.first_milestone': 'First milestone',
  'badge.first_milestone_uitleg': 'You reached your first milestone inside a goal.',
  'badge.first_review': 'First confirmation',
  'badge.first_review_uitleg': "You confirmed a buddy's week for the first time.",
  'badge.streak_4': 'Four weeks in a row',
  'badge.streak_4_uitleg': 'You kept it up four weeks in a row.',
  'badge.streak_12': 'Twelve weeks in a row',
  'badge.streak_12_uitleg': 'You kept it up twelve weeks in a row: a whole quarter.',
  'badge.blijven_staan': 'What you earned stays. Also when a streak breaks once.',
  'seizoen.kop': 'How long is a season?',
  'seizoen.monthly': 'A month',
  'seizoen.quarterly': 'A quarter',
  'seizoen.uitleg':
    'At the end of a season one message goes into the group with what you did together. Because you count in weeks, a quarter gives a fairer picture than a month: that\'s only four data points.',
  'goedkeuringsregel.kop': 'When does a week count?',
  'goedkeuringsregel.quorum_veld': 'How many confirmations?',
  'goedkeuringsregel.quorum_hint': 'Between {min} and {max}.',
  'goedkeuringsregel.niet_terugwerkend':
    'What you pick here applies from the next week someone submits. Weeks already ' +
    'waiting for a confirmation keep the rule from back then.',
  'goedkeuringsregel.stand': '{gedaan} of {nodig} confirmations',
  'goedkeuringsregel.nog_een': 'One more confirmation is needed.',
  'goedkeuringsregel.nog_meer': '{aantal} more confirmations are needed.',
  'validatie.quorum_bereik': 'Pick a number between {min} and {max}.',
  'validatie.quorum_ontbreekt': 'Pick how many confirmations are needed.',
  'validatie.quorum_overbodig': 'A number only belongs with a fixed number of confirmations.',

  'chat.titel': 'Group chat',
  'chat.eyebrow': 'Group chat',
  'chat.geen_lid_titel': 'You don\'t have access to this group',
  'chat.geen_lid_tekst': 'You aren\'t a member of this group, or it no longer exists. Ask for a new invite link if you belong here.',
  'chat.ouder_laden': 'Load older',
  'chat.nog_niets': 'No messages yet. One line is enough. “What are you doing this week?” works better than a long introduction.',
  'chat.terug': 'Back to the group',
  'chat.sessie_laadt': 'Your session is still loading. Try again in a second.',
  'chat.invoer_label': 'New message',
  'chat.invoer_hint': 'Say something to your group',
  'chat.versturen': 'Send',
  'chat.laden_mislukt': 'The messages couldn\'t be loaded.',
  'chat.controleer': 'Check your message.',
  'chat.leeg': 'There\'s nothing in your message yet.',

  // ⚠️ See nl.ts: photos in the chat (QS8-71).
  'chatfoto.knop': 'Add a photo',
  'chatfoto.gekozen': 'Photo ready to send',
  'chatfoto.weghalen': 'Remove photo',
  'chatfoto.type_niet_toegestaan': 'Pick a JPG, PNG or WebP.',
  'chatfoto.te_groot': 'This photo is larger than 1 MB. Pick a smaller one, or shrink it.',
  'chatfoto.rem_bereikt': 'Enough photos have been posted in this group today. Tomorrow you can again.',
  'chatfoto.uploaden_mislukt': 'Sending the photo didn\'t work. Try again in a moment.',
  'chatfoto.kiezen_mislukt': 'The photo picker didn\'t open.',
  'chatfoto.niet_beschikbaar': 'This photo is gone. Shared files are kept for {dagen} days.',
  'bijlage.bewaartermijn': 'Shared files stay on the server for {dagen} days and are removed after that.',
  'chatfoto.laden': 'Loading photo',
  'chatfoto.beeld': 'Photo in this conversation',

  // Documenten in de chat — QS8-72. Eigen sleutels en geen hergebruik van
  // `chatfoto.*`: een document opent buiten de app, en dat hoort de zin te zeggen.
  'chatdoc.knop': 'Add a document',
  'chatdoc.gekozen': 'Document ready to send',
  'chatdoc.weghalen': 'Remove document',
  'chatdoc.type_niet_toegestaan': 'Pick a PDF.',
  'chatdoc.te_groot': 'This document is larger than 5 MB. Pick a smaller file.',
  'chatdoc.naam_leeg': 'This file has no usable name.',
  'chatdoc.uploaden_mislukt': 'Sending the document didn\'t work. Try again in a moment.',
  'chatdoc.rem_bereikt': 'Enough documents have been shared in this group today. Tomorrow you can again.',
  'chatdoc.kiezen_mislukt': 'The file picker didn\'t open.',
  'chatdoc.niet_beschikbaar': 'This document is gone. Shared files are kept for {dagen} days.',
  'chatdoc.openen': 'Open',
  'chatdoc.openen_label': 'Open {naam}, PDF, in another app',
  'chatdoc.openen_mislukt': 'Opening the document didn\'t work.',
  'chatdoc.laden': 'Opening document',
  'chatdoc.soort_pdf': 'PDF',

  // Bewijs bij een voltooiing — QS8-391. Eigen sleutels en geen hergebruik van
  // `chatfoto.*`: "deze foto is niet meer beschikbaar" leest in een gesprek
  // anders dan bij een beoordeling.
  'bewijsfoto.knop': 'Photo as proof',
  'bewijsfoto.gekozen': 'Proof ready to send',
  'bewijsfoto.weghalen': 'Remove photo',
  'bewijsfoto.type_niet_toegestaan': 'Pick a JPG, PNG or WebP.',
  'bewijsfoto.te_groot': 'This photo is larger than 1 MB. Pick a smaller one, or shrink it.',
  'bewijsfoto.uploaden_mislukt': 'Sending the photo didn\'t work. Try again in a moment.',
  'bewijsfoto.rem_bereikt': 'You have sent enough photos today. Tomorrow you can again.',
  'bewijsfoto.kiezen_mislukt': 'The photo picker didn\'t open.',
  'bewijsfoto.niet_beschikbaar': 'This proof is no longer available.',
  'bewijsfoto.laden': 'Loading proof',
  'bewijsfoto.beeld': 'Photo as proof for this completion',
  'bewijsfoto.vereist': 'This group asks for a photo as proof when you finish.',

  // ─── Foto's in To-do (QS8-901) ─
  'todofoto.laden_mislukt': 'Your photos couldn\'t be loaded. Your tasks are still in your to-do.',
  'todofoto.kiezen_mislukt': 'The camera or the photo picker didn\'t open.',
  'todofoto.type_niet_toegestaan': 'Pick a JPG, PNG or WebP.',
  'todofoto.te_groot': 'This photo is too large, even after shrinking. Pick another one.',
  'todofoto.bewaren_mislukt': 'Saving the photo didn\'t work. Try again in a moment.',
  'todofoto.rem_bereikt': 'You have added enough photos today. Tomorrow you can again.',
  'todofoto.vol': 'You already keep {max} photos. Delete one first.',
  'todofoto.verwijderen_mislukt': 'Deleting the photo didn\'t work. Try again in a moment.',
  'todofoto.prikken_mislukt': 'Placing the pin didn\'t work. Try again in a moment.',
  'todofoto.alleen_taak': 'Your action point is in To-do, but the pin on the photo didn\'t work.',
  'todofoto.losmaken_mislukt': 'Removing the pin didn\'t work. Try again in a moment.',
  'todofoto.maken': 'Take photo',
  'todofoto.kiezen': 'Choose photo',
  'todofoto.strook_uitleg': 'Pin your action points on a photo or moodboard. Only you see your photos.',
  'todofoto.laden': 'Loading photos',
  'todofoto.open_label': 'Open photo {n}',
  'todofoto.titel': 'Photo with action points',
  'todofoto.prive': 'Only you see this photo and where the pins are. Even when you share a task.',
  'todofoto.beeld': 'Your photo. Tap a spot to put an action point there.',
  'todofoto.niet_beschikbaar': 'This photo can\'t be shown right now. Reload the screen.',
  'todofoto.weg_titel': 'This photo is gone',
  'todofoto.weg_tekst': 'It has been deleted. Your tasks are still in your to-do.',
  'todofoto.tik_uitleg': 'Tap the photo where you want to do something.',
  'todofoto.verplaats_uitleg': 'Tap the new spot for pin {n}.',
  'todofoto.nieuw_label': 'New action point',
  'todofoto.nieuw_hint': 'It also goes into your to-do.',
  'todofoto.nieuw_plaats': 'Hang the lamp',
  'todofoto.prikken': 'Put on the photo',
  'todofoto.bestaand_knop': 'Pick a task from your to-do',
  'todofoto.bestaand_titel': 'Pick a task from your to-do',
  'todofoto.bestaand_leeg': 'There\'s no open task that isn\'t on a photo yet.',
  'todofoto.kies_label': 'Put "{titel}" on the photo',
  'todofoto.annuleren': 'Cancel',
  'todofoto.spelden_titel': 'Action points on this photo',
  'todofoto.spelden_vol': 'You see the first {max} pins.',
  'todofoto.speld_label': 'Pin {n}: {titel}',
  'todofoto.speld_af_label': 'Pin {n}, done: {titel}',
  'todofoto.nummer': 'Pin {n}',
  'todofoto.verplaatsen': 'Move',
  'todofoto.losmaken': 'Take off the photo',
  'todofoto.verwijderen': 'Delete photo',
  'todofoto.op_foto_label': 'Open the photo with "{titel}"',
  'todofoto.foto_knop': 'Photo',
  'chat.versturen_mislukt': 'Your message wasn\'t sent. Please try again in a moment.',
  'chat.rem_bereikt':
    'You have posted the maximum number of messages for today. You can continue again later.',
  'chat.weghalen_mislukt': 'Removing didn\'t work. Please try again.',

  'ketting.laden_mislukt': 'The Chain couldn\'t be loaded.',

  'weekafsluiting.titel': 'The weekly wrap-up',
  'weekafsluiting.eyebrow': 'Huddle day {dag}',
  'weekafsluiting.geen_lid_titel': 'You don\'t have access to this group',
  'weekafsluiting.geen_lid_tekst': 'You aren\'t a member of this group, or it no longer exists. Ask for a new invite link if you belong here.',
  'weekafsluiting.meer_reacties': 'Load more replies',
  'weekafsluiting.niet_gedeeld': 'You have text that hasn\'t been shared yet. Leaving throws it away.',
  'weekafsluiting.terugknop_tegengehouden':
    'Your text is still here, so the back button does nothing for now. Share it, or use the button below.',
  'weekafsluiting.toch_weg': 'Leave anyway, without sharing',
  'weekafsluiting.terug': 'Back to the group',
  'weekafsluiting.sessie_laadt': 'Your session is still loading. Try again in a second.',
  'weekafsluiting.staat_op_kaart': 'Your answers are on the card below. You can update them or take them back entirely.',
  'weekafsluiting.terugnemen_uitleg': 'Your answers disappear from the card. You can\'t get that back afterwards.',
  'weekafsluiting.terugnemen_een_reactie': 'Note: this also removes the reply your group gave.',
  'weekafsluiting.terugnemen_reacties': 'Note: this also removes the {n} replies your group gave.',
  'weekafsluiting.ja_terugnemen': 'Yes, take it back',
  'weekafsluiting.toch_niet': 'Never mind',
  'weekafsluiting.bijwerken': 'Update',
  'weekafsluiting.terugnemen': 'Take back',
  'weekafsluiting.mogen_leeg': 'All three are optional. If you leave them blank, you won\u2019t appear on the card.',
  'weekafsluiting.delen': 'Share with my group',
  'weekafsluiting.toch_niet_bijwerken': 'Don\'t update after all',
  'weekafsluiting.nog_niemand': 'Nobody has shared anything this week yet. Whoever starts makes it easier for the rest.',
  'weekafsluiting.weghalen': 'Remove',
  'weekafsluiting.reageren_op': 'Reply to {naam}',
  'weekafsluiting.reactie_hint': 'A reply can\'t be edited. Removing it can.',
  'weekafsluiting.reactie_voorbeeld': 'Good that you kept going. What would help you on Tuesday?',
  'weekafsluiting.reactie_versturen': 'Send reply',
  'weekafsluiting.je_hebt_gedeeld': 'You shared this week',
  'weekafsluiting.drie_vragen': 'Three questions',
  'weekafsluiting.v1.label': 'What did you do?',
  'weekafsluiting.v1.hint':
    'Whatever you put here, your group sees.',
  'weekafsluiting.v1.uit_dagzetten': 'Copy from my Daily Moves',
  'weekafsluiting.v1.uit_dagzetten_uitleg': 'Your Daily Moves for this week are ready. Copying puts them in the field above; you can edit them or remove them again after that.',
  'weekafsluiting.v1.voorbeeld': 'Wrote three mornings, about four hours in total.',
  'weekafsluiting.v2.label': 'What got in the way?',
  'weekafsluiting.v2.hint':
    'The only place this belongs. Your group reads along to help, not to judge.',
  'weekafsluiting.v2.voorbeeld': 'Two evenings of overtime, and after that I couldn\'t get back in.',
  'weekafsluiting.v3.label': 'What\u2019s your plan for next week?',
  'weekafsluiting.v3.hint': 'One concrete sentence is enough.',
  'weekafsluiting.v3.voorbeeld': 'Finish chapter three, and book an extra hour on Tuesday.',

  'weekafsluiting.leeg':
    'You haven\u2019t filled anything in yet. Answer one question to share, or go back without sharing.',
  'weekafsluiting.reactie_leeg': 'There\'s nothing in your reply yet.',
  'weekafsluiting.laden_mislukt': 'The weekly wrap-up couldn\'t be loaded.',
  'weekafsluiting.reacties_laden': 'The replies couldn\'t be loaded.',
  'weekafsluiting.invoer': 'Check what you entered.',
  'weekafsluiting.opslaan_mislukt': 'Saving didn\'t work. Are you still a member of this group?',
  'weekafsluiting.weghalen_mislukt': 'Removing didn\'t work. Please try again.',
  'weekafsluiting.reactie_controleer': 'Check your reply.',
  'weekafsluiting.reactie_mislukt': 'Your reply wasn\'t sent. Please try again in a moment.',
  'weekafsluiting.reactie_rem_bereikt':
    'You have posted the maximum number of replies for today. You can continue again later.',

  'doel.doelen_laden': 'Your goals couldn\'t be loaded.',
  'doel.doel_laden': 'This goal couldn\'t be loaded.',
  'doel.invoer': 'Check what you entered.',
  'doel.datum_verleden': 'Choose a target date that\'s still ahead.',
  'doel.opslaan_mislukt': 'Your goal couldn\'t be saved. Please try again.',
  'doel.niets_gewijzigd': 'Nothing was changed.',
  'doel.wijzigen_mislukt': 'Saving didn\'t work. Please try again.',
  'doel.streefdatum_mislukt': 'Changing the target date didn\'t work. Please try again.',
  'doel.actie_mislukt_kort': 'That didn\'t work.',
  'doel.actie_mislukt': 'That didn\'t work. Please try again.',
  'doel.niet_van_jou': 'This goal isn\'t yours.',
  'doel.datum_ongeldig': 'Choose a valid target date.',

  'doel.groepsakkoord_nodig':
    'You share this goal with a group, so you don\'t move the date on your own. Ask your buddies to agree, with a short explanation.',
  'doel.straf_staat_open':
    'You set an agreement on this goal yourself, so you can\'t push the deadline back. Bringing it forward is fine. If you no longer want the agreement, you can withdraw it.',

  'doel.recent_ontkoppeld':
    'You just unlinked this goal from a group. You can set the date yourself seven days after that.',
  'doel.afronden_mislukt': 'Completing didn\'t work. Please try again.',
  'doel.al_afgerond': 'This goal is already completed.',
  'doel.gearchiveerd': 'This goal is archived. Bring it back first.',
  'doel.niet_ingelogd': 'You\'re no longer signed in.',
  'doel.een_mijlpaal_open':
    'One milestone is still open. Check it off, or drop it if it\'s no longer needed.',
  'doel.meer_mijlpalen_open':
    '{aantal} milestones are still open. Check them off, or drop what\'s no longer needed.',

  'doel.verwijderen_mislukt': 'Deleting didn\'t work.',
  'doel.te_oud':
    'This goal has been around too long to delete. Archive it; then your history ' +
    'stays and it disappears from your list.',
  // QS8-772 (decision by Quinten, 21-11-2026).
  'doel.is_aandeel': 'You can\'t throw away a share in a team goal, only unlink it.',
  'doel.gedeeld_met_groep': 'This goal is linked to a group. Unlink it first, or archive it.',
  'doel.heeft_weekdoelen':
    'Weekly goals already hang off this goal. Archive it instead of deleting it.',
  'doel.heeft_punten':
    'Points have already been booked on this goal. Archive it instead of deleting it.',
  'doel.commitment_in_werking':
    'Your reward or agreement has already taken effect. Archive this goal instead of deleting it.',
  'doel.heeft_commitment':
    'You attached a reward or agreement to this goal. That stays in your history, even if you withdraw it. Archive this goal instead of deleting it.',

  'doel.reeks_laden': 'Your streak couldn\'t be loaded.',
  'doel.weekpassen_laden': 'Your week passes couldn\'t be loaded.',

  'nieuwdoel.categorie_hint': 'What\'s this goal about? One area per goal.',

  'pictogram.vlam': 'Flame',
  'pictogram.ster': 'Star',
  'pictogram.schild': 'Shield',
  'pictogram.medaille': 'Medal',
  'pictogram.trofee': 'Trophy',
  'pictogram.ketting': 'Chain',
  'pictogram.doel': 'Goal',
  'pictogram.kroon': 'Crown',
  'pictogram.bliksem': 'Lightning bolt',
  'pictogram.hart': 'Heart',
  'pictogram.duim': 'Thumbs up',
  'pictogram.vergrendeld': '{naam}, still to earn',

  'categorie.fitness': 'Fitness',
  'categorie.nutrition': 'Nutrition',
  'categorie.self_care': 'Self-care',
  'categorie.mindfulness': 'Meditation',
  'categorie.creativity': 'Creativity',
  'categorie.productivity': 'Productivity',
  'categorie.connection': 'Social',
  'categorie.skills': 'Skills',
  'categorie.building': 'Building',

  'categoriegroep.gezondheid': 'Health',
  'categoriegroep.softskills': 'Soft skills',
  'categoriegroep.ambitie': 'Ambition',

  'categorie.business': 'Work',
  'categorie.study': 'Study',
  'categorie.other': 'Other',

  'validatie.doeltitel_kort': 'Give your goal a name of at least three characters.',
  'validatie.doeltitel_lang': 'At most 200 characters.',
  'validatie.omschrijving_lang': 'At most 2000 characters.',
  'validatie.datum_vorm': 'Use an existing date like 2026-12-31.',
  'validatie.identiteit_lang': 'Keep it short: one sentence works best.',
  'validatie.uren_max': 'A week has 168 hours.',

  'lijst.taak_leeg': 'Write down what you want to do.',
  'lijst.taak_lang': 'Keep it short: at most 500 characters.',
  'lijst.omschrijving_lang': 'Keep the description to at most 2000 characters.',
  'lijst.patch_leeg': 'Nothing was changed.',
  'lijst.titel': 'To-do',
  'lijst.veld_label': 'New task',
  'lijst.veld_hint': 'Something small you want to tick off today.',
  'lijst.veld_plaats': 'Call the dentist',
  'lijst.toevoegen': 'Add',
  'lijst.teller': '{n} of {max} characters',
  'lijst.leeg_titel': 'Your to-do is still empty',
  'lijst.leeg_tekst':
    'Put the things you don\'t want to forget here. A task doesn\'t count towards your points or your streak; that stays the week.',
  'lijst.prive_uitleg':
    'A task is private until you share it yourself. Nobody in your group sees what you don\'t share.',
  'lijst.van_totaal': '{aantal} of {totaal}',
  'lijst.meer_laden': 'Load more',
  'lijst.meer_label': 'More for "{titel}"',
  'lijst.omhoog': 'Up',
  'lijst.omlaag': 'Down',
  'lijst.hernoemen': 'Edit',
  'lijst.omhoog_label': 'Move "{titel}" up your to-do',
  'lijst.omlaag_label': 'Move "{titel}" down your to-do',
  'lijst.hernoemen_label': 'Edit the text of "{titel}"',
  'lijst.verwijderen_label': 'Delete "{titel}"',
  'lijst.hernoem_label': 'Task',
  'lijst.hernoem_hint': 'Change what it says. The rest of the item stays as it is.',
  'lijst.hernoem_opslaan': 'Save',
  'lijst.hernoem_annuleer': 'Cancel',
  'lijst.laden_mislukt': 'Loading your to-do failed.',
  'lijst.toevoegen_mislukt': 'Adding the task failed.',
  'lijst.opslaan_mislukt': 'Saving the change failed.',
  'lijst.verwijderen_mislukt': 'Deleting the task failed.',
  'lijst.bestaat_niet': 'This task no longer exists.',
  'lijst.verzetten_gelijk':
    'These two tasks share the same spot in your to-do. Move another one out from ' +
    'between them first.',
  'lijst.delen_mislukt': 'Sharing failed.',
  'lijst.omschrijving_delen_mislukt': 'Sharing the description failed. Reload your to-do and try again.',
  'lijst.geen_groepsgenoot': 'You\'re no longer a member of that group.',
  'lijst.niet_in_teamgroep': 'You can’t share to-dos in a team group.',
  'lijst.deel_aan': 'Shared with {groep}',
  'lijst.deel_aan_onbekend': 'Shared with a group that\'s no longer in your groups',
  'lijst.deel_uit': 'Not shared',
  'lijst.deel_knop': 'Share',
  'lijst.deel_met_label': 'Share with {groep}',
  'lijst.deel_terug': 'Stop sharing',
  'lijst.deel_kies': 'With which group?',
  'lijst.deel_kies_eerst': 'First pick which group you share with.',
  'lijst.deel_geen_groep':
    'You aren\'t in any group yet, so there\'s nobody to share anything with.',
  'lijst.deel_uitleg':
    'Only the group you pick sees what you share. The rest of your to-do stays ' +
    'private, and you can always undo it. ' +
    'The group never sees your date.',
  'lijst.omschrijving_label': 'Description',
  'lijst.omschrijving_toevoegen': 'Description',
  'lijst.omschrijving_tonen': 'Show the full description of "{titel}"',
  'lijst.omschrijving_inklappen': 'Collapse the description of "{titel}"',
  'lijst.datum_label': 'Date',
  'lijst.datum_toevoegen': 'Date',
  'lijst.datum_te_laat': 'Overdue',
  'lijst.datum_vandaag': 'Today',
  'lijst.datum_morgen': 'Tomorrow',
  'lijst.datum_over': 'In {n} days',
  'lijst.datum_klaar': 'Done on {datum}',
  'lijst.groep_datum': 'With a date',
  'lijst.groep_zonder': 'Without a date',
  'lijst.groep_klaar': 'Done',
  'lijst.taak_half': 'The task was added, but the date or description wasn\'t saved.',
  'lijst.omschrijving_zichtbaar': '{groep} sees your description, also when you change it later.',
  'lijst.omschrijving_delen': 'Share description with {groep}',
  'lijst.omschrijving_prive': 'In this group your description stays private.',
  'lijst.elders_gewijzigd': 'This task was changed somewhere else. Check what it says now and try again.',
  'lijst.half_bewaard': 'Part of your change wasn\'t saved. Check what it says now.',
  'lijst.invoer': 'Check what you filled in.',
  'todovoorstel.knop': 'Split with AI',
  'todovoorstel.vraag': 'Is any of this about your health or an addiction?',
  'todovoorstel.vraag_uitleg': 'For example a doctor\'s appointment or picking up your medication.',
  'todovoorstel.toestemming_kop': 'May an AI split your text?',
  'todovoorstel.toestemming_tekst':
    'Your text then goes to Anthropic, the company behind this AI. Because this is about your health, we only do that if you agree. Your answer only counts for this one time. We delete your text as soon as the suggestions are ready.',
  'todovoorstel.toestemming_ja': 'Yes, split with AI',
  'todovoorstel.toestemming_nee': 'No, I will do it myself',
  'todovoorstel.wacht_kop': 'Splitting your text',
  'todovoorstel.wacht_langer': 'This is taking longer than usual. We\'re still working on it.',
  'todovoorstel.wacht_label': 'Splitting progress',
  'todovoorstel.stap_lezen': 'Reading your text',
  'todovoorstel.stap_splitsen': 'Finding the separate to-dos',
  'todovoorstel.stap_datums': 'Working out the dates',
  'todovoorstel.stoppen': 'Stop, I will do it myself',
  'todovoorstel.kop': 'Suggestions',
  'todovoorstel.kop_uitleg': 'Tick what you want in your to-do. Nothing is added unless you choose it.',
  'todovoorstel.onvolledig': 'Not everything became a suggestion. Check whether something is missing.',
  'todovoorstel.niets_gevonden': 'There was no to-do in this. Say it differently, or add it yourself.',
  'todovoorstel.kies_label': 'Put "{titel}" in your to-do',
  'todovoorstel.aanpassen_label': 'Edit "{titel}"',
  'todovoorstel.datum_regel': 'Date: {datum}',
  'todovoorstel.moment_zonder_datum': 'You said "{moment}". Pick a date yourself if you want one.',
  'todovoorstel.veld_titel': 'To-do',
  'todovoorstel.veld_omschrijving': 'Description',
  'todovoorstel.veld_datum': 'Date',
  'todovoorstel.voeg_toe': 'Add',
  'todovoorstel.weg': 'Discard suggestions',
  'todovoorstel.te_lang': 'Keep your text to at most 2000 characters.',
  'todovoorstel.daglimiet': 'You have used AI enough for today. It resets tomorrow. You can always add things yourself.',
  'todovoorstel.mislukt': 'Splitting failed. Your text is still there: try again or add it yourself.',
  'todovoorstel.half_bewaard': '"{titel}" is in your to-do, but the date or description wasn\'t saved.',
  'bevestiging.todofoto_verwijderen.titel': 'Delete this photo?',
  'bevestiging.todofoto_verwijderen.uitleg': 'The photo and the pins are then gone and don\'t come back. Your tasks stay in your to-do.',
  'bevestiging.todofoto_verwijderen.knop': 'Delete photo',
  'bevestiging.taak_verwijderen.titel': 'Throw this task away?',
  'bevestiging.taak_verwijderen.uitleg':
    'The task disappears and doesn\'t come back. If you only want it out of sight, tick it off. Then it sinks to the bottom and stays.',
  'bevestiging.taak_verwijderen.knop': 'Throw away',
  'bevestiging.mijlpaal_verwijderen.titel': 'Throw this milestone away?',
  'bevestiging.mijlpaal_verwijderen.uitleg':
    'The milestone disappears and doesn\'t come back. Weekly goals attached to it stay and then belong to the whole goal.',
  'bevestiging.mijlpaal_verwijderen.knop': 'Throw away',
  'bevestiging.bericht_weghalen.titel': 'Remove this message?',
  'bevestiging.bericht_weghalen.uitleg':
    'The message disappears for everyone in the group and doesn\'t come back. To put something right, send a new message.',
  'bevestiging.bericht_weghalen.knop': 'Remove',
  'bevestiging.dagzet_terugtrekken.titel': 'Make this Daily Move only for you?',
  'bevestiging.dagzet_terugtrekken.uitleg': 'The group will no longer see it. You can\'t share it with the group again. Anyone who read it has read it.',
  'bevestiging.dagzet_terugtrekken.knop': 'Only for me',
  'tab.lijst': 'To-do',

  'deadline.argument_kort':
    'Write one sentence about what changed. Your buddies decide on this, ' +
    'so "no time" is too little to say yes to.',
  'deadline.argument_lang': 'Keep it short: at most 1000 characters.',
  'deadline.geen_lid': 'You aren\'t a member of this group.',
  'deadline.niet_gekoppeld': 'This goal isn\'t linked to this group.',
  'deadline.argument_leeg': 'Write one sentence about what changed.',
  'deadline.bevestiging_nodig':
    'First confirm that you share this goal with this group. Until then your group can\'t see it, so nobody can decide on it.',
  'deadline.geen_beslisser':
    'You\'re the only member of this group, so nobody can agree to this request. Invite someone first, or pick a group with a buddy in it. If you unlink this goal, you can set the date yourself seven days later.',
  'deadline.datum_in_verleden': 'That date is in the past. Pick today or later.',
  'deadline.al_open': 'There\'s already a request for this goal. Wait for that one first.',
  'deadline.bestaat_niet': 'This request no longer exists.',
  'deadline.al_beslist': 'This has already been decided.',
  'deadline.niet_zelf': 'You can\'t agree to your own request.',
  'deadline.datum_onleesbaar':
    'We can\'t read that date. Please pick it again.',
  'deadline.te_veel_verzoeken':
    'You have filed five requests today. Another one is possible tomorrow.',
  'deadline.verzoek_verlopen':
    'The requested date is now in the past. Ask the requester for a new one.',
  'deadline.niet_van_jou':
    'This request isn\'t yours.',
  'deadline.versturen_mislukt': 'Sending your request didn\'t work. Please try again.',
  'deadline.versturen_mislukt_kort': 'Sending your request didn\'t work.',
  'deadline.beslissen_mislukt': 'Deciding didn\'t work. Please try again.',
  'deadline.beslissen_mislukt_kort': 'Deciding didn\'t work.',
  'deadline.intrekken_mislukt': 'Withdrawing didn\'t work. Please try again.',
  'deadline.intussen_beslist': 'It has already been decided in the meantime.',
  'deadline.intrekken_mislukt_kort': 'Withdrawing didn\'t work.',
  'deadline.lopend_laden': 'The open request couldn\'t be loaded.',
  'deadline.verzoeken_laden': 'The requests couldn\'t be loaded.',

  'adempauze.laden_mislukt': 'Your breathers couldn\'t be loaded.',
  'adempauze.inplannen_mislukt': 'The breather couldn\'t be scheduled.',
  'adempauze.overlap': 'There\'s already a breather over these weeks.',
  'adempauze.te_lang': 'A breather lasts at most {max} weeks.',
  'adempauze.datum_ongeldig': 'Enter a date as yyyy-mm-dd.',
  'adempauze.geen_hele_week': 'Pick a whole week, starting on your own start day.',
  'adempauze.buiten_venster': 'Pick a week within a year back or a year ahead.',
  'adempauze.eind_voor_start': 'The end date is before the start date.',
  'adempauze.annuleren_mislukt': 'Cancelling didn\'t work.',
  'adempauze.al_begonnen': 'This breather has already started and stays.',

  'mijlpaal.toevoegen_mislukt': 'The milestone couldn\'t be added.',
  'mijlpaal.wijzigen_mislukt': 'The change couldn\'t be saved.',
  'mijlpaal.terug_verlopen': 'You can no longer undo this. That\'s possible up to 24 hours after ticking it off.',
  'mijlpaal.terug_doel_afgerond': 'Your goal is complete, so this milestone stays done.',
  'mijlpaal.terug_kan': 'Tapped by mistake? You can undo this up to 24 hours after ticking it off.',
  'mijlpaal.terug_kan_groep':
    'Tapped by mistake? You can undo this up to 24 hours after ticking it off. The message in your group stays.',
  'mijlpaal.status_mislukt': 'The status couldn\'t be changed.',
  'mijlpaal.verwijderen_mislukt': 'Deleting didn\'t work.',
  'mijlpaal.gehaald_blijft': 'This milestone has been reached and stays.',
  'mijlpaal.volgorde_mislukt': 'The order couldn\'t be saved.',
  'mijlpaal.lijst_veranderd': 'The list has changed in the meantime. Go back to your goal and open the promise again.',
  'validatie.mijlpaaltitel': 'Give your milestone a name.',

  'weekdoel.laden_mislukt': 'Your weekly goals couldn\'t be loaded.',
  'weekdoel.open_laden': 'Your open weeks couldn\'t be loaded.',
  'weekdoel.mijlpalen_laden': 'The milestones couldn\'t be loaded.',
  'weekdoel.opslaan_mislukt': 'Your weekly goal couldn\'t be saved.',
  'weekdoel.verwijderen_mislukt': 'Deleting didn\'t work.',
  'weekdoel.te_oud':
    'This weekly goal has been around too long to delete. You can close it; ' +
    'then the week counts as missed.',
  'weekdoel.al_gebeurd': 'Something has already happened with this weekly goal, so deleting is no longer possible.',
  'weekdoel.al_ingediend': 'You\'ve already submitted something for this. Deleting is no longer possible.',
  'weekdoel.afsluiten_mislukt': 'Closing didn\'t work.',
  'weekdoel.niet_meer_open':
    'This week is no longer open. You can only close a weekly goal that nothing has happened with yet.',
  'weekdoel.doorschuiven_mislukt': 'Carrying over didn\'t work.',
  'weekdoel.te_veel_deze_dag':
    'You have created the maximum number of weekly goals for today. You can continue again later.',
  'weekdoel.nog_niet_afgesloten':
    'Carrying over is only possible once the week is closed. That happens automatically shortly after your week ends.',
  'validatie.kies_doel': 'Choose a goal.',
  'validatie.weekdoeltitel': 'What do you want done this week?',
  'validatie.weekdoeltitel_lang': 'At most 200 characters.',
  'validatie.vloer_plafond_kort': 'Keep it short.',

  'interview.opslaan_mislukt': 'Your answers couldn\'t be saved. Please try again.',
  'validatie.uren_min': 'Less than zero hours doesn\'t exist.',

  'interview.measurable.vraag': 'How will you see that it worked?',
  'interview.measurable.toelichting': 'Something you can point at or count works better than a feeling.',
  'interview.identity.vraag': 'Who do you become if this works?',
  'interview.identity.toelichting':
    'For a goal that runs for months, identity is the fuel that lasts longest.',
  'interview.deadline_reason.vraag': 'Why that date exactly?',
  'interview.deadline_reason.toelichting': 'A date with a reason behind it\'s harder to move.',
  'interview.hours_per_week.vraag': 'How many hours a week do you have for this?',
  'interview.hours_per_week.toelichting': 'Estimating honestly helps more than aiming high.',
  'interview.already_done.vraag': 'What have you already done?',
  'interview.already_done.toelichting': 'You rarely start at zero, and that helps the planning.',
  'interview.stuck_before.vraag': 'Where did it get stuck before?',
  'interview.stuck_before.toelichting':
    'Visible only to you and the Goal Coach. Your group never sees this.',

  // ---------------------------------------------------------------------------
  // Creating a goal — QS8-31
  // ---------------------------------------------------------------------------
  'nieuwdoel.titel': 'New goal',
  'nieuwdoel.eyebrow': 'One goal at a time',
  'nieuwdoel.wat': 'What do you want to achieve?',
  'nieuwdoel.wat_hint': 'Concrete enough that someone else can tell whether it worked.',
  'nieuwdoel.wat_voorbeeld': 'Finish my book',
  'nieuwdoel.identiteit': 'Who do you become if this works?',
  'nieuwdoel.identiteit_hint':
    'Optional, but this is the question that will still carry you four months from now.',
  'nieuwdoel.identiteit_voorbeeld': 'Someone who writes',
  'nieuwdoel.streefdatum': 'Target date',
  'nieuwdoel.streefdatum_hint':
    'Must be in the future. You can move it later, but that gets recorded.',
  'nieuwdoel.categorie': 'Category',
  'nieuwdoel.meer_details': 'More details',
  'nieuwdoel.meer_details_uitleg':
    'Both optional. The Goal Coach uses them later to break things down better.',
  'nieuwdoel.beschrijving': 'Description',
  'nieuwdoel.beschrijving_voorbeeld': 'What\'s it about, and what have you done already?',
  'nieuwdoel.uren': 'Hours per week',
  'nieuwdoel.uren_hint':
    'How much time do you realistically have for this? This lets us warn you when time gets tight.',
  'mijlpaalbewerken.titel': 'Title',
  'mijlpaalbewerken.omschrijving': 'Description',
  'mijlpaalbewerken.streefdatum': 'Target date',
  'mijlpaalbewerken.streefdatum_hint':
    'Optional. Leaving it empty is fine; this date is yours and moves without asking anyone.',
  'mijlpaalbewerken.bewaren': 'Save',
  'mijlpaalbewerken.annuleren': 'Cancel',
  'mijlpalenblok.bewerken_label': 'Edit milestone {titel}',
  'commitmentspoor.toon': 'Show the trail',
  'commitmentspoor.verberg': 'Hide the trail',
  'commitmentspoor.leeg_titel': 'No events yet',
  'commitmentspoor.leeg_tekst':
    'As soon as something happens to this agreement, it shows up here. Only you can see this.',
  'commitmentspoor.created': 'Created',
  'commitmentspoor.confirmed': 'Confirmed by you',
  'commitmentspoor.edited': 'Changed',
  'commitmentspoor.triggered': 'Came up',
  'commitmentspoor.posted': 'Shared with the group',
  'commitmentspoor.resolved': 'Done',
  'commitmentspoor.cancelled': 'Withdrawn',
  'doelbewerken.titel': 'Edit goal',
  'doelbewerken.eyebrow': 'Your goal',
  'doelbewerken.bewaren': 'Save changes',
  'doelbewerken.annuleren': 'Back without saving',
  'doelbewerken.leeg_titel': 'This goal no longer exists',
  'doelbewerken.leeg_tekst':
    'It may have been deleted, or it belongs to someone else. Go back to your goals.',
  'doelbewerken.streefdatum_kop': 'Target date',
  'doelbewerken.streefdatum_uitleg':
    'Your target date is {datum} and doesn\'t change here. Moving a date is something you ask a buddy for; otherwise an agreement can be stretched one-sidedly. You do that on the goal itself.',
  'doelbewerken.knop': 'Edit goal',
  'gevoelig.vraag': 'Is this goal about your health or an addiction?',
  'gevoelig.uitleg': 'Other users can\'t see your answer. If you choose yes, we ask you per group whether you want to share this goal there. If you\'d rather not say, we treat it as an ordinary goal.',
  'gevoelig.ja': 'Yes',
  'gevoelig.nee': 'No',
  'gevoelig.liever_niet': 'I would rather not say',
  'gevoelig.bewaren': 'Save answer',
  'gevoelig.gegeven_ja': 'You said this goal is about your health or an addiction.',
  'gevoelig.gegeven_nee': 'You said this goal isn\'t about your health or an addiction.',
  'gevoelig.gegeven_liever_niet': 'You\'d rather not say. We treat this as an ordinary goal.',
  'gevoelig.wijzigen': 'Change answer',
  'aipoort.kop': 'May an AI help you with this?',
  'aipoort.coach':
    'Your goal, your target date and what you filled in about yourself for this goal then go to Anthropic, the company behind this AI.',
  'aipoort.weekdoelen':
    'Your goal, your milestone, your target date and what you filled in about yourself for this goal then go to Anthropic, the company behind this AI.',
  'aipoort.waarom': 'This may be about your health or an addiction. That\'s why we only do this if you agree.',
  'aipoort.bewaren': 'We keep what we send and the answer until you delete your account.',
  'aipoort.ja': 'Yes, ask the AI',
  'aipoort.nee': 'No, I will do it myself',
  'gevoelig.kies_eerst': 'First choose whether this goal is about your health or an addiction.',
  'gevoelig.opslaan_mislukt': 'Your answer wasn\'t saved. Please try again.',
  'gevoelig.eerst_beantwoorden': 'First answer whether this goal is about your health or an addiction.',
  'gevoelig.eerst_bevestigen': 'This goal is about your health or an addiction. First confirm that you want to share it with this group.',
  'gevoelig.teamgroep': 'You can\'t share a goal about your health or an addiction with a team of an organisation.',
  'gevoelig.teamgroep_gekoppeld': 'This goal is about your health or an addiction and is still in this team. You can\'t newly share such a goal with a team. It stays here until you stop sharing.',
  'gevoelig.groep_gewijzigd': 'This group has changed from protected to open, or the other way round. Read again what the group sees and then choose.',
  'gevoelig.niet_nodig': 'This is an ordinary goal. You can share it without an extra confirmation.',
  'gevoelig.bevestig_beschermd': 'This goal is about your health or an addiction. Members of {naam} see the title, the description, your milestones, your target date, your weeks and your streak, even when it\'s at zero. While a week is waiting for a verdict, they also see your note and photo.',
  'gevoelig.bevestig_open': 'This goal is about your health or an addiction. Members of {naam} see the title, the description, your milestones, your target date, your weeks, including the weeks you don\'t make, and your streak, even when it\'s at zero. While a week is waiting for a verdict, they also see your note and photo.',
  'gevoelig.staat_al': 'This goal is already in this group. Do you want to keep it that way?',
  'gevoelig.wil_delen': 'I want to share this goal with {naam}',
  'gevoelig.wil_niet_delen': 'I don\'t want to share this goal',
  'gevoelig.keuze_vastleggen': 'Save my choice',
  'titelvraag.uitleg_nee': 'You\'re changing the title, so we\'re asking this again. Your previous answer was "no". Other users can\'t see your answer.',
  'titelvraag.uitleg_liever_niet': 'You\'re changing the title, so we\'re asking this again. Your previous answer was "I would rather not say". Other users can\'t see your answer.',
  'titelvraag.groepen': 'This goal is in {groepen}. Members see the new title as soon as you save. After that you choose for each group whether this goal stays there.',
  // QS8-982 (V5)
  'strafvraag.straf.kop': 'This goal already has an agreement',
  'strafvraag.straf.uitleg': 'You said this goal is about your health or an addiction. If you miss your target date, {getuige} can read your name and this text:',
  'strafvraag.straf.vraag': 'Do you want to keep your agreement as it is?',
  'strafvraag.straf.geen_reactie': 'If you choose nothing, your agreement stays in place.',
  'strafvraag.straf.houden': 'I\'ll keep my agreement as it is',
  'strafvraag.straf.intrekken': 'I\'ll withdraw my agreement',
  'strafvraag.belofte.kop': 'This goal already has a weekly promise',
  'strafvraag.belofte.uitleg': 'You said this goal is about your health or an addiction. If you don\'t keep your promise, {getuige} can read your name and this text:',
  'strafvraag.belofte.vraag': 'Do you want to keep your weekly promise as it is?',
  'strafvraag.belofte.geen_reactie': 'If you choose nothing, your weekly promise stays in force.',
  'strafvraag.belofte.houden': 'I keep my weekly promise as it is',
  'strafvraag.belofte.intrekken': 'I withdraw my weekly promise',
  'strafvraag.je_getuige': 'your witness',
  'strafvraag.mislukt': 'Your choice wasn\'t saved. Try again.',
  'teamdoel.gevoelig_uitleg': 'Other users can\'t see your answer. A share appears in your team right away; that isn\'t possible with a goal about your health or an addiction. If you\'d rather not say, we treat it as an ordinary goal.',
  'teamdoel.gevoelig': 'A share appears in your team right away. That isn\'t possible with a goal about your health or an addiction, so we don\'t create a share. We don\'t keep your answer. You can still make it your own goal that only you see.',
  'buddyzoek.gevoelig': 'Finding buddies isn\'t possible yet for a goal about your health or an addiction. You can share it with a group you choose yourself.',
  'buddyzoek.eerst_beantwoorden': 'You can look for buddies once you have said whether this goal is about your health or an addiction.',
  'nieuwdoel.aanmaken': 'Create goal',
  'nieuwdoel.annuleren': 'Cancel',

  // ---------------------------------------------------------------------------
  // The goal screen — QS8-32 and onwards
  // ---------------------------------------------------------------------------
  'doelscherm.titel': 'Goal',
  'doelscherm.leeg_titel': 'This goal doesn\'t exist',
  'doelscherm.leeg_body': 'Either it was deleted, or it isn\'t yours. Check the link.',
  'doelscherm.buddyzoek_geen': 'You aren\'t looking for buddies for this goal yet.',
  'doelscherm.buddyzoek_wachtend': 'We\'re looking for buddies for this goal.',
  'doelscherm.buddyzoek_verlopen': 'We stopped looking. See what you can do now.',
  'doelscherm.buddyzoek_knop': 'Open',
  'doelscherm.streefdatum': 'Target date {datum}',
  'doelscherm.weekdoelen_afgerond_een': '{gedaan} of {totaal} weekly goal completed',
  'doelscherm.weekdoelen_afgerond_meer': '{gedaan} of {totaal} weekly goals completed',

  'deadline.verzoek_loopt': 'Your request is pending',
  'deadline.verzoek_uitleg': 'You asked to move {oud} to {nieuw}.',
  'deadline.buddy_beslist':
    'One of your buddies decides on this. Until that happens, the date stays as it was.',
  'deadline.verzoek_intrekken': 'Withdraw request',
  'deadline.kop': 'Deadline',
  'deadline.akkoord': 'Your buddy agreed: the date is now {datum}.',
  'deadline.afgewezen': 'Your buddy felt it was too early to move it. The date hasn\'t changed.',
  'deadline.opnieuw_vragen': 'You can ask again if something has changed.',
  'deadline.gedeeld_uitleg':
    'You share this goal with your group, so you move the date together. Write down what ' +
    'has changed; a buddy decides on it.',
  'deadline.alleen_uitleg':
    'Moving it\'s fine. It does get recorded, so you can look back honestly later.',
  'deadline.vraag_knop': 'Ask to move it',
  'deadline.verzet_knop': 'Move deadline',
  'deadline.nieuwe_datum': 'New target date',
  'deadline.datum_label': 'Date',
  'deadline.wat_veranderd': 'What has changed?',
  'deadline.wat_veranderd_hint':
    'Your buddies in {groep} read this and decide on it. One honest sentence is enough.',
  'deadline.jouw_groep': 'your group',
  'deadline.argument_voorbeeld':
    'The project at work has run six weeks over and it\'s eating my evenings.',
  'deadline.nog_tekens_een': '1 character to go.',
  'deadline.nog_tekens_meer': '{aantal} characters to go.',
  'deadline.lang_genoeg': 'Long enough.',
  'deadline.straf_wordt_zichtbaar':
    'Your group sees that this goal carries an agreement as soon as you send this request, and keeps seeing that for as long as you share the goal with them. This request doesn\'t share what your agreement says.',
  'deadline.versturen': 'Send request',
  'deadline.vastleggen': 'Save',
  'deadline.annuleren': 'Cancel',

  // ---------------------------------------------------------------------------
  // Reward and penalty on the goal screen — QS8-34, QS8-35 and QS8-85
  // ---------------------------------------------------------------------------
  'commitment.stand': '{titel}: {uitleg}',
  'commitment.geen_afrekening': 'The app settles nothing. This is only kept on record.',

  'beloning.jouw': 'Your reward',
  'beloning.vastgelegd_op': 'Saved on {datum}.',
  'beloning.kop': 'Reward',
  'beloning.uitleg': 'What will you treat yourself to if this works? Optional, but it helps.',
  'beloning.veld': 'My reward',
  'beloning.voorbeeld': 'A weekend away without a laptop',
  'beloning.vastleggen': 'Save',

  'straf.jouw': 'Your agreement',
  'straf.intrekken': 'Withdraw',
  'straf.begunstigde.groep': 'Witness: the group {groep}',
  'straf.begunstigde.persoon': 'Witness: {naam}',
  'straf.begunstigde.groep_onzichtbaar':
    'Witness: a group you\'re no longer a member of. As long as that\'s the case, that group won\'t see your agreement.',
  'straf.begunstigde.persoon_onzichtbaar':
    'Witness: someone you no longer share a group with. As long as that\'s the case, they won\'t see your agreement.',
  'straf.begunstigde.fout': 'The witness couldn\'t be loaded.',
  'straf.kop': 'Agreement',
  'straf.geen_groep':
    'An agreement needs a witness: a group, or one person you share a group with. You\'re not in any group yet, so start there.',
  'straf.naar_groepen': 'Go to your groups',
  'straf.datum_voorbij':
    'This goal’s target date has passed, so an agreement would apply straight away. Move your target date first if you still want to work on it.',
  'straf.zeker': 'Set this agreement?',
  'straf.bevestig_uitleg':
    'If {groep} gets to see this, it\'s because your target date passed without your goal being done.',
  'straf.dan_geldt': 'Then this applies: {tekst}',
  'straf.tot_dan':
    'Until that moment nobody sees this, not even your witness. You can withdraw it as long as it hasn\'t taken effect.',
  'straf.ja_vastleggen': 'Yes, set agreement',
  'straf.terug': 'Back',
  'straf.uitleg':
    'What happens if you don\'t make your target date? Optional, and you can withdraw the agreement as long as it hasn\'t taken effect.',
  'straf.geen_geld':
    'The app settles nothing and handles no money. You record here what you agree with your ' +
    'group; carrying it out is up to you.',
  'straf.veld': 'My agreement',
  'straf.voorbeeld': 'I treat the group to dinner',
  'straf.welke_groep': 'Which group is your witness?',
  'straf.wie_getuige': 'Who is your witness?',
  'straf.een_groep': 'A whole group',
  'straf.een_persoon': 'One person',
  'straf.welke_persoon': 'Who is your witness?',
  'straf.kies_groep_eerst': 'First pick which group is your witness.',
  'straf.kies_persoon_eerst': 'First pick who your witness is.',
  'straf.persoon_uitleg':
    'Until your target date passes, this person sees nothing. After that they may read your agreement and get a notification about it, unless they\'ve turned that kind off.',
  'straf.verder': 'Continue',
  'straf.jouw_groep': 'your group',
  // QS8-698, Quinten's decision of 20-11-2026: three fixed rules and one button, in the weekly-promise form.
  'straf.team.kop': 'Read this before you set this agreement',
  'straf.team.haal_niet_groep':
    'If you miss your target date, your colleagues in {groep} will see this agreement with your name on it.',
  'straf.team.haal_niet_persoon':
    'If you miss your target date, {naam} can read this agreement with your name on it.',
  'straf.team.gevolg': 'The agreement: {tekst}',
  'straf.team.wie_groep':
    'Your colleagues in {groep} see your name and this text. That includes colleagues who join the team later.',
  'straf.team.wie_persoon': '{naam} sees your name and this text, and nobody else.',
  'straf.team.wanneer':
    'This only becomes visible once your target date has passed and your goal is still not done. Until then nobody sees this, not {wie} either.',
  'straf.team.collegas': 'your colleagues',
  'straf.team.niet_zien':
    'Which goal it\'s isn\'t in this agreement. So don\'t put that goal in your text yourself.',
  'straf.team.intrekken':
    'You can withdraw it until your target date has passed. After that the agreement stays in place. No money is ever involved.',

  // QS8-761 — the weekly promise. See the comment in nl.ts.
  'belofte.knop': 'Make a weekly promise',
  'belofte.bekijk': 'View your weekly promise',
  // QS8-762 — see the comment in nl.ts.
  'belofte.verwijzing.tekst':
    'Want to attach a weekly promise to this goal, with a group or witness you choose yourself? Nothing is set until you confirm it yourself.',
  'belofte.verwijzing.link': 'Go to the weekly promise',
  'belofte.verwijzing.sluit': 'Not now',
  'belofte.titel': 'Weekly promise',
  'belofte.uitleg':
    'Promise that you\'ll complete at least one of this goal’s weekly goals this week, and choose yourself what you\'ll do if you don\'t. Only your witness can ever see it, and only if you don\'t keep your promise.',
  'belofte.geen_getuige_titel': 'No witness yet',
  'belofte.geen_getuige':
    'A weekly promise needs a witness: a group you\'re in, or one person you share such a group with. A group the app put together for you doesn\'t count, because you don\'t know those people yet.',
  'belofte.doel_niet_actief': 'This goal isn\'t active, so there\'s nothing to promise for it this week.',
  'belofte.datum_voorbij':
    'This goal’s target date has passed. Move your target date on the goal screen first if you\'re still working on it.',
  'belofte.doelstraf': 'This goal already has an agreement. While it stands, you can\'t add a weekly promise.',
  'belofte.deze_week_al': 'Your promise for this week is already set. Next week you can make a new one.',
  'belofte.veld': 'What will you do if you don\'t keep your promise?',
  'belofte.voorbeeld': 'I buy my group a coffee',
  'belofte.welke_groep': 'Which group is your witness?',
  'belofte.welke_persoon': 'Who is your witness?',
  'belofte.kies_soort_eerst': 'First choose whether a group or one person is your witness.',
  'belofte.kies_groep_eerst': 'First choose which group is your witness.',
  'belofte.kies_persoon_eerst': 'First choose who your witness is.',
  'belofte.bevestig_kop': 'Read this before you promise',
  'belofte.bevestig_gevolg': 'Your agreement: {tekst}',
  'belofte.bevestig_periode': 'The week: from {start} up to and including {einde}. Your promise starts now.',
  'belofte.bevestig_wanneer':
    'If you miss one of this goal’s weekly goals that week without a week pass, and complete none of them, your promise takes effect after the week ends. A week with a breather or without weekly goals doesn\'t count as missed.',
  'belofte.bevestig_wie':
    'Only then can {getuige} read that you didn\'t keep your promise, with your own text. Until that moment nobody sees that there\'s a promise, not even {getuige}. If you keep your promise, nobody sees anything of it.',
  'belofte.bevestig_intrekken': 'Until that moment you can withdraw your promise. After that it stays.',
  'belofte.bevestig_punten': 'The promise costs you no extra points: a missed week counts as it always does.',
  'belofte.bevestig_startdag': 'While your promise is running, you can\'t change your week start.',
  'belofte.ja': 'Yes, I promise this for this week',
  'belofte.jouw': 'Your weekly promise',
  'belofte.week': 'Week from {start} up to and including {einde}',
  'belofte.stand.set.titel': 'Running',
  'belofte.stand.set.uitleg':
    'Your promise applies to this week. After the week ends, the app checks whether you kept it.',
  'belofte.stand.due.titel': 'In effect',
  'belofte.stand.due.uitleg': 'You didn\'t keep this promise. Your witness can read it now.',
  'belofte.stand.resolved.titel': 'Done',
  'belofte.stand.resolved.uitleg': 'This promise is done.',
  'belofte.stand.cancelled.titel': 'Lapsed',
  'belofte.stand.cancelled.uitleg': 'This promise will no longer take effect.',
  'belofte.fout.laden': 'The details for your promise couldn\'t be loaded.',
  'belofte.fout.week_voorbij': 'Your week has ended in the meantime. Go back and confirm the new week.',
  'belofte.fout.startdag': 'Your week start has changed in the meantime. Refresh the screen and try again.',
  'belofte.fout.doelstraf': 'This goal already has an agreement. While it stands, you can\'t add a weekly promise.',
  'belofte.fout.plafond':
    'You already have three running weekly promises. A new one can start once one has ended or been withdrawn.',
  'belofte.fout.al_deze_week': 'This goal already has a promise for this week.',
  'belofte.fout.geweigerd':
    'This promise couldn\'t be recorded. Your witness or your goal may have changed in the meantime: go back to your goal and open the promise again.',
  'belofte.iedereen_in': 'everyone in {groep}',
  'belofte.week_voorbij_wacht':
    'The week of this promise is over. At the next round the app checks whether you kept it; ' +
    'until then you can still withdraw it.',
  'belofte.vorige_kop': 'Your promise from a previous week',
  'straf.belofte_nog_open':
    'You didn\'t keep a weekly promise on this goal, so this goal can\'t take an agreement anymore.',
  'straf.na_de_belofte':
    'A weekly promise is running on this goal. While it runs, you can\'t add an agreement.',
  'straf.belofte_loopt': 'This goal has a weekly promise running. While it runs, you can\'t add an agreement.',
  'belofte.niet_gevonden_titel': 'Goal not found',
  'belofte.niet_gevonden': 'This goal doesn\'t exist or isn\'t yours.',

  // QS8-799: withdrawing asks for a second confirmation, a short week is named,
  // and the message for a promise that already came into effect says "promise".
  'belofte.bevestig_kort':
    'Note: your week ends in less than a day. This promise only covers those last hours, ' +
    'not your next week. If you want to promise a whole week, do it once your new week has started.',
  'belofte.intrekken_kop': 'Withdraw your promise?',
  'belofte.intrekken_gevolg':
    'Your promise lapses and won\'t come into effect, not even if you miss that week.',
  'belofte.intrekken_getuige': 'Your witness won\'t see any of this: no message and no notification.',
  'belofte.intrekken_ja': 'Yes, withdraw my promise',
  'belofte.intrekken_nee': 'No, keep it',
  'belofte.intrekken_uitslag': 'See the outcome',
  'belofte.fout.al_afgegaan': 'This promise can no longer be withdrawn: it has been decided in the meantime.',
  'belofte.uitslag.gehouden': 'You kept your promise for the week of {start} to {einde}. It won\'t take effect.',
  'belofte.uitslag.in_werking':
    'You didn\'t keep your promise for the week of {start} to {einde}. It has taken effect and your witness can read it.',
  'belofte.uitslag.ingetrokken': 'You withdrew your promise for the week of {start} to {einde}. It won\'t take effect.',
  'belofte.ingetrokken_melding': 'Your promise has been withdrawn.',

  // QS8-814
  'straf.intrekken_kop': 'Withdraw your agreement?',
  'straf.intrekken_gevolg':
    'Your agreement lapses and won\'t take effect, not even if you miss your target date.',
  'straf.intrekken_getuige': 'Your witness won\'t see any of this: no message and no notification.',
  'straf.intrekken_uitstel':
    'The group you asked for more time will then no longer see that this goal carries an agreement.',
  'straf.intrekken_ja': 'Yes, withdraw my agreement',
  'straf.intrekken_nee': 'No, keep it',
  'straf.intrekken_uitslag': 'See the outcome',
  'straf.fout.al_afgegaan': 'This agreement can no longer be withdrawn: it\'s been decided in the meantime.',

  // ---------------------------------------------------------------------------
  // Completing, archiving and replanning — QS8-83, QS8-32 and QS8-96
  // ---------------------------------------------------------------------------
  'afronden.afgerond': 'Completed',
  'afronden.afgerond_uitleg':
    'You completed this goal. Your groups have seen it and your reward has been released.',
  'afronden.kop': 'Complete',
  'afronden.een_open':
    'One milestone is still open. Tick it off, or drop it if you no longer need it; then ' +
    'you can complete this goal.',
  'afronden.meer_open':
    '{aantal} milestones are still open. Tick them off, or drop what you no longer need; ' +
    'then you can complete this goal.',
  'afronden.alles_af':
    'All milestones are done. Complete your goal, and your group will know and your reward ' +
    'comes free.',
  'afronden.knop_label': 'Complete goal {titel}',
  'afronden.knop': 'This goal is done',

  'archief.terughalen_kop': 'Take out of the archive',
  'archief.kop': 'Archive',
  'archief.terughalen_uitleg': 'The goal returns to your dashboard and to your group overview.',
  'archief.uitleg':
    'The goal disappears from your dashboard and from group overviews. Your history stays completely intact: completions, confirmations and points. You can always undo this.',
  'archief.terughalen': 'Restore',
  'archief.archiveren': 'Archive',

  'herplannen.kop': 'This date is no longer going to work',
  'herplannen.stand_1_1': 'One milestone is still open and there\'s one week left. ',
  'herplannen.stand_1_n': 'One milestone is still open and there are {weken} weeks left. ',
  'herplannen.stand_n_1': '{open} milestones are still open and there\'s one week left. ',
  'herplannen.stand_n_n': '{open} milestones are still open and there are {weken} weeks left. ',
  'herplannen.geen_ramp':
    'That isn\'t a disaster and it says nothing about you. It says the plan no longer fits. Adjusting a goal works better than letting it quietly bleed out.',
  'herplannen.drie_dingen': 'Three things you can do:',
  'herplannen.datum_kop': 'Move your target date',
  'herplannen.datum_uitleg':
    'Above under “Deadline”. If you share this goal with a group, you ask them to agree, ' +
    'that costs you no points.',
  'herplannen.mijlpalen_kop': 'Drop milestones',
  'herplannen.mijlpalen_uitleg':
    'Under “Milestones”. What you drop no longer counts, and your history stays intact.',
  'herplannen.kleiner_kop': 'Make the goal smaller',
  'herplannen.kleiner_uitleg':
    'Adjust the milestones to what does fit. Better a goal you reach than a plan that made ' +
    'sense in March.',
  'herplannen.let_op_straf':
    'Note: you\'ve set an agreement on this goal. It takes effect if your target date passes and the goal isn\'t done. If you move the date, that moment moves along with it.',
  'herplannen.reeks_blijft': 'Your streak and your history stay intact in all three cases.',

  // ---------------------------------------------------------------------------
  // The help request and the Risk radar on the goal screen — QS8-94 and QS8-95
  // ---------------------------------------------------------------------------
  'hulpvraag.verstuurd_kop': 'Your question is in the group',
  'hulpvraag.verstuurd_uitleg':
    'Your buddies can respond to it in the group chat. That\'s exactly what they\'re for.',
  'hulpvraag.kop': 'Stuck? Ask your group',
  'hulpvraag.uitleg':
    'You\'re falling behind on this goal. That\'s what your group is for: two sentences and someone thinks along with you. You see exactly what you send before it goes out.',
  'hulpvraag.vraag_knop': 'Ask for help',
  'hulpvraag.niet_nu': 'Not right now',
  'hulpvraag.wat_vragen': 'What do you want to ask?',
  'hulpvraag.bericht': 'Your message',
  'hulpvraag.bericht_hint': 'Feel free to adjust it. This goes to the group chat as your message.',
  'hulpvraag.welke_groep': 'To which group?',
  'hulpvraag.kies_eerst': 'First pick which group your question goes to.',
  'hulpvraag.gaat_naar': 'Goes to {groep}.',
  'hulpvraag.versturen': 'Send',
  'hulpvraag.annuleren': 'Cancel',

  'radar.kop': 'Feasibility',
  'radar.verbergen': 'Hide',
  'radar.waarom': 'Why?',
  'radar.alleen_jij': 'Only you see this. Your group never gets to see your feasibility.',

  // ---------------------------------------------------------------------------
  // The milestones block on the goal screen — QS8-39
  // ---------------------------------------------------------------------------
  'mijlpalenblok.kop': 'Milestones',
  'mijlpalenblok.leeg':
    'No milestones yet. Cut your goal into intermediate results you can point at; then you know every week what you\'re working on.',
  'mijlpalenblok.coach': 'Let the Goal Coach suggest them',
  'mijlpalenblok.gehaald': 'Done',
  'mijlpalenblok.stap': 'Step {nummer} of {totaal}',
  'mijlpalenblok.streefdatum': 'Target date {datum}',
  'mijlpalenblok.toch_niet': 'Not done after all',
  'mijlpalenblok.zet_gehaald': 'Done',
  'mijlpalenblok.weekstappen': 'Weekly steps',
  'mijlpalenblok.weekstappen_label': 'Let the coach think up weekly steps for {titel}',
  'mijlpalenblok.omhoog_label': 'Move {titel} up',
  'mijlpalenblok.omlaag_label': 'Move {titel} down',
  'mijlpalenblok.verwijderen_label': 'Delete {titel}',
  'mijlpalenblok.nieuwe': 'New milestone',
  'mijlpalenblok.nieuwe_hint':
    'An intermediate result you can point at. For example: first ten thousand words.',
  'mijlpalenblok.nieuwe_voorbeeld': 'First ten thousand words',
  'mijlpalenblok.omschrijving_hint':
    'Optional. What does this step involve? You can update it later.',
  'mijlpalenblok.toevoegen': 'Add',
  'mijlpalenblok.annuleren': 'Cancel',
  'mijlpalenblok.toevoegen_knop': 'Add milestone',

  // ---------------------------------------------------------------------------
  // Adding a weekly goal, breather and deleting — QS8-43, QS8-82 and QS8-105
  // ---------------------------------------------------------------------------
  'weekcoach.titel': 'Weekly steps',
  'weekcoach.eyebrow': 'The goal coach',
  'weekcoach.uitleg':
    'The coach knows your goal "{doel}" and this milestone, and suggests weekly steps that lead there together. Every step comes with a minimum and a stretch goal.',
  'weekcoach.zelfde_tien':
    'This counts towards the same ten AI requests per day as breaking down a goal.',
  'weekcoach.terug': 'Back to the goal',
  'weekcoach.leeg_titel': 'No milestone chosen',
  'weekcoach.leeg_tekst':
    'Open this screen from a milestone on your goal, so the coach knows what to think up steps for.',
  'weekcoach.wat_gebeurt_er':
    'The coach looks at this milestone, at how many weeks you have left, and at what you filled in during the interview.',
  'weekcoach.genereer': 'Generate weekly steps',
  'weekcoach.duurt_even': 'This takes about twenty seconds. Stay on this screen for a moment.',
  'weekcoach.lukte_niet': 'That didn\'t work',
  'weekcoach.geen_weekdoelen':
    'The coach didn\'t come up with usable steps. Every step needs a minimum and a stretch goal, and those were missing.',
  'weekcoach.te_lang': 'This is taking longer than expected. Try again in a moment.',
  'weekcoach.zelf_toevoegen': 'Make a weekly goal yourself',
  'weekcoach.opnieuw': 'Try again',
  'weekcoach.klaar': 'Done',
  'weekcoach.voorstellen_een': '1 weekly step',
  'weekcoach.voorstellen_meer': '{aantal} weekly steps',
  'weekcoach.een_per_week':
    'These steps are meant for consecutive weeks. Add the step you\'re working on this week now; next week you come back for the next one.',
  'weekcoach.vloer': 'Minimum: {tekst}',
  'weekcoach.plafond': 'Stretch: {tekst}',
  'weekcoach.voeg_toe': 'Add as weekly goal',
  'weekcoach.toegevoegd': 'Added to this week.',
  'weekdoelform.coach': 'Let the coach think up weekly steps',
  'weekdoelform.knop': 'Add weekly goal',
  'weekdoelform.kop': 'What do you want done this week?',
  'weekdoelform.titel': 'Weekly goal',
  'weekdoelform.titel_hint': 'One thing, this week. For example: have three customer calls.',
  'weekdoelform.titel_voorbeeld': '3 customer calls',
  'weekdoelform.vloer': 'The minimum (recommended)',
  'weekdoelform.vloer_hint':
    'What do you manage even in a bad week? Reaching this keeps your streak running; only ' +
    'the points differ.',
  'weekdoelform.vloer_voorbeeld': '1 call scheduled',
  'weekdoelform.plafond': 'The stretch goal',
  'weekdoelform.plafond_hint': 'What are you going for if the week goes well?',
  'weekdoelform.plafond_voorbeeld': '3 calls held',

  'weekdoelform.ritme': 'How does this week count?',
  'weekdoelform.ritme_hint':
    'Starts from what you picked for this goal. Change it here and it applies to this week. Your goal stays as it is.',
  'weekdoelform.plafond_dagen': 'How many days are you going for?',
  'weekdoelform.plafond_dagen_hint': 'If the week goes well.',
  'weekdoelform.vloer_dagen': 'And on your worst week? (recommended)',
  'weekdoelform.vloer_dagen_hint':
    'The number of days you still manage when things go wrong. Reach that and the week counts.',
  'weekdoelform.geen_vloer': 'No minimum',
  'weekdoelform.dagen_aantal_een': '1 day',
  'weekdoelform.dagen_aantal_meer': '{aantal} days',
  'weekdoelform.geen_plafond': 'No stretch goal',
  'weekdoelform.vloer_dagen_nodig': 'Choose the minimum number of days you want to manage.',
  'weekdoelform.vloer_dagen_minstens': 'How many days do you want to manage at least?',
  'weekdoelform.dagen_zonder_plafond':
    'From {vloer} your week counts and your streak continues. Without a stretch goal the week earns 1 point, even if you check off more days.',
  'weekdoelform.dagen_zonder_vloer_een':
    'You make this week by checking off 1 day. If you check off nothing, it counts as a missed week.',
  'weekdoelform.dagen_zonder_vloer_meer':
    'You make this week by checking off {plafond} days. One day less counts as a missed week.',
  'weekdoelform.dagen_met_vloer_een':
    'From 1 day your week counts and your streak continues; at {plafond} days you reach your stretch goal.',
  'weekdoelform.dagen_met_vloer_meer':
    'From {vloer} days your week counts and your streak continues; at {plafond} days you reach your stretch goal.',
  'weekdoelform.dagen_vloer_en_plafond_een': 'At 1 day you reach your minimum and your stretch goal.',

  'weekdoelform.mijlpaal': 'Does this belong to a milestone?',
  'weekdoelform.mijlpaal_hint': 'It can also hang loose under your goal.',
  'weekdoelform.los': 'Loose under this goal',
  'weekdoelform.toevoegen': 'Add',
  'weekdoelform.annuleren': 'Cancel',

  'adempauze.kop': 'Breather',
  'adempauze.uitleg':
    'Going on holiday, ill, or just a strange month? Then pause those weeks. They cost you no point and your streak stays where it is; it just doesn\'t grow. You pick how long, you may have several side by side, and afterwards only the past week is allowed.',
  // ⚠️ QS8-768 (decision by Quinten, 20-11-2026): replaced, the old sentence was untrue
  //    after 0307. The last sentence (the Ketting remainder) is gone since 0329 (QS8-769): the
  //    Ketting counts a member on a pause.
  'adempauze.groep_ziet': 'While your breather is running, “Breather” appears next to your name in every group that may see more of you (Settings, under Privacy and groups) and that this goal is linked to. Even if your other goals simply continue. Dates and your reason aren\'t shown. In other groups it isn\'t shown; an open group does see your weeks, including an excused one. A breather set afterwards for a week that has already passed isn\'t added. Your group may notice that your streak recovers.',
  'adempauze.week_van': 'Week of {datum}',
  'adempauze.tot_en_met': ' up to and including the week of {datum}',
  'adempauze.voorbij': 'Over',
  'adempauze.achteraf_ingesteld': 'Set after the fact',
  'adempauze.gelukt': 'Your breather is set.',
  'adempauze.route': 'You can still set that week as a breather. The point you lost is then given back.',
  'adempauze.route_pas_terug': 'You can still set that week as a breather. The point you lost is then given back, and so is the week pass.',
  'adempauze.gelukt_minpunt_terug': 'The point you lost for that week has been given back.',
  'adempauze.gelukt_weekpas_terug': 'You have the week pass used for that week back.',
  'adempauze.loopt': 'Running now',
  'adempauze.ingepland': 'Scheduled',
  'adempauze.annuleren': 'Cancel',
  'adempauze.vanaf': 'From',
  'adempauze.vanaf_hint': 'As yyyy-mm-dd. Afterwards, only the past week works.',
  'adempauze.tot': 'Up to and including',
  'adempauze.tot_hint': 'Leaving this empty means one week.',
  'adempauze.weekpas_komt_terug': 'You get back the week pass that was used for that week.',
  'adempauze.weekpas_komt_niet_terug': 'The week pass for that week won\'t come back: you already have the maximum.',
  'adempauze.wordt_een_week': 'This becomes the week of {van}.',
  'adempauze.wordt_meer_weken':
    'This becomes {weken} weeks: from {van} up to and including the week of {tot}.',
  // ⚠️ QS8-770 (decision by Quinten, 20-11-2026): the brake on a breather set afterwards.
  'adempauze.te_ver_terug': 'A breather set afterwards can only cover the past week.',
  'adempauze.niets_vrij': 'There\'s no missed weekly goal in that week, so a breather would do nothing. Nothing has been set.',
  'adempauze.terugwerkend':
    'These weeks are already over. Missed weeks inside them are excused after all and the ' +
    'point you lost is given back.',
  'adempauze.inplannen': 'Schedule',
  'adempauze.inplannen_knop': 'Schedule a breather',
  // QS8-753 (decision Quinten 19-11-2026): when scheduling, the member may tell their
  // group they are resting. Off by default, never preselected, the text can be edited
  // or cleared, and nothing is sent until 'Schedule'. A plain chat message from the
  // member; no system type and no migration.
  'adempauze.bericht_vraag': 'Do you want to let your group know you\'re taking a rest?',
  'adempauze.bericht_nee': 'No',
  'adempauze.bericht_ja': 'Yes, send a message',
  'adempauze.bericht_label': 'Your message',
  'adempauze.bericht_hint':
    'Feel free to change or clear it. You can add which goal or for how long yourself. It goes to the group chat as your own message, and only when you press Schedule. If you leave it empty, nothing is sent.',
  'adempauze.bericht_niet_ingelogd': 'You aren\'t signed in, so your message couldn\'t be sent.',
  'adempauze.bericht_voorstel': "I'm taking a short breather. I'll be back after that.",
  'adempauze.bericht_welke_groep': 'To which group?',
  'adempauze.bericht_gaat_naar': 'Goes to {groep}.',
  'adempauze.bericht_kies_eerst': 'First choose which group your message goes to, or choose No.',
  'adempauze.bericht_verstuurd': 'Your breather is scheduled and your message is in the group.',
  'adempauze.bericht_mislukt':
    'Your breather is scheduled, but your message wasn\'t sent. {reden}',
  'adempauze.bericht_opnieuw': 'Send message again',
  'adempauze.bericht_laat_maar': 'Never mind',

  'weggooien.label': 'Delete goal {titel}',
  'weggooien.knop': 'Created by accident? Delete it',

  // ---------------------------------------------------------------------------
  // Leftovers found by the extended text check — QS8-115
  // ---------------------------------------------------------------------------
  'laden.kop_mislukt': 'This couldn\'t be loaded.',
  'ketting.kop': 'The Chain',
  'lid.adempauze': 'Breather',
  'lid.weekpas': 'Week pass',
  'lid.niveau': 'Level {niveau} · {xp} XP',
  'leden.week_rond': 'Week done',
  'leden.week_rond_uitleg': '‘Week done’ means: filled in the weekly wrap-up or had a weekly goal confirmed this group week. If it isn’t there, it just isn’t yet.',
  'naindienen.meldingen_kop': 'Hear it right away',
  'naindienen.meldingen_tekst': 'Get notified when your buddy confirms your week or cheers you on. You choose when.',
  'naindienen.meldingen_aanzetten': 'Turn on notifications',
  'naindienen.niet_nu': 'Not now',
  'naindienen.geen_buddy_tekst': 'Who confirms your week? Ask a friend to be your buddy.',
  'naindienen.uitnodigen': 'Invite a friend',
  'naindienen.eerste_week_tekst': 'Your first week is in. Who would you like to bring along?',
  'naindienen.link_laden': 'Getting your invite...',
  'lid.afgerond': 'closed this period',
  'lid.deze_week_bezig': 'Already did something',
  'lid.deze_week_nog_niet': 'Nothing done yet',
  'vandaag.reeks_telt_weken': 'Your streak counts weeks, not days.',
  'vandaag.meenemen_knop': 'Carry over to this week',
  'vandaag.buddy_vraag': 'Your buddy has a question',
  'profiel.naam_titel': 'Your name',
  'profiel.naam_uitleg': 'This is the name your buddies see. You can change it any time.',
  'profiel.naam_label': 'Display name',
  'profiel.naam_hint': 'A first name is enough.',
  'profiel.naam_bewaren': 'Save name',
  'profiel.naam_bewaard': 'Your name has been updated.',
  'profiel.uitloggen_kop': 'Sign out',
  'profiel.uitloggen_uitleg': 'You stay a member of your groups. Your goals stay put.',
  'profiel.uitloggen_knop': 'Sign out',
  'beoordelen.verouderd': 'Something has changed in the list in the meantime.',
  'beoordelen.verversen': 'Refresh list',
  'beoordelen.vorige': 'Previous',
  'beoordelen.meer_laden': 'Next',
  'groepscherm.wie_meedoen': 'Who is taking part',
  'groepscherm.meer_tijd': 'A buddy is asking for more time',
  'coach.poging_telt': 'Every attempt counts towards what the Goal Coach can still do for you today.',
  'weekafsluiting.wat_gedeeld': 'What the group shared',

  // ---------------------------------------------------------------------------
  // The language choice — QS8-115
  // ---------------------------------------------------------------------------
  'taal.label': 'Language',
  'taal.hint': 'The app and your notifications. You can always change this.',
  'taal.uitleg':
    'Your choice also applies to the notifications you receive, because those are ' +
    'composed on the server and not on your phone.',
  'validatie.taal': 'Choose a language from the list.',

  'zichtbaarheid.beschermd': 'Protected',
  'zichtbaarheid.open': 'Open',
  'zichtbaarheid.beschermd_uitleg':
    'The group sees the title and progress of what you link, your submitted and confirmed weeks and your current streak. The app doesn\'t show the group a missed week or a week carried over, unless a member lets the group see more. Then it also sees whether that member has ticked off or submitted something this week, has a breather, or used a week pass after a missed week. It then sees that member’s level and XP too. The group does see a streak that stands at zero. If the group has a leaderboard, everyone can see points there that you earned in this group, but never a missed week or your personal total.',
  'zichtbaarheid.open_uitleg':
    'The group also sees what doesn\'t work out: each other’s missed weeks and weeks carried over, each other’s best streak, who took part in which week, the leaderboard with points from this group (if the group has one), and which hero last visited whom in the past week. That includes the hero who turns up after a missed week. The group sees the hero who turns up after three quiet days only for those who share it. Only pick this if everyone wants it.',
  'zichtbaarheid.niet_bevestigd': 'Confirm first: this changes what the group sees about other people.',
  'bevestiging.huddledag_verzetten.titel': 'Move the huddle day?',
  'bevestiging.huddledag_verzetten.uitleg':
    'The week that\'s running moves along to the new day. Anything already closed stays closed. For the others the running week may end sooner, sometimes today. You can do this once a day.',
  'bevestiging.huddledag_verzetten.knop': 'Yes, move the huddle day',

  'bevestiging.groep_openzetten.titel': 'Open up this group?',
  'bevestiging.groep_openzetten.uitleg':
    'From now on everyone in this group also sees each other’s missed weeks and weeks carried over, each other’s best streak ever, who took part in each week, a leaderboard with points from this group, and which hero last visited whom in the past week. That includes the hero who turns up after a missed week, and it covers the weeks already there too. The group sees the hero who turns up after three quiet days only for those who share it. The leaderboard turns on if it was off, except in a group that was ever discoverable. So this isn\'t only about you. Everyone gets a message in the group chat, so anyone who would rather not can unlink their goal. That works for everything tied to a goal; the hero list is tied to your membership, so it stays as long as you\'re in the group. You can switch back at any time, immediately.',
  'bevestiging.groep_openzetten.knop': 'Yes, open it up',
  'bevestiging.groep_beschermen.titel': 'Protect this group again?',
  'bevestiging.groep_beschermen.uitleg':
    'From now on the group only sees what works out. Closed: missed weeks and weeks carried over, the best streak, who took part in each week and the hero list, retroactively too. The leaderboard stays; an admin can switch it off separately. Everyone gets a message about it.',
  'bevestiging.groep_beschermen.knop': 'Yes, protect it',
  'bevestiging.groep_ontdekbaar_maken.titel': 'Make this group discoverable?',
  'bevestiging.groep_ontdekbaar_maken.uitleg':
    'People you don’t know yet will be able to find this group and ask to join. They see the name, the topic, your description, the language, the huddle day and how many members there are. They don\'t see who is in it, which goals are in it, the chat, The Chain or anyone’s streak. Anyone who joins also sees the to-dos already shared with the group. Requests come to you and you don\'t have to accept a single one. Everyone in the group gets a message about it. A discoverable group has no leaderboard: if it\'s on, it turns off, and it can never be turned on again, not even if you hide the group again. You can hide it at any time, immediately.',
  'bevestiging.groep_ontdekbaar_maken.knop': 'Yes, make it discoverable',
  // QS8-666 (A57, 0336). Turning it on also reveals the points already earned in this group (`points_ledger` always
  // keeps the group), and the text says so (domain rule 10). It deliberately does not say "a point you lose is not
  // shown either": a withdrawn approval books corrections with the group, so the standing can drop within the
  // fifteen-minute window. Only a missed week is a promise the database keeps.
  'bevestiging.klassement_aanzetten.titel': 'Turn the leaderboard on?',
  'bevestiging.klassement_aanzetten.uitleg':
    'The leaderboard lists members who say the group may see more, with the points they earned in this group from that moment on. Everyone in the group sees that list. A missed week never appears in it. Anyone who doesn\'t want to be on it turns sharing off in Settings, under Privacy and groups. Everyone gets a message in the group chat. You can turn it off at any time, right away.',
  'bevestiging.klassement_aanzetten.knop': 'Yes, turn it on',
  // QS8-959 (besluit h10): een groep die vóór 0377 al een klassement had, houdt de oude regel en dus deze tekst.
  'bevestiging.klassement_aanzetten_oud.titel': 'Turn the leaderboard on?',
  'bevestiging.klassement_aanzetten_oud.uitleg':
    'From now on everyone in this group sees each other\'s rank and the points earned in this group, including those from before today. A missed week never appears in it. This applies to all members: nobody can opt out for themselves. Everyone gets a message in the group chat. You can turn it off at any time, right away.',
  'bevestiging.klassement_aanzetten_oud.knop': 'Yes, turn it on',
  'bevestiging.klassement_uitzetten.titel': 'Turn the leaderboard off?',
  'bevestiging.klassement_uitzetten.uitleg':
    'The leaderboard disappears for everyone in this group. The points are kept and come back if you turn it on again. Everyone gets a message in the group chat.',
  'bevestiging.klassement_uitzetten.knop': 'Yes, turn it off',
  // QS8-926 (B66, 0387). Turning it off affects every member; the text also says what never changes (a penalty or weekly
  // promise always needs a buddy).
  'bevestiging.goedkeuring_uitzetten.titel': 'Turn off buddy confirmation?',
  'bevestiging.goedkeuring_uitzetten.uitleg':
    'A completion in this group will no longer have to be confirmed by a buddy. Finishing a week yourself then counts straight away for the streak and the points, and counts in the group\'s leaderboard. An agreement or weekly promise doesn\'t fit in such a group: it always needs a buddy. While anyone in the group has one running, you can\'t turn this off. Everyone gets a message in the group chat. You can turn it back on at any time.',
  'bevestiging.goedkeuring_uitzetten.knop': 'Yes, turn it off',
  'bevestiging.goedkeuring_aanzetten.titel': 'Turn on buddy confirmation?',
  'bevestiging.goedkeuring_aanzetten.uitleg':
    'A completion in this group will have to be confirmed by a buddy again. What was already finished by yourself stays as it is. Everyone gets a message in the group chat.',
  'bevestiging.goedkeuring_aanzetten.knop': 'Yes, turn it on',
  'bevestiging.uitdaging_starten.titel': 'Start the challenge?',
  'bevestiging.uitdaging_starten.uitleg': 'Everyone in this group sees the countdown and your agreement at the top of the group. At the end there\'s one number for the whole group. The dates and the text can\'t be changed after that; you can still stop it.',
  'bevestiging.uitdaging_starten.knop': 'Yes, start it',
  'bevestiging.uitdaging_stoppen.titel': 'Stop the challenge?',
  'bevestiging.uitdaging_stoppen.uitleg': "The challenge disappears for everyone in this group and there will be no result. Everyone's weekly goals and points stay as they are.",
  'bevestiging.uitdaging_stoppen.knop': 'Yes, stop it',
  'bevestiging.groep_verbergen.titel': 'Hide this group again?',
  'bevestiging.groep_verbergen.uitleg':
    'The group disappears from the search list and nobody can knock any more. Requests that already came in stay and you can still answer them. Nothing changes for the members.',
  'bevestiging.groep_verbergen.knop': 'Yes, hide it',
  'bevestiging.groep_verlaten.titel': 'Leave this group?',
  'bevestiging.groep_verlaten.uitleg':
    'Your goal leaves this group and you\'ll no longer be able to open the chat, the weekly wrap-ups or The Chain here. What you have built up stays: your points, your streak, your completions and the confirmations you gave. If your goal is also linked to another group, nothing changes there. You can only come back with a valid invite link.',
  'bevestiging.groep_verlaten.knop': 'Yes, leave this group',
  'bevestiging.weekstart_verzetten.titel': 'Start your week on a different day?',
  'bevestiging.weekstart_verzetten.uitleg':
    'Your week starts on the new day from now on. Weekly goals you still have to do move along to your new week, so you lose nothing. Weeks you\'ve already submitted or completed stay where they are, and your points and streak don\'t change. A breather that\'s running or still to come moves along and lasts the same number of weeks.',
  'bevestiging.weekstart_verzetten.knop': 'Yes, move my week start',
  'verlaten.titel': 'Leave this group',
  'verlaten.uitleg':
    'You step out of this group. Your goal is unlinked from this group and from no other.',
  'verlaten.blijft':
    'Your points, your streak and your history stay. Nothing changes for what your buddies have built up either.',
  'verlaten.knop': 'Leave group',
  'verlaten.geen_lid': 'You aren\'t a member of this group.',
  'verlaten.laatste_beheerder':
    'You\'re the only admin. Pick someone to take over first.',
  'verlaten.geen_geldige_opvolger': 'Pick an active member of this group.',
  'verlaten.opvolger_titel': 'Who takes over as admin?',
  'verlaten.opvolger_uitleg':
    'You\'re the only admin. Without a successor nobody can manage this group, so pick one before you leave.',
  'verlaten.laatste_lid':
    'You\'re the last member. The group is archived when you leave, so no group is left without an admin.',
  'bevestiging.groep_archiveren.titel': 'Archive this group?',
  'bevestiging.groep_archiveren.uitleg':
    'Nobody can do anything in it afterwards: no messages, no weekly wrap-ups, no new members. Reading still works: the chat and the weekly wrap-ups stay open to members, and your buddies\u2019 streaks remain correct. As an admin you can bring the group back later.',
  'bevestiging.groep_archiveren.knop': 'Yes, archive this group',
  'beheer.archief_opnieuw': 'After that, everyone chooses again whether the group may see more, and the leaderboard starts over.',
  'beheer.archief_opnieuw_oud': 'After that, everyone chooses again whether the group may see more.',
  'beheer.archief_titel': 'Archive group',
  'beheer.archief_uitleg':
    'If this group is finished, this is how you close it. Nobody can do anything in it any more; every member can still read back through it.',
  'beheer.archief_waarschuwing':
    'Nothing is deleted, and as an admin you can bring the group back later.',
  'beheer.archiveren': 'Archive this group',
  'groep.gearchiveerd': 'This group is archived. You can read everything back, but nothing can be added.',
  'groep.link_gearchiveerd': 'This group has been archived. You can\'t join it.',
  'beheer.heropen_titel': 'Bring the group back',
  'beheer.heropen_uitleg':
    'This group is in the archive. Bring it back and everyone can post messages, weekly wrap-ups and goals in it again.',
  'beheer.heropenen': 'Bring this group back',
  'beheer.melding_heropend': 'The group has been taken out of the archive.',
  'bevestiging.groep_heropenen.titel': 'Bring this group back?',
  'bevestiging.groep_heropenen.uitleg':
    'The group takes full part again: everyone can write in it, link goals to it and join the weekly wrap-up. Members aren\'t notified, so let them know yourself.',
  'bevestiging.groep_heropenen.knop': 'Yes, bring this group back',
  'beheer.melding_gearchiveerd': 'The group has been archived.',
  'zichtbaarheid.onbekend': 'That setting doesn\'t exist.',
  'zichtbaarheid.ongewijzigd': 'It was already set that way.',
  'zichtbaarheid.te_snel': 'This group was already opened up once in the past 24 hours. It stays protected in the meantime; you can try again in a day.',

  'groepnieuw.zichtbaarheid': 'What does the group see of each other?',
  'groepnieuw.klassement_standaard':
    'A new group starts with a leaderboard: everyone in the group sees the points of members who share them, in a protected group too. A missed week never appears in it. An admin can turn the leaderboard off.',
  'uitnodiging.klassement_standaard':
    'A group starts with a leaderboard by default: everyone in the group can see points there that you earn in this group. A missed week never appears in it. An admin can turn it off.',
  // QS8-801 (0341): de echte stand uit `invite_preview()`.
  'uitnodiging.klassement_aan':
    'This group has its leaderboard on: everyone in the group can see points there that you earn in this group. A missed week never appears in it. An admin can turn it off.',
  'uitnodiging.klassement_uit':
    'This group has its leaderboard off. If it\'s turned on later, everyone in the group can see points there that you earned in this group, including points from before then. A missed week never appears in it.',
  // Besluit Quinten 23-11-2026: een teamgroep kan nooit een klassement hebben (groups_team_geen_klassement).
  'uitnodiging.klassement_team': 'This group has no leaderboard.',
  'groepnieuw.zichtbaarheid_hint':
    'This is the most important choice on this screen. It can be changed later, but never quietly: everyone gets told.',

  'beheer.zichtbaarheid_titel': 'What the group sees of each other',
  'beheer.zichtbaarheid_nu': 'Currently set to: {stand}',
  'beheer.zichtbaarheid_waarschuwing':
    'Opening up works retroactively: from that moment the group also sees the missed weeks that are already there. Everyone gets a message about it, so anyone who would rather not can unlink their goal.',
  'beheer.naar_open': 'Open up this group',
  'beheer.naar_beschermd': 'Protect this group again',
  'beheer.melding_open_gezet': 'The group is open. Everyone has been told.',
  'beheer.melding_beschermd_gezet': 'The group is protected again.',


  'algemeen.laden': 'Loading',
  'algemeen.streefdatum': 'Target date {datum}',
  'reeks.beste_een': 'Best so far: 1 week',
  'reeks.beste_meer': 'Best so far: {aantal} weeks',
  'weekdoel.vloer_regel': 'Minimum · {tekst}',
  'weekdoel.plafond_regel': 'Stretch · {tekst}',
  'ketting.a11y': 'The Chain: {stand}',
  'risico.a11y': 'Status: {label}',
  'coach.leeg_titel': 'This goal doesn\'t exist',
  'coach.leeg_tekst': 'Either it was deleted, or it isn\'t yours.',
  'coach.geen_mijlpalen': 'The Goal Coach didn\'t return any usable milestones.',
  'coach.te_lang':
    'That took too long. Try again in a moment, or add your milestones yourself.',
  'coach.n_voorgesteld_een': '1 milestone suggested',
  'coach.n_voorgesteld_meer': '{aantal} milestones suggested',
  'beheer.melding_opgeslagen': 'Saved. Chain links already earned stay exactly where they are.',
  'beheer.melding_huddledag': 'The huddle day is now {{dag}}. The week that\'s running moved along with it; anything already closed stays closed.',
  'beheer.huddledag_te_snel': 'The huddle day was already moved today. You can do it again tomorrow.',
  'beheer.huddledag_ongeldig': 'That isn\'t a valid weekday.',
  'beheer.huddledag_verlopen': 'The week has moved on in the meantime. Refresh the screen and try again.',
  'beheer.melding_nieuwe_link': 'New link. The old one stops working from now on.',
  'beheer.leeg_titel': 'This group isn\'t here, or not for you',
  'beheer.leeg_tekst': 'You aren\'t a member of this group, or it no longer exists.',
  'beheer.huddledag_label': 'Huddle day',
  'beheer.huddledag_hint':
    'The group’s shared day. It changes nothing about when your own weekly goals reset. That stays your personal week start day.',
  'beheer.voorlezen': 'You can also read it out: {code}',
  'beoordelen.bevestigd': 'You confirmed {naam}’s week.',
  'beoordelen.sessie_laadt': 'Your session is still loading. Try again in a second.',
  'dashboard.week_van': 'Week of {datum}',


  'tijdzone.label': 'Time zone',
  'tijdzone.nu': 'Currently set to: {zone}',
  'tijdzone.van_het_apparaat':
    'This comes from your device and updates automatically when you move or travel.',


  'weektip.lichaam.1': 'Your body remembers the weeks you showed up. This was one of them.',
  'weektip.lichaam.2': 'The version that felt good this week is the one you can keep. Remember it.',
  'weektip.lichaam.3': 'Rest is part of it and it counts. Plan it as deliberately as the rest.',
  'weektip.lichaam.4': 'This week didn\'t have to be hard to count. It counted.',
  'weektip.lichaam.5': 'Lay out what you need for next week now. That\'s half the decision gone.',
  'weektip.mensen.1': 'What you did for someone this week stays with them longer than you think.',
  'weektip.mensen.2': 'A week where you reached out is a week someone else noticed too.',
  'weektip.mensen.3': 'Making something and sharing it take the same week. This week you did both.',
  'weektip.mensen.4': 'Tell someone what you made or did this week. It makes it real.',
  'weektip.mensen.5': 'Decide now who you\'ll talk to next week, so that choice is already made.',
  'weektip.werk.1': 'What you put in order this week doesn\'t need doing again next week.',
  'weektip.werk.2': 'Getting things done this week isn\'t the same as being busy. This was the first.',
  'weektip.werk.3': 'Write down which approach worked this week. That\'s your manual for the busy ones.',
  'weektip.werk.4': 'Keeping a week going is the skill; the rest is execution. This week it worked.',
  'weektip.werk.5': 'Pick your first step for next week now, while you still know where you left off.',
  'weektip.business.1': 'One finished week is a week someone else spent planning.',
  'weektip.business.2': 'What you finished this week doesn\'t need thinking about next week.',
  'weektip.business.3': 'Write down what worked this week. That\'s your own manual for the busy ones.',
  'weektip.business.4': 'Small and done beats big and half. This week proved it.',
  'weektip.business.5': 'The next step is usually smaller than it looks. Pick it while you\'re going.',
  'weektip.study.1': 'A week kept up counts for more than one hard day. This was the week.',
  'weektip.study.2': 'What you understood this week, you never have to learn for the first time again.',
  'weektip.study.3': 'Go over this week briefly tomorrow. Twenty minutes now saves an evening later.',
  'weektip.study.4': 'Fixed times beat long sessions. This week is the proof.',
  'weektip.study.5': 'Decide now when you start next week. Then you don\'t have to decide again.',
  'weektip.other.1': 'Showing up is the whole trick. This week it worked.',
  'weektip.other.2': 'What you did this week counts even if nobody saw it.',
  'weektip.other.3': 'One week is no longer chance. Two is a habit starting.',
  'weektip.other.4': 'Make next week as easy as this one: put out what you need beforehand.',
  'weektip.other.5': 'The weeks that count rarely look special. This one counted.',

  'ketting.opdagen_uitleg':
    'One link for each member who wraps up this week. It\'s about showing up, not about how much you managed.',
  'chat.uit_cache':
    'You\'re reading this week’s saved messages. The rest fills in as soon as you\'re back online.',
  'beoordelen.week_afgerond': 'Week finished',
  'beoordelen.week_afgerond_met': 'Week finished: “{gehaald}”',
  'groepscherm.leden_van_totaal': '{getoond} of {totaal} members.',


  // ---------------------------------------------------------------------------
  // The weekly plan — QS8-203, migration 0138
  // ---------------------------------------------------------------------------
  'weekplan.kop': 'Your weekly plan',
  'weekplan.uitleg':
    'These steps are lined up for the weeks ahead. Every week the top one slides in as your weekly goal.',
  'weekplan.kost_niets':
    "A planned step doesn't count yet: it earns no points and can't cost you one. That starts when it becomes your weekly goal.",
  'weekplan.leeg':
    'No plan yet. Have the coach work out weekly steps under a milestone and the rest will show up here.',
  'weekplan.eerstvolgende': 'Slides in first',
  'weekplan.over_weken_een': 'In 1 week',
  'weekplan.over_weken_meer': 'In {weken} weeks',
  'weekplan.start_nu_label': 'Start "{titel}" this week',
  'weekplan.verwijder_label': 'Remove "{titel}" from the plan',
  'weekplan.bijstellen_label': 'Adjust "{titel}"',
  'weekplan.bewerken_kop': 'Adjust this step',
  'weekplan.titel': 'What are you going to do?',
  'weekplan.vloer': 'The minimum: what you still manage on your worst week',
  'weekplan.plafond': 'The stretch goal: what you\'re aiming for',
  'weekplan.bewaren': 'Save',
  'weekplan.dagen_nodig': 'Choose how many days you\'ll work on this.',
  'weekplan.dagen_regel': 'Stretch: {plafond}, minimum: {vloer}',
  'weekplan.dagen_regel_zonder_plafond': 'Minimum: {vloer}, no stretch goal',
  'weekplan.dagen_regel_zonder_vloer': 'Stretch: {plafond}',
  'weekplan.annuleren': 'Never mind',
  'weekplan.omhoog_label': 'Move "{titel}" earlier in the plan',
  'weekplan.omlaag_label': 'Move "{titel}" later in the plan',
  'weekplan.laden_mislukt': "The plan couldn't be loaded.",
  'weekplan.opslaan_mislukt': "The plan couldn't be saved.",
  'weekplan.verwijderen_mislukt': "That step couldn't be removed.",
  'weekplan.starten_mislukt': "That step couldn't be started.",
  'weekplan.al_ingeschoven': 'That step has already become a weekly goal.',
  'weekplan.deze_week_al': 'A step has already slid in for this goal this week.',
  'weekplan.doel_niet_actief': "This goal isn't running any more, so nothing else will slide in.",
  'weekplan.geen_stap': 'There\'s no step left to start.',
  'weekplan.te_veel_deze_dag': "You've made too many weekly goals today. Try again tomorrow.",
  'weekplan.niet_ingelogd': 'Sign in again and give it another go.',
  'weekplan.niet_van_jou': "That step isn't yours.",
  'weekplan.lijst_veranderd': 'The plan has changed in the meantime. Load it again.',
  'weekplan.ingeschoven_kop': 'A new weekly goal is ready',
  'weekplan.ingeschoven_tekst':
    'The next step from your plan became this week\'s goal. That raises your points cap for this week.',
  'weekplan.neem_over': 'Line up the whole plan',
  'weekplan.neem_over_uitleg':
    'The first step becomes your goal for this week. The rest goes into your plan, and one slides in every week.',
  'weekplan.overgenomen': 'The plan is ready. Step 1 is your goal for this week.',
  'validatie.weekplan_leeg': 'A plan without steps isn\'t a plan.',
  'validatie.weekplan_lang': 'A plan reaches at most a year ahead.',
  'coach.al_ingevuld': "You already filled this in on your goal; you can adjust it here.",
  'coach.uit_vragenlijst':
    'This comes from your questionnaire, converted from minutes per day to hours per week; you can adjust it here.',
  'coach.eerder_genoemd': 'In the questionnaire you mentioned: {valkuilen}.',

  // ---------------------------------------------------------------------------
  // A goal's rhythm — decision A53, migration 0140
  // ---------------------------------------------------------------------------
  'ritme.weekly': 'I look at the week',
  'ritme.weekly_uitleg':
    'You wrap up at the end of the week. How you get there\'s up to you; there\'s nothing to tick off.',
  'ritme.times_per_week': 'A few times a week',
  'ritme.times_per_week_uitleg':
    'You tick off the days you worked on it. The week counts as soon as you reach your minimum.',
  'ritme.daily': 'Every day',
  'ritme.daily_uitleg':
    'For something you do daily. It asks the most of you, so pick this only if it really is every day.',
  'ritme.kop': 'How often will you work on this?',
  'ritme.dagen_gehaald_een': '{gehaald} of {plafond} day',
  'ritme.dagen_gehaald_meer': '{gehaald} of {plafond} days',
  'ritme.dagen_zonder_plafond': '{dagen} checked off. Your minimum is {vloer}.',
  'ritme.vloer_gehaald': 'Your minimum is met. This week counts.',
  'ritme.vloer_nog_niet_een': '1 more day to your minimum.',
  'ritme.vloer_nog_niet_meer': '{aantal} more days to your minimum.',
  'ritme.plafond_gehaald': 'Stretch reached.',
  'ritme.strook_af': '{datum}: checked off',
  'ritme.strook_open': '{datum}: not checked off yet',
  'weekstrook.titel': 'Your week',
  'weekstrook.dag': '{datum}: {staat}',
  'weekstrook.dag_vandaag': 'Today, {datum}: {staat}',
  'weekstrook.dag_actief': 'something done',
  'weekstrook.dag_rustig': 'nothing checked off',
  'weekstrook.leeg': 'What you do this week will show up here.',
  'weekstrook.fout': 'Your week couldn\'t be fully loaded.',
  'tellers.titel': 'Safety net, streak and points',
  'tellers.vangnet': 'Safety net',
  'tellers.vangnet_uitleg': 'week passes, across all your goals',
  'tellers.vangnet_uitleg_nul': 'no week pass yet',
  'tellers.vangnet_uitleg_een': 'week pass, across all your goals',
  'tellers.reeks': 'Streak',
  'tellers.reeks_uitleg': 'weeks in a row',
  'tellers.reeks_uitleg_een': 'week',
  'tellers.punten': 'Points this week',
  'tellers.punten_uitleg': 'only visible to you',
  'tellers.label_vangnet': 'Safety net: {aantal} week passes available, across your goals. A week pass protects your streak, not your points.',
  'tellers.label_vangnet_een': 'Safety net: 1 week pass available. A week pass protects your streak, not your points.',
  'tellers.label_vangnet_nul': 'Safety net: no week pass yet. A week pass protects your streak, not your points.',
  'tellers.label_reeks': 'Streak: {aantal} weeks in a row',
  'tellers.label_reeks_een': 'Streak: 1 week',
  'tellers.label_punten': 'Points this week: {aantal}. Only visible to you.',
  'tellers.onbekend': '–',
  'tellers.fout': 'Your counters couldn\'t be loaded. What you did this week still counts.',
  'tellers.punten_laden': 'Your points for this week couldn\'t be loaded.',
  'afvinkcirkel.staat_leeg': 'Minimum not reached yet.',
  'afvinkcirkel.staat_vloer': 'Minimum reached: your week counts.',
  'afvinkcirkel.staat_plafond': 'Stretch reached.',
  'afvinkcirkel.staat_uitgeschakeld': 'Not available.',
  'ritme.vink_af_label': 'Tick off today for "{titel}"',
  'ritme.maak_ongedaan_label': "Undo today's tick for \"{titel}\"",
  'ritme.afvinken_mislukt': "That didn't save.",
  'ritme.dag_niet_begonnen': "This day hasn't started yet.",
  'ritme.buiten_de_week': "That day isn't part of this week.",
  'ritme.onder_de_vloer': 'This week hasn\'t reached its minimum yet, so there\'s nothing to wrap up.',
  'ritme.te_veel_deze_dag': "You've ticked off too much today. Try again tomorrow.",
  'klassement.kop': 'The leaderboard',
  'klassement.uitleg':
    'The points each member has earned in this group. A missed week costs no points here.',
  // QS8-959 (0377): lists who said yes, from that yes on. `jij_niet` is about the reader only (MC4).
  'klassement.uitleg_ja':
    'Points from this group of members who share them, counted from the moment they started sharing. A missed week costs no points here.',
  'klassement.jij_niet': 'You aren\'t on it, because you don\'t share this with the group.',
  'klassement.niemand':
    'The leaderboard is on, but nobody is on it yet. Whoever says the group may see more joins it, with the points from that moment on.',
  'klassement.vindbaar': 'A group that is or was discoverable, or that invited someone from a profile, can\'t have a leaderboard.',
  'klassement.punten_een': '1 point',
  'klassement.punten_meer': '{n} points',
  'klassement.rij_label': 'Place {positie}: {naam}, {punten}',
  // QS8-666 (3b-2): the invitation card for an admin. It promises no more than decision 2: only "a missed week never shows up
  // in it". The points from before today are in the switch's confirmation, not here.
  'klassement.uitnodiging_titel': 'A leaderboard for this group',
  'klassement.uitnodiging_tekst':
    'The leaderboard is off. If you turn it on, members see a list with points from this group. A missed week never shows up in it.',
  'klassement.uitnodiging_knop': 'Turn on the leaderboard',
  // QS8-666 (A57b, 3c-ui): the "All leaderboards" screen. Nothing about losing, dropping or last place, and nothing about a missed week: that is in
  // the switch's confirmation and on the group page, not here.
  'klassementen.titel': 'All leaderboards',
  'klassementen.uitleg': 'The top five of each group, and your place.',
  'klassementen.filter_label': 'Show',
  'klassementen.filter_alle': 'All ({n})',
  'klassementen.jij': 'you',
  'klassementen.rij_label_jij': 'Place {positie}: {naam} (you), {punten}',
  'klassementen.alle_leden': 'All {n} on the list',
  // ⚠️ QS8-851: the empty state promises nothing. A team group and an automatically formed group never get a leaderboard (CHECKs
  //    `groups_team_geen_klassement` and `groups_automatisch_geen_klassement`); for the rest it says who turns it on and where.
  'klassementen.leeg_titel': 'No leaderboards to show',
  'klassementen.leeg_tekst':
    'An admin of a group can turn the leaderboard on from that group’s page. It lists members who say the group may see more. A group that belongs to an organisation, was put together automatically or was ever discoverable never has a leaderboard.',
  'klassementen.naar_groepen': 'Go to your groups',
  'klassementen.laden_mislukt': 'The leaderboards couldn\'t be loaded.',
  'klassementen.meer_groepen': 'Load more groups',
  'klassementen.meer_mislukt': 'Couldn\'t load more groups.',
  'klassement.uitnodiging_weg_knop': "Don't show again",
  'klassement.uitnodiging_weg_uitleg': 'Only for you. If someone turns the leaderboard on and off again, this card comes back.',
  'klassement.uitnodiging_weg_mislukt': 'The card couldn\'t be dismissed. Please try again.',
  'klassement.leeg': 'There are no points here yet. The first wrapped-up week gets it going.',
  'klassement.van_totaal': '{getoond} of {totaal} on the list',
  'klassement.laden_mislukt': 'The leaderboard couldn\'t be loaded.',
  'klassement.teller_mislukt': 'The counter couldn\'t be loaded.',
  // The switch in group settings and its refusal reasons — QS8-666 (A57, 0336).
  'klassement.beheer_titel': 'Leaderboard',
  'klassement.beheer_aan': 'Is on. Members see a list with points from this group.',
  'klassement.beheer_uit': 'Is off. Members don\'t see each other\'s points.',
  'klassement.beheer_label': 'Leaderboard',
  'klassement.melding_aan': 'The leaderboard is now on.',
  'klassement.melding_uit': 'The leaderboard is now off.',
  'klassement.niet_bevestigd': 'Confirm first that you want this.',
  'klassement.teamgroep': 'A group that belongs to an organisation never has a leaderboard.',
  'klassement.automatisch': 'A group that was put together automatically never has a leaderboard.',
  'klassement.gearchiveerd': 'This group is archived. Nothing can be changed there anymore.',
  'klassement.ongewijzigd': 'The leaderboard was already set like that.',
  'klassement.onbekend': 'This group no longer exists.',

  // The "buddy approval" switch — QS8-926 (B66), RPC from 0387.
  'goedkeuring.beheer_titel': 'Buddy confirmation',
  'goedkeuring.beheer_label': 'Buddy confirmation',
  'goedkeuring.beheer_aan': 'Is on. A finished week counts once a buddy confirms it.',
  'goedkeuring.beheer_uit': 'Is off. A week you finish yourself counts straight away.',
  'goedkeuring.melding_aan': 'Buddy confirmation is now on.',
  'goedkeuring.melding_uit': 'Buddy confirmation is now off.',
  'goedkeuring.telt_meteen': 'Counts straight away: your group doesn\'t ask for a buddy\'s confirmation.',
  'goedkeuring.zelf_bevestigd': '{wat}: counts straight away',
  'goedkeuring.niet_bevestigd': 'Confirm first that you want this.',
  'goedkeuring.teamgroep': 'A group that belongs to an organisation always needs a buddy to confirm.',
  'goedkeuring.automatisch': 'A group that was put together automatically always needs a buddy to confirm.',
  'goedkeuring.gearchiveerd': 'This group is archived. Nothing can be changed there anymore.',
  'goedkeuring.ongewijzigd': 'It was already set like that.',
  'goedkeuring.onbekend': 'This group no longer exists.',
  'goedkeuring.vindbaar':
    'A group that strangers can find always needs a buddy to confirm. Turn off being findable first.',
  'goedkeuring.met_onbekenden':
    'This group may have people in it who don\'t know each other. That\'s why it always needs a buddy to confirm.',
  'goedkeuring.straf_loopt':
    'Someone in this group has an agreement or promise running that relies on a buddy confirming. Confirming stays on while it runs.',
  'goedkeuring.straf_zonder_goedkeuring':
    'An agreement or promise doesn\'t fit a group where a completion doesn\'t need a buddy\'s confirmation.',
  'uitdaging.kop': 'Challenge',
  'uitdaging.laden': 'Loading the challenge',
  'uitdaging.laden_mislukt': 'The challenge couldn\'t be loaded.',
  'uitdaging.begint_morgen': 'Starts tomorrow',
  'uitdaging.begint_over': 'Starts in {n} days',
  'uitdaging.laatste_dag': 'Today is the last day',
  'uitdaging.nog_dagen': '{n} days to go',
  'uitdaging.week_van': 'Week {week} of {weken}. Runs through {datum}.',
  'uitdaging.van_tot': 'From {van} through {tot}.',
  'uitdaging.voorbij': 'The challenge is over',
  'uitdaging.uitslag_volgt': 'Weekly goals still waiting for confirmation count too. The result is here from {datum}.',
  'uitdaging.afgerond': 'The challenge is complete',
  'uitdaging.uitslag_een': '1 weekly goal reached together',
  'uitdaging.uitslag_meer': '{n} weekly goals reached together',
  'uitdaging.liep': 'Your challenge ran from {van} through {tot}.',
  'uitdaging.geschreven_door': 'Written by {naam}',
  'uitdaging.melden_knop': 'Report the agreement',
  'uitdaging.meld_uitleg': 'Your report goes to another admin of this group. If there\'s nobody else who can review it, it reaches us. There\'s no team yet that reviews reports, so we don\'t say that happens. The writer never sees that you did this.',
  'uitdaging.meld_toelichting_hint': 'Optional. Whoever reviews the report reads what you write here.',
  'uitdaging.gemeld': 'Your report is in. The writer never sees that you did this.',
  'uitdaging.afspraak': 'Your agreement',
  'uitdaging.vaste_zin': 'This is an agreement within your group. The app doesn\'t track it and doesn\'t enforce it. Don\'t put an amount of money in it.',
  'uitdaging.beheer_uitleg': 'A period of 4 to 13 weeks with a countdown at the top of the group. At the end there\'s one number: how many weekly goals you reached together, without names.',
  'uitdaging.wanneer': 'When does it start?',
  'uitdaging.volgende_week': 'Next group week ({datum})',
  'uitdaging.deze_week': 'This group week (since {datum})',
  'uitdaging.hoe_lang': 'How long does it last?',
  'uitdaging.n_weken': '{n} weeks',
  'uitdaging.regels_label': 'Your agreement (can stay empty)',
  'uitdaging.regels_hint': 'For example: whoever joins plans one weekly goal each week. Everyone in the group reads this.',
  'uitdaging.start_knop': 'Start challenge',
  'uitdaging.stop_knop': 'Stop challenge',
  'uitdaging.staat_vast': 'The dates and the agreement are fixed. You can still stop it.',
  'uitdaging.gestart': 'The challenge is at the top of the group.',
  'uitdaging.gestopt': 'The challenge has stopped.',
  'uitdaging.teamgroep': 'A group of an organisation has no challenge.',
  'uitdaging.automatisch': 'A group that was put together automatically has no challenge.',
  'uitdaging.duur_ongeldig': 'Choose a length of 4 to 13 weeks.',
  'uitdaging.regels_ongeldig': 'The agreement can have at most 280 characters and ten line breaks, without invisible characters.',
  'uitdaging.start_ongeldig': 'The group week has changed in the meantime. Open this screen again and choose once more.',
  'uitdaging.loopt_al': 'A challenge is already running, or the last one ended in this group week. Choose the next group week.',
  'uitdaging.loopt_niet': 'There\'s no challenge running any more.',
  'uitdaging.al_voorbij': 'The challenge is already over. The result stays.',

  // The hero list of an open group — QS8-493, RPC from 0268/0279.
  // ⚠️ The wording follows `bevestiging.groep_openzetten.uitleg`, which is the
  //    text the consent rests on. "seven days" rather than "week": the window is
  //    a rolling UTC one and follows neither the cycle start nor the huddle day.
  'groepstaken.titel': 'Shared to-dos',
  'groepstaken.uitleg': 'This only shows what someone chose to share with this group.',
  'groepstaken.jij': 'You',
  'groepstaken.oud_lid': 'A former member',
  'groepstaken.van_klaar': '{naam} · Done',
  'groepstaken.alles': 'See all',
  'groepstaken.meer_laden': 'Load more',
  'groepstaken.leeg_titel': 'Nothing shared yet',
  'groepstaken.leeg_tekst': 'Share a to-do with this group from To-do and it\'ll show up here.',
  'groepstaken.leeg_team_titel': 'There are no to-dos here',
  'groepstaken.leeg_team_tekst': 'Your own to-dos are under To-do.',
  'groepstaken.laden_mislukt': 'Loading the shared to-dos failed.',
  'groepshelden.kop': 'Which hero came by',
  'groepshelden.uitleg':
    'In this group you can see which hero last visited whom in the past seven days.',
  'groepshelden.rij': '{held} visited {naam}',
  'groepshelden.leeg': 'No hero visited anyone in the past seven days.',
  'groepshelden.laden_mislukt': 'The hero list couldn\'t be loaded.',

  'teller.weken_een': '1 week wrapped up',
  'teller.weken_meer': '{n} weeks wrapped up',
  'teller.mijlpalen_een': '1 milestone reached',
  'teller.mijlpalen_meer': '{n} milestones reached',

  'groepskaart.kop': 'Your group',
  'groepskaart.nog_niets': 'Your first wrapped-up week will show up here.',
  'groepskaart.nog_geen_weken': 'No week wrapped up yet',
  'groepskaart.leden_een': '1 member',
  'groepskaart.leden_meer': '{n} members',
  'groepskaart.alleen': 'A group is better with a buddy. Invite someone to get started together.',
  'groepskaart.uitnodigen_uit': 'Invites are switched off for this group.',
  'groepskaart.uitnodigen': 'Invite someone',
  'groepskaart.a11y': 'Your group: {teller}. {leden}.',
  'groepskaart.a11y_teller_weg': 'Your group: the counter couldn\'t be loaded. {leden}.',

  'overzicht.titel': 'Your overview',
  'overzicht.eyebrow': 'The past twelve weeks',
  'overzicht.open': 'See your overview',
  'overzicht.laden_mislukt': 'Your overview couldn\'t be loaded.',

  'overzicht.weken_kop': 'Twelve weeks',
  'overzicht.weken_leeg': 'Once you wrap up your first week, it shows up here.',
  'overzicht.week_label': 'Week of {datum}: {stand}',
  'weekstand.plafond': 'stretch reached',
  'weekstand.vloer': 'minimum reached, so this week counts',
  'weekstand.ingediend': 'submitted, waiting for your buddy',
  'weekstand.gemist': 'not wrapped up',
  'weekstand.leeg': 'no weekly goal',

  'overzicht.kalender_kop': 'Your days',
  'overzicht.kalender_uitleg': 'Only the goals you work on several times a week.',
  'overzicht.kalender_leeg': 'No days ticked off yet.',
  'overzicht.dag_label': '{datum}: {aantal} ticked off',
  'overzicht.dag_leeg_label': '{datum}: nothing ticked off',

  'overzicht.reeks_kop': 'Your longest run',
  'overzicht.reeks_weken': '{n} weeks',
  'overzicht.reeks_week': '1 week',
  'overzicht.reeks_nu': 'Now {n}',
  'overzicht.punten_kop': 'Your points',
  'overzicht.punten_prive': 'Only you see this number.',

  'overzicht.gebieden_kop': 'What your goals are about',
  'overzicht.gebieden_leeg': 'You don\'t have any goals yet.',
  'overzicht.gebied_label': '{gebied}: {aantal}',

  'overzicht.groep_kop': 'Your groups',
  'overzicht.groep_uitleg': 'A group’s standing lives on the group screen itself. That\'s where the app knows which group you mean.',
  'overzicht.groep_open': 'Go to your groups',

  'vragenlijst.titel': 'A few short questions',
  'vragenlijst.eyebrow': 'So the app knows you',
  'vragenlijst.overslaan': 'Go to summary',
  'vragenlijst.volgende': 'Next',
  'vragenlijst.vorige': 'Back',
  'vragenlijst.alles_overslaan': 'You can skip all of it. You lose nothing, and you can fill it in later.',

  'vragenlijst.focus.vraag': 'What do you want to focus on?',
  'vragenlijst.focus.toelichting': 'Pick at most three. They steer what the app suggests and where you find groups.',
  'vragenlijst.focus.vol': 'You have three. Tap one off to swap.',

  'vragenlijst.tijd.vraag': 'How much time can you honestly give?',
  'vragenlijst.tijd.toelichting': 'On an ordinary day, not your best day.',
  'vragenlijst.minuten.5': '5 minutes',
  'vragenlijst.minuten.15': '15 minutes',
  'vragenlijst.minuten.30': '30 minutes',
  'vragenlijst.minuten.60': 'An hour or more',
  'vragenlijst.uren_per_week': 'That\'s roughly {uren} hours a week. We\'ll fill that in for you later, and you can change it.',

  'vragenlijst.moment.vraag': 'When are you actually going to do it?',
  'vragenlijst.moment.toelichting': 'A fixed moment holds up; a vague intention doesn\'t.',
  'vragenlijst.moment.morning': 'In the morning',
  'vragenlijst.moment.workday': 'Somewhere in the workday',
  'vragenlijst.moment.evening': 'In the evening',
  'vragenlijst.moment.varies': 'It varies a lot',

  'vragenlijst.valkuil.vraag': 'What normally makes your habits fall apart?',
  'vragenlijst.valkuil.toelichting': 'Tick as many as ring true. This is what the app was built for.',
  'valkuil.forget': 'I simply forget',
  'valkuil.forget.antwoord': 'That\'s what the daily reminder is for: one gentle nudge, only if you haven\'t done anything yet that day. You turn it on in your profile.',
  'valkuil.motivation_drops': 'Motivation drops after week one',
  'valkuil.motivation_drops.antwoord': 'That\'s what a week pass is for: a missed week doesn\'t cost you your run. And your minimum keeps a mediocre week counting.',
  'valkuil.all_or_nothing': 'All or nothing: one missed day and I stop',
  'valkuil.all_or_nothing.antwoord': 'That\'s why every weekly goal has a minimum next to its stretch goal. Minimum reached means the week counts: same run, same confirmation.',
  'valkuil.nobody_notices': 'Nobody notices if I stop',
  'valkuil.nobody_notices.antwoord': 'Your week is confirmed by a buddy, not by yourself. That\'s what this app is built around.',
  'valkuil.life_chaotic': 'My life gets chaotic sometimes',
  'valkuil.life_chaotic.antwoord': 'Then you set a breather. Your run stays. Your group only sees it if it may see more of you, or if you tell them yourself.',
  'valkuil.bekijk': 'Show me',

  'vragenlijst.samenvatting.kop': 'Here\'s what you told me',
  'vragenlijst.samenvatting.uitleg': 'Tap an answer to change it here.',
  'vragenlijst.samenvatting.leeg': 'You skipped everything. That\'s fine, and you can still fill it in later.',
  'vragenlijst.samenvatting.niets': 'Skipped',
  'vragenlijst.samenvatting.bewaren': 'Save and continue',
  'vragenlijst.samenvatting.dit_helpt': 'What the app does with this',

  'validatie.focus_te_veel': 'Pick at most three.',


  'ontdek.titel': 'Find a group',
  'ontdek.eyebrow': 'Search',
  'ontdek.uitleg':
    'These are groups that made themselves findable. You see what they\'re about and how many people are in them. A group shows nothing more than that to someone from outside.',
  'ontdek.filter_categorie': 'What it\'s about',
  'ontdek.filter_taal': 'Language',
  'ontdek.alles': 'All',
  'ontdek.laden_mislukt': 'The groups couldn\'t be loaded.',
  'ontdek.leeg_titel': 'No group found yet',
  'ontdek.leeg_tekst':
    'There\'s no findable group in this combination yet. Try another topic or another language. Or start one yourself and open it up.',
  'ontdek.leden': '{aantal} members',
  'ontdek.leden_een': '1 member',
  'ontdek.huddledag': 'Huddle on {dag}',
  'ontdek.meer': 'More groups',
  'ontdek.zelf_beginnen': 'Start a group yourself',

  'ontdek.aanvragen': 'Ask to join',
  'ontdek.bericht_label': 'Introduce yourself',
  'ontdek.bericht_hint':
    'Optional. A sentence or two about what you\'re working on. The admin of this group sees your name and reads this.',
  'ontdek.versturen': 'Send',
  'ontdek.annuleren': 'Never mind',
  'ontdek.verzonden':
    'Your request is with the admin of this group. Whether and when they reply is up to them.',
  'ontdek.over_nog_een': 'You can approach 1 more group today.',
  'ontdek.over_nog_meer': 'You can approach {aantal} more groups today.',
  'ontdek.over_op': 'You have approached ten groups today. Tomorrow you can again.',

  'ontdek.te_veel_aanvragen': 'You have approached ten groups today. Tomorrow you can again.',
  'ontdek.al_lid': 'You\'re already in this group.',
  'ontdek.niet_open':
    'This group can no longer be found. The admin may have just hidden it.',
  'ontdek.geen_beheerder': 'Only an admin of this group can do this.',
  'ontdek.niet_bevestigd': 'This change wasn\'t confirmed.',
  'ontdek.niet_beschermd':
    'An open group can\'t be discoverable: strangers would see each other’s setbacks. Make the group protected first.',
  'ontdek.geen_categorie':
    'First pick what this group is about. Without a topic it can\'t be found.',
  'ontdek.goedkeuring_uit':
    'A group that can be found always needs a buddy to confirm. Turn that back on first.',
  'ontdek.al_beslist': 'This request has already been decided.',
  'ontdek.ongewijzigd': 'That was already the case.',
  'ontdek.mislukt': 'That didn\'t work. Please try again.',
  'ontdek.verzoeken_mislukt': 'The requests couldn\'t be loaded.',
  'ontdek.onbekend_lid': 'Someone',
  // Withdrawing — QS8-1028.
  'ontdek.intrekken': 'Withdraw request',
  'ontdek.intrekken_vraag':
    'The admin will no longer see your name or your message. You can ask again later; that counts as a new request.',
  'ontdek.intrekken_ja': 'Yes, withdraw',
  'ontdek.ingetrokken': 'Your request has been withdrawn. The admin no longer sees your name.',
  'ontdek.niet_meer_open': 'This request is no longer open. The admin may already have decided.',
  'ontdek.aanvrager_zonder_naam': 'This person hasn\'t picked a name yet. You can accept them once they have.',

  'ontdek.beheer_titel': 'Being found',
  'ontdek.beheer_aan': 'This group can be found by people you don\'t know yet.',
  'ontdek.beheer_uit': 'This group can only be reached with an invitation link.',
  'ontdek.beheer_uitleg':
    'Whoever searches sees the name, the topic, the description, the language, the huddle day and the number of members. Not who is in it, not the goals, not the chat, not The Chain and not anyone’s streak.',
  'ontdek.beheer_moet_beschermd_zijn':
    'Only a protected group can be discoverable. In an open group members see each other’s setbacks, and that\'s none of a stranger’s business.',
  'ontdek.beheer_aanzetten': 'Make this group discoverable',
  'ontdek.beheer_uitzetten': 'Take it out of the search list',
  'ontdek.melding_ontdekbaar':
    'This group can now be found. Your group got a message about it.',
  'ontdek.melding_verborgen': 'This group is no longer in the search list.',

  'ontdek.categorie_label': 'What this group is about',
  'ontdek.categorie_hint': 'This is what people can find your group by.',
  'ontdek.omschrijving_label': 'Description',
  'ontdek.omschrijving_hint':
    'A sentence or two. This is the only thing a stranger reads about you.',
  'ontdek.voertaal_label': 'Language',
  'ontdek.voertaal_hint':
    'What do you speak with each other? This changes nothing about the language of the app.',
  'ontdek.geen_keuze': 'Not chosen',

  'ontdek.verzoeken_titel': 'Requests',
  'ontdek.verzoeken_leeg': 'There are no open requests right now.',
  'ontdek.verzoeken_uitleg':
    'Whoever you accept joins the group and from that moment sees everything a member sees. Whoever you decline gets no message about it, and neither does the group.',
  'ontdek.aannemen': 'Accept',
  'ontdek.afwijzen': 'Decline',
  'ontdek.aangenomen': 'Accepted.',
  'ontdek.afgewezen': 'Declined.',
  'ontdek.eerder_lid': 'Was a member of this group before.',
  'ontdek.eerder_verwijderd': 'Was a member of this group before and was removed on {datum}.',
  'ontdek.eerder_vertrokken': 'Was a member of this group before and left on {datum}.',
  'ontdek.zonder_bericht': 'No message',

  // Finding buddies through the queue — QS8-233, migrations 0299 and 0300.
  'buddyzoek.titel': 'Find buddies',
  'buddyzoek.uitleg':
    'We look for people with a goal in the same category, a similar target date and the same week start day. Once there are enough, we create a group together.',
  'buddyzoek.knop': 'Find buddies for me',
  'buddyzoek.leeg': 'You aren\'t looking for buddies right now.',

  'buddyzoek.bevestig_titel': 'Before we start looking',
  'buddyzoek.bevestig_onbekenden':
    'You\'ll join a group with people you don\'t know. They will see your name, your profile picture, the title and the notes of this goal, your target date and the weekly goals under it.',
  'buddyzoek.bevestig_bescherming':
    'Such a group is always protected: a missed week or a setback of yours is never visible there. The group does see your current streak, so it can also read zero.',
  'buddyzoek.bevestig_lopende_week':
    'Note: once you\'re matched, the week that\'s running now counts. If you don\'t make it, that costs a point, even if you were already halfway when you signed up.',
  'buddyzoek.bevestig_weekstart':
    'We only match you with people whose week starts on the same day as yours, otherwise your weeks drift apart.',
  'buddyzoek.bevestig_stoppen':
    'You can stop looking at any time. It costs nothing and nobody sees it.',
  'buddyzoek.bevestig_knop': 'Yes, find buddies',

  'buddyzoek.wachtend': 'We\'re looking for buddies for you.',
  'buddyzoek.nog_nodig_een': 'One more person is needed.',
  'buddyzoek.nog_nodig_meer': '{aantal} more people are needed.',
  // ⚠️ QS8-852: no promise about time. `nog_nodig` does not count blocks (0306), and must not: a number would then reveal who blocked whom.
  //    So "enough" can be true while a group with you never forms.
  'buddyzoek.nog_nodig_genoeg': 'There may be enough people. We’ll form a group once it works out.',
  'buddyzoek.zoeken_tot': 'We\'ll keep looking until {datum}.',
  'buddyzoek.stop_knop': 'Stop looking',
  'buddyzoek.gekoppeld': 'You have buddies. Your goal is now in a group.',
  'buddyzoek.naar_groep': 'Go to the group',
  'buddyzoek.over_vandaag_een': 'You can search 1 more time today.',
  'buddyzoek.over_vandaag_meer': 'You can search {aantal} more times today.',

  'buddyzoek.te_veel': 'You have searched a lot today. Try again tomorrow.',
  'buddyzoek.niet_gevonden': 'This goal doesn\'t exist or isn\'t yours.',
  'buddyzoek.niet_bevestigd': 'Read what happens first, then confirm.',
  'buddyzoek.doel_niet_actief': 'This goal is no longer running, so we won\'t look for buddies for it.',
  'buddyzoek.geen_streefdatum': 'This goal has no target date yet. Choose one first: we look for buddies with a similar date.',
  'buddyzoek.datum_verstreken': 'The target date of this goal has passed. Set a new one before looking for buddies.',
  'buddyzoek.te_veel_open': 'You\'re already searching for three goals at once. Stop one first.',
  'buddyzoek.te_veel_groepen': 'You\'re already in the maximum number of groups.',
  'buddyzoek.al_gekoppeld': 'You\'re already matched. To get out, leave the group.',
  'buddyzoek.mislukt': 'That didn\'t work. Please try again in a moment.',

  // After fourteen days without buddies — QS8-643, migration 0306.
  'buddyzoek.verlopen': 'We looked until {datum} and haven\'t found buddies for you yet.',
  'buddyzoek.alternatief_uitleg': 'These groups are looking for members. You can ask to join; the admin decides.',
  'buddyzoek.alternatief_geen_titel': 'Right now no group that fits this goal is looking for members.',
  'buddyzoek.alternatief_geen_tekst': 'You can search again, or browse all groups yourself.',
  'buddyzoek.ontdekken_knop': 'Browse all groups',
  'buddyzoek.opnieuw_knop': 'Search again',

  'voertaal.nl': 'Dutch',
  'voertaal.en': 'English',

  'validatie.groepsomschrijving_lang': 'Keep it to 280 characters.',


  'leden.titel': 'Who takes part',
  'leden.eyebrow': 'Group',
  'leden.leeg_titel': 'Nobody yet',
  'leden.leeg_tekst': 'As soon as somebody joins, they show up here.',
  'leden.beheerder': 'Admin',
  'leden.jijzelf': 'This is you.',
  'profiel_ander.titel': 'Profile',
  'profiel_ander.eyebrow': 'Group member',
  'profiel_ander.titel_zelf': 'Your profile as a group member opens it',
  'profiel_ander.eyebrow_zelf': 'Your profile',
  'profiel_ander.tabs_label': 'What do you want to see?',
  'profiel_ander.tab_voltooiingen': 'Goals',
  'profiel_ander.tab_groepen': 'Groups',
  'profiel_ander.tab_statistieken': 'Statistics',
  'profiel_ander.tab_prestaties': 'Achievements',
  'profiel_ander.uitleg_ander': 'You only see what\'s in groups you share.',
  'profiel_ander.uitleg_zelf': 'This is what this profile shows, not everything a group member can see elsewhere in the app. Each group only sees the goals in that group; everything is combined here.',
  'profiel_ander.leeg_doelen_titel': 'Nothing to show yet',
  'profiel_ander.leeg_doelen_tekst': 'Goals that are in a group you share will appear here.',
  'profiel_ander.leeg_groepen_titel': 'No shared groups',
  'profiel_ander.leeg_groepen_tekst': 'The groups you\'re both in are listed here.',
  'profiel_ander.niet_beschikbaar_titel': 'This profile can\'t be shown',
  'profiel_ander.niet_beschikbaar_tekst': 'You can only see the profile of people you share a group with.',
  'profiel_ander.deze_week': 'This week',
  'profiel_ander.voltooid': 'Completed',
  'profiel_ander.laden_mislukt': 'Couldn\'t load this. Try again in a moment.',
  'profiel_ander.eigen_tab_uitleg': 'This lives on its own screen.',
  'profiel_ander.eigen_tab_open': 'Open',
  'profiel_ander.ingang_knop': 'View profile',
  'profiel_ander.ingang_zelf': 'View your profile',
  'groepdetail.naar_leden': 'All members',

  'melden.persoon_knop': 'Report this person',
  'melden.bericht_knop': 'Report this message',
  'melden.reden_label': 'What\'s going on?',
  'melden.toelichting_label': 'Details',
  'melden.toelichting_hint': 'Optional. What you write here\'s read by the admin of this group.',
  'melden.versturen': 'Send report',
  'melden.annuleren': 'Never mind',

  'melden.wat_gebeurt_er':
    'Your report goes to the admin of this group, and we can read it. There\'s no team reviewing reports yet, so we aren\'t going to say there is. If this is something you want to be rid of right now, block that person as well.',
  'melden.verzonden':
    'Your report is in. The admin of this group can see it; the person you reported can\'t.',
  'melden.niet_zichtbaar': 'The person you report never sees that you did this.',

  'melden.reden.harassment': 'Harassment or bullying',
  'melden.reden.spam': 'Spam or advertising',
  'melden.reden.inappropriate': 'Inappropriate content',
  'melden.reden.impersonation': 'Pretending to be someone else',
  'melden.reden.other': 'Something else',

  'melden.te_veel': 'You have made twenty reports today. Tomorrow you can again.',
  'melden.geen_lid': 'You aren\'t in this group.',
  'melden.bericht_weg': 'This message no longer exists.',
  'melden.afspraak_weg': 'This agreement is no longer there.',
  'melden.zin_weg': 'This line is no longer there.',
  'melden.onbekend': 'This person isn\'t in this group.',
  'melden.jezelf': 'You can\'t report yourself.',
  'melden.mislukt': 'That didn\'t work. Please try again.',

  'melden.blokkeer_kort': 'Block',
  'melden.blokkeer_kort_label': 'Block {naam}',
  'melden.blokkeer_klaar': 'Blocked. This person won\'t end up in a group with you and gets no message about it. You can undo it in Settings, under Privacy and groups.',
  'melden.blokkeer_knop': 'Block this person',
  'melden.deblokkeer_knop': 'Unblock',
  'melden.geblokkeerd_fout': "Couldn't load the list of blocked people.",
  'melden.geblokkeerd_leeg': "You haven't blocked anyone.",
  'instellingen.meldingen_titel': 'Notifications and reminders',
  'instellingen.installeren_titel': 'Install the app',
  'instellingen.installeren_uitleg': 'GoalBuddies as an app on your home screen or start menu.',
  'installeren.uitleg_knop': 'Install GoalBuddies as an app. You then open it from your home screen or start menu, without the address bar.',
  'installeren.knop': 'Install the app',
  'installeren.afgebroken': 'You cancelled the installation. Open this section again later to try once more.',
  'installeren.mislukt': 'Installing didn\'t work. Try again later.',
  'installeren.geinstalleerd': 'GoalBuddies is already installed as an app on this device.',
  'installeren.niet_beschikbaar': 'Your browser doesn\'t offer installing right now. If the app is already on your device, open it from your home screen or start menu.',
  'installeren.ios_titel': 'Put GoalBuddies on your home screen',
  'installeren.ios_stappen': 'Tap Share and choose Add to Home Screen. Then open GoalBuddies from your home screen.',
  'installeren.ios_sluit': 'Close this tip',
  'melden.geblokkeerd_titel': 'Blocked',
  'melden.geblokkeerd_zonder_naam': 'Someone you blocked',
  'melden.geblokkeerd_op': 'Blocked on {datum}',
  'melden.blokkades_mislukt': 'Your blocked list couldn\'t be loaded.',
  // ⚠️ A sentence of its own rather than `melden.te_veel`: that one names twenty
  //    reports, and this is about blocks with a very different number.
  'melden.te_veel_blokkades':
    'You have blocked a great many people today. Tomorrow you can again. Is someone harassing you right now? Report them; that still works.',
  'melden.blokkeer_stil': 'They get no message about this and can\'t see it anywhere.',
  'melden.geblokkeerd': 'This isn\'t possible.',
  'meldingen.laden_mislukt': 'The reports couldn\'t be loaded.',
  'meldingen.afhandelen_mislukt': 'Couldn\'t resolve the report.',
  'meldingen.niet_van_jou': 'This report isn\'t yours to review.',
  'meldingen.al_afgehandeld': 'Someone has already resolved this report.',

  // The moderation screen — QS8-586.
  'meldingen.titel': 'Reports',
  'meldingen.ingang_kop': 'A report is waiting',
  'meldingen.ingang_tekst': 'Someone reported something you can review.',
  'meldingen.ingang_knop': 'View reports',
  'meldingen.ingang_storing': 'We couldn\'t check whether anything is waiting for you.',
  'meldingen.leeg_titel': 'Nothing reported',
  'meldingen.leeg_tekst': 'No report is open. When one comes in, it shows up here.',
  'meldingen.over': 'About {naam}',
  'meldingen.in_groep': 'In {groep}',
  'meldingen.gemeld_op': 'Reported on {datum}',
  'meldingen.escalatie_afspraak': 'Nobody else in the group can review this report.',
  'meldingen.escalatie':
    'This report is about an admin of the group, so the group can\'t review it itself.',
  'meldingen.toelichting_kop': 'What the reporter wrote',
  'meldingen.geen_toelichting': 'The reporter didn\'t add any explanation.',
  'meldingen.bericht_kop': 'The reported message',
  'meldingen.afspraak_kop': 'The reported agreement',
  'meldingen.zin_kop': 'The reported line back',
  'meldingen.vaker': 'There are {aantal} open reports about this person.',
  'meldingen.melder_onbekend':
    'Who filed the report is deliberately left out. You judge what happened, not who raised it.',
  'meldingen.actie_knop': 'I have taken action',
  'meldingen.geen_actie_knop': 'Nothing needs to happen here',
  'meldingen.acties_uitleg':
    'Both close the report, with your name and the moment attached. Removing or blocking a member is done on the group screen.',
  'meldingen.meer_laden': 'Load more',

  'melden.verwijder_knop': 'Remove from group',
  'melden.geen_beheerder': 'Only an admin of this group can do this.',
  'melden.niet_bevestigd': 'This action wasn\'t confirmed.',
  'melden.al_verwijderd': 'This person is no longer in the group.',
  'melden.laatste_beheerder':
    'This is the only admin of this group. Make someone else an admin first.',
  'melden.verwijderd': 'This member is no longer in the group.',
  'melden.verwijderd_doelen_een': 'This member is no longer in the group. 1 goal has been unlinked.',
  'melden.verwijderd_doelen_meer':
    'This member is no longer in the group. {aantal} goals have been unlinked.',

  'bevestiging.lid_verwijderen.titel': 'Remove this member from the group?',
  'bevestiging.lid_verwijderen.uitleg':
    'This person can no longer open the group: not the chat, not the week closings, not The Chain. Their goals leave this group and an open request to move a target date lapses. What they built up stays theirs: their points, their streak and their completions. They can\'t come back with the invitation link. The group gets no message about this, but it\'s recorded in the group history.',
  'bevestiging.lid_verwijderen.knop': 'Yes, remove this member',

  'bevestiging.persoon_blokkeren.titel': 'Block this person?',
  'bevestiging.persoon_blokkeren.uitleg':
    'From now on they won\'t end up in a group with you: not through an invitation link, not through search and not through automatic matching. Groups you\'re both in right now don\'t change: that would let them notice you did this. They get no message and can\'t see anywhere that it was you. The person you block can still find you as long as you\'re findable. Turn findable off if you don\'t want that. You can always undo the block.',
  'bevestiging.persoon_blokkeren.knop': 'Yes, block',

  'validatie.dagen_heel': 'Enter a whole number of days.',
  'validatie.dagen_bereik': 'A week has seven days.',
  'validatie.vloer_boven_plafond': 'Your minimum can\'t be above your stretch goal.',

  // ---------------------------------------------------------------------------
  // The six heroes — QS8-469, epic QS8-468
  // ---------------------------------------------------------------------------
  //
  // ⚠️ The names are identical in every language on purpose — see the note in
  //    `nl.ts`. Only the subtitle, the personality line and the quote text
  //    change.
  //
  //
  // ⚠️ **Punctuation in the quotes was adjusted; the wording was not.** QS8-218
  //    bans the em dash in app text, so where an original had one there is now a
  //    semicolon or a comma. A deliberate call on 14-09-2026: the words, their
  //    order and the source are intact, the dashes are not. Anyone comparing a
  //    quote with its source sees that difference and no other.
  // ⚠️ A quote is chosen, not translated. Ali, Earhart, Nightingale and Twain
  //    wrote in English, so these are their originals. Aurelius wrote Greek and
  //    Da Vinci Italian: those carry the public-domain translation the source
  //    document names (George Long 1862; Richter/MacCurdy). Back-translating the
  //    Dutch would add a fifth version of a sentence that already passed through
  //    a translator.

  'held.strix.naam': 'Strix',
  'held.strix.ondertitel': 'The Sage',
  'held.strix.persoonlijkheid':
    'Calm, dry and sharp. Says little, but what he says stays with you. No pats on the back. Just the kind of sentence you\'re still turning over a week later.',
  'held.strix.quote1':
    'If thou art pained by any external thing, it isn\'t this thing that disturbs thee, but thy own judgment about it.',
  'held.strix.quote1.bron': 'Marcus Aurelius · Meditations, book 8.47 · trans. George Long, 1862',
  'held.strix.quote2': 'Confine thyself to the present.',
  'held.strix.quote2.bron': 'Marcus Aurelius · Meditations, book 8.36 · trans. George Long, 1862',
  'held.strix.quote3':
    'No longer talk at all about the kind of man that a good man ought to be, but be such.',
  'held.strix.quote3.bron': 'Marcus Aurelius · Meditations, book 10.16 · trans. George Long, 1862',
  'held.strix.quote4':
    'Begin the morning by saying to thyself, I shall meet today with people who behave without knowing better; let that not throw me off balance.',
  'held.strix.quote4.bron': 'Marcus Aurelius · Meditations, freely after book 2.1',

  'held.ignis.naam': 'Ignis',
  'held.ignis.ondertitel': 'The Fighter',
  'held.ignis.persoonlijkheid':
    'Short, hard, warm underneath. Talks to you like a coach who believes in you even right after you lost. No pity. Just fire.',
  'held.ignis.quote1':
    'I hated every minute of training, but I said: don’t quit. Suffer now and live the rest of your life as a champion.',
  'held.ignis.quote1.bron': 'Muhammad Ali · Muhammad Ali Center, verified quotations',
  'held.ignis.quote2':
    'The fight is won or lost far away from witnesses, behind the lines, in the gym, out there on the road, long before I dance under those lights.',
  'held.ignis.quote2.bron': 'Muhammad Ali · Muhammad Ali Center, verified quotations',
  'held.ignis.quote3':
    'If my mind can conceive it and my heart can believe it, then I can achieve it.',
  'held.ignis.quote3.bron': 'Muhammad Ali · Muhammad Ali Center, verified quotations',
  'held.ignis.quote4':
    'Only a man who knows what it\'s like to be defeated can reach down to the bottom of his soul and come up with the extra ounce of power it takes to win when the match is even.',
  'held.ignis.quote4.bron': 'Muhammad Ali · Muhammad Ali Center, verified quotations',

  'held.meridian.naam': 'Meridian',
  'held.meridian.ondertitel': 'The Explorer',
  'held.meridian.persoonlijkheid':
    'Energetic and impatient in the good way. Nudges you just past the edge of your comfort zone and is already waving from the other side.',
  'held.meridian.quote1':
    'Preparation, I have often said, is rightly two-thirds of any venture.',
  'held.meridian.quote1.bron': 'Amelia Earhart · Last Flight, 1937, p. 51',
  'held.meridian.quote2':
    'The more one does and sees and feels, the more one is able to do.',
  'held.meridian.quote2.bron': 'Amelia Earhart · Soaring Wings, 1939, p. 83',
  'held.meridian.quote3':
    'In soloing, as in other activities, it\'s far easier to start something than it\'s to finish it.',
  'held.meridian.quote3.bron': 'Amelia Earhart · 20 Hrs., 40 Min., 1928, p. 16',
  'held.meridian.quote4':
    'Women must try to do things as men have tried. When they fail, their failure must be but a challenge to others.',
  'held.meridian.quote4.bron': 'Amelia Earhart · Last Flight, 1937',

  'held.forge.naam': 'Forge',
  'held.forge.ondertitel': 'The Builder',
  'held.forge.persoonlijkheid':
    'Level-headed and precise. No pep talk. Just the question you needed: what\'s the real problem here, and how do we build around it?',
  'held.forge.quote1':
    'Just as iron rusts from disuse and stagnant water putrefies, or turns to ice in the cold, so our intellect wastes unless it\'s kept in use.',
  'held.forge.quote1.bron':
    'Leonardo da Vinci · Codex Atlanticus 289v, in Richter & Wells, Notebooks',
  'held.forge.quote2':
    'He who loves practice without theory is like the sailor who boards ship without a rudder and compass and never knows where he may cast.',
  'held.forge.quote2.bron':
    'Leonardo da Vinci · The Literary Works of Leonardo da Vinci, 1883',
  'held.forge.quote3': 'Poor is the pupil who doesn\'t surpass his master.',
  'held.forge.quote3.bron':
    'Leonardo da Vinci · Aphorisms, Notebooks · trans. E. MacCurdy, 1938',

  'held.lucerna.naam': 'Lucerna',
  'held.lucerna.ondertitel': 'The Caregiver',
  'held.lucerna.persoonlijkheid':
    'Gentle on the person, strict on the excuses. Gives you room to catch your breath and a clear reason to start again tomorrow.',
  'held.lucerna.quote1': 'I attribute my success to this: I never gave or took an excuse.',
  'held.lucerna.quote1.bron':
    'Florence Nightingale · letter to Miss H. Bonham Carter, 1861',
  'held.lucerna.quote2': 'When a disaster happens, I act and they make excuses.',
  'held.lucerna.quote2.bron':
    'Florence Nightingale · letter to Miss H. Bonham Carter, 1861',
  'held.lucerna.quote3':
    'Feelings waste themselves in words; they ought all to be distilled into actions; actions which bring results.',
  'held.lucerna.quote3.bron': 'Florence Nightingale · letter to Mary Clarke, 1844',
  'held.lucerna.quote4':
    'Nursing is an art: and if it\'s to be made an art, it requires an exclusive devotion as hard a preparation as any painter’s or sculptor’s work.',
  'held.lucerna.quote4.bron': 'Florence Nightingale · Good Words, 1868',

  'held.quip.naam': 'Quip',
  'held.quip.ondertitel': 'The Jester',
  'held.quip.persoonlijkheid':
    'Dry humour, a crooked grin, always a contrary remark ready. Takes the pressure off without making your goal the joke.',
  'held.quip.quote1':
    'Courage is resistance to fear, mastery of fear; not absence of fear.',
  'held.quip.quote1.bron':
    'Mark Twain · Pudd’nhead Wilson’s Calendar, in Following the Equator, 1897',
  'held.quip.quote2':
    'Whenever you find yourself on the side of the majority, it\'s time to pause and reflect.',
  'held.quip.quote2.bron':
    'Mark Twain · Pudd’nhead Wilson’s Calendar, in Following the Equator, 1897',
  'held.quip.quote3':
    'Habit is habit, and not to be flung out of the window by any man, but coaxed downstairs a step at a time.',
  'held.quip.quote3.bron':
    'Mark Twain · Pudd’nhead Wilson’s Calendar, in Following the Equator, 1897',

  // The four hero questions — QS8-474, epic QS8-468. See nl.ts for why the
  // option order lives in `HELDVRAAGOPTIES` and not here.

  'heldvraag.aantrekking.vraag': 'What draws you in most about a new goal?',
  'heldvraag.aantrekking.toelichting': 'One answer. Go with your first thought.',
  'heldvraag.aantrekking.optie.meridian': 'Taking the first leap',
  'heldvraag.aantrekking.optie.forge': 'Mapping out a plan',
  'heldvraag.aantrekking.optie.strix': 'Keeping the end in clear view',
  'heldvraag.aantrekking.optie.ignis': 'Just going for it, win or lose',
  'heldvraag.aantrekking.optie.lucerna': 'Bringing someone along',
  'heldvraag.aantrekking.optie.quip': 'Keeping it enjoyable above all',

  'heldvraag.tegenslag.vraag': 'A setback: what\'s your first reaction?',
  'heldvraag.tegenslag.toelichting': 'Not what you should do, but what you actually do.',
  'heldvraag.tegenslag.optie.ignis': 'Push through, teeth clenched',
  'heldvraag.tegenslag.optie.quip': 'Pause a moment and take the edge off with humour',
  'heldvraag.tegenslag.optie.forge': 'Go back to basics and revise the plan',
  'heldvraag.tegenslag.optie.lucerna': 'Take a break and go easy on myself',
  'heldvraag.tegenslag.optie.strix': 'Think about what this teaches me',
  'heldvraag.tegenslag.optie.meridian': 'Work out a different route',

  'heldvraag.motivatie.vraag': 'What keeps you going the most?',
  'heldvraag.motivatie.toelichting': 'What you still do it for on an average day.',
  'heldvraag.motivatie.optie.ignis': 'Proving it can be done',
  'heldvraag.motivatie.optie.meridian': 'Curiosity about what else is possible',
  'heldvraag.motivatie.optie.forge': 'The feeling of building something good',
  'heldvraag.motivatie.optie.strix': 'Inner calm and a clear overview',
  'heldvraag.motivatie.optie.lucerna': 'Support from and for other people',
  'heldvraag.motivatie.optie.quip': 'That it simply has to stay fun',

  'heldvraag.viering.vraag': 'How do you most like to celebrate a win?',
  'heldvraag.viering.toelichting': 'Last question. After this you see everything at a glance.',
  'heldvraag.viering.optie.quip': 'With a joke or a party',
  'heldvraag.viering.optie.strix': 'Quietly reflecting on what you learned',
  'heldvraag.viering.optie.meridian': 'Moving straight on to the next goal',
  'heldvraag.viering.optie.lucerna': 'Sharing it with the people who backed you',
  'heldvraag.viering.optie.ignis': 'Being proud that you won the fight',
  'heldvraag.viering.optie.forge': 'Looking at how to improve the system further',

  'vragenlijst.held.vraag': 'Your hero',
  'vragenlijst.held.kop': 'Who walks with you',
  'vragenlijst.held.een':
    'Your answers point to one hero. That\'s the voice you\'ll hear at your check-ins.',
  'vragenlijst.held.gelijk':
    'Your answers point equally to {aantal} heroes. Pick the one you want walking with you.',
  'vragenlijst.held.geen':
    'You skipped the hero questions. That\'s fine: you get no fixed hero, and the rest of the app works as usual.',
  'vragenlijst.held.gekozen': 'This is your hero. Tap another one to switch.',
  'vragenlijst.held.blijft':
    'This is your hero right now. Answer the four hero questions again to switch.',
  'vragenlijst.held.laadt': 'Checking which hero you have right now.',
  'vragenlijst.held.fout':
    'Your current hero couldn\'t be loaded. Answer the four questions to pick one.',
  'vragenlijst.held.kies_een': 'Pick one',
  'vragenlijst.held.opslaan_mislukt': 'Your hero couldn\'t be saved. Please try again in a moment.',
  // How do you want to feel — QS8-733. Only for yourself; see migration 0311.
  'vragenlijst.stap_van': 'Question {stap} of {totaal}',
  'vragenlijst.gevoel.vraag': 'How do you want to feel?',
  'vragenlijst.gevoel.toelichting':
    'Pick what fits best, or describe it yourself. This stays yours: your group never sees it.',
  'vragenlijst.gevoel.calm': 'Calm',
  'vragenlijst.gevoel.motivated': 'Motivated',
  'vragenlijst.gevoel.proud': 'Proud',
  'vragenlijst.gevoel.supported': 'Supported',
  'vragenlijst.gevoel.energetic': 'Energetic',
  'vragenlijst.gevoel.focused': 'Focused',
  'vragenlijst.gevoel.eigen_label': 'Or in your own words',
  'vragenlijst.gevoel.eigen_hint':
    'Only you see this, in your profile under Daily reminder. It never appears in a notification.',
  'vragenlijst.gevoel.eigen_plaatshouder': 'For example: step by step',
  'vragenlijst.gevoel.eigen_teller': '{aantal} of {max} characters',
  'vragenlijst.gevoel.eigen_te_lang': 'At most {max} characters.',
  'vragenlijst.gevoel.regel': 'How you want to feel',
  'vragenlijst.voorbeeld.vraag': 'This is what your reminder looks like',
  'vragenlijst.voorbeeld.toelichting':
    'This is the nudge you get if you turn notifications on: one a day, only for you, and only if you haven\'t done anything yet that day. You turn notifications on or off in your profile.',
  'vragenlijst.voorbeeld.a11y': 'Example of your reminder',
  'profiel.motto': 'How you want to feel: {tekst}',
  // Organisaties en teams — QS8-657
  'organisatie.ingang_kop':
    'Organisations',
  'organisatie.ingang_uitleg':
    'For the teams at your work. Your buddy groups stay separate.',
  'organisatie.ingang_leeg':
    'You aren\'t in any organisation yet.',
  'organisatie.ingang_storing':
    'Your organisations couldn\'t be loaded.',
  'organisatie.ingang_aanmaken':
    'Create an organisation',
  'organisatie.ingang_deelnemen':
    'Join with a code',
  'organisatie.eyebrow':
    'Organisation',
  'organisatie.rol_beheerder':
    'admin',
  'organisatie.jouw_rol_beheerder':
    'You\'re an admin of this organisation.',
  'organisatie.jouw_rol_lid':
    'You\'re a member of this organisation.',
  'organisatie.nieuw_titel':
    'Create an organisation',
  'organisatie.naam_label':
    'Name of the organisation',
  'organisatie.naam_hint':
    'This is how your colleagues see the organisation. You become its admin.',
  'organisatie.naam_teller':
    '{aantal} of {max} characters',
  'organisatie.nieuw_knop':
    'Create organisation',
  'organisatie.naam_leeg':
    'Give the organisation a name.',
  'organisatie.naam_lang':
    'That name is too long. 80 characters at most.',
  'organisatie.naam_ongeldig':
    'That name contains characters that aren\'t allowed. Try it without invisible or formatting characters.',
  'organisatie.aanmaken_mislukt':
    'The organisation couldn\'t be created. Please try again.',
  'organisatie.rate_limited_aanmaken':
    'You already created three organisations today. You can try again tomorrow.',
  'organisatie.te_veel':
    'You\'re already in ten organisations. Leave one to make room.',
  'organisatie.naam_ontbreekt': 'Pick a name first. Without one you can\'t join an organization.',
  'organisatie.niet_toegelaten':
    'Creating an organisation isn\'t possible yet. You can join an organisation with an invitation or a code.',
  'organisatie.deelnemen_titel':
    'Join an organisation',
  'organisatie.code_label':
    'Invitation code',
  'organisatie.code_hint':
    'You get the code from an admin of the organisation.',
  'organisatie.deelnemen_knop':
    'Join',
  'organisatie.deelnemen_mislukt':
    'Joining didn\'t work. Please try again in a moment.',
  'organisatie.code_ongeldig':
    'This code doesn\'t work. It was withdrawn or it\'s wrong; ask an admin for a new one.',
  'organisatie.rate_limited_deelnemen':
    'You tried too many codes today. Try again tomorrow.',
  'organisatie.niet_gevonden_titel':
    'Organisation not found',
  'organisatie.niet_gevonden_tekst':
    'This organisation doesn\'t exist or you don\'t have access to it.',
  'organisatie.leden_kop':
    'Members',
  'organisatie.leden_laden':
    'The members couldn\'t be loaded.',
  'organisatie.leden_leeg_titel':
    'No members to show',
  'organisatie.leden_leeg_tekst':
    'There are no members to show right now.',
  'organisatie.meer_laden':
    'Load more',
  'organisatie.meer_mislukt': 'Loading more didn\'t work. What\'s shown above is correct.',
  'organisatie.acties_label': 'Actions for {naam}',
  'organisatie.uitzetten_label': 'Remove {naam} from the organisation',
  'organisatie.uitzetten_knop':
    'Remove',
  'organisatie.uitzetten_titel':
    'Remove this member?',
  'organisatie.uitzetten_uitleg':
    '{naam} loses access to this organisation and can\'t come back with the code. To make sure the old code stops working too, the organisation gets a new code afterwards.',
  'organisatie.uitzetten_bevestig':
    'Yes, remove {naam}',
  'organisatie.uitzetten_mislukt':
    'Removing didn\'t work. Please try again.',
  'organisatie.benoemen_knop':
    'Make admin',
  'organisatie.benoemen_label': 'Make {naam} an admin',
  'organisatie.benoemen_titel':
    'Make this member an admin?',
  'organisatie.benoemen_uitleg':
    '{naam} will be able to do what you can: invite and remove members, manage the code and create teams, and will also manage every team of the organisation. You can\'t undo this afterwards; only {naam} can step down. An admin sees no more of colleagues’ progress than a member does.',
  'organisatie.benoemen_bevestig':
    'Yes, make admin',
  'organisatie.benoemen_mislukt':
    'Making them an admin didn\'t work. Please try again.',
  'organisatie.rate_limited_rollen':
    'The roles in this organisation have already changed twenty times today. Try again tomorrow.',
  'organisatie.eigen_acties_label': 'Actions for yourself',
  'organisatie.terugtreden_knop':
    'Step down as admin',
  'organisatie.terugtreden_titel':
    'Step down as admin?',
  'organisatie.terugtreden_uitleg':
    'You become a regular member again. You can no longer invite or remove members, see the code, create teams or manage the organisation’s teams. Only another admin can make you an admin again.',
  'organisatie.terugtreden_bevestig':
    'Yes, step down',
  'organisatie.terugtreden_mislukt':
    'Stepping down didn\'t work. Please try again.',
  'organisatie.terugtreden_laatste_beheerder':
    'You\'re the only admin, so you can’t step down yet. First make another member an admin with the three-dot button next to their name; then you can step down. If there\'s nobody else yet, invite a colleague with the code first.',
  'organisatie.teams_kop':
    'Teams',
  'organisatie.teams_laden':
    'The teams couldn\'t be loaded.',
  'organisatie.teams_uitleg':
    'You only see the names of the teams here. What happens in a team is visible to the members of that team only.',
  'organisatie.teams_leeg_titel':
    'This organisation has no teams yet',
  'organisatie.teams_leeg_tekst':
    'An admin can create a team.',
  'organisatie.team_nieuw_knop':
    'Create a team',
  'organisatie.team_naam_label':
    'Name of the team',
  'organisatie.team_naam_hint':
    'At least two characters, 60 at most.',
  'organisatie.team_annuleren': 'Cancel',
  'organisatie.team_opslaan':
    'Create',
  'organisatie.team_aanmaken_mislukt':
    'The team couldn\'t be created. Please try again.',
  'organisatie.team_gemaakt':
    'The team was created.',
  'organisatie.code_kop':
    'Invitation code',
  'organisatie.code_uitleg':
    'Share this code with colleagues so they can join. Only admins see it.',
  'organisatie.code_ingetrokken':
    'The code was withdrawn. Nobody can join with it right now.',
  'organisatie.code_laden':
    'The code couldn\'t be loaded.',
  'organisatie.code_leeg_titel':
    'No code available',
  'organisatie.code_leeg_tekst':
    'Only an admin can see the code.',
  'organisatie.code_vernieuwen_knop':
    'Make a new code',
  'organisatie.code_vernieuwen_titel':
    'Make a new code?',
  'organisatie.code_vernieuwen_uitleg':
    'The current code stops working. Anyone who has it needs the new code. Current members stay members.',
  'organisatie.code_vernieuwen_bevestig':
    'Yes, new code',
  'organisatie.code_intrekken_knop':
    'Withdraw the code',
  'organisatie.code_intrekken_titel':
    'Withdraw the code?',
  'organisatie.code_intrekken_uitleg':
    'After that nobody can join with a code until you make a new one. Current members stay members.',
  'organisatie.code_intrekken_bevestig':
    'Yes, withdraw',
  'organisatie.rate_limited_code':
    'You already changed the code ten times today. You can try again tomorrow.',
  'organisatie.actie_mislukt':
    'That didn\'t work. Please try again.',
  'organisatie.niet_toegestaan':
    'Only an admin of this organisation can do this.',
  'organisatie.geen_lid':
    'You aren\'t a member of this organisation.',
  'organisatie.verlaten_knop':
    'Leave organisation',
  'organisatie.verlaten_titel':
    'Leave this organisation?',
  'organisatie.verlaten_uitleg':
    'You lose access to the organisation and leave its teams. You can\'t get back in with the code. Your other groups stay as they are.',
  'organisatie.verlaten_bevestig':
    'Yes, leave',
  'organisatie.verlaten_mislukt':
    'Leaving didn\'t work. Please try again.',
  // Een organisatie archiveren — QS8-880
  'organisatie.archief_kop':
    'Archive organisation',
  'organisatie.archief_uitleg':
    'Is this organisation stopping? Then close it here for everyone. Nothing is deleted.',
  'organisatie.archiveren_knop':
    'Archive this organisation',
  'organisatie.archiveren_titel':
    'Archive {naam}?',
  'organisatie.archiveren_uitleg':
    'You can\'t undo this. After that:\n- The organisation disappears for everyone, including you. The code stops working.\n- The teams move to the archive. Members can still read back the chat and the weekly wrap-ups, but can\'t do anything in them.\n- Running team goals stop. A completion that\'s still waiting for confirmation lapses, and no team bonus is given for it.\n- Everyone’s own share stays their own goal and can be linked to a buddy group.\n- Points already earned stay.\nEvery team gets a message that you archived the organisation.',
  'organisatie.archiveren_bevestig':
    'Yes, archive {naam}',
  'organisatie.archiveren_mislukt':
    'Archiving didn\'t work. Please try again.',
  'organisatie.gearchiveerd_melding':
    'The organisation has been archived. The teams are in the archive.',
  'teamdoel.los_aandeel':
    'The team goal this goal belonged to has been archived. Your goal and your weeks stay yours. Link it to a buddy group below, and a buddy can confirm your weeks again.',
  'organisatie.laatste_beheerder':
    'You\'re the only admin of this organisation, so you can\'t leave it yet. First make another member an admin with the three-dot button next to their name; then you can leave. If the organisation is stopping, archive it instead.',
  'organisatie.verwijder_waarschuwing':
    'Are you the only admin of {naam}? Then first make another member an admin: open the organisation and choose Make admin next to their name. Otherwise nobody can invite new members there after you delete your account. Everyone already in keeps everything.',
  'organisatie.verwijder_waarschuwing_storing':
    'We couldn\'t check whether you\'re an admin of an organisation. If you are, and you\'re the only one, first make another member an admin: open the organisation and choose Make admin next to their name. Otherwise nobody can invite new members afterwards.',
  // Teamdoelen en de teambalk — QS8-658
  'teamdoel.ingang_kop':
    'Team goals',
  'teamdoel.ingang_uitleg':
    'This is a group of your organisation. Here are the goals you reach together.',
  'teamdoel.ingang_knop':
    'Team goals',
  'teamdoel.ingang_storing':
    'We couldn\'t check whether this is a team group.',
  'teamdoel.lijst_titel':
    'Team goals',
  'teamdoel.lijst_eyebrow':
    'Team',
  'teamdoel.lijst_laden':
    'The team goals couldn\'t be loaded.',
  'teamdoel.lijst_leeg_titel':
    'No team goal yet',
  'teamdoel.lijst_leeg_tekst':
    'Any member of the team can create a team goal.',
  'teamdoel.meer_laden':
    'Show more team goals',
  // QS8-883: het label in de lijst met teamdoelen (0365). Noemt niemand.
  'teamdoel.wacht_op_goedkeuring':
    'Awaiting confirmation',
  'teamdoel.meer_mislukt': 'Loading more team goals didn\'t work. The team goals above are correct.',
  'teamdoel.aanmaken_knop':
    'Create a team goal',
  'teamdoel.nieuw_titel':
    'New team goal',
  'teamdoel.titel_label':
    'What do you want to reach together?',
  'teamdoel.titel_hint':
    'One line. Your colleagues see this title.',
  'teamdoel.titel_teller':
    '{aantal} of {max} characters',
  'teamdoel.beschrijving_label':
    'Description (optional)',
  'teamdoel.beschrijving_teller':
    '{aantal} of {max} characters',
  'teamdoel.datum_label':
    'Target date',
  'teamdoel.datum_hint':
    'Anyone who takes a share gets the same target date.',
  'teamdoel.opslaan':
    'Save team goal',
  'teamdoel.titel_leeg':
    'Give the team goal a title.',
  'teamdoel.titel_lang':
    'The title is too long: keep it to 200 characters or fewer.',
  'teamdoel.titel_ongeldig':
    'Give the team goal a title of 1 to 200 characters.',
  'teamdoel.beschrijving_lang':
    'The description is too long: keep it to 2000 characters or fewer.',
  'teamdoel.datum_ongeldig':
    'Pick a target date.',
  'teamdoel.datum_voorbij':
    'That target date has already passed. Pick a date from today.',
  'teamdoel.tekst_ongeldig':
    'The text contains characters we can\'t save. Remove them and try again.',
  'teamdoel.daglimiet':
    'You\'ve already created ten team goals today. Tomorrow it works again.',
  'teamdoel.niet_toegestaan':
    'This didn\'t work. You aren\'t in this team, or the team goal doesn\'t exist.',
  'teamdoel.aanmaken_mislukt':
    'Creating the team goal failed. Try again.',
  'teamdoel.niet_gevonden_titel':
    'Team goal not found',
  'teamdoel.niet_gevonden_tekst':
    'This team goal doesn\'t exist, or you don\'t have access to it.',
  'teamdoel.laden_mislukt':
    'The team goal couldn\'t be loaded.',
  'teamdoel.streefdatum':
    'Target date {datum}',
  'teamdoel.loopt_nog':
    'This team goal is still running.',
  'teamdoel.afgerond':
    'This team goal is complete.',
  'teamdoel.balk_kop':
    'Team bar',
  'teamdoel.balk_een':
    '1 milestone reached',
  'teamdoel.balk_meer':
    '{n} milestones reached',
  'teamdoel.balk_uitleg':
    'The counter only goes up: milestones the team reached together.',
  'teamdoel.aandeel_kop':
    'Your share',
  'teamdoel.aandeel_uitleg':
    'A share is a personal goal; your colleagues don\'t see how far along you are.',
  'teamdoel.aandeel_nemen':
    'Take a share',
  'teamdoel.aandeel_bekijk':
    'Go to your share',
  'teamdoel.aandeel_heb':
    'You have a share in this team goal.',
  'teamdoel.aandeel_mislukt':
    'Taking a share failed. Try again.',
  'teamdoel.niet_actief':
    'This team goal is no longer active, so you can\'t take a share in it.',
  'teamdoel.al_aandeel':
    'You already have a share in this team goal.',
  'teamdoel.streefdatum_verstreken':
    'The target date of this team goal has passed, so you can no longer take a share in it.',
  // QS8-878: completing and approving a team goal (0326, 0359).
  'teamdoel.afronden_kop':
    'Complete',
  'teamdoel.afronden_uitleg':
    'Is the team goal done? Request completion. A teammate confirms it; you can\'t confirm your own request.',
  'teamdoel.afronden_bonus':
    'Everyone with a linked share at completion gets 2 points once, at most once per quarter.',
  'teamdoel.afronden_aanvragen':
    'Request completion',
  'teamdoel.afronden_geen_stap':
    'Completing is possible once the team has reached a first milestone.',
  'teamdoel.afronden_gevraagd':
    'You requested completion.',
  'teamdoel.afronden_wacht':
    'A teammate confirms it. You can\'t confirm your own request. Then the team goal is completed.',
  'teamdoel.afronden_ander':
    'A teammate asks to complete this team goal.',
  'teamdoel.afronden_definitief':
    'If you confirm, the team goal is completed. This is final.',
  'teamdoel.afronden_goedkeuren':
    'Confirm completion',
  'teamdoel.afronden_bevestig_titel':
    'Complete the team goal?',
  'teamdoel.afronden_bevestig_uitleg':
    'After your confirmation the team goal is completed for the whole team. This can\'t be undone.',
  'teamdoel.afronden_bevestig_knop':
    'Confirm and complete',
  'teamdoel.afronden_eigen':
    'This is your own request. A teammate confirms it, not you.',
  'teamdoel.afronden_niet_actief':
    'This team goal is no longer running. Only a running team goal can be completed.',
  'teamdoel.afronden_al_gevraagd':
    'A teammate has already requested completion.',
  'teamdoel.afronden_niet_gevraagd':
    'There\'s no open request anymore. Request completion again.',
  'teamdoel.afronden_mislukt':
    'Requesting completion failed. Try again.',
  'teamdoel.goedkeuren_mislukt':
    'Confirming failed. Try again.',
  'teamdoel.afgerond_kop':
    'Completed',
  'teamdoel.afgerond_tekst':
    'The team has completed this team goal.',
  'teamdoel.afgerond_uitleg':
    'A teammate confirmed the completion.',
  'teamdoel.intrekken':
    'Withdraw request',
  'teamdoel.intrekken_titel':
    'Withdraw the request?',
  'teamdoel.intrekken_uitleg':
    'Your teammates can then no longer confirm the completion. You can request it again later.',
  'teamdoel.intrekken_knop':
    'Withdraw',
  'teamdoel.intrekken_niet_eigen':
    'Only the person who requested completion can withdraw the request.',
  'teamdoel.intrekken_mislukt':
    'Withdrawing failed. Try again.',
  'nietgevonden.titel': 'Not found',
  'nietgevonden.kop': 'This page doesn\'t exist',
  'nietgevonden.tekst': 'The address is wrong, or the page is no longer there.',
  'nietgevonden.naar_begin': 'Go to the start',
  'verbinding.offline_kop': 'No connection',
  'toelichting.label': 'Explanation about {onderwerp}',
  'verbinding.offline_tekst': 'GoalBuddies opens without internet, but your goals, groups and messages only load once you\'re back online.',
  'verbinding.nieuwe_versie': 'A new version of GoalBuddies is available.',
  'verbinding.vernieuwen': 'Refresh',

  'toestemming.afleiden_klassement': 'If the group has a leaderboard, others see right away that you aren\'t on it.',
  'toestemming.oud_klassement': 'This group already had its leaderboard. You\'re on it, even if you say no.',
  'doelen.sjablonen': 'Pick a ready-made goal',
  'sjablonen.titel': 'Ready-made goals',
  'sjablonen.eyebrow': 'Templates',
  'sjablonen.zoek': 'Search for a goal',
  'sjablonen.zoek_hint': 'Search on a word from the title, the description, the minimum or the stretch goal.',
  'sjablonen.start_label': 'Start the goal {titel}',
  'sjablonen.streef': 'Target date {datum}',
  'sjablonen.geen_resultaat_titel': 'Nothing found',
  'sjablonen.geen_resultaat_tekst': 'No ready-made goal matches "{term}". Let the Goal Coach make a plan or fill in a goal yourself.',
  'sjablonen.naar_coach': 'Let the Goal Coach make a plan',
  'sjablonen.zelf': 'Rather fill it in myself',
  'sjablonen.wacht': 'Your profile is loading.',
  'sjablonen.uitleg': 'One tap creates an ordinary goal with three milestones and a first weekly goal. You can change everything afterwards.',
  'sjablonen.hardlopen_5k.titel': 'Run your first 5 kilometres',
  'sjablonen.hardlopen_5k.omschrijving': 'From the couch to a relaxed 5 kilometres, in small steps.',
  'sjablonen.hardlopen_5k.mijlpaal_1': 'Alternate walking and running for 20 minutes, three times a week',
  'sjablonen.hardlopen_5k.mijlpaal_2': 'Run 30 minutes without stopping, twice a week',
  'sjablonen.hardlopen_5k.mijlpaal_3': 'Finish a relaxed 5 kilometres',
  'sjablonen.hardlopen_5k.weekdoel': 'Go running three times a week',
  'sjablonen.hardlopen_5k.vloer': 'Move outside for 20 minutes once, at an easy pace',
  'sjablonen.hardlopen_5k.plafond': 'Run three times, at least 90 minutes in total',
  'sjablonen.groente_dagelijks.titel': 'Vegetables with every hot meal',
  'sjablonen.groente_dagelijks.omschrijving': 'A plate where vegetables have a fixed place.',
  'sjablonen.groente_dagelijks.mijlpaal_1': 'Eat one set vegetable every day for two weeks',
  'sjablonen.groente_dagelijks.mijlpaal_2': 'Try three new vegetable dishes',
  'sjablonen.groente_dagelijks.mijlpaal_3': 'Vegetables are on the plate at almost every hot meal',
  'sjablonen.groente_dagelijks.weekdoel': 'Vegetables with your hot meal',
  'sjablonen.groente_dagelijks.vloer': 'Vegetables with four hot meals',
  'sjablonen.groente_dagelijks.plafond': 'Vegetables with every hot meal',
  'sjablonen.slaapritme.titel': 'A steady sleep rhythm',
  'sjablonen.slaapritme.omschrijving': 'Go to bed and get up at about the same time every day.',
  'sjablonen.slaapritme.mijlpaal_1': 'A set wake-up time, seven days in a row',
  'sjablonen.slaapritme.mijlpaal_2': 'A screen-free wind-down of half an hour',
  'sjablonen.slaapritme.mijlpaal_3': 'Your bedtime varies by less than an hour',
  'sjablonen.slaapritme.weekdoel': 'Go to bed before midnight on four evenings',
  'sjablonen.slaapritme.vloer': 'Half an hour without screens before bed on two evenings',
  'sjablonen.slaapritme.plafond': 'Go to bed at your set time on all seven evenings',
  'sjablonen.meditatie.titel': 'A few minutes of quiet every day',
  'sjablonen.meditatie.omschrijving': 'A short, steady breathing space in your day.',
  'sjablonen.meditatie.mijlpaal_1': 'Sit for five minutes every day for a week',
  'sjablonen.meditatie.mijlpaal_2': 'Pick a fixed time of day for quiet',
  'sjablonen.meditatie.mijlpaal_3': 'Sit for ten minutes without distraction',
  'sjablonen.meditatie.weekdoel': 'Five minutes of quiet on three days',
  'sjablonen.meditatie.vloer': 'Five minutes of quiet on five days',
  'sjablonen.meditatie.plafond': 'Ten minutes of quiet on seven days',
  'sjablonen.schrijfgewoonte.titel': 'Write every week',
  'sjablonen.schrijfgewoonte.omschrijving': 'A writing habit you keep enjoying.',
  'sjablonen.schrijfgewoonte.mijlpaal_1': 'Write one page every week for four weeks',
  'sjablonen.schrijfgewoonte.mijlpaal_2': 'Finish one text of a few pages',
  'sjablonen.schrijfgewoonte.mijlpaal_3': 'Let someone read a text',
  'sjablonen.schrijfgewoonte.weekdoel': 'Write half a page once',
  'sjablonen.schrijfgewoonte.vloer': 'Write half a page twice',
  'sjablonen.schrijfgewoonte.plafond': 'Write a full page three times',
  'sjablonen.weekplanning.titel': 'A fixed weekly plan',
  'sjablonen.weekplanning.omschrijving': 'Choose your three most important things ahead of time, every week.',
  'sjablonen.weekplanning.mijlpaal_1': 'Plan on the same day for four weeks',
  'sjablonen.weekplanning.mijlpaal_2': 'Finish three planned things each week',
  'sjablonen.weekplanning.mijlpaal_3': 'Your planning fits in a quarter of an hour',
  'sjablonen.weekplanning.weekdoel': 'One planning moment of ten minutes',
  'sjablonen.weekplanning.vloer': 'One planning moment and two things finished',
  'sjablonen.weekplanning.plafond': 'One planning moment and three things finished',
  'sjablonen.vrienden_contact.titel': 'Regular time for friends',
  'sjablonen.vrienden_contact.omschrijving': 'Stay in touch with people who matter, without it becoming a chore.',
  'sjablonen.vrienden_contact.mijlpaal_1': 'Choose five people you want to keep talking to',
  'sjablonen.vrienden_contact.mijlpaal_2': 'A meetup or a call every two weeks',
  'sjablonen.vrienden_contact.mijlpaal_3': 'Do something together three times',
  'sjablonen.vrienden_contact.weekdoel': 'Send one message to someone',
  'sjablonen.vrienden_contact.vloer': 'Talk to or see two people',
  'sjablonen.vrienden_contact.plafond': 'Talk to or see four people, one of them in person',
  'sjablonen.boek_per_maand.titel': 'One book a month',
  'sjablonen.boek_per_maand.omschrijving': 'Read a little every day, until the book is finished.',
  'sjablonen.boek_per_maand.mijlpaal_1': 'Read ten pages every day for two weeks',
  'sjablonen.boek_per_maand.mijlpaal_2': 'Finish the first book',
  'sjablonen.boek_per_maand.mijlpaal_3': 'Three books in three months',
  'sjablonen.boek_per_maand.weekdoel': 'Read for twenty minutes twice',
  'sjablonen.boek_per_maand.vloer': 'Read for twenty minutes four times',
  'sjablonen.boek_per_maand.plafond': 'Read for twenty minutes six times',
  'sjablonen.nieuwe_taal.titel': 'Learn a new language',
  'sjablonen.nieuwe_taal.omschrijving': 'Enough words and sentences for a simple conversation.',
  'sjablonen.nieuwe_taal.mijlpaal_1': 'Know the first three hundred words',
  'sjablonen.nieuwe_taal.mijlpaal_2': 'Hold a first five-minute conversation',
  'sjablonen.nieuwe_taal.mijlpaal_3': 'Hold a simple conversation of fifteen minutes',
  'sjablonen.nieuwe_taal.weekdoel': 'Practise for ten minutes twice',
  'sjablonen.nieuwe_taal.vloer': 'Practise for ten minutes four times',
  'sjablonen.nieuwe_taal.plafond': 'Practise for ten minutes five times and speak aloud once',
  'sjablonen.eerste_klant.titel': 'Your first paying customer',
  'sjablonen.eerste_klant.omschrijving': 'From an idea to someone who wants to pay for your work.',
  'sjablonen.eerste_klant.mijlpaal_1': 'Write your offer in three sentences',
  'sjablonen.eerste_klant.mijlpaal_2': 'Talk to ten people about your offer',
  'sjablonen.eerste_klant.mijlpaal_3': 'Have the first job completed',
  'sjablonen.eerste_klant.weekdoel': 'Write your offer in three sentences',
  'sjablonen.eerste_klant.vloer': 'Talk to two people about your offer',
  'sjablonen.eerste_klant.plafond': 'Talk to five people about your offer',
  'sjablonen.project_afmaken.titel': 'Finish that one project',
  'sjablonen.project_afmaken.omschrijving': 'Get a project that has been half-done for too long finished.',
  'sjablonen.project_afmaken.mijlpaal_1': 'Put everything still to do in a list of ten steps',
  'sjablonen.project_afmaken.mijlpaal_2': 'Complete half of the steps',
  'sjablonen.project_afmaken.mijlpaal_3': 'Finish the project and show it',
  'sjablonen.project_afmaken.weekdoel': 'Complete one step from the list',
  'sjablonen.project_afmaken.vloer': 'Complete two steps from the list',
  'sjablonen.project_afmaken.plafond': 'Complete four steps from the list',
  'sjablonen.instrument_leren.titel': 'Learn to play an instrument',
  'sjablonen.instrument_leren.omschrijving': 'A first song you can play all the way through.',
  'sjablonen.instrument_leren.mijlpaal_1': 'Practise the basics three times a week',
  'sjablonen.instrument_leren.mijlpaal_2': 'Play a first song in parts',
  'sjablonen.instrument_leren.mijlpaal_3': 'Play a first song from start to finish',
  'sjablonen.instrument_leren.weekdoel': 'Practise for ten minutes twice',
  'sjablonen.instrument_leren.vloer': 'Practise for ten minutes three times',
  'sjablonen.instrument_leren.plafond': 'Practise for fifteen minutes four times',

  // Zelf een notitie of foto van één week delen (QS8-962).
  'delen.kop': 'Share with your group',
  'delen.uitleg': 'You share nothing by default. If you turn something on, the group sees it for 7 days, once your week is confirmed.',
  'delen.gevoelig': 'This goal is about your health or an addiction. Whatever you turn on here, the members of that group read and see.',
  'delen.meer_laden': 'Load more',
  'delen.met': 'With {groep}',
  'delen.notitie': 'Your note',
  'delen.foto': 'Your photo',
  'delen.notitie_label': 'Share your note with {groep}',
  'delen.foto_label': 'Share your photo with {groep}',
  'delen.eerst': 'Write a note or choose a photo to be able to share something.',
  'delen.niets': 'This week has no note or photo to share.',
  'delen.niet_bevestigd': 'To share with {groep}, first confirm on the goal page that {groep} may see it.',
  'delen.niet_bevestigd_met_reden':
    'This goal is about your health or an addiction. To share with {groep}, first confirm on the goal page that {groep} may see it.',
  'delen.geen_ja': '{groep} doesn\'t see more of you. To be able to share, turn that on in Settings, under Privacy and groups.',
  'delen.geen_groep': 'This goal isn\'t linked to a group you can share with.',
  'delen.terug': 'Turning it off works right away. You can\'t take back what someone has already seen.',
  'delen.open': 'Share with your group',
  'delen.dicht': 'Done',
  'delen.laden_mislukt': 'What you share couldn\'t be loaded.',
  'delen.opslaan_mislukt': 'Your choice to share wasn\'t saved. Try again.',
  'delen.vooraf_mislukt': 'Your week is submitted, but sharing didn\'t fully work. Check at this week what you share now.',
  'delen.blok_kop': 'Shared in this group',
  'delen.blok_uitleg': 'Notes and photos members chose to share, from the last 7 days.',
  'delen.blok_leeg': 'What you share together shows up here.',
  'delen.blok_mislukt': 'What was shared couldn\'t be loaded.',
  'delen.stop': 'Stop sharing',
  'delen.stop_label': 'Stop sharing {titel}',
  'delen.foto_beeld': 'Photo shared by {naam}',
  'delen.foto_laden': 'Loading photo',
  'delen.foto_weg': 'This photo is no longer available.',

  // Toestemming per lid (QS8-925). Elk punt hieronder hoort bij tekstversie 1; een nieuw oppervlak is een nieuwe versie.
  'toestemming.titel': 'Can this group see more of you?',
  'toestemming.titel_standaard': 'What this group will see of you',
  'toestemming.lijst_inleiding': 'The others in your group will see this. It arrives in the app step by step:',
  'toestemming.punt_week': 'From now on your group sees whether you have ticked off or submitted something this week, or not yet. What you did earlier this week doesn\'t count here.',
  'toestemming.punt_pauze': 'whether you have a breather, and whether a week pass was used. A week pass shows your group that you missed a week',
  'toestemming.punt_reeks': 'your streak, also when it drops, and your level and XP. Those count all your goals, including goals this group can\'t see. Team goals from your work don\'t count there',
  'toestemming.punt_doel': 'the title, minimum and stretch goal of the goals you link to this group',
  'toestemming.punt_dagzet': 'a new Daily Move of yours',
  'toestemming.punt_klassement': 'your points on the leaderboard, if the group has one',
  'toestemming.punt_porren': 'and they can give you a nudge',
  'toestemming.afleiden': 'The group sees someone who doesn\'t share this no differently than now. In an open group, only the hero who turned up after three quiet days disappears. After a while others may still guess that you don\'t share it.',
  'toestemming.niet': 'The group sees your notes and photos only while a week is waiting for a verdict, or when you share one yourself. Your personal point total always stays yours.',
  'toestemming.dagzet_terug': 'If you say yes again later, the group also sees the Daily Moves from the last seven days that you shared with it before.',
  'toestemming.vraag_uitleg': 'If you say no, the group sees nothing extra. In an open group it also no longer sees which hero turned up after three quiet days. The group isn\'t told what you answered. You can withdraw at any time in Settings, under Privacy and groups.',
  'toestemming.standaard_uitleg': 'This comes with this group, on top of the choice above. If you don\'t want it, turn it off in Settings, under Privacy and groups.',
  'toestemming.standaard_missen_ruim': 'Missing a week costs a point and nothing else. Your group will see whether you have done something this week, where your streak stands, and whether a week pass was used after a missed week.',
  'toestemming.ja': 'Yes, they can',
  'toestemming.nee': 'No, keep it as it is',
  'toestemming.instelling_titel': 'What your groups see of you',
  'toestemming.instelling_uitleg': 'For each group you choose whether it sees more of you. What someone has already seen can\'t be taken back. If you turn it off and on again later, your place on the leaderboard starts over.',
  'toestemming.instelling_leeg': 'You aren\'t in a group where you can choose this yet.',
  'toestemming.stand_ja': 'This group sees more of you',
  'toestemming.stand_nee': 'This group doesn\'t see more of you',
  'toestemming.stand_open': 'Not answered yet. The group doesn\'t see more of you.',
  'toestemming.schakel': 'Show more to {groep}',
  'toestemming.laden_mislukt': 'Your choices couldn\'t be loaded.',
  'toestemming.opslaan_mislukt': 'Your answer wasn\'t saved. Try again.',
  'toestemming.te_vaak': 'You have switched this too often today. You can again tomorrow.',
  'toestemming.niet_hier': 'That isn\'t possible in this group.',
  'zichtbaarheid.beschermd_uitleg_ruim': 'The group sees the title and progress of what you link, your submitted and confirmed weeks and your current streak. It also sees whether you have done something this week, whether you have a breather, whether a week pass was used after a missed week and whether your streak drops; the group does see a streak that stands at zero. It sees your level and XP too. The app sends no message about a missed week. If the group has a leaderboard, everyone sees the points you earned in this group from the moment you share this, never your personal total.',
  'koppel.uitleg_beschermd_ruim': 'Until you link something, nobody here sees what you\'re working on. Linking shares the title, minimum and stretch goal, your milestone progress, your submitted and confirmed weeks, whether you have ticked off or submitted something this week, whether you have a breather, whether a week pass was used after a missed week, and your current streak. The group does see a streak that stands at zero. It then sees your level and XP too. If the group has a leaderboard, the points you earn in this group are on it for as long as you share this. Your notes and photos only while a week is waiting for a verdict, or when you share one yourself. Not your personal total. You can always undo it.',

  // De sociale lus (QS8-1065): K07, K48 en K35.
  'zin_terug.label': 'One line back (optional)',
  'zin_terug.voorbeeld': 'Nice work on those three mornings!',
  'zin_terug.teller': '{aantal} of {max}',
  'zin_terug.te_lang': 'At most {max} characters.',
  'zin_terug.gezien': 'Confirmed. {naam} sees it right away.',
  'bevestigd.titel': 'Your week is confirmed',
  'bevestigd.door': '{naam} confirmed your week. It counts.',
  'zin_melden.knop': 'Report this line',
  'zin_melden.knop_label': 'Report the line from {naam}',
  'zin_melden.uitleg': 'An admin of your group reads this line. If there\'s nobody else who can review it, it reaches us. Only you can report this line, so whoever reviews it knows the report came from you. The writer never sees that you did this.',
  'zin_melden.toelichting_hint': 'Optional. Whoever reviews the report reads what you write here.',
  'zin_melden.gemeld': 'Your report is in. You won\'t see this line again, and the writer never sees that you did this.',
  'zin_melden.ook_blokkeren': 'Block them too?',
  'zin_melden.niet_nu': 'Not now',
  'feedback.titel': 'Feedback',
  'feedback.ingang': 'Give feedback',
  'feedback.uitleg': 'What doesn\'t work, or what are you missing? Don\'t expect a reply.',
  'feedback.veld': 'Your feedback',
  'feedback.teller': '{aantal} of {max}',
  'feedback.versturen': 'Send',
  'feedback.verstuurd': 'Thanks, your feedback has been sent.',
  'feedback.leeg': 'Write something first.',
  'feedback.te_lang': 'At most {max} characters.',
  'feedback.limiet': 'You\'ve sent enough feedback for today. You can send more tomorrow.',
  'feedback.mislukt': 'Sending failed. Try again.',
  'feedback.lijst_titel': 'Submitted feedback',
  'feedback.bekijken': 'View submitted feedback',
  'groepslijst.nieuw_in_chat': 'New in chat',
  'groepslijst.applaus': 'Applause for you',

  // QS8-1065 (K39): uitnodigen vanaf een profiel (0442).
  'groepsuitnodiging.knop': 'Invite to a group',
  'groepsuitnodiging.verstuur': 'Invite',
  'groepsuitnodiging.verstuur_voor': 'Invite to {groep}',
  'groepsuitnodiging.sluiten': 'Close',
  'groepsuitnodiging.verstuurd': 'Your invitation has been sent.',
  'groepsuitnodiging.leeg_titel': 'No group to invite them to',
  'groepsuitnodiging.leeg_tekst': 'You can only invite from a protected group you\'re an admin of, never from a team group. A group that is full, or that this person is already in, isn\'t listed. You can\'t invite someone who isn\'t findable.',
  'groepsuitnodiging.jezelf': 'You can\'t invite yourself.',
  'groepsuitnodiging.groep_kan_niet': 'You can\'t invite from this group right now. That only works from a protected group you\'re an admin of, not from a team group, and not when the invite link has been withdrawn.',
  'groepsuitnodiging.niet_beschikbaar': 'You can\'t invite this person right now.',
  'groepsuitnodiging.al_lid': 'This person is already in the group.',
  'groepsuitnodiging.verwijderd_lid': 'This person was removed from the group and can\'t be invited again.',
  'groepsuitnodiging.goedkeuring_uit': 'Turn on buddy confirmation in this group first. A group with strangers always needs it.',
  'groepsuitnodiging.eerst_bevestigen': 'Confirm first: this invitation fixes the group as it is.',
  'groepsuitnodiging.daglimiet': 'You have already sent five invitations today. You can do it again in 24 hours.',
  'groepsuitnodiging.versturen_mislukt': 'Sending didn\'t work. Please try again in a moment.',
  'groepsuitnodiging.inbox_titel': 'Invitations for you',
  'groepsuitnodiging.inbox_leeg_titel': 'No invitations',
  'groepsuitnodiging.inbox_leeg_tekst': 'Nothing is waiting.',
  'groepsuitnodiging.van': 'From {naam}',
  'groepsuitnodiging.ja': 'Join',
  'groepsuitnodiging.nee': 'No, thanks',
  'groepsuitnodiging.ja_voor': 'Join {groep}',
  'groepsuitnodiging.nee_voor': 'Say no to {groep}',
  'groepsuitnodiging.niet_meer_geldig': 'This invitation is no longer valid.',
  'groepsuitnodiging.te_vaak_geprobeerd': 'You have tried to join too often today. You can try again in 24 hours.',
  'groepsuitnodiging.kan_niet_meedoen': 'You can\'t join with this invitation right now.',
  'groepsuitnodiging.zelf_verwijderd': 'You were removed from this group before and can\'t join again.',
  'groepsuitnodiging.antwoord_mislukt': 'Answering didn\'t work. Please try again in a moment.',
  'bevestiging.uitnodigen_legt_vast.titel': 'Invite and fix this group?',
  'bevestiging.uitnodigen_legt_vast.uitleg': 'After this the group is fixed as a group with strangers: it can no longer be opened, the leaderboard goes off and can\'t be turned on again, and the extra things members show (XP, week pass, breather) fall back to protected. This also applies if the other person says no.',
  'bevestiging.uitnodigen_legt_vast.knop': 'Yes, invite',
  'zichtbaarheid.met_onbekenden': 'This group can\'t be opened: it may contain people who don\'t know each other.',

  // QS8-1062 Vandaag
  'vandaag.zone_nu': 'Do now',
  'vandaag.zone_week': 'Your week',
  'vandaag.zone_meer': 'More',
  'vandaag.meer_open': 'Show more',
  'vandaag.meer_dicht': 'Hide more',
  'vandaag.meer_leeg': 'Your hero, achievements and witness entries will show up here.',
  'vandaag.huddle_kop': 'Huddle day at {groep}',
  'vandaag.huddle_zin': 'Three questions, two minutes. Whoever starts makes it easier for the rest.',
  'vandaag.huddle_knop': 'Go to the weekly wrap-up',
  'duwtje.vloer_genoeg': 'Your minimum is enough today.',
  'duwtje.dagen_over_een': '{n} day left in your week. One move counts.',
  'duwtje.dagen_over_meer': '{n} days left in your week. One move counts.',
  'duwtje.klein_beginnen': 'Starting small is still starting.',
  'duwtje.tien_minuten': 'Ten minutes today is already a step.',
  'duwtje.een_ding': 'You don\'t have to do everything. Pick one thing.',
};
