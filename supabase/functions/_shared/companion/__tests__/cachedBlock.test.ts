import { createHash } from 'node:crypto';
import { type CompanionPack, followedPack, packFor } from '../../condition/index.ts';
import { COMPANION_SYSTEM_PROMPT } from '../prompt.ts';
import { companionTools } from '../tools.ts';

test('the cached prompt block is the one shipped at 61031de', () => {
  const digest = createHash('sha256')
    .update(JSON.stringify([COMPANION_SYSTEM_PROMPT, companionTools(packFor('migraine') as CompanionPack)]))
    .digest('hex');
  expect(digest).toBe('39497d3124b180009288318af42cfac813fa8fddce4186043d5f3fad6070c65f');
});

test('following brain health too leaves the cached block byte for byte', () => {
  const both = followedPack(['migraine', 'brain_health']) as CompanionPack;
  expect(JSON.stringify(companionTools(both))).toBe(JSON.stringify(companionTools(packFor('migraine') as CompanionPack)));
});
