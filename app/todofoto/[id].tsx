import { useLocalSearchParams } from 'expo-router';

import { Todofotoscherm } from '@/schermen/todofoto';

/** Eén foto uit To-do met zijn actiepunten als spelden — QS8-901. */
export default function Todofoto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Todofotoscherm key={id} fotoId={id} />;
}

export { TabFout as ErrorBoundary } from '@/shared/ui';
