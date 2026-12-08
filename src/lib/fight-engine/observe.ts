// What a test can read of a running match. Position and pose live only in the canvas; the view writes them, and the
// level of the match, into one attribute (`data-fight-state` on the canvas), so a browser test sheet can check that
// keys and touch buttons reach the sim. Read-only: nothing here feeds back into the match. The numbers are compared
// on every frame, the text is built only when one of them changed (a fighter that stands still costs no DOM write).

import { F_FACING, F_STATE, F_X, F_Y, FP, fighterBase, type SimState } from './sim.ts';

/** The sim's states by their number (`ST_IDLE` ... `ST_SPECIAL`). */
export const STATE_NAMES = [
  'idle',
  'run',
  'jump',
  'fall',
  'attack1',
  'attack2',
  'hit',
  'death',
  'special',
] as const;

/** Whether a sprite drawn as it comes (facing `nativeFacing`) must be mirrored to face `facing`. */
export const spriteFlipped = (facing: number, nativeFacing: number): boolean =>
  facing !== nativeFacing;

const side = (dir: number): 'left' | 'right' => (dir < 0 ? 'left' : 'right');

/** The attribute's content, as JSON. */
export interface MatchReading {
  readonly level: string;
  readonly fighters: readonly [FighterReading, FighterReading];
}

export interface FighterReading {
  /** The left edge of the hurt box and its top, in whole canvas pixels. */
  readonly x: number;
  readonly y: number;
  /** Where the sim has the fighter look. */
  readonly facing: 'left' | 'right';
  /** Where the drawn sprite looks: its own direction, mirrored or not. */
  readonly sprite: 'left' | 'right';
  readonly state: (typeof STATE_NAMES)[number] | 'unknown';
}

const FIELDS = 4; // x, y, facing, state

export class StateMirror {
  private readonly last = new Int32Array(2 * FIELDS).fill(-0x8000_0000);
  private readonly level: string;
  private readonly native: readonly [number, number];

  constructor(level: string, nativeFacing: readonly [number, number]) {
    this.level = level;
    this.native = nativeFacing;
  }

  /** The new text of the attribute, or null while nothing in it changed since the last call. */
  update(s: SimState): string | null {
    let changed = false;
    for (let i = 0; i < 2; i++) {
      const b = fighterBase(i as 0 | 1);
      const o = i * FIELDS;
      const x = Math.round((s[b + F_X] as number) / FP);
      const y = Math.round((s[b + F_Y] as number) / FP);
      const facing = s[b + F_FACING] as number;
      const state = s[b + F_STATE] as number;
      if (
        x !== this.last[o] ||
        y !== this.last[o + 1] ||
        facing !== this.last[o + 2] ||
        state !== this.last[o + 3]
      ) {
        changed = true;
        this.last[o] = x;
        this.last[o + 1] = y;
        this.last[o + 2] = facing;
        this.last[o + 3] = state;
      }
    }
    return changed ? JSON.stringify(this.view()) : null;
  }

  private view(): MatchReading {
    const fighter = (i: 0 | 1): FighterReading => {
      const o = i * FIELDS;
      const facing = this.last[o + 2] as number;
      const native = this.native[i];
      return {
        x: this.last[o] as number,
        y: this.last[o + 1] as number,
        facing: side(facing),
        sprite: side(spriteFlipped(facing, native) ? -native : native),
        state: STATE_NAMES[this.last[o + 3] as number] ?? 'unknown',
      };
    };
    return { level: this.level, fighters: [fighter(0), fighter(1)] };
  }
}
