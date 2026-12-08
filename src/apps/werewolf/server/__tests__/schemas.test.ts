import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import { actionSchema } from '../schemas';

describe('actionSchema', () => {
  it('accepts a deck that lists only some roles (the GM lobby sends only roles with a count)', () => {
    const r = actionSchema.safeParse({ type: 'set_deck', deck: { werewolf: 2, seer: 1, villager: 3 } });
    expect(r.success).toBe(true);
  });

  it('rejects unknown roles and bad counts in a deck', () => {
    expect(actionSchema.safeParse({ type: 'set_deck', deck: { dragon: 1 } }).success).toBe(false);
    expect(actionSchema.safeParse({ type: 'set_deck', deck: { werewolf: -1 } }).success).toBe(false);
  });
});
