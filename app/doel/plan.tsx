import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  aiFoutmelding,
  fetchJob,
  onvolledigMelding,
  pasPlanToe,
  planUit,
  rijenUitPlan,
  startAlsHijWacht,
  vraagPlan,
  type VoorstelPlan,
} from '@/modules/ai';
import { useProfiel, useSession, userClock } from '@/modules/auth';
import { categorieLabels, naarNieuwDoel, naEenNieuwDoel, type GevoeligAntwoord } from '@/modules/goals';
import { opmaaktaal, t } from '@/shared/i18n';
import { addDays, localDateIn, now, toonDatum, type Weekday } from '@/shared/time';
import {
  Body,
  Button,
  Caption,
  Card,
  DatumKeuze,
  Field,
  Screen,
  Subheading,
  useTerug,
  Wachtbalk,
  Sectie,
  Toelichting,
  Knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';
import { AiToestemming, eersteOntbrekendeStap } from '@/schermen/doel';
import { GevoeligKeuzeVeld, type GevoeligKeuze } from '@/schermen/doel/GevoeligheidsVraag';
import { MetProfiel } from '@/schermen/profiel';
import type { AiToestemming as Toestemming } from '@/shared/aitoestemming';

/**
 * Een doel uit één zin — QS8-201, de kern van epic QS8-200.
 *
 * ⚠️ **Twee velden en één knop, en dat is de hele bedoeling.** Het oude pad
 *    (`/doel/nieuw` → `/doel/[id]` → coach → weekdoelen) kostte negentien
 *    invoervelden en twee AI-rondes voordat er iets bruikbaars stond. Uit de
 *    doorloop van 30-08: dat is geen wauw, dat is een formulier.
 *
 * ⚠️ **`/doel/nieuw` blijft bestaan als "ik doe het liever zelf".** Onwrikbare
 *    regel 16 en acceptatiecriterium 5 van QS8-38: valt de AI uit, dan staat er
 *    een knop naar het handmatige formulier en niet alleen een foutmelding — met
 *    de zin en de datum al ingevuld, zodat de gebruiker niet opnieuw begint.
 *
 * ⚠️ **Eerst de vraag, dan pas de AI — QS8-965, besluit h16 (a) van Quinten.** Zonder antwoord is er geen knop die de
 *    zin verstuurt. Bij ja staat er in plaats van die knop een toestemming met een eigen knop. "Liever niet" telt als
 *    een gewoon doel (QS8-1007). De Edge Function toetst het nog een keer.
 */

type Stand =
  | { fase: 'invoer' }
  | { fase: 'bezig' }
  | { fase: 'klaar'; plan: VoorstelPlan; antwoord: GevoeligAntwoord }
  | { fase: 'mislukt'; melding: string };

export default function PlanUitEenZin() {
  useVolgTaal();
  const router = useRouter();
  const terug = useTerug('/doelen');
  const { userId } = useSession();
  const { profiel } = useProfiel();

  const [zin, setZin] = useState('');
  const [datum, setDatum] = useState('');
  const [gevoelig, setGevoelig] = useState<GevoeligKeuze>('');
  const [stand, setStand] = useState<Stand>({ fase: 'invoer' });
  const [bevestigen, setBevestigen] = useState(false);

  // ⚠️ Dezelfde vangrail als in `app/doel/coach/[id].tsx`: het scherm kan weg
  //    zijn terwijl de lus nog draait, en dan zet `setStand` op een component
  //    die niet meer bestaat.
  const levend = useRef(true);
  useEffect(() => {
    levend.current = true;
    return () => {
      levend.current = false;
    };
  }, []);

  const kijk = useCallback(async (jobId: string, antwoord: GevoeligAntwoord) => {
    // ⚠️ Een bovengrens en geen `while (true)` — zelfde reden als bij de coach:
    //    zonder grens blijft dit scherm bij een vastgelopen job eeuwig ophalen,
    //    en op een gratis tier is dat een rekening.
    for (let ronde = 0; ronde < 60; ronde += 1) {
      await new Promise((klaar) => setTimeout(klaar, 2000));
      if (!levend.current) return;

      const job = await fetchJob(jobId);
      if (job === null) continue;

      if (job.status === 'done') {
        const plan = planUit(job.output);
        setStand(
          plan === null
            ? { fase: 'mislukt', melding: t('plan.geen_plan') }
            : { fase: 'klaar', plan, antwoord },
        );
        return;
      }

      if (job.status === 'failed') {
        setStand({ fase: 'mislukt', melding: aiFoutmelding(job.error) });
        return;
      }
    }

    setStand({ fase: 'mislukt', melding: t('coach.te_lang') });
  }, []);

  // ⚠️ Het antwoord reist met de aanvraag mee: wie tijdens het wachten in de zin typt, wist `gevoelig`, maar het plan
  //    hoort bij de verzonden zin en dus bij het antwoord van toen (QS8-1007).
  async function vraag(toestemming: Toestemming) {
    if (gevoelig === '') return;
    setStand({ fase: 'bezig' });

    const aanvraag = await vraagPlan(zin.trim(), datum.trim(), toestemming);
    if (!aanvraag.ok) {
      setStand({ fase: 'mislukt', melding: aanvraag.melding });
      return;
    }

    // ⚠️ Aanzetten en dan pas kijken, en de uitkomst hiervan wordt niet
    //    afgewacht — `kijk()` onderscheidt `done` van `failed` zelf. Zelfde
    //    volgorde als in het coachscherm.
    await startAlsHijWacht(aanvraag.waarde);
    void kijk(aanvraag.waarde.jobId, gevoelig);
  }

  /**
   * De handmatige route, met mee wat er al getypt is.
   *
   * ⚠️ Stond twee keer uitgeschreven zodra QS8-208 er een uitweg tijdens het
   *    wachten bij zette. Twee kopieën van dezelfde URL is twee plekken waar de
   *    parameters uit de pas kunnen lopen, en dan verliest de gebruiker precies
   *    de zin die hij niet nog een keer wil typen.
   *
   * ⚠️ `/doel/nieuw` las ze tot QS8-946 niet. `naarNieuwDoel()` staat daarom naast
   *    zijn lezer in `doelvoorzet.ts`.
   */
  function zelfInvullen() {
    router.push(naarNieuwDoel({ titel: zin, datum }));
  }

  async function bevestig(plan: VoorstelPlan, antwoord: GevoeligAntwoord) {
    if (!userId || !profiel) return;
    setBevestigen(true);

    const uitkomst = await pasPlanToe(
      userId,
      rijenUitPlan(plan, datum.trim()),
      userClock(profiel),
      antwoord,
    );

    setBevestigen(false);

    if (!uitkomst.ok) {
      setStand({ fase: 'mislukt', melding: uitkomst.melding });
      return;
    }

    // ⚠️ **Naar het doel en niet naar de uitnodigingsstap bij een half plan.**
    //    Is er iets niet geland, dan moet de gebruiker eerst kunnen zien wát —
    //    om een buddy vragen bovenop een half plan is het verkeerde op het
    //    verkeerde moment. `naEenNieuwDoel()` draagt die keuze sinds QS8-229, in
    //    plaats van een ternary hier.
    const klacht = onvolledigMelding(uitkomst.waarde);
    // ⚠️ Is het antwoord niet bewaard, dan naar het doel, net als `/doel/nieuw`: daar wordt het opnieuw gevraagd.
    router.replace(naEenNieuwDoel(uitkomst.waarde.goalId, klacht === null && uitkomst.waarde.antwoordBewaard));
  }

  // ⚠️ De gezondheidsvraag telt hier niet mee: met "ja" vraagt `AiToestemming` zelf, en die kent `magVragen`.
  const ontbreekt = eersteOntbrekendeStap(zin, datum, gevoelig);
  const magVragen = (ontbreekt === null || ontbreekt === 'gevoelig.kies_eerst') && stand.fase !== 'bezig';

  return (
    <Screen title={t('plan.titel')} eyebrow={t('plan.eyebrow')} terug={{ naar: '/doelen' }}>
      <MetProfiel>
        {stand.fase === 'klaar' ? (
          <PlanVoorstel
            plan={stand.plan}
            bezig={bevestigen}
            opnieuw={() => setStand({ fase: 'invoer' })}
            bevestig={() => void bevestig(stand.plan, stand.antwoord)}
          />
        ) : (
          <>
            <Card>
              <Field
                label={t('plan.wat')}
                hint={t('plan.wat_hint')}
                value={zin}
                onChangeText={(nieuw) => {
                  setZin(nieuw);
                  // ⚠️ Het antwoord ging over de vorige zin. Een "nee" bij "marathon lopen" is geen "nee" bij wat
                  //    er daarna getypt wordt.
                  setGevoelig('');
                }}
                placeholder={t('plan.wat_voorbeeld')}
                multiline
                numberOfLines={2}
              />

              {/* ⚠️ Zie `app/doel/nieuw.tsx`: kalender, morgen als ondergrens. */}
              {profiel === null ? null : (
                <DatumKeuze
                  label={t('plan.wanneer')}
                  hint={t('plan.wanneer_hint')}
                  waarde={datum}
                  onKies={setDatum}
                  startDag={profiel.week_start_day as Weekday}
                  vandaag={localDateIn(profiel.tz, now())}
                  min={addDays(localDateIn(profiel.tz, now()), 1)}
                />
              )}
            </Card>

            <Card>
              <GevoeligKeuzeVeld waarde={gevoelig} onKies={setGevoelig} disabled={stand.fase === 'bezig'} />
            </Card>

            {gevoelig === 'ja' ? (
              <AiToestemming
                teksten={{
                  kop: t('plan.toestemming_kop'),
                  uitleg: [t('plan.toestemming_tekst'), t('plan.toestemming_grens'), t('plan.toestemming_zonder')],
                  ja: t('plan.toestemming_ja'),
                  nee: t('plan.toestemming_nee'),
                }}
                magVragen={magVragen}
                bezig={stand.fase === 'bezig'}
                onToestemming={() => void vraag('gevoelig_met_toestemming')}
                onZelf={zelfInvullen}
              />
            ) : null}

            {/*
              ⚠️ **Ook dit scherm wacht twintig seconden, en het stond niet in
                 QS8-208.** Het issue noemt de Doelcoach en het weekdoelenscherm;
                 `tests/beloftes/wachten-op-de-coach.test.ts` leidt zijn lijst af
                 uit wie `fetchJob()` aanroept en vond er dus drie. Dat is precies
                 waarom die lijst niet uit twee bestandsnamen bestaat.
            */}
            {stand.fase === 'bezig' ? (
              <Card nested>
                <Wachtbalk
                  stappen={[
                    t('wachten.stap_zin_lezen'),
                    t('wachten.stap_doel_bedenken'),
                    t('wachten.stap_nalopen'),
                  ]}
                  uitweg={
                    <>
                      <Button variant="stil" block onPress={zelfInvullen}>
                        {t('wachten.liever_zelf')}
                      </Button>
                      <Toelichting onderwerp={t('wachten.liever_zelf')} tekst={t('wachten.liever_zelf_uitleg')} />
                    </>
                  }
                />
              </Card>
            ) : null}

            {stand.fase === 'mislukt' ? (
              <Card nested>
                <Caption danger>{stand.melding}</Caption>
                <Toelichting onderwerp={t('plan.zelf_invullen')} tekst={t('plan.terugval_uitleg')} />
                <Button variant="secundair" block onPress={zelfInvullen}>
                  {t('plan.zelf_invullen')}
                </Button>
              </Card>
            ) : null}

            {/* ⚠️ Een uitgeschakelde knop zegt waarom (QS8-1061, punt 9): de eerste stap die nog ontbreekt. */}
            {ontbreekt === null || stand.fase === 'bezig' ? null : <Caption>{t(ontbreekt)}</Caption>}

            {gevoelig === 'ja' ? null : (
              <Button symbool="format-list-checks"
                variant="primair"
                block
                busy={stand.fase === 'bezig'}
                disabled={!magVragen || gevoelig === ''}
                onPress={() => void vraag('niet_gevoelig')}
              >
                {t('plan.maak')}
              </Button>
            )}
            <Button symbool="close" variant="stil" block onPress={terug}>
              {t('plan.annuleren')}
            </Button>
          </>
        )}
      </MetProfiel>
    </Screen>
  );
}

/**
 * Het voorstel als één geheel: dit is je doel, dit zijn je stappen, dit doe je
 * deze week.
 *
 * ⚠️ **De haalbaarheidstegenspraak staat bovenaan en niet onderaan.** Een
 *    waarschuwing onder zes mijlpalen leest niemand, en dan is de tegenspraak
 *    een formaliteit geweest.
 */
function PlanVoorstel({
  plan,
  bezig,
  opnieuw,
  bevestig,
}: {
  plan: VoorstelPlan;
  bezig: boolean;
  opnieuw: () => void;
  bevestig: () => void;
}) {
  return (
    <>
      {plan.haalbaarheid === null ? null : (
        <Card nested>
          <Subheading>{t('plan.haalbaarheid')}</Subheading>
          <Body>{plan.haalbaarheid}</Body>
        </Card>
      )}

      <Card>
        <Subheading>{plan.title}</Subheading>
        <Caption>{categorieLabels()[plan.category]}</Caption>
        {plan.identity_statement === null ? null : <Body>{plan.identity_statement}</Body>}
      </Card>

      <Card>
        <Sectie kop={t('plan.stappen')}>
          {plan.milestones.length === 0 ? (
            <Body muted>{t('plan.geen_stappen')}</Body>
          ) : (
            plan.milestones.map((m, i) => (
              <Body key={`${i}-${m.title}`}>
                {/*
                  ⚠️ **Twee dingen tegelijk, en het tweede was ontglipt.** Het
                     gedachtestreepje moest eruit (QS8-218), en de datum ernaast
                     stond hier nog als kale ISO-waarde — QS8-221 vond hem niet,
                     want die zoekt naar sleutels met een `{datum}` erin en dit is
                     een sjabloonstring in JSX.
                */}
                {t('plan.stap_regel', {
                  nummer: i + 1,
                  titel: m.title,
                  datum: m.target_date === null ? '' : toonDatum(m.target_date, opmaaktaal()),
                })}
              </Body>
            ))
          )}
        </Sectie>
      </Card>

      <Card>
        <Sectie kop={t('plan.deze_week')}>
          {plan.first_weekly_goal === null ? (
            <Body muted>{t('plan.geen_weekdoel')}</Body>
          ) : (
            <>
              <Body>{plan.first_weekly_goal.title}</Body>
              {/* Vloer en plafond zie je hier voor het eerst (QS8-1063, K69); domeinregel 8: moedig de vloer aan. */}
              <Caption>{t('plan.vloer_uitleg')}</Caption>
              <Caption>{t('plan.vloer')}: {plan.first_weekly_goal.floor_text}</Caption>
              <Caption>{t('plan.plafond')}: {plan.first_weekly_goal.ceiling_text}</Caption>
            </>
          )}
        </Sectie>
      </Card>

      {/* K31 (QS8-1068): het voorstel is hier nog niet te bewerken; de zin zegt dat dat later wel kan. */}
      <Caption>{t('plan.later_wijzigen')}</Caption>
      <Knoppenrij>
        <Button symbool="check" variant="primair" busy={bezig} onPress={bevestig}>
          {t('plan.goed_zo')}
        </Button>
        <Button variant="stil" onPress={opnieuw}>
          {t('plan.anders')}
        </Button>
      </Knoppenrij>
    </>
  );
}
