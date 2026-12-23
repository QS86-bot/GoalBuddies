import { schoneEneRegel } from '../../shared/tekst';

/**
 * Is dit een andere titel, zodat de gezondheidsvraag opnieuw gesteld moet worden — QS8-980.
 *
 * ⚠️ De database beslist (0370); dit bepaalt alleen of het scherm de vraag stelt vóór het bewaren. Lopen de twee uiteen,
 *    dan is er een antwoord te veel gevraagd, of staat de vraag daarna op het doelscherm.
 */
export function andereTitel(oud: string, nieuw: string): boolean {
  return vergelijkbaar(oud) !== vergelijkbaar(nieuw);
}

function vergelijkbaar(titel: string): string {
  return schoneEneRegel(titel).replace(/\s+/g, ' ').toLowerCase();
}
