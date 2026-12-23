import { useLocalSearchParams } from 'expo-router';

import { Todofotoscherm } from '@/schermen/todofoto';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Screen } from '@/shared/ui';

/** Eén foto uit To-do met zijn actiepunten als spelden — QS8-901. */
export default function Todofoto() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen title={t('todofoto.titel')} terug={{ naar: '/lijst', label: t('lijst.titel') }}>
      <Todofotoscherm key={id} fotoId={id} />
    </Screen>
  );
}

export { TabFout as ErrorBoundary } from '@/shared/ui';
