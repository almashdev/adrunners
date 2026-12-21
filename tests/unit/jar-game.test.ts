import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_LOADERS } from '@almash/kit/games/GameStage';
import { jarRound, jarVerdict } from '@almash/kit/games/play';

// almash REQ-111: the cookie jar is one of the games AdRunners cycles through. The prize is drawn on the server at claim time.
describe('cookie jar game', () => {
  it('is in the cycle and the kit can load it', () => {
    expect(readFileSync('src/features/games/GamePopup.tsx', 'utf8')).toMatch(/KINDS = \[[^\]]*'jar'\]/);
    expect(typeof GAME_LOADERS.jar).toBe('function');
  });
  it('offers three guesses, one of them right', () => {
    const r = jarRound(() => 0.5);
    expect(r.choices).toHaveLength(3);
    expect(r.choices).toContain(r.count);
    expect(jarVerdict(r.count, r.count)).toBe('spot');
  });
});
