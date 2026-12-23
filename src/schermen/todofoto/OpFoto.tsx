import { useRouter } from 'expo-router';

import type { Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { Pictogramknop } from '@/shared/ui';

/** Het teken in De Lijst bij een taak die op een foto geprikt is — QS8-901. Alleen de eigenaar krijgt `foto_id`. */
export function OpFoto({ taak }: { readonly taak: Taak }) {
  const router = useRouter();
  const fotoId = taak.foto_id;
  if (fotoId === null) return null;

  return (
    <Pictogramknop
      glyph="map-marker-outline"
      tekst={t('todofoto.op_foto')}
      accessibilityLabel={t('todofoto.op_foto_label', { titel: taak.body })}
      onPress={() => router.push({ pathname: '/todofoto/[id]', params: { id: fotoId } })}
    />
  );
}
