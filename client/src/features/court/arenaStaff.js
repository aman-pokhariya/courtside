export const ARENA_STAFF = [
  {
    id: 'coach',
    name: 'Coach Reed',
    role: 'Skills coach',
    position: [13.35, 0, -9.1],
    radius: 1.7,
    destinationId: 'skills',
    destinationLabel: 'Skills board',
    dialogue: 'Want to see how Aman builds his projects? The strategy board breaks down his languages, frameworks, and tools.',
    accent: '#5eead4',
    height: 1.88,
    build: 1.06,
  },
  {
    id: 'rack-attendant',
    name: 'Alex',
    role: 'Rack attendant',
    position: [-13.35, 0, -8.25],
    radius: 1.7,
    destinationId: 'rack',
    destinationLabel: 'Ball rack',
    dialogue: 'Each ball represents a different project. Pick one from the rack to see its design up close, then read about the build or take it onto the court.',
    accent: '#fcd34d',
    height: 1.74,
    build: 0.96,
  },
  {
    id: 'reporter',
    name: 'Morgan',
    role: 'Sideline reporter',
    position: [-13.35, 0, 7.25],
    radius: 1.7,
    destinationId: 'press',
    destinationLabel: 'Contact desk',
    dialogue: 'Have a question for Aman or a project in mind? The scorer’s table has his contact form and latest articles.',
    accent: '#93c5fd',
    height: 1.8,
    build: 1,
  },
];

export function getNearbyStaff(x, z) {
  let closest = null;
  let closestDistance = Infinity;
  for (const staff of ARENA_STAFF) {
    const distance = Math.hypot(x - staff.position[0], z - staff.position[2]);
    if (distance <= staff.radius && distance < closestDistance) {
      closest = staff;
      closestDistance = distance;
    }
  }
  return closest;
}
