export type CarId = 'jesko' | 'rx8' | 'faroza912' | 'trizenl';

export type GameMode = 'free' | 'parking' | 'race';

export type PlayScope = 'offline' | 'online';

export type TransmissionMode = 'auto' | 'manual';

export type AutoGear = 'P' | 'R' | 'N' | 'D';

export type ManualGear = 'R' | 'N' | '1' | '2' | '3' | '4' | '5' | '6' | '7';

export type CameraMode = 'chase' | 'far' | 'cockpit' | 'hood' | 'orbit';

export type WeatherType = 'sun' | 'cloudy' | 'rain' | 'snow';

export type TimeOfDayPreset = 'day' | 'sunset' | 'night';

export interface CameraSettings {
  mode: CameraMode;
  fixedCam: boolean;
  distance: number; // multiplier 0.6 - 1.7
  height: number;   // offset -0.5 - 2.2
  fov: number;      // 50 - 85
  yawOffset: number;
  pitchOffset: number;
}

export interface PaintPreset {
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export interface CarSpec {
  id: CarId;
  name: string;
  brand: string;
  subtitle: string;
  horsepower: number;
  topSpeedKmh: number;
  redlineRpm: number;
  idleRpm: number;
  manualGears: number;
  gearRatios: number[];
  finalDrive: number;
  reverseRatio: number;
  maxSteerRad: number;
  massKg: number;
  engineForce: number;
  brakeForce: number;
  gripLateral: number;
  wheelRadius: number;
  length: number;
  width: number;
  height: number;
  wheelBase: number;
  trackWidth: number;
  defaultPaint: string;
  paints: PaintPreset[];
  audioProfile: 'v8_tt' | 'rotary';
}

export interface ParkingBay {
  id: number;
  label: string;
  x: number;
  z: number;
  heading: number;
  width: number;
  length: number;
}

export interface WorldBoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  tag?: 'wall' | 'building' | 'cone' | 'curb' | 'garage' | 'water';
}

export interface WorldRamp {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  heading: number;
}

export interface RoadSegment {
  x: number;
  z: number;
  width: number;
  length: number;
  kind: 'road' | 'plaza' | 'parking' | 'garage';
}

export interface MinimapEntity {
  x: number;
  z: number;
  heading: number;
  carId?: CarId;
  active?: boolean;
  label?: string;
  kind?: 'car' | 'bot' | 'remote';
  color?: string;
}

export interface RaceResultEntry {
  name: string;
  carLabel: string;
  isPlayer: boolean;
  position: number;
  finishSec: number | null;
}

export interface HudState {
  started: boolean;
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  activeCarId: CarId;
  gearDisplay: string;
  autoGear: AutoGear;
  manualGear: ManualGear;
  transmission: TransmissionMode;
  inCar: boolean;
  nearCarId: CarId | null;
  nearGarage: boolean;
  gameMode: GameMode;
  playScope: PlayScope;
  onlineRoomId: string;
  onlinePlayerCount: number;
  lightsOn: boolean;
  handbrakeOn: boolean;
  weather: WeatherType;
  timeOfDay: TimeOfDayPreset;
  autoCycle: boolean;
  clockLabel: string;
  steerVisual: number;
  throttle: number;
  brake: number;
  parkingIndex: number;
  parkingProgress: number;
  parkingCompletedCount: number;
  parkingStatus: 'approach' | 'aligning' | 'parked';
  parkingBadgeText: string;
  garageDistanceM: number;
  fpsModeLabel: string;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  carsMap: Record<CarId, MinimapEntity>;
  opponentsMap: MinimapEntity[];
  // Race state
  raceCountdown: number; // > 0 countdown seconds
  raceRunning: boolean;
  raceFinished: boolean;
  raceLap: number;
  raceTotalLaps: number;
  racePosition: number;
  raceTotalRacers: number;
  raceElapsedSec: number;
  raceResults: RaceResultEntry[];
  raceWon: boolean;
  nearRpPlace: RpPlaceId | null;
  activeDeliveryTarget: RpPlaceId | null;
}

export type RpPlaceId = 'supermarket' | 'dealership' | 'cafe';

export type RpItemId =
  | 'groceries'
  | 'water'
  | 'snacks'
  | 'energy'
  | 'espresso'
  | 'pastry'
  | 'wash_kit'
  | 'flowers';

export interface RpPlaceDef {
  id: RpPlaceId;
  name: string;
  shortLabel: string;
  radarLetter: string;
  accentHex: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  entryX: number;
  entryZ: number;
  entryHeading: number;
  entryRadius: number;
  shiftLabel: string;
  shiftPay: number;
  shiftCooldownSec: number;
}

export interface RpShopItem {
  id: RpItemId;
  name: string;
  price: number;
  place: RpPlaceId;
  rpNote: string;
}

export interface ControlInputs {
  steer: number; // -1 (left) to +1 (right)
  steerFromWheel: boolean;
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  walkX: number; // -1..1
  walkY: number; // -1..1 (forward positive)
  sprint: boolean;
}
