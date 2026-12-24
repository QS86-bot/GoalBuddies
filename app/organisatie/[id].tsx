import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/modules/auth';
import { toonCode } from '@/modules/buddies';
import {
  archiveerOrganisatie,
  benoemBeheerder,
  fetchMijnOrganisaties,
  fetchOrganisatieleden,
  fetchOrganisatieteams,
  fetchUitnodigcode,
  maakTeam,
  treedTerugAlsBeheerder,
  verlaatOrganisatie,
  vernieuwOrganisatiecode,
  zetLidUit,
  type Organisatie,
  type Organisatielid,
  type Resultaat,
} from '@/modules/organisaties';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import {
  AsyncView,
  Bevestiging,
  Body,
  Button,
  Caption,
  Card,
  Field,
  MeerKnop,
  Regel,
  Regellijst,
  Screen,
  Sectie,
  Subheading,
  useAsync,
  useBladerlijst,
  type BevestigingsTekst,
  knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Een organisatie: leden, teams en (voor een beheerder) de uitnodigcode — QS8-657.
 *
 * ⚠️ **Niet gevonden en geen lid is één lege staat met één zin.** De lijst met
 *    je organisaties bevat alleen wat je mag zien; een verzonnen id en een
 *    organisatie waar je niet in zit zijn hier niet te onderscheiden, en dat is
 *    met opzet — anders is dit scherm een orakel voor bestaande id's.
 *
 * ⚠️ **De rol bepaalt alleen welke knoppen er staan.** De server toetst elke
 *    handeling opnieuw en antwoordt `niet_toegestaan`.
 *
 * ⚠️ **De teamnamen zijn tekst en geen link, en dat is een keuze.**
 *    `/groep/<id>` is voor niet-teamleden een leeg scherm, en voor de meeste
 *    lezers hier is dat zo. Een link die voor de meesten nergens heen leidt is
 *    een dood eind; wie in het team zit, vindt het team bij zijn groepen.
 */
export default function OrganisatieScherm() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  const mijn = useAsync(() => fetchMijnOrganisaties(), [id]);
  const organisatie = mijn.data?.find((o) => o.id === id);

  return (
    <Screen
      title={organisatie?.naam ?? t('organisatie.eyebrow')}
      eyebrow={organisatie === undefined ? undefined : t('organisatie.eyebrow')}
      terug={{ naar: '/profiel' }}
    >
      <AsyncView
        loading={mijn.loading}
        error={mijn.error}
        data={organisatie}
        isEmpty={() => false}
        onRetry={mijn.herlaad}
        empty={{
          symbool: 'onbekend', title: t('organisatie.niet_gevonden_titel'),
          body: t('organisatie.niet_gevonden_tekst'),
        }}
      >
        {(org) => <Inhoud organisatie={org} onRolGewijzigd={mijn.herlaad} />}
      </AsyncView>
    </Screen>
  );
}

function Inhoud({
  organisatie,
  onRolGewijzigd,
}: {
  readonly organisatie: Organisatie;
  readonly onRolGewijzigd: () => void;
}) {
  const beheerder = organisatie.rol === 'admin';
  // Uitzetten wisselt de code (0316); dit getal laat het codeblok opnieuw lezen.
  const [codeVersie, setCodeVersie] = useState(0);

  return (
    <View style={styles.blokken}>
      <Caption>
        {beheerder ? t('organisatie.jouw_rol_beheerder') : t('organisatie.jouw_rol_lid')}
      </Caption>
      <Ledenblok
        organisatieId={organisatie.id}
        beheerder={beheerder}
        onUitgezet={() => setCodeVersie((n) => n + 1)}
        onTeruggetreden={onRolGewijzigd}
      />
      <Teamsblok organisatieId={organisatie.id} beheerder={beheerder} />
      {beheerder ? <Codeblok organisatieId={organisatie.id} versie={codeVersie} /> : null}
      {beheerder ? <Archiveren organisatie={organisatie} /> : null}
      <Verlaten organisatieId={organisatie.id} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Gedeeld
// ---------------------------------------------------------------------------

function MeerLaden({
  heeftMeer,
  bezig,
  fout,
  onPress,
}: {
  readonly heeftMeer: boolean;
  readonly bezig: boolean;
  readonly fout: boolean;
  readonly onPress: () => void;
}) {
  if (!heeftMeer) return null;
  return (
    <View style={styles.blok}>
      {fout ? <Caption danger>{t('organisatie.meer_mislukt')}</Caption> : null}
      <Button symbool="chevron-down" variant="secundair" busy={bezig} onPress={onPress}>
        {t('organisatie.meer_laden')}
      </Button>
    </View>
  );
}

/** Eén handeling met bevestiging: bezig, fout en uitvoeren op één plek. */
function useHandeling() {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function voerUit<T>(
    actie: () => Promise<Resultaat<T>>,
    bijSucces: (waarde: T) => void,
  ): Promise<void> {
    setBezig(true);
    setFout(null);
    const uitkomst = await actie();
    setBezig(false);
    if (uitkomst.ok) bijSucces(uitkomst.waarde);
    else setFout(uitkomst.melding);
  }

  return { bezig, fout, voerUit, wisFout: () => setFout(null) };
}

// ---------------------------------------------------------------------------
// Leden
// ---------------------------------------------------------------------------

interface LedenblokProps {
  readonly organisatieId: string;
  readonly beheerder: boolean;
  readonly onUitgezet: () => void;
  readonly onTeruggetreden: () => void;
}

/** Wat een rij kan, na een tik op de knop met drie puntjes. */
type Ledenhandeling = 'benoemen' | 'uitzetten' | 'terugtreden';
type LedenStap = 'dicht' | 'menu' | Ledenhandeling;

/**
 * De handelingen op één rij — QS8-879.
 *
 * ⚠️ **Een lid krijgt hier niets** (besluit 6): zonder beheerdersrol is de lijst leeg en staat
 *    er geen knop. Een beheerder krijgt bij een gewoon lid *benoemen* en *uitzetten*, bij
 *    zichzelf alleen *terugtreden*, en bij een andere beheerder niets: niemand degradeert of
 *    zet een andere beheerder uit (keuze 9 van 0316, keuze 2 van 0318).
 * ⚠️ **De server toetst alles opnieuw.** Deze lijst bepaalt alleen welke knoppen er staan.
 */
function rijHandelingen(
  beheerder: boolean,
  lid: Organisatielid,
  eigenId: string | null,
): readonly Ledenhandeling[] {
  if (!beheerder) return [];
  if (lid.userId === eigenId) return lid.rol === 'admin' ? ['terugtreden'] : [];
  return lid.rol === 'member' ? ['benoemen', 'uitzetten'] : [];
}

function Ledenblok({ organisatieId, beheerder, onUitgezet, onTeruggetreden }: LedenblokProps) {
  const { userId } = useSession();
  const lijst = useBladerlijst((na) => fetchOrganisatieleden(organisatieId, na), [organisatieId]);
  // Eén rij tegelijk heeft een menu of bevestiging open; een tweede openen sluit de eerste.
  const [actief, setActief] = useState<{ userId: string; stap: LedenStap } | null>(null);

  function klaar(handeling: Ledenhandeling) {
    setActief(null);
    // Ook na terugtreden: anders blijft je eigen rij "beheerder" zeggen terwijl de kop "lid" zegt.
    lijst.herlaad();
    if (handeling === 'terugtreden') onTeruggetreden();
    if (handeling === 'uitzetten') onUitgezet();
  }

  return (
    <Card>
      <Sectie kop={t('organisatie.leden_kop')}>
      <AsyncView
        loading={lijst.loading}
        error={lijst.error}
        data={lijst.rijen}
        isEmpty={(rijen) => rijen.length === 0}
        onRetry={lijst.herlaad}
        empty={{ title: t('organisatie.leden_leeg_titel'), body: t('organisatie.leden_leeg_tekst') }}
      >
        {(rijen) => (
          <View style={styles.blok}>
            {rijen.map((lid) => (
              <Ledenrij
                key={lid.userId}
                organisatieId={organisatieId}
                lid={lid}
                eigen={lid.userId === userId}
                handelingen={rijHandelingen(beheerder, lid, userId)}
                stap={actief?.userId === lid.userId ? actief.stap : 'dicht'}
                onStap={(stap) => setActief(stap === 'dicht' ? null : { userId: lid.userId, stap })}
                onKlaar={klaar}
              />
            ))}
            <MeerLaden
              heeftMeer={lijst.heeftMeer}
              bezig={lijst.bezig}
              fout={lijst.meerFout}
              onPress={() => void lijst.laadMeer()}
            />
          </View>
        )}
      </AsyncView>
      </Sectie>
    </Card>
  );
}

function bevestigingsTekst(handeling: Ledenhandeling, naam: string): BevestigingsTekst {
  return {
    titel: t(`organisatie.${handeling}_titel`),
    uitleg: t(`organisatie.${handeling}_uitleg`, { naam }),
    bevestig: t(`organisatie.${handeling}_bevestig`, { naam }),
  };
}

function voerHandelingUit(
  handeling: Ledenhandeling,
  organisatieId: string,
  lid: Organisatielid,
): Promise<Resultaat<true>> {
  if (handeling === 'benoemen') return benoemBeheerder(organisatieId, lid.userId);
  if (handeling === 'uitzetten') return zetLidUit(organisatieId, lid.userId);
  return treedTerugAlsBeheerder(organisatieId);
}

interface LedenrijProps {
  readonly organisatieId: string;
  readonly lid: Organisatielid;
  readonly eigen: boolean;
  readonly handelingen: readonly Ledenhandeling[];
  readonly stap: LedenStap;
  readonly onStap: (stap: LedenStap) => void;
  readonly onKlaar: (handeling: Ledenhandeling) => void;
}

/**
 * ⚠️ **Een rij is even hoog met en zonder knop** (QS8-773, besluit van Quinten: variant B).
 *    De knop met drie puntjes heeft een raakvlak van `RAAKMAAT_GROF` (32) en een rij heeft
 *    daar minstens de hoogte van (QS8-909); de woorden van de handelingen staan pas in het menu
 *    eronder. Het menu en de bevestiging staan **in** de lijst en niet erboven:
 *    een zwevend vlak legt zich op native over de rijen eronder en vangt hun
 *    aanrakingen.
 */
function Ledenrij({ organisatieId, lid, eigen, handelingen, stap, onStap, onKlaar }: LedenrijProps) {
  const label = eigen
    ? t('organisatie.eigen_acties_label')
    : t('organisatie.acties_label', { naam: lid.naam });
  return (
    <View style={styles.blok}>
      <View style={styles.ledenrij}>
        <View style={styles.naam}>
          <Body>{lid.naam}</Body>
        </View>
        {lid.rol === 'admin' ? <Caption>{t('organisatie.rol_beheerder')}</Caption> : null}
        {handelingen.length > 0 ? (
          <MeerKnop
            accessibilityLabel={label}
            open={stap !== 'dicht'}
            onPress={() => onStap(stap === 'dicht' ? 'menu' : 'dicht')}
          />
        ) : null}
      </View>
      <Ledenstappen
        organisatieId={organisatieId}
        lid={lid}
        handelingen={handelingen}
        stap={stap}
        onStap={onStap}
        onKlaar={onKlaar}
      />
    </View>
  );
}

function menuLabel(handeling: Ledenhandeling, naam: string): string {
  if (handeling === 'terugtreden') return t('organisatie.terugtreden_knop');
  return t(`organisatie.${handeling}_label`, { naam });
}

/** Het menu en de bevestiging onder een rij; ze staan in de lijst en zweven niet. */
function Ledenstappen({
  organisatieId,
  lid,
  handelingen,
  stap,
  onStap,
  onKlaar,
}: Omit<LedenrijProps, 'eigen'>) {
  const handeling = useHandeling();

  if (stap === 'dicht') return null;
  if (stap === 'menu') {
    return (
      <View style={styles.rij}>
        {handelingen.map((h) => (
          <Button
            key={h}
            variant="stil"
            accessibilityLabel={menuLabel(h, lid.naam)}
            onPress={() => onStap(h)}
          >
            {t(`organisatie.${h}_knop`)}
          </Button>
        ))}
      </View>
    );
  }

  return (
    <Bevestiging
      tekst={bevestigingsTekst(stap, lid.naam)}
      bezig={handeling.bezig}
      fout={handeling.fout}
      onAnnuleer={() => {
        onStap('dicht');
        handeling.wisFout();
      }}
      onBevestig={() =>
        void handeling.voerUit(
          () => voerHandelingUit(stap, organisatieId, lid),
          () => onKlaar(stap),
        )
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

function Teamsblok({
  organisatieId,
  beheerder,
}: {
  readonly organisatieId: string;
  readonly beheerder: boolean;
}) {
  const lijst = useBladerlijst((na) => fetchOrganisatieteams(organisatieId, na), [organisatieId]);

  return (
    <Card>
      <Sectie kop={t('organisatie.teams_kop')} hulp={t('organisatie.teams_uitleg')}>
      <AsyncView
        loading={lijst.loading}
        error={lijst.error}
        data={lijst.rijen}
        isEmpty={(rijen) => rijen.length === 0}
        onRetry={lijst.herlaad}
        empty={{
          title: t('organisatie.teams_leeg_titel'),
          body: t('organisatie.teams_leeg_tekst'),
        }}
      >
        {(rijen) => (
          <View style={styles.blok}>
            <Regellijst>
              {rijen.map((team) => (
                <Regel key={team.id} markering={{ soort: 'leeg' }} titel={team.naam} />
              ))}
            </Regellijst>
            <MeerLaden
              heeftMeer={lijst.heeftMeer}
              bezig={lijst.bezig}
              fout={lijst.meerFout}
              onPress={() => void lijst.laadMeer()}
            />
          </View>
        )}
      </AsyncView>
      {beheerder ? <TeamAanmaken organisatieId={organisatieId} onGemaakt={lijst.herlaad} /> : null}
      </Sectie>
    </Card>
  );
}

function TeamAanmaken({
  organisatieId,
  onGemaakt,
}: {
  readonly organisatieId: string;
  readonly onGemaakt: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [gemaakt, setGemaakt] = useState(false);

  if (open) {
    return (
      <TeamFormulier
        organisatieId={organisatieId}
        onKlaar={(isGemaakt) => {
          setOpen(false);
          if (isGemaakt) {
            setGemaakt(true);
            onGemaakt();
          }
        }}
      />
    );
  }

  return (
    <View style={styles.blok}>
      {gemaakt ? <Caption>{t('organisatie.team_gemaakt')}</Caption> : null}
      <Button symbool="plus" variant="secundair" onPress={() => setOpen(true)}>
        {t('organisatie.team_nieuw_knop')}
      </Button>
    </View>
  );
}

function TeamFormulier({
  organisatieId,
  onKlaar,
}: {
  readonly organisatieId: string;
  readonly onKlaar: (gemaakt: boolean) => void;
}) {
  const [naam, setNaam] = useState('');
  const handeling = useHandeling();

  return (
    <View style={styles.blok}>
      <Field
        label={t('organisatie.team_naam_label')}
        hint={t('organisatie.team_naam_hint')}
        value={naam}
        onChangeText={setNaam}
        autoCorrect={false}
        {...(handeling.fout === null ? {} : { error: handeling.fout })}
        knoppen={
          <>
            <Button symbool="check"
              variant="primair"
              busy={handeling.bezig}
              onPress={() =>
                void handeling.voerUit(
                  () => maakTeam(organisatieId, naam),
                  () => onKlaar(true),
                )
              }
            >
              {t('organisatie.team_opslaan')}
            </Button>
            <Button symbool="close" variant="stil" disabled={handeling.bezig} onPress={() => onKlaar(false)}>
              {t('organisatie.team_annuleren')}
            </Button>
          </>
        }
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// De uitnodigcode (alleen beheerder)
// ---------------------------------------------------------------------------

type Codeactie = 'vernieuwen' | 'intrekken';

function codeTekst(actie: Codeactie): BevestigingsTekst {
  return actie === 'vernieuwen'
    ? {
        titel: t('organisatie.code_vernieuwen_titel'),
        uitleg: t('organisatie.code_vernieuwen_uitleg'),
        bevestig: t('organisatie.code_vernieuwen_bevestig'),
      }
    : {
        titel: t('organisatie.code_intrekken_titel'),
        uitleg: t('organisatie.code_intrekken_uitleg'),
        bevestig: t('organisatie.code_intrekken_bevestig'),
      };
}

function Codeblok({
  organisatieId,
  versie,
}: {
  readonly organisatieId: string;
  readonly versie: number;
}) {
  const code = useAsync(() => fetchUitnodigcode(organisatieId), [organisatieId, versie]);

  return (
    <Card>
      <Sectie kop={t('organisatie.code_kop')} hulp={code.data === null || code.data === undefined ? undefined : t('organisatie.code_uitleg')}>
      <AsyncView
        loading={code.loading}
        error={code.error}
        data={code.data}
        isEmpty={(waarde) => waarde === null}
        onRetry={code.herlaad}
        empty={{
          title: t('organisatie.code_leeg_titel'),
          body: t('organisatie.code_leeg_tekst'),
        }}
      >
        {(waarde) =>
          waarde === null ? null : (
            <CodeActies
              organisatieId={organisatieId}
              code={waarde.code}
              ingetrokken={waarde.ingetrokken}
              onVerandert={code.herlaad}
            />
          )
        }
      </AsyncView>
      </Sectie>
    </Card>
  );
}

interface CodeActiesProps {
  readonly organisatieId: string;
  readonly code: string;
  readonly ingetrokken: boolean;
  readonly onVerandert: () => void;
}

function CodeActies({ organisatieId, code, ingetrokken, onVerandert }: CodeActiesProps) {
  const [actie, setActie] = useState<Codeactie | null>(null);
  const handeling = useHandeling();

  function stop() {
    setActie(null);
    handeling.wisFout();
  }

  return (
    <View style={styles.blok}>
      <Subheading>{toonCode(code)}</Subheading>
      {ingetrokken ? <Caption>{t('organisatie.code_ingetrokken')}</Caption> : null}
      {actie === null ? (
        <CodeKnoppen ingetrokken={ingetrokken} onKies={setActie} />
      ) : (
        <Bevestiging
          tekst={codeTekst(actie)}
          bezig={handeling.bezig}
          fout={handeling.fout}
          onAnnuleer={stop}
          onBevestig={() =>
            void handeling.voerUit(
              () => vernieuwOrganisatiecode(organisatieId, actie === 'intrekken'),
              () => {
                stop();
                onVerandert();
              },
            )
          }
        />
      )}
    </View>
  );
}

function CodeKnoppen({
  ingetrokken,
  onKies,
}: {
  readonly ingetrokken: boolean;
  readonly onKies: (actie: Codeactie) => void;
}) {
  return (
    <View style={styles.rij}>
      <Button variant="secundair" onPress={() => onKies('vernieuwen')}>
        {t('organisatie.code_vernieuwen_knop')}
      </Button>
      {ingetrokken ? null : (
        <Button variant="stil" onPress={() => onKies('intrekken')}>
          {t('organisatie.code_intrekken_knop')}
        </Button>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Archiveren — QS8-880
// ---------------------------------------------------------------------------

/**
 * Een beheerder archiveert de organisatie (besluit 13, V1–V5 van 10-12-2026).
 *
 * ⚠️ **Alleen een beheerder ziet het blok, maar de server beslist.** Een lid met een oud scherm krijgt
 *    `niet_toegestaan` terug (0364).
 *
 * ⚠️ **Na afloop naar het profiel, met de melding als routeparameter.** De organisatie is daarna ook voor de beheerder
 *    onleesbaar (0316), dus dit scherm kan niet blijven staan. De parameter draagt geen naam: een link mag niets laten
 *    zeggen wat niet gebeurd is, en de algemene zin is dezelfde voor iedereen.
 */
function Archiveren({ organisatie }: { readonly organisatie: Organisatie }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const handeling = useHandeling();

  if (!open) {
    return (
      <Card>
        <Sectie kop={t('organisatie.archief_kop')} hulp={t('organisatie.archief_uitleg')}>
          <Button variant="secundair" onPress={() => setOpen(true)}>
            {t('organisatie.archiveren_knop')}
          </Button>
        </Sectie>
      </Card>
    );
  }

  return (
    <Bevestiging
      tekst={{
        titel: t('organisatie.archiveren_titel', { naam: organisatie.naam }),
        uitleg: t('organisatie.archiveren_uitleg'),
        bevestig: t('organisatie.archiveren_bevestig', { naam: organisatie.naam }),
      }}
      bezig={handeling.bezig}
      fout={handeling.fout}
      onAnnuleer={() => {
        setOpen(false);
        handeling.wisFout();
      }}
      onBevestig={() =>
        void handeling.voerUit(
          () => archiveerOrganisatie(organisatie.id),
          () => router.replace({ pathname: '/instellingen/[onderdeel]', params: { onderdeel: 'privacy', organisatie: 'gearchiveerd' } }),
        )
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Verlaten
// ---------------------------------------------------------------------------

function Verlaten({ organisatieId }: { readonly organisatieId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const handeling = useHandeling();

  if (!open) {
    return (
      <Button variant="stil" onPress={() => setOpen(true)}>
        {t('organisatie.verlaten_knop')}
      </Button>
    );
  }

  return (
    <Bevestiging
      tekst={{
        titel: t('organisatie.verlaten_titel'),
        uitleg: t('organisatie.verlaten_uitleg'),
        bevestig: t('organisatie.verlaten_bevestig'),
      }}
      bezig={handeling.bezig}
      fout={handeling.fout}
      onAnnuleer={() => {
        setOpen(false);
        handeling.wisFout();
      }}
      onBevestig={() =>
        void handeling.voerUit(
          () => verlaatOrganisatie(organisatieId),
          () => router.replace('/profiel'),
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  blokken: { gap: space.blokGap + 3 },
  blok: { gap: space.blokGap },
  // Vaste hoogte: geen wrap en een knop van 32, zodat een rij met en zonder knop even hoog is.
  ledenrij: { flexDirection: 'row', gap: space.blokGap, alignItems: 'center', minHeight: 48 },
  naam: { flex: 1, minWidth: 0 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  rij: knoppenrij,
});
