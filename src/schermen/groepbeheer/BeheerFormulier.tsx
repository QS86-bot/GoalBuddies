import {
  bewijseisLabels,
  BEWIJSEISEN,
  GOEDKEURINGSREGELS,
  goedkeuringsregelLabels,
  goedkeuringsregelUitleg,
  huddledagen,
  OMSCHRIJVING_MAX,
  QUORUM_MAX,
  QUORUM_MIN,
  SEIZOENSCADANSEN,
  seizoenscadansLabels,
  voertaalLabels,
  VOERTALEN,
  type Goedkeuringsregel,
  type Seizoenscadans,
  type Voertaal,
} from '@/modules/buddies';
import { categorieLabels } from '@/modules/goals';
import { CATEGORIEEN_IN_KEUZEVOLGORDE, type Categorie } from '@/shared/categorieen';
import { t } from '@/shared/i18n';
import { telTekens } from '@/shared/tekst';
import { Bevestiging, bevestigingen, Button, Caption, Card, Choice, Field, Toelichting } from '@/shared/ui';

import type { BeheerContext } from './context';
import { useFormulier, type FormulierWaarden, type ZetVeld } from './formulier';
import { useOpslaan } from './opslaan';

interface VeldenProps {
  readonly w: FormulierWaarden;
  readonly zet: ZetVeld;
}

function BasisVelden({ w, zet }: VeldenProps) {
  return (
    <>
      <Field
        label={t('beheer.naam')}
        value={w.naam}
        onChangeText={(v) => zet('naam', v)}
        maxLength={60}
        placeholder={t('beheer.naam_hint')}
      />
      <Choice
        label={t('beheer.huddledag_label')}
        hint={t('beheer.huddledag_hint')}
        opties={huddledagen().map((d) => ({ waarde: d.waarde, label: d.label }))}
        waarde={w.huddledag}
        onKies={(v) => zet('huddledag', v)}
      />
      <Toelichting onderwerp={t('beheer.huddledag_label')} tekst={t('beheer.huddledag_uitleg')} />
      {/*
        ⚠️ **De bijlage-optie is er in 0150 uit** (QS8-261): hij bestond overal behalve waar hij afgedwongen moest worden.
           Hij komt terug samen met het uploadpad.

        ⚠️ **Het bijschrift droeg twee beweringen en maar één ervan is verlopen.** "Bijlagen kunnen nog niet" ging over een
           stand die niet meer te kiezen is; "wijzigen raakt bestaande afrondingen niet" gaat over deze keuze zelf en is
           onverminderd waar (`beheer.bewijs_wijzigen`). De grendel eronder is `completions_evidence`, op `before insert`
           (0021, ongewijzigd door 0150): een afronding die er al is, wordt nooit opnieuw langs de eis gehaald. Verandert
           die timing ooit, dan wordt deze zin onwaar en hoort hij hier weg.
      */}
      <Choice
        label={t('beheer.bewijs_label')}
        hint={t('beheer.bewijs_hint')}
        opties={BEWIJSEISEN.map((e) => ({ waarde: e, label: bewijseisLabels()[e] }))}
        waarde={w.bewijseis}
        onKies={(v) => zet('bewijseis', v)}
      />
      <Caption>{t('beheer.bewijs_wijzigen')}</Caption>
    </>
  );
}

/**
 * ⚠️ **Wél in dit formulier en niet in een eigen kaart met een bevestiging, anders dan de zichtbaarheid.** Omzetten zet hier
 *    niets open over anderen: de drempel wordt bij het indienen bevroren (migratie 0107), dus weken die al op een
 *    bevestiging wachten houden de regel van toen. En de cadans bepaalt alleen wanneer er één bericht met groepstotalen
 *    komt; een recap die al verstuurd is, staat in `season_recaps` en wordt niet opnieuw gemaakt.
 */
function GoedkeuringVelden({ w, zet }: VeldenProps) {
  return (
    <>
      <Choice
        label={t('goedkeuringsregel.kop')}
        opties={GOEDKEURINGSREGELS.map((r) => ({ waarde: r, label: goedkeuringsregelLabels()[r] }))}
        waarde={w.regel}
        onKies={(v) => zet('regel', v as Goedkeuringsregel)}
      />
      <Caption>{goedkeuringsregelUitleg()[w.regel]}</Caption>
      {w.regel === 'quorum' ? (
        <Field
          label={t('goedkeuringsregel.quorum_veld')}
          hint={t('goedkeuringsregel.quorum_hint', { min: QUORUM_MIN, max: QUORUM_MAX })}
          value={w.quorum}
          onChangeText={(v) => zet('quorum', v)}
          keyboardType="number-pad"
          maxLength={2}
        />
      ) : null}
      <Toelichting onderwerp={t('goedkeuringsregel.kop')} tekst={t('goedkeuringsregel.niet_terugwerkend')} />
      <Choice
        label={t('seizoen.kop')}
        opties={SEIZOENSCADANSEN.map((c) => ({ waarde: c, label: seizoenscadansLabels()[c] }))}
        waarde={w.cadans}
        onKies={(v) => zet('cadans', v as Seizoenscadans)}
      />
      <Toelichting onderwerp={t('seizoen.kop')} tekst={t('seizoen.uitleg')} />
    </>
  );
}

/**
 * ⚠️ **Wél in dit formulier, net als de goedkeuringsregel.** Deze drie zijn gegevens over de groep (zoals de naam) en geen
 *    toestemming: ze zetten uit zichzelf niets open. Pas de schakelaar in `OntdekKaart` maakt de groep vindbaar, en die
 *    staat daarom in een eigen kaart met een bevestiging.
 *
 * ⚠️ `telTekens()` en niet `value.length`: Postgres telt codepunten en JavaScript UTF-16-eenheden (CLAUDE.md).
 */
function OntdekVelden({ w, zet }: VeldenProps) {
  return (
    <>
      <Choice
        label={t('ontdek.categorie_label')}
        hint={t('ontdek.categorie_hint')}
        opties={[
          { waarde: 'geen' as const, label: t('ontdek.geen_keuze') },
          ...CATEGORIEEN_IN_KEUZEVOLGORDE.map((c) => ({ waarde: c, label: categorieLabels()[c] })),
        ]}
        waarde={w.categorie}
        onKies={(v) => zet('categorie', v as Categorie | 'geen')}
      />
      <Field
        label={t('ontdek.omschrijving_label')}
        hint={t('ontdek.omschrijving_hint')}
        value={w.omschrijving}
        onChangeText={(v) => zet('omschrijving', v)}
        multiline
      />
      <Caption>{`${telTekens(w.omschrijving)}/${OMSCHRIJVING_MAX}`}</Caption>
      <Choice
        label={t('ontdek.voertaal_label')}
        hint={t('ontdek.voertaal_hint')}
        opties={[
          { waarde: 'geen' as const, label: t('ontdek.geen_keuze') },
          ...VOERTALEN.map((v) => ({ waarde: v, label: voertaalLabels()[v] })),
        ]}
        waarde={w.voertaal}
        onKies={(v) => zet('voertaal', v as Voertaal | 'geen')}
      />
    </>
  );
}

export function BeheerFormulier({ ctx }: { readonly ctx: BeheerContext }) {
  const { w, zet } = useFormulier(ctx.groep);
  const opslaan = useOpslaan(ctx, w);
  return (
    <Card>
      <BasisVelden w={w} zet={zet} />
      <GoedkeuringVelden w={w} zet={zet} />
      <OntdekVelden w={w} zet={zet} />
      {opslaan.huddleVraag ? (
        <Bevestiging
          tekst={bevestigingen().huddledagVerzetten}
          bezig={opslaan.bezig}
          onBevestig={() => void opslaan.bewaar()}
          onAnnuleer={opslaan.annuleer}
        />
      ) : (
        <Button symbool="content-save-outline"
          variant="primair"
          block
          busy={opslaan.bezig}
          disabled={telTekens(w.omschrijving) > OMSCHRIJVING_MAX}
          onPress={() => void opslaan.slaOp()}
        >
          {t('beheer.opslaan')}
        </Button>
      )}
    </Card>
  );
}
