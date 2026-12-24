'use client';
import { useEffect, useRef } from 'react';
import { play } from '@almash/kit/fx';
import { GameStage as KitStage, type GameStageProps } from '@almash/kit/games/GameStage';
import type { GameThemeValue } from '@almash/kit/games/theme';
import { cuePlan } from './cues';
import './games.css';

// The prize games live in the kit (REQ-078); AdRunners sets only its look, its words and the sounds between tap and win (REQ-092).
const THEME: GameThemeValue = {
  p: 'adg', primary: 'adg-btn adg-btn--primary', ghost: 'adg-btn adg-btn--ghost', mark: 'AR',
  pack: { brand: 'AdRunners', sub: 'Run pack', art: ['Flyer drop', 'Door hangers', 'New street', 'Grand opening', 'Local deal', 'Spring push', 'Big weekend', 'First run'] },
  wheel: { slices: ['#0d0d0d', '#1872ad', '#ffffff'], text: ['#ffffff', '#ffffff', '#0d0d0d'], ring: '#0d0d0d', hub: '#ffffff' },
  plinko: { board: '#0d0d0d', slot: '#1f6aa5', mid: '#1a6db0', hitText: '#155a94', disc: '#2b92d9' },
  words: { prize: 'discount', off: 'off your first run' }
};
const COLOURS = ['#2b92d9', '#ffffff', '#0d0d0d', '#8fd0f7'];
export default function GameStage(p: Omit<GameStageProps, 'theme' | 'colours'>) {
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  function sound(e: React.MouseEvent) {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-testid^="game-"]');
    if (!b || b.disabled || p.reduced) return;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = cuePlan(p.kind).map(([ms, cue]) => window.setTimeout(() => play(cue), ms));
  }
  return <div className="adg" data-kind={p.kind} onClickCapture={sound}><KitStage {...p} theme={THEME} colours={COLOURS} /></div>;
}
