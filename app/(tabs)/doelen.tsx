import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useProfiel, useSession } from '@/modules/auth';
import {
  categorieLabels,
  fetchDoelen,
  fetchRisicos,
  type Categorie,
  type DoelMetVoortgang,
  type Risico,
} from '@/modules/goals';
import { Belofteverwijzing, verwijzingsdoel } from '@/schermen/belofte';
import { opmaaktaal, t, tAantal } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { localDateIn, now, toonDatum } from '@/shared/time';
import {
  AsyncView,
  useAsync,
  Button,
  Pictogramknop,
  Caption,
  CategorieMerk,
  Card,
  MilestoneProgress,
  RisicoBadge,
  risicoLabel,
  risicoToon,
  Paginakop,
  Regel,
  Regellijst,
  Screen,
  type Markering,
  type StipVorm,
  Knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Het dashboard met alle actieve doelen — QS8-33.
 *
 * ⚠️ Eén query voor alles, via de view `goal_dashboard` (migratie 0013). De
 *    tellingen komen mee uit dezelfde ronde; per doel opnieuw bevragen zou de
 *    N+1 zijn die het beslisdocument met naam noemt.
 *
 * ⚠️ Gepagineerd, altijd. Ook als er drie doelen zijn — anders is de dag dat er
 *    tweehonderd staan de dag dat je het merkt (CLAUDE.md, regel 10).
 */
export default function Doelen() {
  useVolgTaal();
  const router = useRouter();
  const { userId } = useSession();
  const { profiel } = useProfiel();

  const [risicos, setRisicos] = useState<ReadonlyMap<string, Risico>>(new Map());

  /**
   * ⚠️ **De volgende pagina was er niet, en de tekst beloofde hem wel** —
   *    QS8-226. Onderaan stond *"Meer laden komt zodra er meer dan twintig
   *    zijn"*: een aantekening voor de bouwer, zichtbaar voor de gebruiker.
   *    Bij eenentwintig doelen was het eenentwintigste nergens te bereiken —
   *    "meerdere doelen kunnen wel, maar de app laat dat niet zien", precies de
   *    titel van dit issue.
   *
   * ⚠️ De opgehaalde pagina's stapelen in `rijen`; `pagina` is alleen de
   *    laatst opgehaalde. Zo blijft `fetchDoelen()` gepagineerd (regel 10) en
   *    ziet de gebruiker toch zijn hele lijst.
   */
  const [paginaNr, setPaginaNr] = useState(0);
  const [eerdere, setEerdere] = useState<readonly DoelMetVoortgang[]>([]);

  const {
    data: pagina,
    loading,
    error,
    herlaad,
  } = useAsync(
    userId ? () => fetchDoelen(userId, { pagina: paginaNr }) : null,
    [userId, paginaNr],
  );

  const rijen = [...eerdere, ...(pagina?.rijen ?? [])];
  const meer = pagina?.meer ?? false;

  // De risicostanden in één verzoek voor de hele pagina — niet één per doel
  // (regel 12). Faalt apart: een lijst zonder standen is bruikbaar, een lijst
  // die helemaal niet laadt niet.
  //
  // ⚠️ Alleen van jezelf. `goal_risk` is eigenaar-only sinds migratie 0050, dus
  //    dit levert per definitie niets op voor het doel van een ander.
  // ⚠️ **Een string en geen array als afhankelijkheid.** `rijen` is elke render
  //    een verse array, dus als dependency waardeloos — en met `setRisicos()`
  //    erin een oneindige laadlus. Dezelfde val die bevinding QS8-75 op het
  //    hoofdscherm opleverde; dat scherm doet het met `gehaaldeDoelen` net zo.
  const doelIds = rijen.map((d) => d.id).join(',');

  useEffect(() => {
    const ids = doelIds === '' ? [] : doelIds.split(',');
    if (ids.length === 0) return;
    let levend = true;

    fetchRisicos(ids)
      .then((gevonden) => {
        if (levend) setRisicos(gevonden);
      })
      .catch(() => {
        if (levend) setRisicos(new Map());
      });

    return () => {
      levend = false;
    };
  }, [doelIds]);

  const vandaag = profiel ? localDateIn(profiel.tz, now()) : null;

  return (
    <Screen title={t('doelen.titel')} kop={<Paginakop titel={t('doelen.titel')} acties={<Doelacties metNieuw={!(pagina !== undefined && rijen.length === 0)} />} />}>
      {/*
        ⚠️ **Boven de lijst en niet eronder** — QS8-226, punt 2. Hij stond
           onderaan, ónder de paginering: bij drie doelen moest je ervoor
           scrollen, en juist wie er één heeft, moet zien dat er een tweede bij
           kan. Buiten `AsyncView`, zodat hij er ook staat terwijl de lijst nog
           laadt of stukliep.
      */}
      {/*
        ⚠️⚠️ **Deze knop wees naar `/doel/nieuw` en dat was de hele epic waard**
           (QS8-383). `/doel/plan` — twee velden, de Doelcoach doet de rest — was
           af en gemerged als QS8-201, de kern van epic QS8-200, en er verwees
           **niets** naar. 📏 Gegrept over `app/`, `src/` en `tests/`: nul
           treffers buiten het bestand zelf. Elke nieuwe gebruiker liep dus nog
           steeds het formulier van zes velden in dat dat epic bestond om weg te
           halen.

           Regel 18 vraag 5: *kan een gebruiker hier daadwerkelijk bij, en langs
           welke knop?* Elk schakeltje was af en de keten was los.
      */}
      {/*
        ⚠️ **Eén verwijzing naar de weekbelofte, QS8-762** — alleen bij precies één
           actief eigen doel en alleen met een groep of getuige; ze schrijft niets
           en opent de aparte bevestigstap van QS8-761.
      */}
      <Belofteverwijzing
        doelId={verwijzingsdoel({ paginaNr, totaal: pagina?.totaal, doelIds: rijen.map((d) => d.id) })}
      />

      {/*
        ⚠️ **Het formulier blijft, als bewuste tweede keuze.** De kop van
           `plan.tsx` schrijft het zelf voor: *"`/doel/nieuw` blijft bestaan als
           'ik doe het liever zelf'"* — en onwrikbare regel 16 wil een uitweg als
           de AI uitvalt. Secundair, dus de plan-route is de weg die je vanzelf
           neemt.
      */}
      {/* K05 (QS8-1068): zonder doelen staat deze uitweg als stille knop in de lege staat, onder de Doelcoach. */}
      {pagina !== undefined && rijen.length === 0 ? null : (
        <Button variant="secundair" block onPress={() => router.push('/doel/nieuw')}>
          {t('doelen.zelf_invullen')}
        </Button>
      )}

      <AsyncView
        loading={loading}
        error={error}
        data={pagina}
        isEmpty={() => rijen.length === 0}
        onRetry={herlaad}
        empty={{
          symbool: 'doelen', title: t('doelen.leeg_titel'),
          body: t('doelen.leeg_tekst'),
          // ⚠️ K05 (QS8-1068): de Doelcoach is de gevulde knop, zelf invullen de stille.
          action: { symbool: 'bullseye-arrow', label: t('doelen.leeg_coach'), onPress: () => router.push('/doel/plan') },
          stilleActie: { label: t('doelen.zelf_invullen'), onPress: () => router.push('/doel/nieuw') },
        }}
      >
        {() => (
          <View style={styles.lijst}>
            <Card>
              <Regellijst>
                {rijen.map((doel) => (
                  <DoelKaart
                    key={doel.id}
                    doel={doel}
                    vandaag={vandaag}
                    risico={risicos.get(doel.id) ?? null}
                    onOpen={() => router.push(`/doel/${doel.id}`)}
                  />
                ))}
              </Regellijst>
            </Card>

            {meer ? (
              <>
                <Caption>
                  {t('doelen.van_totaal', { aantal: rijen.length, totaal: pagina?.totaal ?? 0 })}
                </Caption>
                <Button symbool="chevron-down"
                  variant="secundair"
                  block
                  onPress={() => {
                    setEerdere(rijen);
                    setPaginaNr((n) => n + 1);
                  }}
                >
                  {t('doelen.meer_laden')}
                </Button>
              </>
            ) : null}
          </View>
        )}
      </AsyncView>
    </Screen>
  );
}

/** De vorm van de stip bij een risicostand: vier vormen, zodat kleur niet de enige drager is. */
const RISICOVORM: Record<Risico['stand'], StipVorm> = {
  on_track: 'cirkel',
  at_risk: 'ring',
  behind: 'driehoek',
  unreachable: 'ruit',
};

function DoelKaart({
  doel,
  vandaag,
  risico,
  onOpen,
}: {
  readonly doel: DoelMetVoortgang;
  readonly vandaag: string | null;
  /** `null` betekent "nog niet berekend" en niet "op koers". */
  readonly risico: Risico | null;
  readonly onOpen: () => void;
}) {
  const categorie = categorieLabels()[(doel.category ?? 'other') as Categorie];
  const verstreken = vandaag !== null && doel.target_date !== null && doel.target_date < vandaag;

  // ⚠️ Zonder rij tonen we niets (een leeg vak). Een doel dat vanmorgen is aangemaakt heeft nog geen stand — de
  //    radar draait bij de rollover en bij een goedkeuring — en een groene stip die niets gemeten heeft is erger
  //    dan geen stip. De stip is eigenaar-only, net als `goal_risk`: dit is het eigen doelenscherm.
  const markering: Markering =
    risico === null
      ? { soort: 'leeg' }
      : { soort: 'stip', toon: risicoToon(risico.stand), vorm: RISICOVORM[risico.stand] };

  return (
    <Regel
      markering={markering}
      titel={doel.title ?? t('doelen.doel')}
      // ⚠️ Prominent en niet weggestopt (QS8-36). Bij een doel van zes maanden is identiteit de enige brandstof
      //    die zo lang meegaat.
      omschrijving={doel.identity_statement ? `\u201C${doel.identity_statement}\u201D` : null}
      onPress={onOpen}
      metaLabel={doelMetaLabel(doel, categorie, risico, verstreken)}
      meta={
        <>
          {/*
            ⚠️ Het gebied als pictogram in de kleur van zijn familie — QS8-255. De kleur groepeert, het
               pictogram onderscheidt, en het label staat er nog steeds in tekst bij.
          */}
          <CategorieMerk categorie={doel.category ?? 'other'} label={categorie} />
          {risico === null ? null : <RisicoBadge stand={risico.stand} />}
          <Caption>{t('doelen.streefdatum', { datum: toonDatum(doel.target_date ?? '', opmaaktaal()) })}</Caption>
          {verstreken ? (
            // Rood mag hier: dit is deadline-risico, het enige waar die kleur voor is. Niet voor een gemiste
            // week (domeinregel 7).
            <Caption muted={false} danger>
              {t('doelen.datum_verstreken')}
            </Caption>
          ) : (
            <Caption>{tAantal('doelen.weken_afgerond', doel.weekly_approved ?? 0)}</Caption>
          )}
        </>
      }
    >
      <MilestoneProgress done={doel.milestones_done ?? 0} total={doel.milestones_total ?? 0} />
    </Regel>
  );
}

/**
 * De meta van een doelregel als tekst, voor de schermlezer (QS8-1061 punt 26): gebied, risicostand, streefdatum en weken
 * afgerond, in de volgorde van het scherm. De stip is voor hulpmiddelen verborgen; de stand staat dus hier.
 */
function doelMetaLabel(doel: DoelMetVoortgang, categorie: string, risico: Risico | null, verstreken: boolean): string {
  return [
    categorie,
    risico === null ? null : risicoLabel(risico.stand),
    t('doelen.streefdatum', { datum: toonDatum(doel.target_date ?? '', opmaaktaal()) }),
    verstreken ? t('doelen.datum_verstreken') : tAantal('doelen.weken_afgerond', doel.weekly_approved ?? 0),
  ]
    .filter((deel) => deel !== null)
    .join(', ');
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
});

// ⚠️ QS8-705: een renderfout op dit tabblad is een foutstaat met herstelknop en
//    geen wit scherm. Zie `src/shared/ui/TabFout.tsx`.
export { TabFout as ErrorBoundary } from '@/shared/ui';

/**
 * Naast de paginatitel (QS8-1000): een kant-en-klaar doel zoeken, en de hoofdknop "Nieuw doel" met de Doelcoach.
 *
 * ⚠️ **De gevulde hoofdknop van dit scherm** (QS8-1081, besluit Quinten 24-12-2026; K02 één per scherm, K54 met
 *    "plus"). Hij was hier al als plus-symbool en is dezelfde actie gebleven, nu gevuld en met tekst. In de lege staat
 *    valt hij weg, want daar draagt `EmptyState` de gevulde knop naar de Doelcoach (K05); twee gevulde knoppen op één
 *    scherm is precies wat K02 verbiedt. Tijdens laden en na een fout blijft hij staan.
 */
function Doelacties({ metNieuw }: { readonly metNieuw: boolean }) {
  const router = useRouter();
  return (
    <Knoppenrij>
      <Pictogramknop glyph="file-document-multiple-outline" accessibilityLabel={t('doelen.sjablonen')} onPress={() => router.push('/doel/sjablonen')} />
      {metNieuw ? (
        <Button variant="primair" symbool="plus" onPress={() => router.push('/doel/plan')}>
          {t('doelen.nieuw')}
        </Button>
      ) : null}
    </Knoppenrij>
  );
}
