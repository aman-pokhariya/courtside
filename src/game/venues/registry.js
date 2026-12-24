// The ten places you can play. Each venue is its own lazily loaded module
// (venues/<id>/...), so a venue's textures and models only download when
// you pick it.
//
// A venue module's default export is a React component rendered inside the
// game's <Canvas>:
//   <Venue level quality northNetPulseRef southNetPulseRef scoreboardTexture />
// It must draw everything around the players: ground + court lines, both
// hoops (shared/Hoop.jsx, same rim positions), lights (shared/VenueSun.jsx),
// sky (loading/Sky.jsx), fog and scenery. Its pictures are listed in pictures.js.
//
// A venue module may also export `look`, read by VenueScene and the post
// effects:  export const look = { exposure: 1, bloom: 0.5, fogColor: '#...' }
export const VENUES = [
  {
    id: 'arena',
    name: 'Legends Arena',
    kind: 'NBA arena',
    tagline: 'A sold-out night game under the jumbotron.',
    time: 'Night',
    accent: '#ff6b1a',
    colors: ['#06080d', '#1e2a3d', '#ff6b1a'],
    load: () => import('./arena/ArenaVenue.jsx'),
  },
  {
    id: 'beach',
    name: 'Sunset Beach',
    kind: 'Sea-shore court',
    tagline: 'Waves, palm trees and a golden sky.',
    time: 'Sunset',
    accent: '#ff9f43',
    colors: ['#2b1d3a', '#f08a4b', '#ffd27a'],
    load: () => import('./beach/BeachVenue.jsx'),
  },
  {
    id: 'gully',
    name: 'Gully Court',
    kind: 'Indian street court',
    tagline: 'A hoop on a pole in a busy, colourful lane.',
    time: 'Evening',
    accent: '#ffcc33',
    colors: ['#3a2416', '#c45a2b', '#ffcc33'],
    load: () => import('./gully/GullyVenue.jsx'),
  },
  {
    id: 'rooftop',
    name: 'Skyline Rooftop',
    kind: 'Rooftop court',
    tagline: 'City lights all around, thirty floors up.',
    time: 'Night',
    accent: '#7c5cff',
    colors: ['#070914', '#1f2350', '#7c5cff'],
    load: () => import('./rooftop/RooftopVenue.jsx'),
  },
  {
    id: 'park',
    name: 'Neighbourhood Park',
    kind: 'Park court',
    tagline: 'Chain nets, big trees and a sunny afternoon.',
    time: 'Day',
    accent: '#4cc96b',
    colors: ['#16301e', '#4c8a3c', '#bfe6a0'],
    load: () => import('./park/ParkVenue.jsx'),
  },
  {
    id: 'gym',
    name: 'Old School Gym',
    kind: 'School gym',
    tagline: 'Wooden bleachers and championship banners.',
    time: 'Indoor',
    accent: '#d4a24c',
    colors: ['#2a1b10', '#8a5a2b', '#f1c27d'],
    load: () => import('./gym/GymVenue.jsx'),
  },
  {
    id: 'bridge',
    name: 'Under the Bridge',
    kind: 'Urban cage court',
    tagline: 'Graffiti and chain-link under the highway.',
    time: 'Overcast',
    accent: '#ff4d6d',
    colors: ['#15171c', '#4a4f5a', '#ff4d6d'],
    load: () => import('./bridge/BridgeVenue.jsx'),
  },
  {
    id: 'neon',
    name: 'Neon Rain',
    kind: 'Night street court',
    tagline: 'Wet asphalt mirrors the neon signs.',
    time: 'Rainy night',
    accent: '#22d3ee',
    colors: ['#05060d', '#3b0a5a', '#22d3ee'],
    load: () => import('./neon/NeonVenue.jsx'),
  },
  {
    id: 'canyon',
    name: 'Red Rock Canyon',
    kind: 'Desert court',
    tagline: 'A court on a mesa between red cliffs.',
    time: 'Afternoon',
    accent: '#e2703a',
    colors: ['#3d1f12', '#c2562b', '#f4c27a'],
    load: () => import('./canyon/CanyonVenue.jsx'),
  },
  {
    id: 'snow',
    name: 'Alpine Court',
    kind: 'Mountain court',
    tagline: 'Snow banks, pine trees and falling snow.',
    time: 'Winter day',
    accent: '#8ecbff',
    colors: ['#1b2a3a', '#7aa3c4', '#eef6ff'],
    load: () => import('./snow/SnowVenue.jsx'),
  },
];

export const DEFAULT_VENUE_ID = 'arena';

export function getVenue(id) {
  return VENUES.find((venue) => venue.id === id) ?? VENUES[0];
}
