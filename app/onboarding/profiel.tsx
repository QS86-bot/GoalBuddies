import { useState } from 'react';

import {
  AVATAR_MAX_BYTES,
  rondOnboardingAf,
  updateProfiel,
  type Profiel,
  useProfiel,
  userClock,
  useSession,
  zetWeekStartdag,
} from '@/modules/auth';
import { useAvatarKeuze } from '@/modules/auth/react';
import { herinneringStandaard } from '@/modules/notifications';
import { t } from '@/shared/i18n';
import { toonNaam } from '@/shared/naam';
import { afrondenMetInstap } from '@/schermen/onboarding';
import { Stijltegels } from '@/schermen/uiterlijk';
import { apparaatTijdzone, type Weekday } from '@/shared/time';
import {
  AsyncView,
  AvatarKeuze,
  Body,
  Button,
  Caption,
  Card,
  Choice,
  Field,
  Screen,
  WeekStartKeuze,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Het profiel bij de onboarding — QS8-27, QS8-28, QS8-29 en QS8-30 samen.
 *
 * Eén scherm en geen vier stappen: dit zijn allemaal kleine keuzes met een goede
 * standaard, en vier keer "Verder" tikken is precies de trechter waar mensen op
 * afhaken.
 */
/**
 * Wacht tot het profiel bekend is, en laat het formulier daarna pas monteren.
 *
 * ⚠️ **Zonder deze wacht kon dit scherm de week-startdag terugzetten.** De
 *    `useState`-initialisatoren hieronder draaien één keer, bij de eerste
 *    render, en er is geen effect dat ze bijstelt. Rendert het formulier terwijl
 *    het profiel nog onbekend is, dan staan ze op hun standaardwaarden — en
 *    schrijft "Bewaren" `week_start_day = 1` en `tz = apparaatTijdzone()` over
 *    wat er stond. `display_name: ''` werd nog door `profielSchema`
 *    tegengehouden, de rest niet.
 *
 * ⚠️ **Sinds QS8-213 schrijft dit scherm minder velden, en dat is geen vervanging
 *    van deze wacht.** De twee die overblijven zijn precies de twee waar de
 *    initialisatoren toe doen.
 *
 * ⚠️ Dat is klok 1 van domeinregel 1, stilzwijgend verzet. Het pad ernaartoe is
 *    niet exotisch: `Routewacht` stuurde bij een mislukte profielophaling naar
 *    de onboarding (gedicht in dezelfde wijziging), en op web is elke diepe
 *    route rechtstreeks op te vragen — `scripts/deploy-web.mjs` schrijft daar
 *    juist een `.htaccess` voor.
 *
 * ⚠️ Een buitenste component en geen `if` in het formulier: alleen zo mónteren
 *    de initialisatoren pas als het profiel er is. Een vroege `return` in
 *    hetzelfde component zou de hooks-volgorde breken.
 */
export default function OnboardingProfiel() {
  useVolgTaal();
  const { profiel, loading, error, herlaad } = useProfiel();

  return (
    <AsyncView
      loading={loading}
      error={error}
      data={profiel ?? undefined}
      isEmpty={() => false}
      onRetry={herlaad}
      empty={{ symbool: 'onbekend', title: t('onboarding.profiel_leeg_titel'), body: t('onboarding.profiel_leeg_tekst') }}
    >
      {() => <OnboardingProfielFormulier />}
    </AsyncView>
  );
}

function OnboardingProfielFormulier() {
  const { userId } = useSession();
  const { profiel, zetProfiel, zetAfgerondProfiel } = useProfiel();

  const [naam, setNaam] = useState(profiel?.display_name ?? '');
  // ⚠️⚠️ **Geen `useState` en niet uit `profiel`, en dat is een gemeten
  //    bevinding uit de security-review van QS8-472.** Dit stond als
  //    `useState(profiel?.tz ?? apparaatTijdzone())`, en dat bevriest de zone bij
  //    de eerste render. 📏 Het gevolg: `profiles.tz` draagt bij een vers account
  //    de kolomstandaard `Europe/Amsterdam` (migratie 0001). `Tijdzonewacht`
  //    schrijft daar de échte zone overheen en onthoudt dat hij dat gedaan heeft;
  //    dit formulier schrijft seconden later de bevroren standaard terug, en de
  //    wacht probeert het die sessie niet meer. Een gebruiker in Tokio rondde zijn
  //    onboarding dus af in Amsterdam — en `zetWeekStartdag()` hieronder rekent
  //    zijn éérste cyclusgrens in díé zone uit.
  //
  //    Nu lezen beide schrijvers uit dezelfde bron. Ze kunnen elkaar nog steeds
  //    overschrijven, maar niet meer met een andere waarde.
  const tz = apparaatTijdzone();
  const [weekStart, setWeekStart] = useState<Weekday>((profiel?.week_start_day ?? 1) as Weekday);
  const [eigenDoel, setEigenDoel] = useState(profiel?.wants_own_goal ?? true);

  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar() {
    if (!userId) return;
    setBezig(true);
    setFout(null);

    // ⚠️ **Alleen wat dit scherm de gebruiker daadwerkelijk vraagt.** Elk veld
    //    dat hier met een vaste waarde in staat, is een veld dat iemand met een
    //    bestaand profiel kwijtraakt zodra hij hier per ongeluk belandt — en dat
    //    pad is niet exotisch, zie de kop van dit bestand.
    //    `share_moves_by_default: false` stond hier als zo'n constante. Nagemeten
    //    op 03-09: die kolom heeft geen enkele lezer en had hier zijn laatste
    //    schrijver, en de kolomstandaard is toch al `false`. Weghalen redt dus
    //    geen voorkeur — het haalt de vórm weg waarmee er ooit wél een kwijtraakt.
    //
    // ⚠️ De herinnering komt uit `herinneringStandaard()` en niet uit drie
    //    velden op dit scherm: die vraag hoort niet bij iemand die de app nog
    //    niet kent. Dat is óók de plek waar "uit is uit" bewaakt wordt — voor wie
    //    de onboarding al gehad heeft, geeft die functie niets terug.
    //    `tests/beloftes/onboarding-schrijft-niets-over.test.ts` houdt deze lijst
    //    kort.
    const uitkomst = await updateProfiel(userId, {
      display_name: naam,
      tz,
      ...herinneringStandaard({ onboarded_at: profiel?.onboarded_at ?? null }),
    });

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    // ⚠️ **De week-startdag gaat apart, want de kolom is sinds migratie 0139
    //    voor de client niet meer schrijfbaar.** Dat pad zet de dag én verhuist
    //    lopende `todo`-weekdoelen mee; hier is dat laatste per definitie een
    //    no-op, want een gebruiker die de onboarding doet heeft er nog geen.
    //
    //    De klok komt uit het net geschreven profiel, zodat de tijdzone die de
    //    gebruiker hierboven koos meteen meetelt bij het uitrekenen van de
    //    cyclus — met de oude zone zou de grens er in de verkeerde tijdzone
    //    liggen.
    const dag = await zetWeekStartdag(userId, userClock(uitkomst.profiel), weekStart);
    if (!dag.ok) {
      setFout(dag.melding);
      setBezig(false);
      return;
    }

    // Afronden is een tweede schrijfactie, met opzet. Wie halverwege wegklikt,
    // komt de volgende keer gewoon weer hier terecht in plaats van in een app
    // waarvan de helft nog niet is ingevuld.
    const afgerond = await rondOnboardingAf(userId, eigenDoel);
    if (!afgerond.ok) {
      setFout(afgerond.melding);
      setBezig(false);
      return;
    }

    // ⚠️ **Na Klaar komt het eerste doel** (`/doel/plan`), of een meegenomen
    //    proefplan (`/doel/proefplan`); wie komt helpen of via een instap komt, niet.
    //    K04 (QS8-1063) vervangt hier A56. De vragenlijst is geen stap meer in de onboarding maar een kaart
    //    op Vandaag. De onboarding is op dit punt al afgerond: wie daarna wegklikt,
    //    belandt in een werkende app en niet opnieuw in de onboarding.
    //
    // ⚠️⚠️ **Dit scherm navigeert hier niet zelf, en dat is de reparatie van
    //    QS8-793.** Hier stond `zetProfiel()` gevolgd door een `router.replace()`.
    //    📏 Op de web-export kwam die navigatie één render ná het profiel binnen; in
    //    die render zag de routewacht een afgerond profiel op `/onboarding/profiel`
    //    en stuurde naar `/`, en die replace won, 3 van 3 keer.
    //    `zetAfgerondProfiel()` zet profiel en bestemming in één batch en de wacht stuurt
    //    zelf door. Eén navigator. `src/modules/auth/routewacht-afronden.test.ts`
    //    rendert die naad.
    //
    // ⚠️ Wie via een uitnodiging of werkcode instapt, gaat eerst naar zijn groep of
    //    het lid-worden-scherm (QS8-805). Daarom eerst de instap lezen en dan pas het
    //    profiel zetten; `afrondenMetInstap()` legt uit waarom die volgorde de race
    //    voorkomt.
    await afrondenMetInstap(afgerond.profiel, zetAfgerondProfiel);
  }

  return (
    <Screen title={t('onboarding.profiel_titel')} terug={{ naar: '/onboarding/uitleg' }}>
      {/* ⚠️ Zonder microfoon en zonder avatar ernaast (K14, QS8-1063): de foto staat in de kaart hieronder. */}
      <Card>
        <Field
          label={t('onboarding.naam')}
          hint={t('onboarding.naam_hint')}
          value={naam}
          onChangeText={setNaam}
          autoCapitalize="words"
          autoComplete="name"
          placeholder={t('onboarding.naam_plaatshouder')}
          zonderSpraak
        />
      </Card>

      {/*
        ⚠️ **Hier én op het profieltabblad, en overslaanbaar.** Een foto vragen
           vóór iemand de app kent is een drempel in precies de trechter die
           QS8-200 wil inkorten, dus er is geen verplichting en geen eigen stap —
           de kaart staat er gewoon bij. Tot QS8-196 kon het hier helemaal niet.
      */}
      {profiel === null ? null : <Avatarkaart profiel={profiel} onGewijzigd={zetProfiel} />}

      <Card>
        <WeekStartKeuze waarde={weekStart} onKies={setWeekStart} />
      </Card>

      {/* Het uiterlijk kies je hier (K17, QS8-1063). Het geldt direct en staat los van de knop onderaan en van `updateProfiel()`. */}
      <Card>
        <Stijltegels />
      </Card>

      {/*
        ⚠️ **De tijdzone is een regel tekst en geen veld** — QS8-213, en sinds
           QS8-472 is er ook geen weg meer naar een veld. Hij komt uit het
           apparaat (`apparaatTijdzone()` leest
           `Intl.DateTimeFormat().resolvedOptions().timeZone`) en `Tijdzonewacht`
           in `app/_layout.tsx` houdt hem daar gelijk aan.

        ⚠️⚠️ **Hier stond een "Klopt niet"-knop met `TijdzoneKeuze` eronder, en
           die is weg.** Dat is een besluit met een prijs en geen opruiming: wie
           in Lissabon woont met zijn telefoon op Amsterdam kan dat nergens meer
           rechtzetten. Quinten heeft dat op 14-09-2026 zo besloten; de afweging
           staat in
           `docs/decisions/2026-09-14-de-tijdzone-komt-uit-het-apparaat.md`.
      */}
      <Card>
        <Body>{t('onboarding.tijdzone_van_telefoon', { zone: tz })}</Body>
      </Card>

      <Card nested>
        <Choice
          label={t('onboarding.waarvoor')}
          hint={t('onboarding.waarvoor_hint')}
          opties={[
            { waarde: 'eigen', label: t('onboarding.zelf_doel') },
            { waarde: 'buddy', label: t('onboarding.kom_helpen') },
          ]}
          waarde={eigenDoel ? 'eigen' : 'buddy'}
          onKies={(v) => setEigenDoel(v === 'eigen')}
        />
      </Card>

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      <Button symbool="check" variant="primair" block busy={bezig} onPress={() => void bewaar()}>
        {t('onboarding.klaar')}
      </Button>
    </Screen>
  );
}

/**
 * De twee helften aan elkaar — QS8-196.
 *
 * ⚠️ Dezelfde vier regels als op het profieltabblad, en dat is hier de bedoeling:
 *    de knop staat in `shared/ui` en het werk in `useAvatarKeuze()`, dus er zit
 *    niets in dit stukje dat tussen de twee schermen uit elkaar kan lopen.
 */
function Avatarkaart({
  profiel,
  onGewijzigd,
}: {
  readonly profiel: Profiel;
  readonly onGewijzigd: (profiel: Profiel) => void;
}) {
  const keuze = useAvatarKeuze(profiel, onGewijzigd);

  return (
    <AvatarKeuze
      naam={toonNaam(profiel.display_name)}
      avatarUrl={profiel.avatar_url}
      maxBytes={AVATAR_MAX_BYTES}
      bezig={keuze.bezig}
      fout={keuze.fout}
      onKies={() => void keuze.kies()}
      onWeghalen={() => void keuze.weghalen()}
    />
  );
}
