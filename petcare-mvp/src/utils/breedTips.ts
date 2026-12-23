import type { TranslationKey } from '../i18n/translations';

/**
 * One short, general tip per breed group, matched on the breed name the owner typed (in English
 * or Turkish). Kept to well-known points: weight gain in retrievers and beagles, heat in
 * bulldogs, backs in dachshunds, coat care in long-haired cats. Anything else gets a general tip.
 */
const BREED_TIPS: Array<{ match: string[]; key: TranslationKey }> = [
  { match: ['golden', 'labrador'], key: 'tipRetriever' },
  { match: ['bulldog', 'buldog'], key: 'tipBulldog' },
  { match: ['beagle'], key: 'tipBeagle' },
  { match: ['dachshund', 'daçhund', 'dachhund', 'sosis', 'teckel'], key: 'tipDachshund' },
  { match: ['chihuahua', 'pomeranian', 'yorkshire', 'yorkie', 'maltese', 'maltız'], key: 'tipChihuahua' },
  { match: ['persian', 'iran', 'İran', 'himalaya'], key: 'tipPersian' },
  { match: ['maine coon'], key: 'tipMaineCoon' },
];

export function breedTipKey(breed: string): TranslationKey {
  const name = breed.toLocaleLowerCase('tr');
  const hit = BREED_TIPS.find((b) => b.match.some((m) => name.includes(m.toLocaleLowerCase('tr'))));
  return hit ? hit.key : 'tipDefault';
}
