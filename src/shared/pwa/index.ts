// Publieke rand van shared/pwa.
// Zelfde vorm als shared/time, shared/theme, shared/tekst en shared/ui: de rest
// van de app importeert uit `@/shared/pwa` en nooit uit een bestand erbinnen.

export {
  huidigInstallatieadvies,
  huidigeOmgeving,
  installatieadvies,
  installatieweergave,
  type Installatieadvies,
  type Installatiestand,
  type Installatieweergave,
  type Omgeving,
} from './installatie';
export {
  maakInstallatiebron,
  type Installatiebron,
  type Installatieuitkomst,
} from './installatiebron';
export {
  onthoudUitlegGezien,
  toestelopslag,
  UITLEG_GEZIEN_SLEUTEL,
  uitlegGezien,
  type Opslag,
} from './uitleg-onthouden';
export { useInstalleren, vangInstallatieaanbod } from './useInstalleren';
