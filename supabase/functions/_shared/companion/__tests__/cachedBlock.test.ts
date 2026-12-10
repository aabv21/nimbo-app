import { createHash } from 'node:crypto';
import { COMPANION_SYSTEM_PROMPT } from '../prompt.ts';
import { COMPANION_TOOLS } from '../tools.ts';

test('the cached prompt block is the one shipped at 61031de', () => {
  const digest = createHash('sha256').update(JSON.stringify([COMPANION_SYSTEM_PROMPT, COMPANION_TOOLS])).digest('hex');
  expect(digest).toBe('39497d3124b180009288318af42cfac813fa8fddce4186043d5f3fad6070c65f');
});
