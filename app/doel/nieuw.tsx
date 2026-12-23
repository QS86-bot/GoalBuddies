import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { useProfiel, useSession } from '@/modules/auth';
import {
  categorieKeuzegroepen,
  leesDoelvoorzet,
  maakDoel,
  zetGevoeligheid,
  naEenNieuwDoel,
  RITMES,
  ritmeLabels,
  ritmeUitleg,
  type Categorie,
  type Ritme,
} from '@/modules/goals';
import { GevoeligKeuzeVeld, type GevoeligKeuze } from '@/schermen/doel/GevoeligheidBijDoel';
import { t } from '@/shared/i18n';
import { addDays, localDateIn, now, type Weekday } from '@/shared/time';
import {
  Button,
  Caption,
  Card,
  Choice,
  DatumKeuze,
  Field,
  GegroepeerdeKeuze,
  Screen,
  useTerug,
  Sectie,
  Knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';
import { MetProfiel } from '@/schermen/profiel';

/**
 * Een hoofddoel aanmaken — QS8-31, met de identiteitsvraag uit QS8-36.
 *
 * ⚠️ De identiteitszin staat bewust bóven de beschrijving en niet onderaan bij
 *    de optionele velden. Habit Huddle heeft precies die vraag van een veldje
 *    naar de kop van de kaart gepromoveerd, en dat is de reden dat dit scherm zo
 *    is opgebouwd (voorstel §1.5).
 */
export default function NieuwDoel() {
  useVolgTaal();
  const router = useRouter();
  const terug = useTerug('/doelen');
  const { userId } = useSession();
  const { profiel } = useProfiel();

  const vandaag = profiel === null ? null : localDateIn(profiel.tz, now());

  /**
   * Wat `/doel/plan` meegaf — QS8-946.
   *
   * ⚠️ **`null` is "nog niet aangeraakt" en `''` is "leeggemaakt".** De voorzet
   *    geldt alleen in het eerste geval. Hij staat niet in de beginwaarde van
   *    `useState`: na een herlading is het profiel er nog niet, en dan is over de
   *    datum nog niet te oordelen.
   */
  const voorzet = leesDoelvoorzet(useLocalSearchParams(), vandaag);
  const [getypteTitel, setTitel] = useState<string | null>(null);
  const [gekozenDatum, setDatum] = useState<string | null>(null);
  const titel = getypteTitel ?? voorzet.titel;
  const datum = gekozenDatum ?? voorzet.datum;

  const [identiteit, setIdentiteit] = useState('');
  const [beschrijving, setBeschrijving] = useState('');
  const [categorie, setCategorie] = useState<Categorie>('other');
  /**
   * ⚠️ `weekly` is de standaard en dat is de hele migratiestrategie van A53:
   *    wie het veld niet aanraakt, krijgt precies het gedrag van vóór dit
   *    besluit. Een doel is niet ineens iets waar je elke dag aan moet.
   */
  const [ritme, setRitme] = useState<Ritme>('weekly');
  const [uren, setUren] = useState('');

  const [gevoelig, setGevoelig] = useState<GevoeligKeuze>('');

  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar() {
    if (!userId || !profiel) return;
    if (gevoelig === '') {
      setFout(t('gevoelig.kies_eerst'));
      return;
    }
    setBezig(true);
    setFout(null);

    // ⚠️ "Vandaag" komt uit shared/time, in de tijdzone van deze gebruiker. Een
    //    doel voor morgen mag niet worden geweigerd omdat de server al over is.
    //    Opnieuw gelezen en niet die van de render: het formulier kan over
    //    middernacht heen openstaan.
    const nu = localDateIn(profiel.tz, now());

    const uitkomst = await maakDoel(
      userId,
      {
        title: titel,
        description: beschrijving.trim() === '' ? null : beschrijving,
        category: categorie,
        ritme,
        target_date: datum,
        identity_statement: identiteit.trim() === '' ? null : identiteit,
        available_hours_per_week: uren.trim() === '' ? null : Number(uren),
      },
      nu,
    );

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    // ⚠️ Mislukt dit, dan bestaat het doel zonder antwoord en vraagt het doelscherm het opnieuw (QS8-955).
    const antwoord = await zetGevoeligheid(uitkomst.waarde.id, gevoelig);

    // ⚠️ **Dezelfde bestemming als `/doel/plan`, en dat is de hele reden dat
    //    `naEenNieuwDoel()` bestaat** (QS8-229). Ging dit scherm rechtstreeks
    //    naar het doel, dan zou het van je vertrekpunt afhangen of je ooit
    //    gevraagd wordt wie dit met je meemaakt — en een asymmetrie tussen
    //    precies deze twee schermen was QS8-383.
    router.replace(antwoord.ok ? naEenNieuwDoel(uitkomst.waarde.id) : `/doel/${uitkomst.waarde.id}`);
  }

  return (
    <Screen title={t('nieuwdoel.titel')} eyebrow={t('nieuwdoel.eyebrow')} terug={{ naar: '/doelen' }}>
      <MetProfiel>
        <Card>
          <Field
            label={t('nieuwdoel.wat')}
            hint={t('nieuwdoel.wat_hint')}
            value={titel}
            onChangeText={setTitel}
            placeholder={t('nieuwdoel.wat_voorbeeld')}
          />

          <GevoeligKeuzeVeld waarde={gevoelig} onKies={setGevoelig} />

          <Field
            label={t('nieuwdoel.identiteit')}
            hint={t('nieuwdoel.identiteit_hint')}
            value={identiteit}
            onChangeText={setIdentiteit}
            placeholder={t('nieuwdoel.identiteit_voorbeeld')}
          />
        </Card>

        <Card>
          {/*
            ⚠️ **Een kalender en geen tekstveld — QS8-223.** `min` is morgen: een
               streefdatum in het verleden hoort een dag te zijn die je niet kunt
               aantikken en niet een melding achteraf. De grens blijft óók in
               `datumLigtInDeToekomst` en in de database staan — een kalender is
               gebruiksgemak, geen validatie.

            ⚠️ Alleen mét profiel: de kalender heeft vandaag in jóuw tijdzone en
               jouw week-startdag nodig, en mag allebei nooit zelf verzinnen
               (domeinregel 1). Zonder profiel kan dit scherm sowieso niets
               bewaren — `bewaar()` stopt op dezelfde voorwaarde.
          */}
          {profiel === null || vandaag === null ? null : (
            <DatumKeuze
              label={t('nieuwdoel.streefdatum')}
              hint={t('nieuwdoel.streefdatum_hint')}
              waarde={datum}
              onKies={setDatum}
              startDag={profiel.week_start_day as Weekday}
              vandaag={vandaag}
              min={addDays(vandaag, 1)}
              optioneel
            />
          )}

          {/*
            ⚠️ Twaalf gebieden in drie families — QS8-224, en drie families sinds
               A58. Een enkele `Choice` met twaalf knoppen is geen keuze maar een
               muur; zie de kop van
               `GegroepeerdeKeuze`.
          */}
          <GegroepeerdeKeuze
            label={t('nieuwdoel.categorie')}
            hint={t('nieuwdoel.categorie_hint')}
            groepen={categorieKeuzegroepen()}
            waarde={categorie}
            onKies={setCategorie}
          />

          {/*
            ⚠️ **Het ritme — besluit A53.** De uitleg onder de keuze zegt wat elke
               optie kóst en niet wat hij is: "dagelijks" klinkt als de serieuze
               keuze, en dan kiest iedereen hem terwijl het de enige is die zeven
               momenten per week vraagt.

            ⚠️ Dit veld stuurt alleen het vóórstel voor je weekdoelen. Wat er
               werkelijk beoordeeld wordt staat op het weekdoel zelf
               (`ceiling_days`), zodat een afgelopen week niet van betekenis
               verandert als je hier later iets anders kiest.
          */}
          <Choice
            label={t('ritme.kop')}
            hint={ritmeUitleg()[ritme]}
            opties={RITMES.map((r) => ({ waarde: r, label: ritmeLabels()[r] }))}
            waarde={ritme}
            onKies={setRitme}
          />
        </Card>

        <Card nested>
          <Sectie kop={t('nieuwdoel.meer_details')} hulp={t('nieuwdoel.meer_details_uitleg')}>

            <Field
              label={t('nieuwdoel.beschrijving')}
              value={beschrijving}
              onChangeText={setBeschrijving}
              multiline
              numberOfLines={4}
              placeholder={t('nieuwdoel.beschrijving_voorbeeld')}
            />

            <Field
              label={t('nieuwdoel.uren')}
              hint={t('nieuwdoel.uren_hint')}
              value={uren}
              onChangeText={setUren}
              inputMode="numeric"
              placeholder="6"
            />
          </Sectie>
        </Card>

        {fout === null ? null : <Caption danger>{fout}</Caption>}

        <Knoppenrij>
          <Button symbool="check" variant="primair" busy={bezig} onPress={() => void bewaar()}>
            {t('nieuwdoel.aanmaken')}
          </Button>
          <Button symbool="close" variant="stil" onPress={terug}>
            {t('nieuwdoel.annuleren')}
          </Button>
        </Knoppenrij>
      </MetProfiel>
    </Screen>
  );
}
