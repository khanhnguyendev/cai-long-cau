import { describe, expect, it } from 'vitest';
import { ballotsOf, phaseName, toneOf, tokenize } from '@/apps/werewolf/client/logFormat';

describe('log format', () => {
  it('classifies lines', () => {
    expect(toneOf('Mai chết trong đêm — vai trò: Tiên Tri.')).toBe('death');
    expect(toneOf('Minh bị treo cổ.')).toBe('death');
    expect(toneOf('Thợ Săn Duy bắn Linh.')).toBe('death');
    expect(toneOf('Phe Ma Sói chiến thắng!')).toBe('win');
    expect(toneOf('Minh được bầu làm Đội Trưởng.')).toBe('captain');
    expect(toneOf('Bắt đầu bầu Đội Trưởng (40 giây).')).toBe('captain');
    expect(toneOf('Hòa phiếu giữa A, B — bỏ phiếu lại.')).toBe('vote');
    expect(toneOf('Đêm 1 buông xuống. Mọi người nhắm mắt.')).toBe('night');
    expect(toneOf('Đêm qua bình yên, không ai chết.')).toBe('calm');
    expect(toneOf('Con gấu gầm gừ!')).toBe('reveal');
    expect(toneOf('Ván bắt đầu với 8 người chơi.')).toBe('info');
  });
  it('highlights names and roles as whole words', () => {
    const parts = tokenize('Mai chết trong đêm — vai trò: Tiên Tri.', ['Mai', 'Minh', 'An']);
    expect(parts).toEqual([
      { kind: 'name', text: 'Mai' },
      { kind: 'text', text: ' chết trong đêm — vai trò: ' },
      { kind: 'role', text: 'Tiên Tri', role: 'seer' },
      { kind: 'text', text: '.' },
    ]);
    // "An" must not match inside "Anh"
    expect(tokenize('Anh ơi', ['An'])).toEqual([{ kind: 'text', text: 'Anh ơi' }]);
    // longest role wins: Sói Trắng, not Ma Sói fragments
    expect(tokenize('Sói Trắng chiến thắng!', []).find((p) => p.kind === 'role')).toMatchObject({ role: 'white_werewolf' });
  });
  it('parses ballots', () => {
    expect(ballotsOf('Chi tiết phiếu: Minh → Linh; Mai → phiếu trắng.')).toEqual([
      { from: 'Minh', to: 'Linh' },
      { from: 'Mai', to: 'phiếu trắng' },
    ]);
    expect(ballotsOf('Minh bị treo cổ.')).toBeNull();
  });
  it('names phases', () => {
    expect(phaseName('N2')).toBe('Đêm 2');
    expect(phaseName('D1')).toBe('Ngày 1');
    expect(phaseName('L')).toBe('Bắt đầu');
  });
});
