import { describe, expect, it } from 'vitest';
import { STEP_MS, VALID_MINUTES, makeToken, verifyToken } from '../server/checkinToken';

const S = 'secret-a';
const E = '00000000-0000-0000-0000-000000000001';
const T0 = 1_800_000_000_000;

describe('check-in tokens', () => {
  it('accepts a fresh token', () => {
    expect(verifyToken(S, E, makeToken(S, E, T0), T0)).toBe(true);
  });
  it('accepts a token within the validity window and rejects it after', () => {
    const t = makeToken(S, E, T0);
    expect(verifyToken(S, E, t, T0 + (VALID_MINUTES - 1) * STEP_MS)).toBe(true);
    expect(verifyToken(S, E, t, T0 + (VALID_MINUTES + 1) * STEP_MS)).toBe(false);
  });
  it('rejects tokens from the future, other events, other secrets and garbage', () => {
    expect(verifyToken(S, E, makeToken(S, E, T0 + 5 * STEP_MS), T0)).toBe(false);
    expect(verifyToken(S, 'other', makeToken(S, E, T0), T0)).toBe(false);
    expect(verifyToken('secret-b', E, makeToken(S, E, T0), T0)).toBe(false);
    expect(verifyToken(S, E, 'nope', T0)).toBe(false);
    expect(verifyToken(S, E, makeToken(S, E, T0).slice(0, -1) + 'x', T0)).toBe(false);
  });
});
