import type { RescueHudState } from '../../components/hud/RescueHud';
import type { VehicleState } from '../../types';
import type { World } from '../../engine/world';
import { nextTurn } from '../hudModel';
import { BOARD_TIME, DROP_TIME, NAV_LEVELS, RescueState, counts, currentObjective, rescueMarkers } from './rescueModel';

/** Sample the live model at HUD frequency, without advancing mission time. */
export function rescueHudFor(state: RescueState, world: World, car: VehicleState): RescueHudState {
  const obj = currentObjective(state, car);
  const boarding = state.survivors.find(v => v.status === 'boarding');
  const drop = state.lastDrop && state.time - state.lastDrop.at < 2.5 ? state.lastDrop : null;
  return {
    counts: counts(state), capacity: state.capacity, nav: state.nav,
    objective: obj ? { kind: obj.kind, name: obj.label, distM: obj.distM, bearing: Math.atan2(obj.y - car.y, obj.x - car.x), time: state.time } : null,
    route: NAV_LEVELS[state.nav].ribbon && obj?.kind === 'safe' ? nextTurn(world, car.x, car.y, car.angle) : null,
    markers: rescueMarkers(state, car, state.nav),
    boarding: boarding ? { mode: 'board', progress: boarding.board, seconds: boarding.board * BOARD_TIME, total: BOARD_TIME }
      : state.dropProgress > 0 ? { mode: 'unload', progress: state.dropProgress, seconds: state.dropProgress * DROP_TIME, total: DROP_TIME } : null,
    drop: drop ? { count: drop.count, points: drop.count * 1000 } : null,
    threat: null
  };
}
