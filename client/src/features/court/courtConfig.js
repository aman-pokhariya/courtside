// Full regulation-proportioned NBA basketball court layout, dual hoops, and outside-the-lines courtside zones.

export const COURT_PLAY_AREA = {
  halfW: 11,   // playing lines x in [-11, 11] (22m wide)
  halfL: 21,   // playing lines z in [-21, 21] (42m long)
};

export const COURT_BOUNDS = {
  minX: -14.0,
  maxX: 14.0,
  minZ: -24.2,
  maxZ: 24.2,
};

export const PLAYER_START = [0, 0, 8.0];

export const HOOPS = [
  { id: 'north', rim: [0, 3.05, -18.8], backboardZ: -19.55, dirZ: 1 },
  { id: 'south', rim: [0, 3.05, 18.8], backboardZ: 19.55, dirZ: -1 },
];

// West sideline ball rack — positioned cleanly OUTSIDE the court boundary line (x < -11)
export const RACK_POS = [-12.6, 0, -4.5];
export const RACK_TRIGGER_RADIUS = 3.0;

export const COURT_HOTSPOTS = [
  {
    id: 'about',
    title: 'Center Court · About Aman',
    subtitle: 'Bio, roles & resume',
    position: [0, 0, 0],
    radius: 3.1,
    secret: false,
    accent: '#f0a500',
  },
  {
    id: 'skills',
    title: 'Strategy Whiteboard · Skills',
    subtitle: 'Java, Spring Boot, MERN, Python & Flask',
    position: [12.9, 0, -6.0],
    radius: 2.9,
    secret: false,
    accent: '#3fb8af',
  },
  {
    id: 'journey',
    title: 'Team Bench · Experience & Education',
    subtitle: 'Seasons, builds & academic journey',
    position: [12.9, 0, 3.5],
    radius: 3.2,
    secret: false,
    accent: '#ff7a59',
  },
  {
    id: 'certificates',
    title: 'Trophy Case · Achievements',
    subtitle: 'Certificates & milestones',
    position: [12.9, 0, 12.2],
    radius: 2.7,
    secret: false,
    accent: '#ffc94d',
  },
  {
    id: 'press',
    title: "Scorer's Table · Blog & Contact",
    subtitle: 'Post-game interview & articles',
    position: [-12.9, 0, 4.5],
    radius: 3.2,
    secret: false,
    accent: '#b8507a',
  },
  {
    id: 'jumbotron',
    title: 'Arena Stats Desk · Live Telemetry',
    subtitle: 'GitHub metrics, live visitors & buckets',
    position: [-12.9, 0, 12.2],
    radius: 2.8,
    secret: false,
    accent: '#60a5fa',
  },
  // Hidden close-distance discovery details around the arena tunnels & outer apron
  {
    id: 'secret-stanchion',
    title: "Hidden Detail · Scout's Notebook",
    subtitle: 'Behind the North hoop stanchion',
    position: [0, 0, -23.3],
    radius: 2.2,
    secret: true,
    accent: '#f5b82e',
  },
  {
    id: 'secret-corner-3',
    title: 'Hidden Detail · Systems Tunnel',
    subtitle: 'Northwest corner tunnel',
    position: [-13.4, 0, -22.2],
    radius: 2.3,
    secret: true,
    accent: '#38bdf8',
  },
  {
    id: 'secret-dj-booth',
    title: 'Hidden Detail · Courtside DJ Deck',
    subtitle: 'Arena audio & lighting controls',
    position: [-13.4, 0, 22.0],
    radius: 2.3,
    secret: true,
    accent: '#c084fc',
  },
  {
    id: 'secret-locker',
    title: 'Hidden Detail · Secret Locker (AmanOS)',
    subtitle: 'Terminal & desktop OS portal',
    position: [13.4, 0, 22.0],
    radius: 2.3,
    secret: true,
    accent: '#34d399',
  },
];

export const SECRET_IDS = COURT_HOTSPOTS.filter((spot) => spot.secret).map((spot) => spot.id);
