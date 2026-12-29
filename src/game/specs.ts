import type { CarId, CarSpec, ParkingBay, RoadSegment } from './types';

export const WORLD_HALF_SIZE = 280;

export const ALL_CAR_IDS: CarId[] = ['jesko', 'faroza912', 'trizenl', 'rx8'];

export const GARAGE_CENTER = { x: -48, z: -26 };
export const GARAGE_SIZE = { width: 28, depth: 20, height: 7.4 };

// Four showroom bays inside the open-front drive-in garage facing +Z
export const GARAGE_BAYS: Record<CarId, { x: number; z: number; heading: number }> = {
  jesko: { x: -58.0, z: -27, heading: 0 },
  faroza912: { x: -51.35, z: -27, heading: 0 },
  trizenl: { x: -44.65, z: -27, heading: 0 },
  rx8: { x: -38.0, z: -27, heading: 0 },
};

// Free world spawn right on the grand boulevard in front of the garage
export const FREE_WORLD_SPAWN = { x: -48, z: -6, heading: 0 };

// Precision parking lot center and spawn
export const PARKING_LOT_CENTER = { x: 64, z: 34 };
export const PARKING_SPAWN = { x: 40, z: 54, heading: Math.PI / 2 };

export const CAR_SPECS: Record<CarId, CarSpec> = {
  jesko: {
    id: 'jesko',
    name: 'Farazo 910',
    brand: 'Hypercar',
    subtitle: '5.0L Twin-Turbo V8 · 7-Speed DCT',
    horsepower: 1600,
    topSpeedKmh: 482,
    redlineRpm: 8500,
    idleRpm: 1100,
    manualGears: 7,
    gearRatios: [3.22, 2.32, 1.76, 1.38, 1.11, 0.91, 0.74],
    finalDrive: 3.15,
    reverseRatio: 2.9,
    maxSteerRad: 0.56,
    massKg: 1420,
    engineForce: 29.5,
    brakeForce: 34,
    gripLateral: 13.5,
    wheelRadius: 0.36,
    length: 4.61,
    width: 2.03,
    height: 1.21,
    wheelBase: 2.7,
    trackWidth: 1.76,
    defaultPaint: '#9f1116',
    paints: [
      { name: 'Candy Crimson', hex: '#9f1116', metalness: 0.72, roughness: 0.08, clearcoat: 1.0 },
      { name: 'Crystal White', hex: '#f2f4f7', metalness: 0.42, roughness: 0.1, clearcoat: 1.0 },
      { name: 'Solar Orange', hex: '#ea580c', metalness: 0.65, roughness: 0.1, clearcoat: 1.0 },
      { name: 'Stealth Carbon', hex: '#1b1f26', metalness: 0.55, roughness: 0.18, clearcoat: 0.95 },
      { name: 'Cobalt Blue', hex: '#1d4ed8', metalness: 0.78, roughness: 0.09, clearcoat: 1.0 },
      { name: 'Emerald Jade', hex: '#0f766e', metalness: 0.74, roughness: 0.1, clearcoat: 1.0 },
      { name: 'Liquid Silver', hex: '#94a3b8', metalness: 0.92, roughness: 0.08, clearcoat: 1.0 },
    ],
    audioProfile: 'v8_tt',
  },
  rx8: {
    id: 'rx8',
    name: 'TrizenR',
    brand: 'Sport Coupe',
    subtitle: '1.3L Twin-Rotor · 6-Speed MT',
    horsepower: 232,
    topSpeedKmh: 242,
    redlineRpm: 9000,
    idleRpm: 900,
    manualGears: 6,
    gearRatios: [3.76, 2.27, 1.65, 1.19, 1.0, 0.84],
    finalDrive: 4.44,
    reverseRatio: 3.53,
    maxSteerRad: 0.62,
    massKg: 1310,
    engineForce: 17.5,
    brakeForce: 26,
    gripLateral: 12.2,
    wheelRadius: 0.34,
    length: 4.46,
    width: 1.77,
    height: 1.34,
    wheelBase: 2.7,
    trackWidth: 1.54,
    defaultPaint: '#b91c1c',
    paints: [
      { name: 'Crimson Pulse', hex: '#b91c1c', metalness: 0.68, roughness: 0.17, clearcoat: 1.0 },
      { name: 'Apex Blue', hex: '#0284c7', metalness: 0.72, roughness: 0.16, clearcoat: 1.0 },
      { name: 'Aero Silver', hex: '#cbd5e1', metalness: 0.88, roughness: 0.16, clearcoat: 1.0 },
      { name: 'Midnight Black', hex: '#111419', metalness: 0.48, roughness: 0.15, clearcoat: 1.0 },
      { name: 'Pine Green', hex: '#14532d', metalness: 0.62, roughness: 0.18, clearcoat: 1.0 },
      { name: 'Volt Yellow', hex: '#eab308', metalness: 0.38, roughness: 0.18, clearcoat: 1.0 },
    ],
    audioProfile: 'rotary',
  },
  faroza912: {
    id: 'faroza912',
    name: 'Faroza 912',
    brand: 'Street Tuner',
    subtitle: '2.6L Twin-Turbo I6 · 6-Speed MT',
    horsepower: 420,
    topSpeedKmh: 310,
    redlineRpm: 8200,
    idleRpm: 950,
    manualGears: 6,
    gearRatios: [3.82, 2.36, 1.68, 1.31, 1.0, 0.79],
    finalDrive: 3.55,
    reverseRatio: 3.28,
    maxSteerRad: 0.6,
    massKg: 1520,
    engineForce: 22.8,
    brakeForce: 30,
    gripLateral: 13.0,
    wheelRadius: 0.34,
    length: 4.6,
    width: 1.84,
    height: 1.35,
    wheelBase: 2.66,
    trackWidth: 1.6,
    defaultPaint: '#1d4ed8',
    paints: [
      { name: 'Bayfront Blue', hex: '#1d4ed8', metalness: 0.76, roughness: 0.08, clearcoat: 1.0 },
      { name: 'Midnight Violet', hex: '#4c1d95', metalness: 0.82, roughness: 0.08, clearcoat: 1.0 },
      { name: 'Pearl White', hex: '#eef2f6', metalness: 0.42, roughness: 0.09, clearcoat: 1.0 },
      { name: 'Graphite Metal', hex: '#334155', metalness: 0.78, roughness: 0.1, clearcoat: 1.0 },
      { name: 'Ruby Red', hex: '#b91c1c', metalness: 0.72, roughness: 0.08, clearcoat: 1.0 },
      { name: 'Silver Mist', hex: '#cbd5e1', metalness: 0.9, roughness: 0.09, clearcoat: 1.0 },
    ],
    audioProfile: 'v8_tt',
  },
  trizenl: {
    id: 'trizenl',
    name: 'TrizenL',
    brand: 'Super Coupe',
    subtitle: '3.8L Twin-Turbo V6 · 6-Speed DCT',
    horsepower: 600,
    topSpeedKmh: 335,
    redlineRpm: 7200,
    idleRpm: 900,
    manualGears: 6,
    gearRatios: [4.05, 2.3, 1.59, 1.25, 1.0, 0.79],
    finalDrive: 3.7,
    reverseRatio: 3.38,
    maxSteerRad: 0.56,
    massKg: 1740,
    engineForce: 26.2,
    brakeForce: 33,
    gripLateral: 14.0,
    wheelRadius: 0.36,
    length: 4.71,
    width: 1.94,
    height: 1.36,
    wheelBase: 2.78,
    trackWidth: 1.66,
    defaultPaint: '#9ca3af',
    paints: [
      { name: 'Sonic Silver', hex: '#9ca3af', metalness: 0.92, roughness: 0.07, clearcoat: 1.0 },
      { name: 'Obsidian Black', hex: '#14171d', metalness: 0.62, roughness: 0.09, clearcoat: 1.0 },
      { name: 'Crimson Fury', hex: '#a31217', metalness: 0.74, roughness: 0.07, clearcoat: 1.0 },
      { name: 'Glacier White', hex: '#f1f5f9', metalness: 0.4, roughness: 0.09, clearcoat: 1.0 },
      { name: 'Storm Blue', hex: '#0369a1', metalness: 0.76, roughness: 0.08, clearcoat: 1.0 },
      { name: 'Burnished Gold', hex: '#b45309', metalness: 0.84, roughness: 0.09, clearcoat: 1.0 },
    ],
    audioProfile: 'v8_tt',
  },
};

export const PARKING_BAYS: ParkingBay[] = [
  { id: 0, label: 'Bay A1', x: 52, z: 22, heading: 0, width: 3.6, length: 6.2 },
  { id: 1, label: 'Bay A2', x: 60, z: 22, heading: 0, width: 3.6, length: 6.2 },
  { id: 2, label: 'Bay A3', x: 68, z: 22, heading: 0, width: 3.6, length: 6.2 },
  { id: 3, label: 'Bay B1', x: 76, z: 46, heading: Math.PI, width: 3.6, length: 6.2 },
  { id: 4, label: 'Bay B2', x: 64, z: 46, heading: Math.PI, width: 3.6, length: 6.2 },
  { id: 5, label: 'Parallel C1', x: 52, z: 46, heading: Math.PI / 2, width: 3.6, length: 6.4 },
];

// Minimap + world road layout definition shared so road geometry & minimap match 1:1
export const ROAD_SEGMENTS: RoadSegment[] = [
  // Outer grand loop highway
  { x: 0, z: -135, width: 280, length: 20, kind: 'road' },
  { x: 0, z: 135, width: 280, length: 20, kind: 'road' },
  { x: -135, z: 0, width: 20, length: 280, kind: 'road' },
  { x: 135, z: 0, width: 20, length: 280, kind: 'road' },
  // Central boulevards
  { x: 0, z: 0, width: 270, length: 18, kind: 'road' },
  { x: 0, z: 0, width: 18, length: 270, kind: 'road' },
  // Mid cross connector by garage
  { x: -67, z: -68, width: 120, length: 14, kind: 'road' },
  // Garage plaza & drive apron
  { x: -48, z: -16, width: 42, length: 30, kind: 'plaza' },
  { x: GARAGE_CENTER.x, z: GARAGE_CENTER.z, width: GARAGE_SIZE.width, length: GARAGE_SIZE.depth, kind: 'garage' },
  // Precision parking lot deck
  { x: PARKING_LOT_CENTER.x, z: PARKING_LOT_CENTER.z, width: 66, length: 58, kind: 'parking' },
];

export const RACE_TOTAL_LAPS = 2;

// Counter-clockwise circuit along the wide outer highway ring (±135)
export const RACE_CHECKPOINTS: { x: number; z: number }[] = [
  { x: 0, z: 135 },      // 0: South Start/Finish
  { x: 118, z: 135 },    // 1: South-East bend entry
  { x: 135, z: 0 },      // 2: Coastal East straight
  { x: 118, z: -135 },   // 3: North-East corner
  { x: 0, z: -135 },     // 4: North straight
  { x: -118, z: -135 },  // 5: North-West corner
  { x: -135, z: 0 },     // 6: West straight
  { x: -118, z: 135 },   // 7: South-West corner
];

export const RACE_GRID = [
  { x: -10, z: 132.5, heading: Math.PI / 2 }, // Slot 1 (Player)
  { x: -10, z: 137.5, heading: Math.PI / 2 }, // Slot 2 (Bot 1)
  { x: -18, z: 132.5, heading: Math.PI / 2 }, // Slot 3 (Bot 2)
  { x: -18, z: 137.5, heading: Math.PI / 2 }, // Slot 4 (Bot 3)
];

