import { useState } from 'react';

import { FEEDBACK_MAX, stuurFeedback, type FeedbackReden } from '@/modules/feedback';
import { t } from '@/shared/i18n';
import { telTekens } from '@/shared/tekst';
import { Body, Button, Card, Field } from '@/shared/ui';

/** De zin per reden; een functie, want de taal ligt niet vast op importtijd. */
function foutzin(reden: FeedbackReden): string {
  switch (reden) {
    case 'leeg':
      return t('feedback.leeg');
    case 'te_lang':
      return t('feedback.te_lang', { max: FEEDBACK_MAX });
    case 'limiet':
      return t('feedback.limiet');
    case 'fout':
      return t('feedback.mislukt');
  }
}

/**
 * Feedback versturen — QS8-1065 (K48).
 *
 * ⚠️ **De bevestiging belooft geen antwoord**: de beheerder krijgt de tekst zonder naam van de indiener.
 * ⚠️ Het veld wordt pas geleegd nadat de server het heeft aangenomen; bij een fout houd je je tekst.
 */
export function FeedbackFormulier() {
  const [tekst, setTekst] = useState('');
  const [bezig, setBezig] = useState(false);
  const [reden, setReden] = useState<FeedbackReden | null>(null);
  const [verstuurd, setVerstuurd] = useState(false);

  function wijzig(nieuw: string) {
    setTekst(nieuw);
    setVerstuurd(false);
  }

  async function verstuur() {
    setBezig(true);
    setReden(null);
    setVerstuurd(false);
    const uitkomst = await stuurFeedback(tekst);
    setBezig(false);
    if (!uitkomst.ok) {
      setReden(uitkomst.reden);
      return;
    }
    setTekst('');
    setVerstuurd(true);
  }

  return (
    <Card>
      <Body muted>{t('feedback.uitleg')}</Body>
      <Field
        label={t('feedback.veld')}
        value={tekst}
        onChangeText={wijzig}
        multiline
        onderschrift={t('feedback.teller', { aantal: telTekens(tekst), max: FEEDBACK_MAX })}
        {...(reden === null ? {} : { error: foutzin(reden) })}
        knoppen={
          <Button symbool="send" variant="primair" busy={bezig} onPress={() => void verstuur()}>
            {t('feedback.versturen')}
          </Button>
        }
      />
      {verstuurd ? <Body>{t('feedback.verstuurd')}</Body> : null}
    </Card>
  );
}
