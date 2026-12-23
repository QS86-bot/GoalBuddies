import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { fetchGroepstaken, type Groepstaak } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { Body, Caption, Card, Pictogramknop, Regel, Regellijst, Sectie, useAsync } from '@/shared/ui';

/** Hoeveel er op de groepspagina staan; de rest staat op het eigen scherm. */
const OP_DE_GROEPSPAGINA = 3;

/**
 * De gedeelde to-do's op de groepspagina — QS8-1013.
 *
 * ⚠️ Een eigen verzoek en niet in `laadGroep()`: een storing hier hoort het groepsscherm niet leeg te maken. Deelt
 *    niemand iets, dan staat er geen kaart.
 */
export function GroepstakenKaart({ groupId, userId }: { readonly groupId: string; readonly userId: string }) {
  const router = useRouter();
  const taken = useAsync(() => fetchGroepstaken(groupId, null, OP_DE_GROEPSPAGINA), [groupId]);

  if (taken.error !== undefined && taken.error !== null) {
    return (
      <Card nested>
        <Body muted>{t('groepstaken.laden_mislukt')}</Body>
        <Pictogramknop glyph="refresh" accessibilityLabel={t('laden.opnieuw')} onPress={taken.herlaad} />
      </Card>
    );
  }
  if (taken.data === undefined || taken.data.rijen.length === 0) return null;

  return (
    <Card>
      <Sectie symbool="takenVanDeGroep" kop={t('groepstaken.titel')} hulp={t('groepstaken.uitleg')} />
      <Groepstaaklijst rijen={taken.data.rijen} userId={userId} />
      {taken.data.volgende === null ? null : (
        <Pictogramknop
          glyph="arrow-right"
          tekst={t('groepstaken.alles')}
          accessibilityLabel={t('groepstaken.alles')}
          onPress={() => router.push(`/groep/taken/${groupId}`)}
        />
      )}
    </Card>
  );
}

export function Groepstaaklijst({ rijen, userId }: { readonly rijen: readonly Groepstaak[]; readonly userId: string }) {
  return (
    <Regellijst>
      {rijen.map((taak) => (
        <GroepstaakRegel key={taak.id} taak={taak} vanMij={taak.userId === userId} />
      ))}
    </Regellijst>
  );
}

function GroepstaakRegel({ taak, vanMij }: { readonly taak: Groepstaak; readonly vanMij: boolean }) {
  const naam = vanMij ? t('groepstaken.jij') : (taak.naam ?? t('groepstaken.oud_lid'));
  return (
    <Regel
      markering={taak.klaar ? { soort: 'stip', toon: 'progress', vorm: 'cirkel' } : { soort: 'stip', toon: 'neutral', vorm: 'ring' }}
      titel={taak.tekst}
      meta={
        <>
          {taak.omschrijving === null ? null : <Omschrijving tekst={taak.omschrijving} />}
          <Caption>{taak.klaar ? t('groepstaken.van_klaar', { naam }) : naam}</Caption>
        </>
      }
    />
  );
}

/** Eén afgekapte regel (zoals op To-do, besluit V3 van QS8-908); een tik klapt hem uit. */
function Omschrijving({ tekst }: { readonly tekst: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => setOpen(!open)}>
      {open ? <Caption>{tekst}</Caption> : <Caption numberOfLines={1}>{tekst}</Caption>}
    </Pressable>
  );
}
