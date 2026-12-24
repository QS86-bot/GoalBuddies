import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { Screen } from '@/shared/ui';
import { BeheerderFeedbackIngang, FeedbackFormulier } from '@/schermen/feedback';
import { useVolgTaal } from '@/shared/i18n/react';

/** Feedback — QS8-1065 (K48). */
export default function Feedback() {
  useVolgTaal();
  const router = useRouter();
  return (
    <Screen title={t('feedback.titel')} terug={{ naar: '/profiel' }}>
      <FeedbackFormulier />
      <BeheerderFeedbackIngang onOpen={() => router.push('/meldingen')} />
    </Screen>
  );
}
