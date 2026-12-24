import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui';

/** De weg naar het feedbackformulier — QS8-1065 (K48). Op Profiel en op Instellingen. */
export function FeedbackIngang() {
  const router = useRouter();
  return (
    <Button variant="stil" block onPress={() => router.push('/feedback')}>
      {t('feedback.ingang')}
    </Button>
  );
}
