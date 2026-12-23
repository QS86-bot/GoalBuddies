import { useLocalSearchParams } from 'expo-router';

import { Todofotoscherm } from '@/schermen/todofoto';
import { useVolgTaal } from '@/shared/i18n/react';

/** Eén foto uit To-do met zijn actiepunten als spelden — QS8-901. */
export default function Todofoto() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Todofotoscherm key={id} fotoId={id} />;
}

export { TabFout as ErrorBoundary } from '@/shared/ui';
