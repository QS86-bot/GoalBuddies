import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useProfiel, useSession } from '@/modules/auth';
import { enigeOfGekozen, fetchMijnGroepen, isTeamgroep, type Lijstgroep } from '@/modules/buddies';
import {
  TAAK_MAX,
  deelTaak,
  fetchGeslotenGroepen,
  fetchTaken,
  verwijderTaak,
  verzetTaak,
  verschuifbaar,
  zetAfgevinkt,
  type Taak,
} from '@/modules/todos';
import { TodoVoorstel } from '@/schermen/todo';
import { inBlokken } from '@/schermen/todo/blokken';
import type { Regelcontext } from '@/schermen/todo/context';
import { DeelOmschrijving, lezendeGroep } from '@/schermen/todo/DeelOmschrijving';
import { Regelmeta } from '@/schermen/todo/Regelmeta';
import { TaakBewerken } from '@/schermen/todo/TaakBewerken';
import { ExtraVelden, omschrijvingTeLang } from '@/schermen/todo/Velden';
import { bewaarTaak } from '@/schermen/todo/bewaar';
import { useInvoer } from '@/schermen/todo/useInvoer';
import { OpFoto, Todofotostrook } from '@/schermen/todofoto';
import { t } from '@/shared/i18n';
import { telTekens, tellerZichtbaar } from '@/shared/tekst';
import { space } from '@/shared/theme';
import type { TimeZone, Weekday } from '@/shared/time';
import {
  AsyncView,
  Bevestiging,
  Button,
  Caption,
  Card,
  Choice,
  Field,
  MeerKnop,
  Paginakop,
  Sectiekop,
  Pictogramknop,
  Regel,
  Regellijst,
  Screen,
  bevestigingen,
  knoppenrij,
  useAsync,
  useAsyncMetTerugval,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * De Lijst — losse taken, privé — QS8-380, tabel uit migratie 0246.
 *
 * ⚠️ **Een taak telt nooit mee**, en dat staat ook in de lege staat. De app heeft
 *    weekdoelen die punten opleveren en peer-goedkeuring vragen; wie hier iets
 *    neerzet moet niet gaan denken dat dit meetelt. Domeinregel 9 trekt dezelfde
 *    grens voor De Dagzet, en om dezelfde reden.
 *
 * ⚠️ **Alles is privé, en dat staat er als zin én als grendel.** De zin hangt in
 *    `beloftes.test.ts` aan een reden; de grendel is `todo_items` zelf, dat sinds
 *    0246 vier eigenaar-only policies draagt. Delen is QS8-381 — en zolang dat
 *    niet bestaat, hoort er geen schakelaar te staan die niets doet.
 *
 * ⚠️ **Het invoerveld is het gedeelde `Field` en geen eigen `TextInput`.** Dat is
 *    de hele reden dat inspreken later werkt: QS8-250 hangt de microfoon aan
 *    `Field`, en dan verschijnt hij hier vanzelf.
 *    `tests/beloftes/tekstinvoer.test.ts` wordt rood zodra dit scherm zijn eigen
 *    invoer bouwt.
 */
export default function Lijst() {
  useVolgTaal();
  const { userId } = useSession();
  const { profiel } = useProfiel();
  const lijst = useTaken(userId);

  // ⚠️ Apart van de lijst, en met een terugval op een lege reeks: een lijst
  //    zonder groepen is bruikbaar (je deelt dan niets), een lijst die helemaal
  //    niet laadt niet. Zelfde afweging als de risicostanden op het doelenscherm.
  const groepen = useAsyncMetTerugval(userId ? () => fetchMijnGroepen() : null, [], [userId]);
  const [melding, setMelding] = useState<string | null>(null);
  const gesloten = useGeslotenGroepen(groepen);

  return (
    <Screen title={t('lijst.titel')} kop={<Paginakop titel={t('lijst.titel')} />}>
      <Caption>{t('lijst.prive_uitleg')}</Caption>

      <Invoer userId={userId} tz={profiel?.tz ?? null} startDag={startDagVan(profiel)} onKlaar={lijst.opnieuw} onFout={setMelding} />

      <Todofotostrook key={userId} userId={userId} />

      {melding === null ? null : <Caption danger>{melding}</Caption>}

      <AsyncView
        loading={lijst.loading}
        error={lijst.error}
        data={lijst.pagina}
        isEmpty={() => lijst.rijen.length === 0}
        onRetry={lijst.herlaad}
        empty={{ symbool: 'lijst', title: t('lijst.leeg_titel'), body: t('lijst.leeg_tekst') }}
      >
        {() => (
          <Takenlijst
            rijen={lijst.rijen}
            context={{
              groepen,
              gesloten,
              tz: profiel?.tz ?? null,
              startDag: startDagVan(profiel),
              userId,
              onGewijzigd: lijst.opnieuw,
              onFout: setMelding,
            }}
            totaal={lijst.pagina?.totaal ?? lijst.rijen.length}
            meer={lijst.pagina?.meer ?? false}
            onMeer={lijst.volgendePagina}
          />
        )}
      </AsyncView>
    </Screen>
  );
}

/** De groepen waar geen omschrijving heen gaat; `null` zolang dat niet te zeggen is (QS8-908). */
function useGeslotenGroepen(groepen: readonly Lijstgroep[]) {
  return useAsyncMetTerugval(() => fetchGeslotenGroepen(groepen), null, [groepen]);
}

/** De week-startdag uit het profiel, of `null` zolang dat laadt (domeinregel 1). */
function startDagVan(profiel: { readonly week_start_day: number } | null | undefined): Weekday | null {
  return profiel ? (profiel.week_start_day as Weekday) : null;
}

/**
 * De laadstand van de lijst: de opgehaalde pagina's, de volgende, en opnieuw.
 *
 * ⚠️ **Elke wijziging leest opnieuw vanaf pagina 0, en dat is geen luiheid.**
 *    Afvinken en verplaatsen veranderen de vólgorde, dus de opgehaalde pagina's
 *    kloppen daarna niet meer bij elkaar: een taak die zakt, zou anders twee
 *    keer in beeld staan.
 */
function useTaken(userId: string | null) {
  const [paginaNr, setPaginaNr] = useState(0);
  const [eerdere, setEerdere] = useState<readonly Taak[]>([]);

  const { data: pagina, loading, error, herlaad } = useAsync(
    userId ? () => fetchTaken(userId, { pagina: paginaNr }) : null,
    [userId, paginaNr],
  );

  const rijen = [...eerdere, ...(pagina?.rijen ?? [])];

  const opnieuw = useCallback(() => {
    setEerdere([]);
    setPaginaNr(0);
    herlaad();
  }, [herlaad]);

  const volgendePagina = () => {
    setEerdere(rijen);
    setPaginaNr((n) => n + 1);
  };

  return { pagina, rijen, loading, error, herlaad, opnieuw, volgendePagina };
}

/** Het invoerveld met de teller en de knop Toevoegen (batch M: uit `Invoer` getild, regel 15). */
function Taakveld({
  tekst,
  onTekst,
  bezig,
  kan,
  onVoegToe,
}: {
  readonly tekst: string;
  readonly onTekst: (tekst: string) => void;
  readonly bezig: boolean;
  readonly kan: boolean;
  readonly onVoegToe: () => void;
}) {
  return (
    <Field
      label={t('lijst.veld_label')}
      hint={t('lijst.veld_hint')}
      placeholder={t('lijst.veld_plaats')}
      value={tekst}
      onChangeText={onTekst}
      multiline
      // ⚠️ K45 (QS8-1068): de teller pas vanaf 80% van de grens, en een knop met het woord in plaats van een "+".
      onderschrift={tellerZichtbaar(telTekens(tekst.trim()), TAAK_MAX)
        ? t('lijst.teller', { n: telTekens(tekst.trim()), max: TAAK_MAX })
        : undefined}
      knoppen={
        <Button variant="primair" symbool="plus" busy={bezig} disabled={!kan} onPress={onVoegToe}>
          {t('lijst.toevoegen')}
        </Button>
      }
    />
  );
}

/**
 * Het invoerveld en de knop.
 *
 * ⚠️ **De teller telt in codepunten en niet met `.length`.** `telTekens()` is de
 *    eenheid die de database telt (`char_length`); een teller in
 *    UTF-16-eenheden toont bij emoji een andere grens dan de grens die geldt.
 *    Zie CLAUDE.md, Emoji.
 */
function Invoer({
  userId,
  tz,
  startDag,
  onKlaar,
  onFout,
}: {
  readonly userId: string | null;
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
  readonly onKlaar: () => void;
  readonly onFout: (melding: string | null) => void;
}) {
  const { tekst, setTekst, extra, setExtra, open, toon, bezig, voegToe } = useInvoer(userId, onKlaar, onFout);
  const tekens = telTekens(tekst.trim());
  // QS8-902 (batch M): het voorstel krijgt dezelfde klok als de datumvelden van QS8-908.
  const klok = tz !== null && startDag !== null ? { tz, startDag } : null;

  return (
    <Card>
      <Taakveld
        tekst={tekst}
        onTekst={setTekst}
        bezig={bezig}
        kan={tekens > 0 && tekens <= TAAK_MAX && !omschrijvingTeLang(extra.omschrijving)}
        onVoegToe={() => void voegToe()}
      />
      <ExtraVelden
        extra={extra}
        open={open}
        onOpen={toon}
        onKies={setExtra}
        tz={tz}
        startDag={startDag}
      />
      <TodoVoorstel
        userId={userId}
        tekst={tekst}
        klok={klok}
        onKlaar={(verwerkt) => {
          // ⚠️ Wie intussen verder typte, houdt wat er nu staat.
          setTekst((nu) => (nu === verwerkt ? '' : nu));
          onKlaar();
        }}
      />
    </Card>
  );
}

/**
 * De lijst in drie groepen: met datum, zonder datum, klaar. De server levert de rijen al in die volgorde
 * (`taakVolgorde()`), dus groeperen verandert de volgorde niet.
 *
 * ⚠️ **Alleen open taken zonder datum zijn met de hand te verschuiven** (`verschuifbaar()`), en de buren komen
 *    uit die groep. Aan het einde van wat er geladen is, staat de buur op de volgende pagina; de knop is daar uit.
 */
function Takenlijst({
  rijen,
  context,
  totaal,
  meer,
  onMeer,
}: {
  readonly rijen: readonly Taak[];
  readonly context: Regelcontext;
  readonly totaal: number;
  readonly meer: boolean;
  readonly onMeer: () => void;
}) {
  const schuifbaar = rijen.filter(verschuifbaar);
  const blokken = inBlokken(rijen);

  return (
    <View style={styles.lijst}>
      {blokken.map((blok) => (
        <Card key={blok.kop}>
          <Sectiekop>{blok.kop}</Sectiekop>
          <Regellijst>
            {blok.taken.map((taak) => (
              <TaakRegel
                key={taak.id}
                taak={taak}
                context={context}
                vorige={buur(schuifbaar, taak, -1)}
                volgende={buur(schuifbaar, taak, +1)}
              />
            ))}
          </Regellijst>
        </Card>
      ))}

      {meer ? (
        <>
          <Caption>{t('lijst.van_totaal', { aantal: rijen.length, totaal })}</Caption>
          <Button variant="secundair" block onPress={onMeer}>
            {t('lijst.meer_laden')}
          </Button>
        </>
      ) : null}
    </View>
  );
}

/** De buur van `taak` binnen `open`, of `null` aan de rand. */
function buur(open: readonly Taak[], taak: Taak, stap: -1 | 1): Taak | null {
  const plek = open.indexOf(taak);
  if (plek === -1) return null;
  return open[plek + stap] ?? null;
}

/** Wat elke schrijfactie van dit scherm teruggeeft. */
type Uitkomst = { readonly ok: boolean; readonly melding?: string };

/**
 * Voert één schrijfactie uit en vertelt het scherm hoe het afliep.
 *
 * ⚠️ **Een mislukking blijft staan als melding en niet als niets.** Een
 *    `verzetTaak()` die weigert omdat twee taken hetzelfde nummer dragen, geeft
 *    anders een knop die niets doet — en dat is precies de stille terugzetting
 *    waar QS8-314 over gaat.
 */
async function voerUit(
  handeling: () => Promise<Uitkomst>,
  scherm: {
    readonly bezig: boolean;
    readonly setBezig: (b: boolean) => void;
    readonly onFout: (melding: string | null) => void;
    readonly onGewijzigd: () => void;
  },
): Promise<void> {
  if (scherm.bezig) return;
  scherm.setBezig(true);
  const uitkomst = await handeling();
  scherm.setBezig(false);

  scherm.onFout(uitkomst.ok ? null : (uitkomst.melding ?? t('lijst.opslaan_mislukt')));
  // ⚠️ Ook na een mislukking opnieuw lezen: een deel kan wel bewaard zijn, of het antwoord ging verloren nadat de
  //    server al opsloeg. Wat er dan staat, moet zijn wat de groep leest (QS8-908).
  scherm.onGewijzigd();
}

/**
 * Eén regel: de tekst, de stand, en wat je ermee kunt.
 *
 * ⚠️ **Afgevinkt is doorgestreept én in woorden.** Alleen een streep is voor een
 *    schermlezer niets, en `textDecorationLine` reist bovendien niet altijd mee
 *    naar native. De datum eronder zegt hetzelfde in tekst.
 */
function TaakRegel({
  taak,
  context,
  vorige,
  volgende,
}: {
  readonly taak: Taak;
  readonly context: Regelcontext;
  readonly vorige: Taak | null;
  readonly volgende: Taak | null;
}) {
  const { groepen, gesloten, tz, startDag, userId, onGewijzigd, onFout } = context;
  const [wijzigt, setWijzigt] = useState(false);
  const [bezig, setBezig] = useState(false);

  const voer = (handeling: () => Promise<Uitkomst>) =>
    void voerUit(handeling, { bezig, setBezig, onFout, onGewijzigd });

  if (wijzigt && userId !== null) {
    return (
      <TaakBewerken
        taak={taak}
        gedeeldeGroep={lezendeGroep(taak, groepen, gesloten)}
        bezig={bezig}
        tz={tz}
        startDag={startDag}
        onStop={() => setWijzigt(false)}
        onOpslaan={(tekst, extra) => {
          setWijzigt(false);
          voer(() => bewaarTaak(userId, taak, tekst, extra));
        }}
      />
    );
  }

  return (
    <TaakWeergave
      taak={taak}
      context={context}
      bezig={bezig}
      vorige={vorige}
      volgende={volgende}
      voer={voer}
      onHernoem={() => setWijzigt(true)}
    />
  );
}

/** Wat de regel en alles eronder nodig hebben. */
type WeergaveProps = {
  readonly taak: Taak;
  readonly context: Regelcontext;
  readonly bezig: boolean;
  readonly vorige: Taak | null;
  readonly volgende: Taak | null;
  readonly voer: (handeling: () => Promise<Uitkomst>) => void;
  readonly onHernoem: () => void;
};

/**
 * De regel zelf, los van de bewerkstand.
 *
 * ⚠️ QS8-898: het vinkje staat in het vak links (`Regel`) en is geen knop meer in de rij eronder. De staat blijft
 *    in woorden staan (de datum in `meta`) en in `aria-checked`; een streep alleen is voor een schermlezer niets.
 *
 * ⚠️ QS8-1062 (K44 A): **dicht heeft een rij twee bedieningen, het vinkje en Meer.** Elke andere actie staat in het
 *    menu eronder, met zijn woord erbij.
 */
function TaakWeergave(props: WeergaveProps) {
  const { taak, context, bezig, voer } = props;
  const [stand, setStand] = useState<Menustand>('dicht');
  const af = taak.done_at !== null;

  return (
    <Regel
      markering={{
        soort: 'vinkje',
        aan: af,
        bezig,
        onWissel: () => voer(() => zetAfgevinkt(taak.id, !af)),
      }}
      titel={taak.body}
      meta={<Regelmeta taak={taak} tz={context.tz} />}
      rechts={
        <MeerKnop
          accessibilityLabel={t('lijst.meer_label', { titel: taak.body })}
          open={stand !== 'dicht'}
          onPress={() => setStand(stand === 'dicht' ? 'menu' : 'dicht')}
        />
      }
    >
      <Onderregel {...props} stand={stand} onStand={setStand} />
    </Regel>
  );
}

/** Onder de titel: wat de groep leest (altijd, domeinregel 7) en het menu als het open is. */
function Onderregel({
  taak,
  context,
  bezig,
  vorige,
  volgende,
  voer,
  onHernoem,
  stand,
  onStand,
}: WeergaveProps & { readonly stand: Menustand; readonly onStand: (stand: Menustand) => void }) {
  const { groepen, gesloten } = context;

  return (
    <>
      <Deelstand taak={taak} groepen={groepen} />
      <DeelOmschrijving
        taak={taak}
        groepen={groepen}
        gesloten={gesloten}
        bezig={bezig}
        voer={voer}
        open={stand === 'menu'}
      />
      <Taakmenu
        stand={stand}
        onStand={onStand}
        titel={taak.body}
        schuifbaar={verschuifbaar(taak)}
        bezig={bezig}
        vorige={vorige}
        volgende={volgende}
        onVerzet={(buurman) => voer(() => verzetTaak(taak, buurman))}
        onHernoem={onHernoem}
        onWeg={() => voer(() => verwijderTaak(taak.id))}
        foto={<OpFoto taak={taak} />}
        delen={<Deelknoppen groepen={groepen} gedeeld={taak.shared_group_id !== null} bezig={bezig} onDeel={(g) => voer(() => deelTaak(taak.id, g))} />}
      />
    </>
  );
}

/** Het menu van een rij: dicht, open, of de vraag of het verwijderen echt mag. */
type Menustand = 'dicht' | 'menu' | 'vraagt';

/**
 * Wat er onder een regel openklapt: de knoppen, of de bevestiging die ze vervangt.
 *
 * ⚠️ **De bevestiging woont hier en niet in `TaakRegel`.** Verwijderen is de
 *    enige onomkeerbare knop, dus de vraag *"weet je het zeker"* hoort bij de knop
 *    die hem stelt — niet bij de regel eromheen.
 */
function Taakmenu({
  stand,
  onStand,
  onWeg,
  delen,
  ...knoppen
}: Omit<RegelknoppenProps, 'onWeg'> & {
  readonly stand: Menustand;
  readonly onStand: (stand: Menustand) => void;
  readonly onWeg: () => void;
  readonly delen: ReactNode;
}) {
  if (stand === 'dicht') return null;

  if (stand === 'vraagt') {
    return (
      <Bevestiging
        tekst={bevestigingen().taakVerwijderen}
        bezig={knoppen.bezig}
        onBevestig={onWeg}
        onAnnuleer={() => onStand('menu')}
      />
    );
  }

  return (
    <>
      <Regelknoppen {...knoppen} onWeg={() => onStand('vraagt')} />
      {delen}
    </>
  );
}

/**
 * Wat er over deze taak naar de groep gaat, in tekst. Staat ook bij een dichte rij.
 *
 * ⚠️ **De naamloze tak is bereikbaar, en dat was hij stil.** `Gedeeld met ` zonder naam stond er tot de
 *    security-ronde op QS8-381: `gedeeldMet` komt uit `fetchMijnGroepen()`, en die laat een gearchiveerde groep met
 *    opzet weg (0153) terwijl de taak daar wél gedeeld blijft — een archief blijft leesbaar. De andere twee routes
 *    hierheen zijn dicht (0248 §5 en de CHECK daar). Wat overblijft is het archief, en dat krijgt een zin.
 */
function Deelstand({ taak, groepen }: { readonly taak: Taak; readonly groepen: readonly Lijstgroep[] }) {
  if (taak.shared_group_id !== null) {
    const gedeeldMet = groepen.find((g) => g.id === taak.shared_group_id);
    return (
      <Caption>
        {gedeeldMet ? t('lijst.deel_aan', { groep: gedeeldMet.name }) : t('lijst.deel_aan_onbekend')}
      </Caption>
    );
  }

  return <Caption>{groepen.length === 0 ? t('lijst.deel_geen_groep') : t('lijst.deel_uit')}</Caption>;
}

/**
 * De knop die het delen omzet, in het menu van de rij.
 *
 * ⚠️⚠️ **Delen is per taak en met één gekozen groep** — besluit van Quinten,
 *    09-09-2026, variant B2 van QS8-378. Niet "iedereen met wie je een groep
 *    deelt": zit er een leidinggevende in één van je gezelschappen, dan ziet die
 *    anders je boodschappenlijst. CLAUDE.md waarschuwt daar bij domeinregel 7
 *    met zoveel woorden voor.
 *
 * ⚠️ **Bij één groep vraagt de app niets**, en dat is dezelfde afweging die
 *    `beslissendeGroep()` in `modules/buddies/deling.ts` maakte: een keuze
 *    stellen die er niet is, is een stille keuze onder een andere naam. Pas bij
 *    twee of meer verschijnt de lijst — en sinds QS8-651 zónder voorgeselecteerde
 *    groep, via `enigeOfGekozen()`: een voorselectie is een keuze die de
 *    gebruiker niet maakte, met een deelknop die aan stond.
 *
 * ⚠️ **De knop schrijft geen kolom maar roept een RPC aan.** `visibility` en
 *    `shared_group_id` staan in geen enkele kolomgrant; de grendel is de
 *    database en niet dit scherm.
 */
function Deelknoppen({
  gedeeld,
  groepen,
  bezig,
  onDeel,
}: {
  readonly gedeeld: boolean;
  readonly groepen: readonly Lijstgroep[];
  readonly bezig: boolean;
  readonly onDeel: (groupId: string | null) => void;
}) {
  const [kiest, setKiest] = useState(false);

  if (gedeeld) {
    return (
      <View style={styles.knoppen}>
        <Button variant="stil" disabled={bezig} onPress={() => onDeel(null)}>
          {t('lijst.deel_terug')}
        </Button>
      </View>
    );
  }

  const keuzes = taakDeelgroepen(groepen);
  if (keuzes.length === 0) return null;

  // ⚠️ "De enige groep, als die er is" via dezelfde regel als elke andere
  //    groepskeuze, en niet via `groepen.length === 1` met een eigen greep: zo
  //    staat de één-groep-regel op één plek en telt de naadtest deze binding mee.
  const enige = enigeOfGekozen(keuzes, '', (g) => g.id);

  if (enige !== undefined || !kiest) {
    return (
      <View style={styles.knoppen}>
        {/*
          ⚠️ **Symbool met tekst, en bij één groep noemt de tekst de groep vóór de tik** (QS8-912, besluit van Quinten,
             domeinregel 7). Bij één groep deelt deze tik meteen — er is geen bevestiging bijgekomen — en dan staat
             er "Gedeeld met {groep}" met in het menu een knop om het terug te draaien. Bij meerdere groepen opent de
             tik `Groepskeuze`, met de uitleg wat de groep ziet.
        */}
        <Pictogramknop
          glyph="share-variant-outline"
          tekst={enige === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: enige.name })}
          disabled={bezig}
          accessibilityLabel={enige === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: enige.name })}
          onPress={() => (enige !== undefined ? onDeel(enige.id) : setKiest(true))}
        />
      </View>
    );
  }

  return <Groepskeuze groepen={keuzes} bezig={bezig} onKies={onDeel} />;
}

/**
 * De groepen waar een taak heen kan — QS8-1013, besluit V7=B van Quinten (23-12-2026).
 *
 * ⚠️ **Een teamgroep is nooit een keuze, en telt ook niet mee voor "de enige groep".** De database weigert het al
 *    (0384); dit scherm biedt hem daarom ook niet aan. `gedeeldMet` in `Deelstand` zoekt wél in alle groepen, zodat
 *    een taak die nog aan een teamgroep hangt zijn groep blijft noemen en terug te draaien is. Zit je alleen in
 *    teamgroepen, dan staat er "Niet gedeeld" en verder niets: "je zit in geen enkele groep" klopt dan niet.
 */
function taakDeelgroepen(groepen: readonly Lijstgroep[]): readonly Lijstgroep[] {
  return groepen.filter((g) => !isTeamgroep(g));
}

/** De keuzelijst die alleen verschijnt bij twee of meer groepen. */
function Groepskeuze({
  groepen,
  bezig,
  onKies,
}: {
  readonly groepen: readonly Lijstgroep[];
  readonly bezig: boolean;
  readonly onKies: (groupId: string) => void;
}) {
  // ⚠️ QS8-651: leeg, en niet de eerste. Deze lijst staat er alleen bij twee of
  //    meer groepen, en dan is "de eerste" een groep die niemand aanwees.
  const [keuze, setKeuze] = useState('');
  const gekozen = enigeOfGekozen(groepen, keuze, (g) => g.id);

  return (
    <Card nested>
      <Caption>{t('lijst.deel_uitleg')}</Caption>
      <Choice
        label={t('lijst.deel_kies')}
        opties={groepen.map((g) => ({ waarde: g.id, label: g.name }))}
        waarde={gekozen?.id ?? ''}
        onKies={setKeuze}
        disabled={bezig}
        hint={gekozen === undefined ? t('lijst.deel_kies_eerst') : undefined}
      />
      <Pictogramknop
        glyph="share-variant-outline"
        tekst={gekozen === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: gekozen.name })}
        laden={bezig}
        disabled={gekozen === undefined}
        accessibilityLabel={gekozen === undefined ? t('lijst.deel_knop') : t('lijst.deel_met_label', { groep: gekozen.name })}
        onPress={() => {
          if (gekozen !== undefined) onKies(gekozen.id);
        }}
      />
    </Card>
  );
}

/** De knoppen in het menu van een regel (het vinkje staat in het vak links), elk met zijn woord (QS8-1062). */
/** Batch M: een eigen type, zodat `Regelknoppen` onder de vijftig regels blijft (regel 15) na de foto van QS8-901. */
type RegelknoppenProps = {
  readonly titel: string;
  /** Alleen open taken zonder datum krijgen omhoog en omlaag. */
  readonly schuifbaar: boolean;
  readonly bezig: boolean;
  readonly vorige: Taak | null;
  readonly volgende: Taak | null;
  readonly onVerzet: (buurman: Taak) => void;
  readonly onHernoem: () => void;
  readonly onWeg: () => void;
  /** Het teken bij een taak die op een foto geprikt is (QS8-901). */
  readonly foto: ReactNode;
};

function Regelknoppen({
  titel,
  schuifbaar,
  bezig,
  vorige,
  volgende,
  onVerzet,
  onHernoem,
  onWeg,
  foto,
}: RegelknoppenProps) {
  return (
    <View style={styles.knoppen}>
      {/*
        ⚠️ De buur gaat mee in de aanroep en niet als vlag ernaast. Zo kan een
           knop die aan staat geen buur missen: `disabled` en `onPress` lezen
           dezelfde waarde.
      */}
      {schuifbaar ? (
        <>
          <Pictogramknop
            glyph="arrow-up"
            tekst={t('lijst.omhoog')}
            accessibilityLabel={t('lijst.omhoog_label', { titel })}
            disabled={bezig || vorige === null}
            onPress={() => vorige !== null && onVerzet(vorige)}
          />
          <Pictogramknop
            glyph="arrow-down"
            tekst={t('lijst.omlaag')}
            accessibilityLabel={t('lijst.omlaag_label', { titel })}
            disabled={bezig || volgende === null}
            onPress={() => volgende !== null && onVerzet(volgende)}
          />
        </>
      ) : null}
      <Pictogramknop glyph="pencil-outline" tekst={t('lijst.hernoemen')} accessibilityLabel={t('lijst.hernoemen_label', { titel })} disabled={bezig} onPress={onHernoem} />
      {foto}
      <Pictogramknop
        glyph="trash-can-outline"
        variant="gevaar" tekst={t('knop.verwijderen')}
        accessibilityLabel={t('lijst.verwijderen_label', { titel })}
        disabled={bezig}
        onPress={onWeg}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
});

// ⚠️ QS8-705: een renderfout op dit tabblad is een foutstaat met herstelknop en
//    geen wit scherm. Zie `src/shared/ui/TabFout.tsx`.
export { TabFout as ErrorBoundary } from '@/shared/ui';
