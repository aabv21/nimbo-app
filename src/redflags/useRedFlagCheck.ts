// Every free text the user enters goes through this first: on the phone, offline, with or without the AI.
import { useCallback } from 'react';

import { matchRedFlagsAnyLocale } from '../condition';
import type { ConditionPack } from '../condition';
import { useCondition } from '../condition/ConditionProvider';
import { showUrgentCare } from './urgentCare';

const EXCERPT_MAX = 160;

/** The first sentence that hit one of `pack`'s flags, so a long message shows the part that matters; cut to fit the screen. */
export function excerptOf(text: string, pack: ConditionPack): string {
  const sentences = (text.match(/[^.!?…\n]+[.!?…]*/g) ?? []).map((sentence) => sentence.trim());
  const hit = sentences.find((sentence) => matchRedFlagsAnyLocale(sentence, pack).length > 0) ?? text.trim();
  return hit.length > EXCERPT_MAX ? `${hit.slice(0, EXCERPT_MAX - 1).trimEnd()}…` : hit;
}

/**
 * Matches every language's keywords, whatever the app's: people write in the language they think in,
 * and a miss costs more than a rare false hit. True when it opened the urgent-care screen.
 */
export function useRedFlagCheck(): (text: string, source: 'text' | 'voice') => boolean {
  // The pack's core only: every condition has red flags, so this check is never switched off.
  const pack = useCondition();
  return useCallback(
    (text: string, source: 'text' | 'voice'): boolean => {
      const flags = matchRedFlagsAnyLocale(text, pack);
      if (flags.length === 0) return false;
      showUrgentCare({ flags, excerpt: excerptOf(text, pack), source, episodeId: null });
      return true;
    },
    [pack],
  );
}
