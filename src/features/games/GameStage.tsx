'use client';
import { GameStage as KitStage, type GameStageProps } from '@almash/kit/games/GameStage';
import type { GameThemeValue } from '@almash/kit/games/theme';
import './games.css';

// The prize games live in the kit (REQ-078); AdRunners sets only its look and words here (REQ-092).
const THEME: GameThemeValue = {
  p: 'adg', primary: 'adg-btn adg-btn--primary', ghost: 'adg-btn adg-btn--ghost', mark: 'AR',
  pack: { brand: 'AdRunners', sub: 'Run pack', art: ['Flyer drop', 'Door hangers', 'New street', 'Grand opening', 'Local deal', 'Spring push', 'Big weekend', 'First run'] },
  wheel: { slices: ['#0d0d0d', '#2b92d9', '#ffffff'], text: ['#ffffff', '#ffffff', '#0d0d0d'], ring: '#0d0d0d', hub: '#ffffff' },
  plinko: { board: '#0d0d0d', slot: '#1f6aa5', mid: '#1a6db0', hitText: '#155a94', disc: '#2b92d9' },
  words: { prize: 'discount', off: 'off your first run' }
};
const COLOURS = ['#2b92d9', '#ffffff', '#0d0d0d', '#8fd0f7'];
export default function GameStage(p: Omit<GameStageProps, 'theme' | 'colours'>) { return <KitStage {...p} theme={THEME} colours={COLOURS} />; }
