import { useRouter } from 'expo-router';

import type { Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { Pictogramknop } from '@/shared/ui';

/** De knop in het menu van een to-do die op een foto geprikt is — QS8-901, QS8-1062. Alleen de eigenaar krijgt `foto_id`. */
export function OpFoto({ taak }: { readonly taak: Taak }) {
  const router = useRouter();
  const fotoId = taak.foto_id;
  if (fotoId === null) return null;

  return (
    <Pictogramknop
      glyph="map-marker-outline"
      tekst={t('todofoto.foto_knop')}
      accessibilityLabel={t('todofoto.op_foto_label', { titel: taak.body })}
      onPress={() => router.push(`/todofoto/${fotoId}`)}
    />
  );
}
