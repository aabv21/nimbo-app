// The label of an attack's logged key, from the condition's catalogs; null for a key this build does not know.
import type { CatalogName, EpisodeSettings } from '../condition';
import type { MessageKey } from '../i18n';

/** `settings` is the condition's `episodes` module, or null when it has none: then no key has a label. */
export function catalogLabelKey(catalog: CatalogName, key: string, settings: EpisodeSettings | null): MessageKey | null {
  const item = settings?.[catalog].find((candidate) => candidate.key === key);
  // The pack's label keys are catalog keys, which a catalogs test enforces.
  return item === undefined ? null : (item.labelKey as MessageKey);
}
