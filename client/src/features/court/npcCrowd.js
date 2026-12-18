// A stadium circulation lane, measured in the same metres as courtConfig.
// Baseline clearance accounts for the back of the hydraulic hoop stanchions.
export const NPC_ROUTE = { halfWidth: 12, halfLength: 24.6, cornerRadius: 2 };
const SIDE = (NPC_ROUTE.halfLength - NPC_ROUTE.cornerRadius) * 2;
const END = (NPC_ROUTE.halfWidth - NPC_ROUTE.cornerRadius) * 2;
const ARC = Math.PI * NPC_ROUTE.cornerRadius / 2;
export const NPC_ROUTE_LENGTH = 2 * SIDE + 2 * END + 4 * ARC;
export const NPC_MIN_GAP = 1.5;
export const NPC_SIMULATION_STEP = 1 / 60;

function wrapDistance(distance) {
  return ((distance % NPC_ROUTE_LENGTH) + NPC_ROUTE_LENGTH) % NPC_ROUTE_LENGTH;
}

// Writes into a reusable object, avoiding Vector3/array allocations each frame.
export function sampleNpcRoute(distance, target = {}) {
  let d = wrapDistance(distance);
  const w = NPC_ROUTE.halfWidth, l = NPC_ROUTE.halfLength, r = NPC_ROUTE.cornerRadius;
  const arc = (cx, cz, start) => {
    const angle = start + d / r;
    target.x = cx + Math.cos(angle) * r;
    target.z = cz + Math.sin(angle) * r;
    target.yaw = Math.atan2(-Math.sin(angle), Math.cos(angle));
    return target;
  };
  if (d < SIDE) { target.x = w; target.z = -l + r + d; target.yaw = 0; return target; }
  d -= SIDE;
  if (d < ARC) return arc(w - r, l - r, 0);
  d -= ARC;
  if (d < END) { target.x = w - r - d; target.z = l; target.yaw = -Math.PI / 2; return target; }
  d -= END;
  if (d < ARC) return arc(-w + r, l - r, Math.PI / 2);
  d -= ARC;
  if (d < SIDE) { target.x = -w; target.z = l - r - d; target.yaw = Math.PI; return target; }
  d -= SIDE;
  if (d < ARC) return arc(-w + r, -l + r, Math.PI);
  d -= ARC;
  if (d < END) { target.x = -w + r + d; target.z = -l; target.yaw = Math.PI / 2; return target; }
  d -= END;
  return arc(w - r, -l + r, Math.PI * 1.5);
}

export function createNpcCrowd(count = 8) {
  const safeCount = Math.min(8, Math.max(1, Math.round(count)));
  const heights = [1.78, 1.88, 1.71, 1.84, 1.76, 1.91, 1.8, 1.73];
  const people = Array.from({ length: safeCount }, (_, index) => {
    const cruiseSpeed = 1.05 + (index * 7 % 5) * 0.075;
    const person = {
      id: index,
      distance: wrapDistance(index * NPC_ROUTE_LENGTH / safeCount + 4),
      speed: cruiseSpeed,
      cruiseSpeed,
      height: heights[index],
      build: 0.96 + (index % 4) * 0.025,
      phase: index * 0.137 % 1,
      walkRemaining: 12 + index * 3.8,
      pauseRemaining: 0,
      gap: NPC_ROUTE_LENGTH / safeCount,
      x: 0, z: 0, yaw: 0,
    };
    sampleNpcRoute(person.distance, person);
    return person;
  });
  return { people, accumulator: 0 };
}

function stepCrowd(people, dt) {
  // Snapshot headway first so iteration order never changes the traffic result.
  people.forEach((person, index) => {
    person.gap = people.length === 1 ? NPC_ROUTE_LENGTH : wrapDistance(people[(index + 1) % people.length].distance - person.distance);
  });
  for (const person of people) {
    if (person.pauseRemaining > 0) {
      person.pauseRemaining = Math.max(0, person.pauseRemaining - dt);
      if (person.pauseRemaining === 0) person.walkRemaining = 22 + person.id * 2.3;
    } else {
      person.walkRemaining -= dt;
      if (person.walkRemaining <= 0) person.pauseRemaining = 2.1 + person.id % 3 * 0.65;
    }
    const headway = Math.min(1, Math.max(0, (person.gap - NPC_MIN_GAP) / 2.5));
    const desiredSpeed = person.pauseRemaining > 0 ? 0 : person.cruiseSpeed * headway * headway * (3 - 2 * headway);
    const damping = 3.5;
    const decay = Math.exp(-damping * dt);
    const travel = desiredSpeed * dt + (person.speed - desiredSpeed) * (1 - decay) / damping;
    const safeTravel = Math.min(travel, Math.max(0, person.gap - NPC_MIN_GAP));
    person.speed = safeTravel < travel ? 0 : desiredSpeed + (person.speed - desiredSpeed) * decay;
    person.distance = wrapDistance(person.distance + safeTravel);
    sampleNpcRoute(person.distance, person);
  }
}

export function advanceNpcCrowd(crowd, delta, paused = false) {
  if (paused || !Number.isFinite(delta) || delta <= 0) return;
  // Drop long background-tab gaps; the crowd must not teleport on tab restore.
  crowd.accumulator += Math.min(delta, 0.25);
  while (crowd.accumulator + 1e-10 >= NPC_SIMULATION_STEP) {
    stepCrowd(crowd.people, NPC_SIMULATION_STEP);
    crowd.accumulator = Math.max(0, crowd.accumulator - NPC_SIMULATION_STEP);
  }
}
