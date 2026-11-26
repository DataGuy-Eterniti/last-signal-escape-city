import { describe, expect, it } from 'vitest';
import { CITIES } from '../engine/cities';
import { buildWorld, pointBlocked } from '../engine/world';
import { createInitialVehicle } from '../engine/physics';
import { getMission, missionDifficulty } from '../ui/missions';
import { counts, isFinished, planRescue, rescueScore, stepRescue } from '../ui/rescue/rescueModel';
import { rescueHudFor } from '../ui/rescue/rescueHudModel';

describe('live rescue model and HUD integration', () => {
  for (const city of CITIES) it(`supports multiple trips and a clean restart in ${city.name}`, () => {
    const world = buildWorld(city);
    const mission = getMission('rescue')!;
    expect(mission.available).toBe(true);
    const state = planRescue(world, missionDifficulty(mission, city));
    expect(state.capacity).toBe(3);
    const car = createInitialVehicle(world.start.x, world.start.y);
    const hold = (seconds: number) => {
      for (let i = 0; i < Math.ceil(seconds * 120); i++) stepRescue(state, car, car.speed, 1 / 120);
    };
    for (const survivor of state.survivors) {
      // An actual car-sized stopping point must fit within each pickup ring.
      const approach = Array.from({ length: 16 }, (_, k) => ({ x: survivor.x + Math.cos(k * Math.PI / 8) * 45, y: survivor.y + Math.sin(k * Math.PI / 8) * 45 }))
        .find(p => !pointBlocked(world, p.x, p.y, 24));
      expect(approach).toBeDefined();
      Object.assign(car, approach, { speed: 100 });
      hold(0.3);
      expect(survivor.board).toBe(0);
      car.speed = 0;
      hold(1);
      expect(rescueHudFor(state, world, car).boarding?.mode).toBe('board');
      hold(1.1);
      expect(survivor.status).toBe('onboard');
      if (counts(state).onboard === state.capacity) {
        Object.assign(car, state.safe);
        hold(0.75);
        expect(rescueHudFor(state, world, car).boarding?.mode).toBe('unload');
        hold(0.8);
        expect(rescueHudFor(state, world, car).drop?.count).toBe(3);
      }
    }
    Object.assign(car, state.safe);
    hold(1.6);
    expect(isFinished(state)).toBe(true);
    expect(counts(state).rescued).toBe(state.survivors.length);
    expect(rescueScore(state, 100).parts.find(p => p.label === 'Nobody left behind')?.value).toBe(1500);
    hold(2.6);
    expect(rescueHudFor(state, world, car).drop).toBeNull();
    const restarted = planRescue(world, missionDifficulty(mission, city));
    expect(counts(restarted).waiting).toBe(state.survivors.length);
    expect(restarted.time).toBe(0);
    expect(restarted.lastDrop).toBeNull();
  });

  it('enforces navigation policy and handles all survivors lost', () => {
    const world = buildWorld(CITIES[0]);
    const car = createInitialVehicle(world.start.x, world.start.y);
    for (const nav of ['guided', 'explorer', 'survival'] as const) {
      const state = planRescue(world, 'Easy', nav);
      const hud = rescueHudFor(state, world, car);
      if (nav === 'survival') { expect(hud.markers).toEqual([]); expect(hud.route).toBeNull(); }
      if (nav === 'explorer') expect(hud.markers.every(m => m.distM <= 90)).toBe(true);
      stepRescue(state, car, 0, 400);
      expect(isFinished(state)).toBe(true);
      expect(counts(state).lost).toBe(state.survivors.length);
      expect(rescueHudFor(state, world, car).objective).toBeNull();
    }
    expect(getMission('zombie')?.available).toBe(false);
  });
});
