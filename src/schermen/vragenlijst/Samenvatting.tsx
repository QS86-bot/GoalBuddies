import { View } from 'react-native';

import { heldTekstSleutel, type Heldkeuze, type Heldsleutel } from '@/modules/helden';
import {
  CATEGORIE_GROEPEN,
  categorieLabels,
  gevoelLabels,
  GEVOELENS,
  groepLabels,
  MAX_EIGEN_GEVOEL,
  MAX_FOCUSGEBIEDEN,
  MINUTEN_OPTIES,
  minutenLabels,
  momentLabels,
  MOMENTEN,
  valkuilAntwoord,
  valkuilLabels,
  VALKUILEN,
  type Categorie,
  type Gevoel,
  type Minuten,
  type Moment,
  type Valkuil,
  type VragenlijstInvoer,
} from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Body, Button, Caption, Card, Choice, Meerkeuzelijst, Sectie } from '@/shared/ui';

import type { Antwoorden } from './antwoorden';
import { type BestaandeHeld, HeldUitslag } from './HeldUitslag';
import { EERSTE_HELDVRAAG, type Stap } from './stappen';
import { stijlen } from './stijlen';
import { EigenGevoel, eigenTeLang } from './vragen/Gevoel';

interface Props {
  readonly invoer: VragenlijstInvoer;
  readonly antwoorden: Pick<Antwoorden, 'zet' | 'wisselFocus' | 'wisselValkuil'>;
  readonly keuze: Heldkeuze;
  readonly bestaandeHeld: BestaandeHeld;
  readonly onKiesHeld: (held: Heldsleutel) => void;
  /** Alleen nog voor de held: die blijft een eigen stap (QS8-1036, V3 (b)). */
  readonly onWijzig: (naar: Stap) => void;
}

/** Voorstel, eigen woorden of allebei; "Overgeslagen" alleen als er niets staat. */
function gevoelAntwoord(gevoel: Gevoel | null, eigen: string | null, niets: string): string {
  const delen = [gevoel === null ? null : gevoelLabels()[gevoel], eigen].filter((d): d is string => d !== null);
  return delen.length === 0 ? niets : delen.join(' · ');
}

function heldAntwoord(keuze: Heldkeuze, bestaande: BestaandeHeld, niets: string): string {
  if (keuze.soort === 'quiz') return t(heldTekstSleutel(keuze.held, 'naam'));
  if (keuze.soort === 'gelijkspel') return t('vragenlijst.held.kies_een');
  return bestaande.soort === 'held' ? t(heldTekstSleutel(bestaande.held, 'naam')) : niets;
}

/**
 * "Dit heb je me verteld": elk antwoord klapt hier open en wordt hier gewijzigd — QS8-1036.
 *
 * ⚠️ **Wijzigen blijft op de samenvatting** (besluit Quinten 23-12-2026, V1 (a), V2 (a), V4 (a)). Focus en valkuil
 *    zijn een `Meerkeuzelijst`, tijd, moment en gevoel een uitklaplijst. Wat je hier wijzigt staat in dezelfde state
 *    als de vragen en gaat pas bij "Bewaren en verder" naar het profiel. Alleen de held is nog een knop naar zijn
 *    vragen (V3 (b)): hij komt uit vier antwoorden en niet uit één keuze. `tests/render/vragenlijst-samenvatting-wijzigen.test.ts`
 *    toetst dat geen andere regel nog een stap terug zet.
 *
 * ⚠️ Een antwoord staat hier één keer, in het veld van zijn regel (QS8-828).
 */
export function Samenvatting({ invoer, antwoorden: a, keuze, bestaandeHeld: bestaande, onKiesHeld, onWijzig }: Props) {
  const gebieden = (invoer.focus_areas ?? []) as Categorie[];
  const valkuilen = (invoer.what_breaks_it ?? []) as Valkuil[];
  const niets = t('vragenlijst.samenvatting.niets');
  // ⚠️ Ook de heldenvragen tellen mee voor "je hebt niets ingevuld".
  const alles =
    gebieden.length === 0 && valkuilen.length === 0 && (invoer.minutes_per_day ?? null) === null &&
    (invoer.when_i_do_it ?? null) === null && (invoer.feeling ?? null) === null && (invoer.feeling_own ?? null) === null &&
    keuze.soort === 'geen' && bestaande.soort !== 'held';
  return (
    <Card>
      <Sectie kop={t('vragenlijst.samenvatting.kop')} toelichting={t('vragenlijst.samenvatting.uitleg')}>
        {alles ? <Body muted>{t('vragenlijst.samenvatting.leeg')}</Body> : null}

        <Regels invoer={invoer} antwoorden={a} niets={niets} />

        <View style={stijlen.regel}>
          <Caption>{t('vragenlijst.held.vraag')}</Caption>
          <Button variant="stil" block onPress={() => onWijzig(EERSTE_HELDVRAAG)}>
            {heldAntwoord(keuze, bestaande, niets)}
          </Button>
        </View>

        <HeldUitslag keuze={keuze} bestaande={bestaande} onKies={onKiesHeld} />
        <DitHelpt valkuilen={valkuilen} />
      </Sectie>
    </Card>
  );
}

interface RegelProps {
  readonly invoer: VragenlijstInvoer;
  readonly antwoorden: Props['antwoorden'];
  readonly niets: string;
}

/** De vijf antwoorden die hier gewijzigd worden: elk een uitklapveld. */
function Regels({ invoer, antwoorden: a, niets }: RegelProps) {
  const minuten = (invoer.minutes_per_day ?? null) as Minuten | null;
  const moment = (invoer.when_i_do_it ?? null) as Moment | null;
  const groepen = groepLabels();

  return (
    <>
      <Meerkeuzelijst
        subtiel
        label={t('vragenlijst.focus.vraag')}
        groepen={CATEGORIE_GROEPEN.map((g) => ({
          sleutel: g.sleutel,
          label: groepen[g.sleutel],
          opties: g.leden.map((gebied) => ({ waarde: gebied as Categorie, label: categorieLabels()[gebied] })),
        }))}
        gekozen={(invoer.focus_areas ?? []) as Categorie[]}
        onWissel={a.wisselFocus}
        max={MAX_FOCUSGEBIEDEN}
        vol={t('vragenlijst.focus.vol')}
        leeg={niets}
      />
      {/* ⚠️ Geen gekozen waarde is een waarde die in geen enkele optie staat: de lijst kiest nooit zelf. */}
      <Choice
        subtiel
        label={t('vragenlijst.tijd.vraag')}
        opties={MINUTEN_OPTIES.map((m) => ({ waarde: m, label: minutenLabels()[m] }))}
        waarde={minuten ?? (0 as Minuten)}
        veldtekst={minuten === null ? niets : undefined}
        onKies={(m) => a.zet({ minutes_per_day: m })}
      />
      <Choice
        subtiel
        label={t('vragenlijst.moment.vraag')}
        opties={MOMENTEN.map((m) => ({ waarde: m, label: momentLabels()[m] }))}
        waarde={moment ?? ('' as Moment)}
        veldtekst={moment === null ? niets : undefined}
        onKies={(m) => a.zet({ when_i_do_it: m })}
      />
      <Meerkeuzelijst
        subtiel
        label={t('vragenlijst.valkuil.vraag')}
        groepen={[{ sleutel: 'alle', opties: VALKUILEN.map((v) => ({ waarde: v, label: valkuilLabels()[v] })) }]}
        gekozen={(invoer.what_breaks_it ?? []) as Valkuil[]}
        onWissel={a.wisselValkuil}
        leeg={niets}
      />
      <GevoelRegel invoer={invoer} antwoorden={a} niets={niets} />
    </>
  );
}

function GevoelRegel({ invoer, antwoorden: a, niets }: RegelProps) {
  const gevoel = (invoer.feeling ?? null) as Gevoel | null;
  const eigen = invoer.feeling_own ?? null;
  return (
    <>
      {/* Nog eens op het gekozen voorstel tikken haalt het weg, zoals op de vraag. */}
      <Choice
        subtiel
        label={t('vragenlijst.gevoel.regel')}
        opties={GEVOELENS.map((g) => ({ waarde: g, label: gevoelLabels()[g] }))}
        waarde={gevoel ?? ('' as Gevoel)}
        veldtekst={gevoelAntwoord(gevoel, eigen, niets)}
        onKies={(g) => a.zet({ feeling: g === gevoel ? null : g })}
        onder={<EigenGevoel eigen={eigen} onEigen={(tekst) => a.zet({ feeling_own: tekst })} />}
      />
      {/* ⚠️ Dicht is het veld weg, de weigering niet: de bewaarknop staat dan uit, en dit zegt waarom. */}
      {eigenTeLang(eigen) ? <Caption danger>{t('vragenlijst.gevoel.eigen_te_lang', { max: MAX_EIGEN_GEVOEL })}</Caption> : null}
    </>
  );
}

function DitHelpt({ valkuilen }: { readonly valkuilen: readonly Valkuil[] }) {
  if (valkuilen.length === 0) return null;

  return (
    <View style={stijlen.helpt}>
      <Caption>{t('vragenlijst.samenvatting.dit_helpt')}</Caption>
      {valkuilen.map((v) => (
        <Body key={v} muted>{valkuilAntwoord(v).antwoord}</Body>
      ))}
    </View>
  );
}
