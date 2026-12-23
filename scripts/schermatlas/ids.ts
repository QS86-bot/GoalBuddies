import { ANDER, IK } from '../../tests/browser/nep-app';

/**
 * De vaste sleutels van de nagebootste wereld van de atlas — QS8-1043.
 *
 * Verzonnen en geldig van vorm: geen enkele bestaat in een echte database.
 */
export const ID = {
  ik: IK,
  buddy: ANDER,
  buddy2: '44444444-4444-4444-8444-444444444444',
  buddy3: '55555555-5555-4555-8555-555555555555',
  groep: '22222222-2222-4222-8222-222222222222',
  groep2: '22222222-2222-4222-8222-222222222223',
  teamgroep: '22222222-2222-4222-8222-222222222224',
  organisatie: '66666666-6666-4666-8666-666666666666',
  doel: '77777777-7777-4777-8777-777777777771',
  doel2: '77777777-7777-4777-8777-777777777772',
  doel3: '77777777-7777-4777-8777-777777777773',
  teamdoel: '88888888-8888-4888-8888-888888888888',
} as const;
