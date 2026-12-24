import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useSession } from '@/modules/auth';
import { heeftActiefDoel } from '@/modules/goals';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonDatum, type IsoDate } from '@/shared/time';
import { AsyncView, Body, Button, Caption, Card, Kaartkop, KaartSkelet, Pictogramknop, reeksVoorWeek, Sectie, useAsync } from '@/shared/ui';

import { useBevestigingen } from './Bevestigd';
import { GEEN_DAGEN } from './constanten';
import { styles } from './stijlen';
import type { useVandaag } from './useVandaag';
import { WeekdoelKaart } from './WeekdoelKaart';
import { regelOnderWeek } from './regel-onder-week';

type Gegevens = ReturnType<typeof useVandaag>;

/**
 * De twee meldingen boven de lijst: de coulanceperiode en het inschuiven.
 *
 * ⚠️ Het Vandaag-scherm is de enige plek waar de coulanceperiode zichtbaar
 *    wordt (QS8-51). Zit je erin, dan sluit je nog de vórige week af, en dat moet
 *    er letterlijk staan — anders denkt iemand dat hij per ongeluk de verkeerde
 *    week aan het afronden is.
 */
export function Meldingen({ v }: { readonly v: Gegevens }) {
  return (
    <>
      {v.coulance && v.afTeSluiten ? (
        <Card nested>
          <Sectie kop={t('vandaag.coulance_titel')}>
            <Body muted>
              {t('vandaag.coulance_tekst', { datum: toonDatum(v.afTeSluiten.startDate, opmaaktaal()) })}
            </Body>
          </Sectie>
        </Card>
      ) : null}

      {v.ingeschoven === undefined || v.ingeschoven.size === 0 ? null : (
        <Card nested>
          <Sectie kop={t('weekplan.ingeschoven_kop')} toelichting={t('weekplan.ingeschoven_tekst')} />
        </Card>
      )}
    </>
  );
}

/**
 * De lege staat van de weekdoelen, en of die nog op een antwoord wacht.
 *
 * ⚠️ K05 (QS8-1068): **zonder een enkel doel is de stap een doel, en geen weekdoel.** Dan wijst één gevulde knop naar de
 *    Doelcoach en staat zelf invullen eronder als stille knop. Met een doel maar zonder weekdoel blijft de uitleg over
 *    weekdoelen. Alleen een geladen "nee" telt: na een leesfout (`heeftActiefDoel()` werpt) staat de gewone tekst er.
 */
function useLegeWeek(v: Gegevens) {
  const router = useRouter();
  const { userId } = useSession();
  const leeg = !v.loading && v.weekdoelen.length === 0;
  // ⚠️ Alleen bij een lege week: met weekdoelen is het antwoord al bekend, en dan kost het geen verzoek.
  const { data: metDoel, loading: doelLaden } = useAsync(leeg && userId !== null ? () => heeftActiefDoel(userId) : null, [leeg, userId]);
  // ⚠️ Een lege week wacht op het antwoord: anders ziet een nieuwe gebruiker eerst de weekdoeltekst en dan pas de
  //    eerste stap. Een leesfout stopt het wachten, en dan staat de gewone tekst er.
  const wacht = v.loading || (leeg && userId !== null && doelLaden);
  return { wacht, eersteStap: metDoel === false, router };
}

/**
 * De lijst met weekdoelen, mét laad-, fout- en lege staat.
 *
 * ⚠️ `data` is `undefined` zolang er geladen wordt (QS8-1061, punt 14). `useWeek()` begint met een lege lijst, en
 *    `AsyncView` toont de laadstaat alleen als er nog geen gegevens zijn: met die lege lijst stond er tijdens het laden
 *    "Nog geen weekdoelen". De lege staat hoort pas na het laden.
 */
export function KaartenLijst({ v }: { readonly v: Gegevens }) {
  const { wacht, eersteStap, router } = useLegeWeek(v);
  const bevestigingen = useBevestigingen(v.weekdoelen);
  return (
    <AsyncView
      loading={wacht}
      error={v.error}
      data={wacht ? undefined : v.weekdoelen}
      isEmpty={(d) => d.length === 0}
      onRetry={v.herlaad}
      // QS8-1069 (E2 17): tijdens het laden de vorm van de kaarten die komen, geen wieltje in een lege kaart.
      laadvorm={<KaartSkelet aantal={2} />}
      empty={
        eersteStap
          ? {
              symbool: 'doelen', title: t('vandaag.eerste_titel'),
              body: t('vandaag.eerste_tekst'),
              action: { symbool: 'bullseye-arrow', label: t('vandaag.eerste_knop'), onPress: () => router.push('/doel/plan') },
              stilleActie: { label: t('doelen.zelf_invullen'), onPress: () => router.push('/doel/nieuw') },
            }
          : { symbool: 'doelen', title: t('vandaag.leeg_titel'), body: t('vandaag.leeg_tekst') }
      }
    >
      {(doelen) => (
        <View style={styles.lijst}>
          {doelen.map((weekdoel) => (
            <WeekdoelKaart
              key={weekdoel.id}
              weekdoel={weekdoel}
              reeks={reeksVoorWeek(v.standen.get(weekdoel.goal_id), weekdoel.cycle_start_date)}
              categorie={v.doelcategorieen.get(weekdoel.goal_id) ?? ''}
              mijlpaaltip={v.mijlpaaltips?.get(weekdoel.goal_id) ?? null}
              afgevinkteDagen={v.afvinkingen?.get(weekdoel.id) ?? GEEN_DAGEN}
              cyclusStart={weekdoel.cycle_start_date as IsoDate}
              bevestigingsstand={v.bevestigingsstanden?.get(weekdoel.id)}
              zelfBevestigd={v.zelfBevestigd?.has(weekdoel.id) ?? false}
              bevestigdDoor={bevestigingen.get(weekdoel.id)}
              ingediendNiveau={v.ingediendeNiveaus?.get(weekdoel.id)}
              zonderBeoordelaar={v.zonderBeoordelaar?.has(weekdoel.goal_id) ?? false}
              vandaagAfgevinkt={(v.vandaagAf ?? new Set()).has(weekdoel.id)}
              localDate={v.vandaagLokaal}
              userId={v.userId ?? ''}
              onKlaar={v.herlaad}
            />
          ))}
        </View>
      )}
    </AsyncView>
  );
}

/**
 * Je eerdere ingediende weken die nog op een buddy wachten — QS8-1011, besluit Quinten 23-12-2026.
 *
 * Dezelfde kaart als in de lijst, dus met de vraag van je buddy en de knop om opnieuw in te dienen. Zonder dit blok
 * was een week weg zodra je je startdag verzette of zodra ze voorbij was, en kon je niet meer antwoorden.
 *
 * ⚠️ Rendert niets als er niets wacht, net als `OpenstaandBlok`. En alleen je eigen weken: hoort op geen groepsscherm.
 *
 * ⚠️ **Is er bij een week niemand meer die kan goedkeuren, dan staat dat eronder, met de weg terug** (QS8-1017). Na het
 *    ontkoppelen blijft zo'n week open tot je het doel weer deelt (besluit 2a op QS8-1015); zonder die regel wachtte je
 *    op een buddy die er niet is. De tekst belooft niet dat de week vanzelf wordt goedgekeurd: dat beslist de database,
 *    en voor een solo-doel gebeurt het wel en na ontkoppelen niet.
 *
 * ⚠️ **Wordt een week niet vanzelf goedgekeurd omdat de drempel niet meer te halen is, dan staat tekst A eronder**
 *    (QS8-1053, besluit Quinten 23-12-2026). Hoogstens één regel per week: is er helemaal niemand meer, dan wint de
 *    regel van QS8-1017, want die noemt de weg terug die dan echt helpt.
 */
export function WachtendBlok({
  v,
  onNaarDoel,
}: {
  readonly v: Gegevens;
  readonly onNaarDoel: (goalId: string) => void;
}) {
  const { weken, standen, niveaus, zonderBeoordelaar, zonderTermijn } = v.wachtend;
  if (weken.length === 0) return null;

  return (
    <Card nested>
      <Kaartkop symbool="openstaand">{t('vandaag.wachtend')}</Kaartkop>

      <View style={styles.lijst}>
        {weken.map((weekdoel) => (
          <View key={weekdoel.id} style={styles.kop}>
            <Caption>{t('dashboard.week_van', { datum: toonDatum(weekdoel.cycle_start_date, opmaaktaal()) })}</Caption>
            <WeekdoelKaart
              weekdoel={weekdoel}
              categorie=""
              mijlpaaltip={null}
              afgevinkteDagen={GEEN_DAGEN}
              cyclusStart={weekdoel.cycle_start_date as IsoDate}
              bevestigingsstand={standen.get(weekdoel.id)}
              ingediendNiveau={niveaus.get(weekdoel.id)}
              zonderBeoordelaar={zonderBeoordelaar.has(weekdoel.goal_id)}
              zonderDeelknop
              vandaagAfgevinkt={false}
              // Een week die op een buddy wacht is per definitie niet zelf bevestigd (QS8-926 naast QS8-1011, batch M).
              zelfBevestigd={false}
              localDate={v.vandaagLokaal}
              userId={v.userId ?? ''}
              onKlaar={v.herlaad}
            />
            <RegelOnderWeek
              sleutel={regelOnderWeek(weekdoel, zonderBeoordelaar, zonderTermijn)}
              onNaarDoel={() => onNaarDoel(weekdoel.goal_id)}
            />
          </View>
        ))}
      </View>
    </Card>
  );
}

/** De regel en de knop onder een wachtende week die niet vanzelf verder komt — QS8-1017 en QS8-1053. */
function RegelOnderWeek({
  sleutel,
  onNaarDoel,
}: {
  readonly sleutel: ReturnType<typeof regelOnderWeek>;
  readonly onNaarDoel: () => void;
}) {
  if (sleutel === null) return null;
  return (
    <View style={styles.kop}>
      <Body muted>
        {sleutel === 'zonder_buddy' ? t('vandaag.wachtend_zonder_buddy') : t('vandaag.wachtend_zonder_termijn')}
      </Body>
      <Button variant="stil" onPress={onNaarDoel}>
        {t('vandaag.wachtend_naar_doel')}
      </Button>
    </View>
  );
}

/**
 * De twee knoppen onder de lijst.
 *
 * ⚠️ De eerste stuurde je naar de doelenlijst en daar hield het op: er was
 *    geen formulier, dus de route liep dood (QS8-112). Het formulier staat nu
 *    op het doelscherm, want een weekdoel hangt altijd aan een doel. Het
 *    bijschrift zegt dat, anders is twee keer tikken zonder uitleg.
 *
 * ⚠️ De ingang naar het overzicht staat hier en niet als vijfde tabblad:
 *    `(tabs)/_layout.tsx` legt vast dat het er vier zijn en waarom. Hij staat
 *    onderaan omdat Vandaag over vandaag gaat — een terugblik op twaalf weken
 *    hoort niet bovenaan het scherm dat je 's ochtends opent.
 */
export function ToevoegKnoppen({
  onWeekdoel,
  onOverzicht,
}: {
  readonly onWeekdoel: () => void;
  readonly onOverzicht: () => void;
}) {
  return (
    <Card>
      <Sectie
        symbool="weekplan"
        kop={t('vandaag.weekdoel_toevoegen')}
        toelichting={t('vandaag.toevoegen_uitleg')}
        acties={
          <>
            <Button symbool="view-dashboard-outline" onPress={onOverzicht}>
              {t('overzicht.open')}
            </Button>
            <Pictogramknop glyph="plus" accessibilityLabel={t('vandaag.weekdoel_toevoegen')} onPress={onWeekdoel} />
          </>
        }
      />
    </Card>
  );
}

