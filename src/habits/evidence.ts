// What the evidence page says, line by line, each with the source it comes from. A line without a source does not ship:
// `src/__tests__/evidence.test.tsx` checks every line, and that none promises to prevent or protect.
import type { MessageKey } from '../i18n';

export type EvidenceSource = 'who2026' | 'who_pa2020' | 'lancet2024' | 'pointer2025' | 'alz_genetics';
export type EvidenceStrength = 'strong' | 'conditional' | 'against';

export interface EvidenceLine {
  textKey: MessageKey;
  sources: readonly EvidenceSource[];
}

/** How many cases are linked to factors that can change, and that the number is about populations. */
export const EVIDENCE_INTRO: readonly EvidenceLine[] = [
  { textKey: 'evidence.intro.share', sources: ['lancet2024'] },
  { textKey: 'evidence.intro.population', sources: ['lancet2024'] },
];

/** The WHO's recommendations by strength, strongest first. */
export const EVIDENCE_GROUPS: readonly { strength: EvidenceStrength; lines: readonly EvidenceLine[] }[] = [
  {
    strength: 'strong',
    lines: [
      { textKey: 'evidence.item.activity', sources: ['who2026', 'who_pa2020'] },
      { textKey: 'evidence.item.tobacco', sources: ['who2026'] },
    ],
  },
  {
    strength: 'conditional',
    lines: [
      { textKey: 'evidence.item.social', sources: ['who2026'] },
      { textKey: 'evidence.item.mental', sources: ['who2026'] },
      { textKey: 'evidence.item.hearing', sources: ['who2026'] },
      { textKey: 'evidence.item.vascular', sources: ['who2026'] },
      { textKey: 'evidence.item.diet', sources: ['who2026'] },
      { textKey: 'evidence.item.alcohol', sources: ['who2026'] },
    ],
  },
  { strength: 'against', lines: [{ textKey: 'evidence.item.supplements', sources: ['who2026'] }] },
];

/** For someone with a close relative who had it: the chance is higher, not decided, and the habits count the same. */
export const EVIDENCE_FAMILY: readonly EvidenceLine[] = [
  { textKey: 'evidence.family.raises', sources: ['alz_genetics'] },
  { textKey: 'evidence.family.same', sources: ['pointer2025', 'lancet2024'] },
  { textKey: 'evidence.family.genes', sources: ['alz_genetics'] },
];
