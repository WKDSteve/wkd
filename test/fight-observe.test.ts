import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIGHTERS, type FighterConfig } from '../src/lib/fight.ts';
import {
  type MatchReading,
  STATE_NAMES,
  StateMirror,
  spriteFlipped,
} from '../src/lib/fight-engine/observe.ts';
import {
  createState,
  F_STATE,
  fighterBase,
  IN_ATTACK1,
  IN_RIGHT,
  INTRO_FRAMES,
  ST_ATTACK1,
  ST_DEATH,
  ST_IDLE,
  ST_RUN,
  ST_SPECIAL,
  step,
} from '../src/lib/fight-engine/sim.ts';

function fixture(id: string): FighterConfig {
  const fighter = FIGHTERS.find((f) => f.id === id);
  if (!fighter) throw new Error(`fixture fighter ${id} missing`);
  return fighter;
}
const samurai = fixture('samurai-mack');
const kenji = fixture('kenji');
const read = (text: string | null): MatchReading => {
  assert.ok(text !== null, 'the mirror has something to write');
  return JSON.parse(text) as MatchReading;
};

test('the state names follow the sim: idle first, special last', () => {
  assert.equal(STATE_NAMES[ST_IDLE], 'idle');
  assert.equal(STATE_NAMES[ST_RUN], 'run');
  assert.equal(STATE_NAMES[ST_ATTACK1], 'attack1');
  assert.equal(STATE_NAMES[ST_DEATH], 'death');
  assert.equal(STATE_NAMES[ST_SPECIAL], 'special');
  assert.equal(STATE_NAMES.length, ST_SPECIAL + 1);
});

test('the first reading names the level and both fighters where the match puts them', () => {
  const s = createState(samurai, kenji, 1);
  const mirror = new StateMirror('dusk', [samurai.nativeFacing, kenji.nativeFacing]);
  const view = read(mirror.update(s));
  assert.equal(view.level, 'dusk');
  const [p0, p1] = view.fighters;
  assert.equal(p0.state, 'idle');
  assert.equal(p0.facing, 'right');
  assert.equal(p1.facing, 'left');
  assert.ok(p0.x < p1.x, 'the player starts on the left');
  assert.ok(Number.isInteger(p0.x) && Number.isInteger(p0.y), 'whole pixels');
});

test('nothing changed, nothing to write', () => {
  const s = createState(samurai, kenji, 1);
  const mirror = new StateMirror('day', [1, -1]);
  read(mirror.update(s));
  assert.equal(mirror.update(s), null);
  // the intro: nobody moves
  step(s, 0, 0);
  assert.equal(mirror.update(s), null);
});

test('running right and attacking show in the reading', () => {
  const s = createState(samurai, kenji, 1);
  const mirror = new StateMirror('day', [samurai.nativeFacing, kenji.nativeFacing]);
  const start = read(mirror.update(s)).fighters[0].x;
  for (let i = 0; i < INTRO_FRAMES; i++) step(s, 0, 0);
  for (let i = 0; i < 10; i++) step(s, IN_RIGHT, 0);
  const run = read(mirror.update(s)).fighters[0];
  assert.ok(run.x > start, `moved right: ${start} -> ${run.x}`);
  assert.equal(run.state, 'run');
  step(s, IN_ATTACK1, 0);
  assert.equal(s[fighterBase(0) + F_STATE], ST_ATTACK1);
  assert.equal(read(mirror.update(s)).fighters[0].state, 'attack1');
});

test('the sprite looks where the fighter looks, whichever way its pictures face', () => {
  assert.equal(spriteFlipped(1, 1), false);
  assert.equal(spriteFlipped(-1, 1), true);
  assert.equal(spriteFlipped(1, -1), true);
  // Kenji's pictures face left: as the player (facing right) they are mirrored, as the opponent not
  const s = createState(kenji, kenji, 1);
  const view = read(new StateMirror('day', [kenji.nativeFacing, kenji.nativeFacing]).update(s));
  assert.equal(view.fighters[0].sprite, 'right');
  assert.equal(view.fighters[1].sprite, 'left');
});

test('a state the names do not know reads as unknown, not as a crash', () => {
  const s = createState(samurai, kenji, 1);
  s[fighterBase(1) + F_STATE] = 99;
  assert.equal(read(new StateMirror('day', [1, -1]).update(s)).fighters[1].state, 'unknown');
});
