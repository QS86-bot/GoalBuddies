import { View } from 'react-native';


import { opmaaktaal, t } from '@/shared/i18n';
import { toonDatum, type IsoDate } from '@/shared/time';
import { AsyncView, Body, Button, Caption, Card, Kaartkop, Pictogramknop, Sectie } from '@/shared/ui';

import { GEEN_DAGEN } from './constanten';
import { styles } from './stijlen';
import type { useVandaag } from './useVandaag';
import { WeekdoelKaart } from './WeekdoelKaart';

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

/** De lijst met weekdoelen, mét laad-, fout- en lege staat. */
export function KaartenLijst({ v }: { readonly v: Gegevens }) {
  return (
    <AsyncView
      loading={v.loading}
      error={v.error}
      data={v.weekdoelen}
      isEmpty={(d) => d.length === 0}
      onRetry={v.herlaad}
      empty={{
        symbool: 'doelen', title: t('vandaag.leeg_titel'),
        body: t('vandaag.leeg_tekst'),
      }}
    >
      {(doelen) => (
        <View style={styles.lijst}>
          {doelen.map((weekdoel) => (
            <WeekdoelKaart
              key={weekdoel.id}
              weekdoel={weekdoel}
              categorie={v.doelcategorieen.get(weekdoel.goal_id) ?? ''}
              mijlpaaltip={v.mijlpaaltips?.get(weekdoel.goal_id) ?? null}
              afgevinkteDagen={v.afvinkingen?.get(weekdoel.id) ?? GEEN_DAGEN}
              cyclusStart={weekdoel.cycle_start_date as IsoDate}
              bevestigingsstand={v.bevestigingsstanden?.get(weekdoel.id)}
              zelfBevestigd={v.zelfBevestigd?.has(weekdoel.id) ?? false}
              ingediendNiveau={v.ingediendeNiveaus?.get(weekdoel.id)}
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
 */
export function WachtendBlok({ v }: { readonly v: Gegevens }) {
  const { weken, standen, niveaus } = v.wachtend;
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
              vandaagAfgevinkt={false}
              localDate={v.vandaagLokaal}
              userId={v.userId ?? ''}
              onKlaar={v.herlaad}
            />
          </View>
        ))}
      </View>
    </Card>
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

