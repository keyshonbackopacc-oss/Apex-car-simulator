import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Camera,
  CarFront,
  Cloud,
  CloudRain,
  Coffee,
  DoorOpen,
  Gift,
  Globe,
  Headphones,
  Home,
  Lightbulb,
  Lock,
  LogIn,
  MapPin,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  RotateCw,
  Settings,
  ShoppingBag,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Warehouse,
} from 'lucide-react';
import { ControlSettingsModal } from './components/ControlSettingsModal';
import { GarageModal } from './components/GarageModal';
import { GearShifter } from './components/GearShifter';
import { LegalModal } from './components/LegalModal';
import { LoadingScreen } from './components/LoadingScreen';
import { Minimap } from './components/Minimap';
import { MonetizationModal } from './components/MonetizationModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RaceHudBadge, RaceOverlay } from './components/RaceOverlay';
import { RpPlaceModal } from './components/RpPlaceModal';
import { SocialModal } from './components/SocialModal';
import { SteeringArrows, TiltSteeringBadge, type SteeringMode } from './components/SteeringControls';
import { SteeringWheel } from './components/SteeringWheel';
import { TouchJoystick } from './components/TouchJoystick';
import { auth, googleProvider } from './firebase';
import { DrivingEngine } from './game/DrivingEngine';
import { LOFI_TRACKS, LofiPlayer } from './game/lofi';
import { LOFI_TRACKS, LofiPlayer } from './game/lofi';
import {
  CAR_PRICES,
  CRUISE_REWARD,
  FUEL_REFILL_COST,
  MAX_PLAYER_CASH,
  PARKING_BAY_REWARD,
  RACE_FINISH_REWARD,
  RACE_WIN_REWARD,
  RP_ITEM_MAP,
  RP_PLACE_MAP,
  RP_PLACES,
  formatCash,
} from './game/economy';
import { ALL_CAR_IDS, CAR_SPECS, GARAGE_BAYS, PARKING_BAYS, RACE_TOTAL_LAPS } from './game/specs';
import type {
  AutoGear,
  CameraMode,
  CameraSettings,
  CarId,
  GameMode,
  HudState,
  ManualGear,
  PlayScope,
  RpItemId,
  RpPlaceId,
  TimeOfDayPreset,
  TransmissionMode,
  WeatherType,
} from './game/types';
import {
  loadLocalWallet,
  loadOrCreateCloudWallet,
  persistCloudWallet,
  saveLocalWallet,
  subscribeIncomingGifts,
  type MoneyGiftDoc,
  type WalletState,
} from './services/economy';
import { MultiplayerClient, type ChatMessage } from './services/multiplayer';
import {
  ensurePlayerProfile,
  incrementPlayerWins,
  subscribeFriendRelations,
  subscribePublicRooms,
  type FriendRequestDoc,
  type OnlineRoomDoc,
  type PlayerProfile,
} from './services/social';

const INITIAL_HUD: HudState = {
  started: false,
  speedKmh: 0,
  rpm: 1100,
  redlineRpm: 8500,
  activeCarId: 'rx8',
  gearDisplay: 'D1',
  autoGear: 'D',
  manualGear: '1',
  transmission: 'auto',
  inCar: true,
  nearCarId: null,
  nearGarage: true,
  nearRpPlace: null,
  activeDeliveryTarget: null,
  gameMode: 'free',
  playScope: 'offline',
  onlineRoomId: '',
  onlinePlayerCount: 1,
  lightsOn: false,
  handbrakeOn: false,
  steerVisual: 0,
  throttle: 0,
  brake: 0,
  parkingIndex: 0,
  parkingProgress: 0,
  parkingCompletedCount: 0,
  parkingStatus: 'approach',
  parkingBadgeText: 'Park in Bay A1',
  garageDistanceM: 20,
  fpsModeLabel: 'chase',
  playerX: -48,
  playerZ: -6,
  playerHeading: 0,
  carsMap: {
    jesko: { x: GARAGE_BAYS.jesko.x, z: GARAGE_BAYS.jesko.z, heading: 0, carId: 'jesko', active: false },
    faroza912: { x: GARAGE_BAYS.faroza912.x, z: GARAGE_BAYS.faroza912.z, heading: 0, carId: 'faroza912', active: false },
    trizenl: { x: GARAGE_BAYS.trizenl.x, z: GARAGE_BAYS.trizenl.z, heading: 0, carId: 'trizenl', active: false },
    rx8: { x: -48, z: -6, heading: 0, carId: 'rx8', active: true },
  },
  opponentsMap: [],
  raceCountdown: 0,
  raceRunning: false,
  raceFinished: false,
  raceLap: 1,
  raceTotalLaps: RACE_TOTAL_LAPS,
  racePosition: 1,
  raceTotalRacers: 1,
  raceElapsedSec: 0,
  raceResults: [],
  raceWon: false,
  weather: 'sun',
  timeOfDay: 'day',
  autoCycle: true,
  clockLabel: '13:30',
};

const STORAGE_KEY = 'apex_drive_prefs_v1';

interface SavedPrefs {
  transmission: TransmissionMode;
  paints: Record<CarId, number>;
  buttonScale: number;
  steerMode: SteeringMode;
  tiltSensitivity: number;
}

function clampButtonScale(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1.0;
  return Math.max(0.75, Math.min(1.4, Math.round(n * 20) / 20));
}

function clampTiltSens(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1.3;
  return Math.max(0.7, Math.min(2.2, Math.round(n * 10) / 10));
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
      const steerMode: SteeringMode =
        parsed.steerMode === 'arrows' || parsed.steerMode === 'tilt' ? parsed.steerMode : 'wheel';
      return {
        transmission: parsed.transmission === 'manual' ? 'manual' : 'auto',
        paints: {
          jesko: typeof parsed.paints?.jesko === 'number' ? parsed.paints.jesko : 0,
          faroza912: typeof parsed.paints?.faroza912 === 'number' ? parsed.paints.faroza912 : 0,
          trizenl: typeof parsed.paints?.trizenl === 'number' ? parsed.paints.trizenl : 0,
          rx8: typeof parsed.paints?.rx8 === 'number' ? parsed.paints.rx8 : 0,
        },
        buttonScale: clampButtonScale(parsed.buttonScale),
        steerMode,
        tiltSensitivity: clampTiltSens(parsed.tiltSensitivity),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    transmission: 'auto',
    paints: { jesko: 0, faroza912: 0, trizenl: 0, rx8: 0 },
    buttonScale: 1.0,
    steerMode: 'wheel',
    tiltSensitivity: 1.3,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DrivingEngine | null>(null);

  const initialPrefs = useRef(loadPrefs());
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [showLoading, setShowLoading] = useState(true);
  const [garageOpen, setGarageOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [camPanelOpen, setCamPanelOpen] = useState(false);
  const [weatherPanelOpen, setWeatherPanelOpen] = useState(false);
  const [lofiOpen, setLofiOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [audioOn, setAudioOn] = useState(true);
  const [lofiPlaying, setLofiPlaying] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('apex_lofi_prefs_v1');
      if (!raw) return true;
      const parsed = JSON.parse(raw) as { playing?: boolean };
      return parsed.playing !== false;
    } catch {
      return true;
    }
  });
  const [lofiTrackIdx, setLofiTrackIdx] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('apex_lofi_prefs_v1');
      if (!raw) return 0;
      const parsed = JSON.parse(raw) as { trackIdx?: number };
      return typeof parsed.trackIdx === 'number' ? parsed.trackIdx % LOFI_TRACKS.length : 0;
    } catch {
      return 0;
    }
  });
  const [lofiVolume, setLofiVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('apex_lofi_prefs_v1');
      if (!raw) return 0.45;
      const parsed = JSON.parse(raw) as { volume?: number };
      return typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.45;
    } catch {
      return 0.45;
    }
  });
  const lofiRef = useRef<LofiPlayer | null>(null);
  const [selectedPaints, setSelectedPaints] = useState<Record<CarId, number>>(initialPrefs.current.paints);
  const [buttonScale, setButtonScale] = useState<number>(initialPrefs.current.buttonScale);
  const [steerMode, setSteerMode] = useState<SteeringMode>(initialPrefs.current.steerMode);
  const [tiltSensitivity, setTiltSensitivity] = useState<number>(initialPrefs.current.tiltSensitivity);
  const [tiltStatus, setTiltStatus] = useState<'idle' | 'active' | 'denied' | 'unsupported'>('idle');
  const [tiltSteerVis, setTiltSteerVis] = useState(0);
  const tiltZeroOffsetRef = useRef(0);
  const lastRawTiltRef = useRef(0);
  const [camSettings, setCamSettings] = useState<CameraSettings>({
    mode: 'chase',
    fixedCam: false,
    distance: 1.0,
    height: 0.0,
    fov: 68,
    yawOffset: 0,
    pitchOffset: 0.16,
  });
  const [gasPressed, setGasPressed] = useState(false);
  const [brakePressed, setBrakePressed] = useState(false);
  const [sprinting, setSprinting] = useState(false);

  // Firebase Auth & Social state
  const [userSignedIn, setUserSignedIn] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [friendRelations, setFriendRelations] = useState<FriendRequestDoc[]>([]);
  const [publicRooms, setPublicRooms] = useState<OnlineRoomDoc[]>([]);
  const [connectedRoomId, setConnectedRoomId] = useState('');
  const [connectedPlayerCount, setConnectedPlayerCount] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // RP Economy & Places state
  const [wallet, setWallet] = useState<WalletState>(() => loadLocalWallet());
  const [incomingGifts, setIncomingGifts] = useState<MoneyGiftDoc[]>([]);
  const [socialInitialTab, setSocialInitialTab] = useState<'rooms' | 'friends' | 'gifts'>('rooms');
  const [rpPlaceOpen, setRpPlaceOpen] = useState<RpPlaceId | null>(null);
  const [rpMenuOpen, setRpMenuOpen] = useState(false);
  const [shiftEndsAt, setShiftEndsAt] = useState<Record<RpPlaceId, number>>({
    supermarket: 0,
    dealership: 0,
    cafe: 0,
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rewardToast, setRewardToast] = useState<string | null>(null);

  const walletRef = useRef<WalletState>(wallet);
  walletRef.current = wallet;
  const authUidRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setRewardToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setRewardToast(null), 2800);
  }, []);

  const updateWallet = useCallback((updater: (prev: WalletState) => WalletState) => {
    const prev = walletRef.current;
    const next = updater(prev);
    walletRef.current = next;
    setWallet(next);
    const uid = authUidRef.current;
    if (uid) {
      void persistCloudWallet(uid, next).catch(() => {
        // Silent retry on next update; avoid crashing HUD
      });
    } else {
      saveLocalWallet(next);
    }
  }, []);

  // Tick cooldown timer while an RP place modal is open
  useEffect(() => {
    if (!rpPlaceOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [rpPlaceOpen]);

  const mpRef = useRef<MultiplayerClient | null>(null);
  const winRecordedRef = useRef(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new DrivingEngine(container, (state) => {
      setHud(state);
    });
    engineRef.current = engine;

    // Restore saved transmission & paint preferences
    engine.setTransmission(initialPrefs.current.transmission);
    ALL_CAR_IDS.forEach((id) => {
      engine.applyCarPaint(id, initialPrefs.current.paints[id] ?? 0);
    });
    // Start regular players in their owned starter car (rx8); creator unlocks all on sign-in
    engine.selectCar(walletRef.current.isCreator ? 'jesko' : 'rx8', false);

    // Wire in-game earning loops (races, parking bays, deliveries, cruising)
    engine.setRewardCallback((kind, label, customAmount) => {
      const amount =
        customAmount ??
        (kind === 'race_win'
          ? RACE_WIN_REWARD
          : kind === 'race_finish'
            ? RACE_FINISH_REWARD
            : kind === 'parking_bay'
              ? PARKING_BAY_REWARD
              : CRUISE_REWARD);
      updateWallet((prev) => ({
        ...prev,
        cash: prev.isCreator ? MAX_PLAYER_CASH : Math.min(MAX_PLAYER_CASH, prev.cash + amount),
      }));
      showToast(
        walletRef.current.isCreator
          ? `${label} · ∞ Creator`
          : `+$${amount.toLocaleString('en-US')} · ${label}`,
      );
    });

    // Prepare WebSocket multiplayer client
    const mp = new MultiplayerClient({
      onConnected: (roomId, _selfId, players) => {
        setConnectedRoomId(roomId);
        setConnectedPlayerCount(players.length + 1);
        setChatMessages([]);
        engineRef.current?.setPlayScope('online');
        engineRef.current?.syncRemotePlayers(players);
        engineRef.current?.setOnlineRoomInfo(roomId, players.length + 1);
      },
      onPlayerJoin: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
        setConnectedPlayerCount((c) => c + 1);
      },
      onPlayerState: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
      },
      onPlayerLeave: (id) => {
        engineRef.current?.removeRemotePlayer(id);
        setConnectedPlayerCount((c) => Math.max(1, c - 1));
      },
      onStartRace: () => {
        winRecordedRef.current = false;
        engineRef.current?.triggerOnlineRaceStart();
      },
      onChat: (msg) => {
        setChatMessages((prev) => [...prev.slice(-29), msg]);
      },
      onError: (message) => {
        showToast(message);
        setSocialOpen(true);
      },
      onDisconnect: () => {
        setConnectedRoomId('');
        setConnectedPlayerCount(0);
        engineRef.current?.clearRemotePlayers();
        engineRef.current?.setOnlineRoomInfo('', 0);
      },
    });
    mpRef.current = mp;

    return () => {
      mp.disconnect();
      mpRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Firebase auth state & Firestore subscriptions
  useEffect(() => {
    let unsubFriends: (() => void) | null = null;
    let unsubRooms: (() => void) | null = null;
    let unsubGifts: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      unsubFriends?.();
      unsubFriends = null;
      unsubRooms?.();
      unsubRooms = null;
      unsubGifts?.();
      unsubGifts = null;

      if (!user) {
        authUidRef.current = null;
        setUserSignedIn(false);
        setProfile(null);
        setFriendRelations([]);
        setPublicRooms([]);
        setIncomingGifts([]);
        const localW = loadLocalWallet();
        walletRef.current = localW;
        setWallet(localW);
        // Ensure signed-out guests cannot remain in an unowned car
        setHud((prev) => {
          if (!localW.ownedCars.includes(prev.activeCarId)) {
            engineRef.current?.selectCar('rx8', false);
          }
          return prev;
        });
        return;
      }

      authUidRef.current = user.uid;
      setUserSignedIn(true);
      setAuthError('');
      try {
        const [p, cloudWallet] = await Promise.all([
          ensurePlayerProfile(user.uid, user.email || '', user.displayName || 'Racer'),
          loadOrCreateCloudWallet(user.uid, user.email, user.emailVerified),
        ]);
        setProfile(p);
        walletRef.current = cloudWallet;
        setWallet(cloudWallet);
        if (cloudWallet.isCreator) {
          showToast('Creator Mode Active · ∞ Infinite Currency');
        }
        unsubFriends = subscribeFriendRelations(user.uid, setFriendRelations);
        unsubRooms = subscribePublicRooms(setPublicRooms);
        unsubGifts = subscribeIncomingGifts(user.uid, setIncomingGifts);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load profile.');
      }
    });

    return () => {
      unsubAuth();
      unsubFriends?.();
      unsubRooms?.();
      unsubGifts?.();
    };
  }, [showToast]);

  // Broadcast local car state over WebSocket ~10Hz while in an online room
  useEffect(() => {
    if (!connectedRoomId) return;
    const timer = window.setInterval(() => {
      const mp = mpRef.current;
      const engine = engineRef.current;
      if (!mp || !engine || !mp.isConnected()) return;
      mp.sendState(engine.getPlayerNetState());
    }, 100);
    return () => clearInterval(timer);
  }, [connectedRoomId]);

  // Record a race win to Firestore once per race finish
  useEffect(() => {
    if (!hud.raceFinished) {
      winRecordedRef.current = false;
      return;
    }
    if (hud.raceWon && profile && !winRecordedRef.current) {
      winRecordedRef.current = true;
      void incrementPlayerWins(profile).then(() => {
        setProfile((prev) => (prev ? { ...prev, wins: prev.wins + 1 } : prev));
      });
    }
  }, [hud.raceFinished, hud.raceWon, profile]);

  const persistPrefs = useCallback(
    (
      transmission: TransmissionMode,
      paints: Record<CarId, number>,
      overrides?: Partial<Pick<SavedPrefs, 'buttonScale' | 'steerMode' | 'tiltSensitivity'>>,
    ) => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            transmission,
            paints,
            buttonScale: overrides?.buttonScale ?? buttonScale,
            steerMode: overrides?.steerMode ?? steerMode,
            tiltSensitivity: overrides?.tiltSensitivity ?? tiltSensitivity,
          }),
        );
      } catch {
        // ignore
      }
    },
    [buttonScale, steerMode, tiltSensitivity],
  );

  const requestTiltPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setTiltStatus('unsupported');
      return;
    }
    const devEvt = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devEvt.requestPermission === 'function') {
      try {
        const res = await devEvt.requestPermission();
        if (res === 'granted') {
          setTiltStatus('active');
          showToast('Phone Tilt steering enabled!');
        } else {
          setTiltStatus('denied');
          showToast('Tilt sensor permission blocked.');
        }
      } catch {
        setTiltStatus('denied');
      }
    } else {
      setTiltStatus('active');
    }
  }, [showToast]);

  const handleCalibrateTilt = useCallback(() => {
    tiltZeroOffsetRef.current = lastRawTiltRef.current;
    showToast('Tilt center calibrated!');
  }, [showToast]);

  const handleChangeButtonScale = useCallback(
    (val: number) => {
      const clamped = clampButtonScale(val);
      setButtonScale(clamped);
      persistPrefs(hud.transmission, selectedPaints, { buttonScale: clamped });
    },
    [hud.transmission, persistPrefs, selectedPaints],
  );

  const handleChangeSteerMode = useCallback(
    (mode: SteeringMode) => {
      setSteerMode(mode);
      persistPrefs(hud.transmission, selectedPaints, { steerMode: mode });
      if (engineRef.current) {
        engineRef.current.inputs.steer = 0;
        engineRef.current.inputs.steerFromWheel = false;
      }
      setTiltSteerVis(0);
      if (mode === 'tilt') {
        void requestTiltPermission();
      }
    },
    [hud.transmission, persistPrefs, requestTiltPermission, selectedPaints],
  );

  const handleChangeTiltSensitivity = useCallback(
    (val: number) => {
      const clamped = clampTiltSens(val);
      setTiltSensitivity(clamped);
      persistPrefs(hud.transmission, selectedPaints, { tiltSensitivity: clamped });
    },
    [hud.transmission, persistPrefs, selectedPaints],
  );

  const handleResetControlSettings = useCallback(() => {
    setButtonScale(1.0);
    setSteerMode('wheel');
    setTiltSensitivity(1.3);
    tiltZeroOffsetRef.current = 0;
    setTiltSteerVis(0);
    if (engineRef.current) {
      engineRef.current.inputs.steer = 0;
      engineRef.current.inputs.steerFromWheel = false;
    }
    persistPrefs(hud.transmission, selectedPaints, {
      buttonScale: 1.0,
      steerMode: 'wheel',
      tiltSensitivity: 1.3,
    });
    showToast('Controls reset to defaults');
  }, [hud.transmission, persistPrefs, selectedPaints, showToast]);

  // Real DeviceOrientation listener when Phone Tilt steering is active
  useEffect(() => {
    if (steerMode !== 'tilt' || !hud.started || !hud.inCar) {
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setTiltStatus('unsupported');
      return;
    }
    let receivedEvent = false;
    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (ev.beta === null && ev.gamma === null) return;
      receivedEvent = true;
      setTiltStatus('active');

      // Determine landscape screen rotation angle so tilting left/right matches player view
      const angle =
        typeof window.screen?.orientation?.angle === 'number'
          ? window.screen.orientation.angle
          : Number((window as unknown as { orientation?: number }).orientation || 0);
      let rawDeg = 0;
      if (angle === 90) {
        rawDeg = ev.beta ?? 0;
      } else if (angle === 270 || angle === -90) {
        rawDeg = -(ev.beta ?? 0);
      } else {
        rawDeg = ev.gamma ?? 0;
      }
      lastRawTiltRef.current = rawDeg;

      const delta = rawDeg - tiltZeroOffsetRef.current;
      const deadzone = 2.5;
      let norm = 0;
      if (Math.abs(delta) > deadzone) {
        const signed = delta > 0 ? delta - deadzone : delta + deadzone;
        norm = Math.max(-1, Math.min(1, (signed / 28) * tiltSensitivity));
      }
      setTiltSteerVis(norm);
      if (engineRef.current) {
        engineRef.current.inputs.steer = norm;
        engineRef.current.inputs.steerFromWheel = Math.abs(norm) > 0.01;
      }
    };

    window.addEventListener('deviceorientation', onOrientation, true);
    const checkTimer = window.setTimeout(() => {
      if (!receivedEvent) {
        setTiltStatus((prev) => (prev === 'active' ? prev : 'idle'));
      }
    }, 1200);

    return () => {
      window.removeEventListener('deviceorientation', onOrientation, true);
      window.clearTimeout(checkTimer);
    };
  }, [steerMode, hud.started, hud.inCar, tiltSensitivity]);

  const handleSteerChange = useCallback((val: number, fromWheel: boolean) => {
    if (!engineRef.current) return;
    engineRef.current.inputs.steer = val;
    engineRef.current.inputs.steerFromWheel = fromWheel;
  }, []);

  const handleJoystickMove = useCallback((x: number, y: number) => {
    if (!engineRef.current) return;
    engineRef.current.inputs.walkX = x;
    engineRef.current.inputs.walkY = y;
  }, []);

  const handleTransmission = useCallback(
    (m: TransmissionMode) => {
      engineRef.current?.setTransmission(m);
      persistPrefs(m, selectedPaints);
    },
    [persistPrefs, selectedPaints],
  );

  const handleAutoGear = useCallback((g: AutoGear) => {
    engineRef.current?.setAutoGear(g);
  }, []);

  const handleManualGear = useCallback((g: ManualGear) => {
    engineRef.current?.setManualGear(g);
  }, []);

  const handleSelectCar = useCallback(
    (id: CarId) => {
      const w = walletRef.current;
      if (!w.isCreator && !w.ownedCars.includes(id)) {
        showToast(`${CAR_SPECS[id].name} costs ${formatCash(CAR_PRICES[id], false)} · Buy at Dealership`);
        setRpPlaceOpen('dealership');
        return;
      }
      engineRef.current?.selectCar(id, true);
    },
    [showToast],
  );

  const handleBuyCar = useCallback(
    (id: CarId) => {
      const w = walletRef.current;
      const price = CAR_PRICES[id];
      if (w.isCreator) {
        engineRef.current?.selectCar(id, true);
        showToast(`Unlocked ${CAR_SPECS[id].name} · ∞ Creator`);
        return;
      }
      if (w.ownedCars.includes(id)) {
        engineRef.current?.selectCar(id, true);
        return;
      }
      if (w.cash < price) {
        showToast(`Need ${formatCash(price - w.cash, false)} more for ${CAR_SPECS[id].name}`);
        return;
      }
      updateWallet((prev) => ({
        ...prev,
        cash: Math.max(0, prev.cash - price),
        ownedCars: Array.from(new Set([...prev.ownedCars, id])),
      }));
      engineRef.current?.selectCar(id, true);
      showToast(`Purchased ${CAR_SPECS[id].name}!`);
    },
    [showToast, updateWallet],
  );

  const handleBuyItem = useCallback(
    (id: RpItemId) => {
      const item = RP_ITEM_MAP[id];
      const w = walletRef.current;
      if (!w.isCreator && w.cash < item.price) {
        showToast(`Need ${formatCash(item.price - w.cash, false)} more`);
        return;
      }
      updateWallet((prev) => ({
        ...prev,
        cash: prev.isCreator ? MAX_PLAYER_CASH : Math.max(0, prev.cash - item.price),
        inventory: {
          ...prev.inventory,
          [id]: Math.min(999, (prev.inventory[id] ?? 0) + 1),
        },
      }));
      showToast(
        w.isCreator ? `Picked up ${item.name} · ∞` : `Bought ${item.name} (-$${item.price})`,
      );
    },
    [showToast, updateWallet],
  );

  const handleRefillFuel = useCallback(() => {
    const w = walletRef.current;
    if (!w.isCreator && w.cash < FUEL_REFILL_COST) {
      showToast(`Need $${FUEL_REFILL_COST} to fill tank`);
      return;
    }
    updateWallet((prev) => ({
      ...prev,
      cash: prev.isCreator ? MAX_PLAYER_CASH : Math.max(0, prev.cash - FUEL_REFILL_COST),
    }));
    showToast(
      w.isCreator ? 'Tank filled & tires checked · ∞' : `Tank filled (-$${FUEL_REFILL_COST})`,
    );
  }, [showToast, updateWallet]);

  const handleWorkShift = useCallback(
    (id: RpPlaceId) => {
      const place = RP_PLACE_MAP[id];
      const now = Date.now();
      if (now < shiftEndsAt[id]) return;
      setShiftEndsAt((prev) => ({ ...prev, [id]: now + place.shiftCooldownSec * 1000 }));
      setNowMs(now);
      updateWallet((prev) => ({
        ...prev,
        cash: prev.isCreator
          ? MAX_PLAYER_CASH
          : Math.min(MAX_PLAYER_CASH, prev.cash + place.shiftPay),
      }));
      showToast(
        walletRef.current.isCreator
          ? `${place.shiftLabel} Complete · ∞ Creator`
          : `+$${place.shiftPay.toLocaleString('en-US')} · ${place.shiftLabel}`,
      );
    },
    [shiftEndsAt, showToast, updateWallet],
  );

  const handleStartDelivery = useCallback(
    (target: RpPlaceId) => {
      engineRef.current?.setDeliveryTarget(target);
      showToast(`Deliver groceries to ${RP_PLACE_MAP[target].name}`);
    },
    [showToast],
  );

  const handleSelectPaint = useCallback(
    (id: CarId, idx: number) => {
      engineRef.current?.applyCarPaint(id, idx);
      setSelectedPaints((prev) => {
        const next = { ...prev, [id]: idx };
        persistPrefs(hud.transmission, next);
        return next;
      });
    },
    [hud.transmission, persistPrefs],
  );

  const updateCam = useCallback((partial: Partial<CameraSettings>) => {
    setCamSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.setCameraSettings(partial);
      return next;
    });
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          `Add "${host}" to Firebase Console → Authentication → Settings → Authorized domains (project gen-lang-client-0457599337) to sign in here.`,
        );
      } else {
        setAuthError(msg || 'Sign-in cancelled or failed.');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    mpRef.current?.disconnect();
    setConnectedRoomId('');
    setConnectedPlayerCount(0);
    engineRef.current?.setPlayScope('offline');
    await signOut(auth);
  }, []);

  const handleJoinRoom = useCallback(
    (roomId: string) => {
      const engine = engineRef.current;
      const mp = mpRef.current;
      if (!engine || !mp || !profile) {
        setSocialOpen(true);
        return;
      }
      if (!profile.username) {
        showToast('Choose a unique username before playing online.');
        setSocialOpen(true);
        return;
      }
      const st = engine.getPlayerNetState();
      mp.connect(
        roomId,
        {
          uid: profile.uid,
          name: profile.displayName,
          carId: st.carId,
          paintHex: engine.getActivePaintHex(),
        },
        { x: st.x, y: st.y, z: st.z, heading: st.heading },
      );
    },
    [profile, showToast],
  );

  const handleLeaveRoom = useCallback(() => {
    mpRef.current?.disconnect();
    setConnectedRoomId('');
    setConnectedPlayerCount(0);
    setChatMessages([]);
    engineRef.current?.setPlayScope('offline');
  }, []);

  const handleSwitchScope = useCallback(
    (scope: PlayScope) => {
      if (scope === 'offline') {
        mpRef.current?.disconnect();
        setConnectedRoomId('');
        setConnectedPlayerCount(0);
        setChatMessages([]);
        engineRef.current?.setPlayScope('offline');
      } else {
        engineRef.current?.setPlayScope('online');
        if (!connectedRoomId) {
          setSocialOpen(true);
        }
      }
    },
    [connectedRoomId],
  );

  const handleSelectMode = useCallback(
    (mode: GameMode) => {
      if (mode === 'race' && hud.playScope === 'online') {
        if (connectedRoomId && mpRef.current?.isConnected()) {
          mpRef.current.sendStartRace();
        } else {
          setSocialOpen(true);
        }
        return;
      }
      winRecordedRef.current = false;
      engineRef.current?.setGameMode(mode);
    },
    [hud.playScope, connectedRoomId],
  );

  const handleStartOnlineRace = useCallback(() => {
    if (mpRef.current?.isConnected()) {
      mpRef.current.sendStartRace();
    }
  }, []);

  const handleSendChat = useCallback((text: string) => {
    mpRef.current?.sendChat(text);
  }, []);

  const handleStartOfflineRace = useCallback(() => {
    mpRef.current?.disconnect();
    setConnectedRoomId('');
    setConnectedPlayerCount(0);
    engineRef.current?.setPlayScope('offline');
    winRecordedRef.current = false;
    engineRef.current?.setGameMode('race');
    engineRef.current?.startGame();
  }, []);

  const handleReturnToMenu = useCallback(() => {
    mpRef.current?.disconnect();
    setConnectedRoomId('');
    setConnectedPlayerCount(0);
    setChatMessages([]);
    setGasPressed(false);
    setBrakePressed(false);
    setSprinting(false);
    setTiltSteerVis(0);
    setCamPanelOpen(false);
    setWeatherPanelOpen(false);
    setLofiOpen(false);
    setMoreOpen(false);
    setPauseOpen(false);
    setRpMenuOpen(false);
    setRpPlaceOpen(null);
    setGarageOpen(false);
    setSettingsOpen(false);
    setShopOpen(false);
    setSocialOpen(false);
    winRecordedRef.current = false;
    engineRef.current?.setPlayScope('offline');
    engineRef.current?.returnToMenu();
  }, []);

  // Lo-Fi Chillhop Radio lifecycle & sync
  useEffect(() => {
    const player = new LofiPlayer();
    lofiRef.current = player;
    player.setTrackIndex(lofiTrackIdx);
    player.setVolume(lofiVolume);
    return () => {
      player.dispose();
      lofiRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        'apex_lofi_prefs_v1',
        JSON.stringify({ playing: lofiPlaying, trackIdx: lofiTrackIdx, volume: lofiVolume })
      );
    } catch {
      // ignore storage errors
    }
  }, [lofiPlaying, lofiTrackIdx, lofiVolume]);

  useEffect(() => {
    const p = lofiRef.current;
    if (!p) return;
    p.setTrackIndex(lofiTrackIdx);
  }, [lofiTrackIdx]);

  useEffect(() => {
    const p = lofiRef.current;
    if (!p) return;
    p.setVolume(lofiVolume);
  }, [lofiVolume]);

  useEffect(() => {
    const p = lofiRef.current;
    if (!p) return;
    p.setMuted(!audioOn);
    p.setPlaying(hud.started && lofiPlaying && audioOn);
  }, [hud.started, lofiPlaying, audioOn]);

  useEffect(() => {
    lofiRef.current?.setWeatherIsRain(hud.weather === 'rain');
  }, [hud.weather]);

  const currentLofiTrack = LOFI_TRACKS[lofiTrackIdx] ?? LOFI_TRACKS[0];
  const stepLofiTrack = useCallback((delta: number) => {
    setLofiTrackIdx((idx) => (idx + delta + LOFI_TRACKS.length) % LOFI_TRACKS.length);
  }, []);

  const handleGasDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setGasPressed(true);
    if (engineRef.current) engineRef.current.inputs.throttle = 1;
  };
  const handleGasUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setGasPressed(false);
    if (engineRef.current) engineRef.current.inputs.throttle = 0;
  };

  const handleBrakeDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setBrakePressed(true);
    if (engineRef.current) engineRef.current.inputs.brake = 1;
  };
  const handleBrakeUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setBrakePressed(false);
    if (engineRef.current) engineRef.current.inputs.brake = 0;
  };

  const activeSpec = CAR_SPECS[hud.activeCarId];
  const rpmRatio = Math.min(1, hud.rpm / Math.max(1, hud.redlineRpm));
  const rpmColor = rpmRatio > 0.86 ? '#ef4444' : rpmRatio > 0.65 ? '#f59e0b' : '#38bdf8';

  const pendingFriendCount = profile
    ? friendRelations.filter((r) => r.toUid === profile.uid && r.status === 'pending').length
    : 0;

  const cameraModes: { id: CameraMode; label: string }[] = [
    { id: 'chase', label: 'Chase' },
    { id: 'far', label: 'Far' },
    { id: 'cockpit', label: 'Cockpit' },
    { id: 'hood', label: 'Hood' },
    { id: 'orbit', label: 'Orbit' },
  ];

  const weatherOptions: { id: WeatherType; label: string; Icon: typeof Sun }[] = [
    { id: 'sun', label: 'Sun', Icon: Sun },
    { id: 'cloudy', label: 'Cloudy', Icon: Cloud },
    { id: 'rain', label: 'Rain', Icon: CloudRain },
    { id: 'snow', label: 'Snow', Icon: Snowflake },
  ];

  const timeOptions: { id: TimeOfDayPreset; label: string; Icon: typeof Sun }[] = [
    { id: 'day', label: 'Day', Icon: Sun },
    { id: 'sunset', label: 'Sunset', Icon: Sunrise },
    { id: 'night', label: 'Night', Icon: Moon },
  ];

  const WeatherIcon =
    hud.weather === 'rain'
      ? CloudRain
      : hud.weather === 'snow'
        ? Snowflake
        : hud.weather === 'cloudy'
          ? Cloud
          : hud.timeOfDay === 'night'
            ? Moon
            : hud.timeOfDay === 'sunset'
              ? Sunrise
              : Sun;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 text-white">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* 15-Second Tribute Loading Screen */}
      {showLoading && (
        <LoadingScreen durationSec={15} onFinish={() => setShowLoading(false)} />
      )}

      {/* Strictly Landscape Orientation Lock Notice on narrow portrait screens */}
      <div className="portrait-lock-overlay fixed inset-0 z-[100] hidden flex-col items-center justify-center bg-slate-950 px-8 text-center">
        <RotateCw className="w-12 h-12 text-amber-400 mb-4" />
        <h2 className="font-display text-2xl font-bold mb-2">Rotate to Landscape</h2>
        <p className="text-sm text-slate-400 max-w-xs">
          Apex Drive Simulator is designed strictly for landscape view. Turn your device sideways to drive.
        </p>
      </div>

      {/* Start / Title Overlay floating over live orbiting 3D showroom */}
      {!hud.started && (
        <div className="hud-safe pointer-events-none fixed inset-0 z-30 flex flex-col justify-between sm:p-5 lg:p-8 bg-gradient-to-t from-black/80 via-transparent to-black/45">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
                Apex Drive Simulator
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-0.5 drop-shadow">
                Farazo 910 · Faroza 912 · TrizenL · TrizenR
              </p>
            </div>
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <div
                className={`flex items-center gap-1 rounded-xl border px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-mono-num font-bold shadow-lg whitespace-nowrap ${
                  wallet.isCreator
                    ? 'border-amber-300 bg-amber-500/20 text-amber-300'
                    : 'border-emerald-400/45 bg-slate-950/92 text-emerald-300'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                {wallet.isCreator ? '∞ CREATOR' : formatCash(wallet.cash, false)}
              </div>
              {!userSignedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    setSocialInitialTab('rooms');
                    setSocialOpen(true);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-500 hover:bg-amber-400 px-3 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-slate-950 shadow-lg whitespace-nowrap transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSocialInitialTab('gifts');
                    setSocialOpen(true);
                  }}
                  className="relative flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-slate-950/92 hover:bg-slate-900 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-emerald-300 shadow-lg whitespace-nowrap transition-colors"
                >
                  <Gift className="w-3.5 h-3.5" />
                  Gift
                  {incomingGifts.length > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                      {incomingGifts.length}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setRpPlaceOpen('dealership')}
                className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-slate-950/92 hover:bg-slate-900 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-amber-300 shadow-lg whitespace-nowrap transition-colors"
              >
                <CarFront className="w-3.5 h-3.5" />
                Dealership
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/92 hover:bg-slate-900 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white shadow-lg whitespace-nowrap transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-sky-400" />
                Settings
              </button>
              <button
                type="button"
                onClick={() => setShopOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/92 hover:bg-slate-900 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white shadow-lg whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Store
              </button>
              <button
                type="button"
                onClick={() => setLegalOpen(true)}
                className="rounded-xl border border-white/25 bg-slate-950/92 hover:bg-slate-900 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium text-slate-200 hover:text-white whitespace-nowrap transition-colors"
              >
                Privacy
              </button>
              <PWAInstallButton />
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-end justify-between gap-2 sm:gap-3">
            {/* Quick Car & Mode selector */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-950/85 p-1 border border-white/15">
                {ALL_CAR_IDS.map((id) => {
                  const owned = wallet.isCreator || wallet.ownedCars.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectCar(id)}
                      className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                        hud.activeCarId === id
                          ? 'bg-amber-500 text-slate-950'
                          : owned
                            ? 'text-slate-200 hover:bg-white/10'
                            : 'text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      {!owned && <Lock className="w-3 h-3 text-amber-400" />}
                      {CAR_SPECS[id].name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-slate-950/85 p-1 border border-white/15">
                <button
                  type="button"
                  onClick={() => handleSwitchScope('offline')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    hud.playScope === 'offline'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  Offline
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchScope('online')}
                  className={`flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    hud.playScope === 'online'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Online
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-slate-950/85 p-1 border border-white/15">
                <button
                  type="button"
                  onClick={() => handleSelectMode('free')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    hud.gameMode === 'free'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  Free World
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode('parking')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    hud.gameMode === 'parking'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  Parking
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode('race')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    hud.gameMode === 'race'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {hud.playScope === 'offline' ? 'Race Bots' : 'Race Online'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSocialOpen(true)}
                className="relative flex items-center gap-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-900 px-3.5 py-2.5 border border-white/15 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 text-sky-400" />
                Friends & Rooms
                {pendingFriendCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                    {pendingFriendCount}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] px-6 sm:px-8 py-2.5 sm:py-3.5 font-display text-base sm:text-lg font-bold text-slate-950 shadow-2xl transition-all border border-amber-200/70"
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950" />
              Drive Now
            </button>
          </div>
        </div>
      )}

      {/* Active In-Game HUD (Clean PS4 Landscape Driving Layout) */}
      {hud.started && (
        <div className="hud-safe pointer-events-none fixed inset-0 z-20 flex flex-col justify-between md:p-3.5">
          {/* TOP ROW: Minimap (left) · Speedometer KM/H + P/R/N/D (center) · Cash + Sign In/Gift + Pause (right) */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-Left: Minimap + Left-Edge Camera Button */}
            <div className="flex flex-col items-start gap-1.5 shrink-0">
              <div className="pointer-events-auto">
                <Minimap
                  playerX={hud.playerX}
                  playerZ={hud.playerZ}
                  playerHeading={hud.playerHeading}
                  inCar={hud.inCar}
                  gameMode={hud.gameMode}
                  parkingIndex={hud.parkingIndex}
                  garageDistanceM={hud.garageDistanceM}
                  carsMap={hud.carsMap}
                  opponentsMap={hud.opponentsMap}
                  activeDeliveryTarget={hud.activeDeliveryTarget}
                  onTapGarage={() => engineRef.current?.teleportToGarage()}
                />
              </div>

              {/* Camera button on the left */}
              {hud.inCar && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="pointer-events-auto flex flex-col items-start gap-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const order: CameraMode[] = ['chase', 'far', 'cockpit', 'hood', 'orbit'];
                      const next = order[(order.indexOf(camSettings.mode) + 1) % order.length];
                      updateCam({ mode: next });
                    }}
                    title="Change Camera Angle (C)"
                    className="flex items-center gap-1.5 rounded-xl border border-white/30 bg-slate-950/90 hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xl capitalize whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4 text-sky-400" />
                    <span>{camSettings.mode}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCam({ fixedCam: !camSettings.fixedCam })}
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold shadow-lg whitespace-nowrap transition-colors ${
                      camSettings.fixedCam
                        ? 'border-amber-300 bg-amber-500 text-slate-950'
                        : 'border-white/25 bg-slate-950/88 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {camSettings.fixedCam ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    Fixed Cam
                  </button>
                </div>
              )}
            </div>

            {/* Top-Center: Speedometer KM/H + Gear Indicator (P R N D) + Toasts & Mode Badges */}
            <div className="flex flex-col items-center gap-1 min-w-0">
              {hud.inCar ? (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="pointer-events-auto flex flex-col items-center rounded-2xl border border-white/25 bg-slate-950/90 px-3.5 sm:px-5 py-1.5 shadow-2xl min-w-[148px] sm:min-w-[210px]"
                >
                  <div className="flex items-baseline gap-1.5 sm:gap-2">
                    <span className="font-mono-num text-2xl sm:text-4xl font-bold leading-none text-white tracking-tight">
                      {hud.speedKmh}
                    </span>
                    <span className="text-[10px] sm:text-xs font-bold text-sky-300 tracking-wide">
                      KM/H
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full transition-all duration-75"
                      style={{
                        width: `${Math.round(rpmRatio * 100)}%`,
                        backgroundColor: rpmColor,
                      }}
                    />
                  </div>
                  {/* P / R / N / D Gear Indicator Strip */}
                  <div className="mt-1 flex items-center justify-center gap-1 sm:gap-1.5 w-full">
                    {(['P', 'R', 'N', 'D'] as AutoGear[]).map((g) => {
                      const active = hud.transmission === 'auto'
                        ? hud.autoGear === g
                        : g === 'R'
                          ? hud.manualGear === 'R'
                          : g === 'N'
                            ? hud.manualGear === 'N'
                            : g === 'D' && hud.manualGear !== 'R' && hud.manualGear !== 'N';
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => {
                            if (hud.transmission === 'auto') {
                              handleAutoGear(g);
                            } else {
                              if (g === 'R') handleManualGear('R');
                              else if (g === 'N' || g === 'P') handleManualGear('N');
                              else handleManualGear('1');
                            }
                          }}
                          className={`px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-display font-bold leading-none transition-colors ${
                            active
                              ? g === 'R'
                                ? 'bg-rose-500 text-white shadow'
                                : g === 'P'
                                  ? 'bg-sky-500 text-slate-950 shadow'
                                  : g === 'N'
                                    ? 'bg-slate-200 text-slate-950 shadow'
                                    : 'bg-amber-400 text-slate-950 shadow'
                              : 'text-slate-500 hover:text-slate-200'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                    <span className="ml-1 font-mono-num text-[10px] font-bold text-amber-300">
                      {hud.gearDisplay}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg bg-slate-950/92 border border-cyan-400/50 px-2.5 py-1 text-[10px] sm:text-[11px] font-medium text-cyan-200 whitespace-nowrap">
                  On Foot · Drag to look
                </div>
              )}

              {rewardToast && (
                <div className="rounded-xl border border-emerald-400/60 bg-slate-950/95 px-3 py-1 text-[11px] sm:text-xs font-bold text-emerald-300 shadow-2xl whitespace-nowrap">
                  {rewardToast}
                </div>
              )}

              {hud.activeDeliveryTarget && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-emerald-400/55 bg-slate-950/92 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold text-emerald-300 whitespace-nowrap shadow-lg">
                  <span>Deliver to {RP_PLACE_MAP[hud.activeDeliveryTarget].shortLabel}</span>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setDeliveryTarget(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              )}

              {hud.gameMode === 'race' && (
                <RaceHudBadge
                  lap={hud.raceLap}
                  totalLaps={hud.raceTotalLaps}
                  position={hud.racePosition}
                  totalRacers={hud.raceTotalRacers}
                  elapsedSec={hud.raceElapsedSec}
                  playScope={hud.playScope}
                />
              )}

              {hud.gameMode === 'parking' && (
                <div className="rounded-xl border border-white/30 bg-slate-950/92 px-3 py-1 text-center shadow-xl">
                  <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-display font-bold whitespace-nowrap">
                    <span
                      className={
                        hud.parkingStatus === 'parked'
                          ? 'text-emerald-400'
                          : hud.parkingStatus === 'aligning'
                            ? 'text-sky-400'
                            : 'text-amber-400'
                      }
                    >
                      {hud.parkingBadgeText}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-white font-mono-num">
                      {hud.parkingCompletedCount}/{PARKING_BAYS.length}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-28 sm:w-36 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-100"
                      style={{ width: `${Math.round(hud.parkingProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right: Cash, Sign In / Gift, Pause Button + Right-Edge Vehicle Settings */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto relative flex flex-col items-end gap-1.5 shrink-0"
            >
              <div className="flex items-center gap-1 sm:gap-1.5">
                {/* Wallet Cash Readout */}
                <button
                  type="button"
                  onClick={() => setRpPlaceOpen('dealership')}
                  title="View Cash & Dealership"
                  className={`flex items-center gap-1 rounded-xl border px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-mono-num font-bold whitespace-nowrap shadow-lg ${
                    wallet.isCreator
                      ? 'border-amber-300 bg-amber-500/20 text-amber-300'
                      : 'border-emerald-400/45 bg-slate-950/90 text-emerald-300 hover:bg-slate-800'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  {wallet.isCreator ? '∞' : formatCash(wallet.cash, false)}
                </button>

                {/* Sign In (guest) OR Gift (signed in) */}
                {!userSignedIn ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSocialInitialTab('rooms');
                      setSocialOpen(true);
                    }}
                    className="flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-500 hover:bg-amber-400 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-bold text-slate-950 whitespace-nowrap shadow-lg"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sign In</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSocialInitialTab('gifts');
                      setSocialOpen(true);
                    }}
                    title="Gift Money"
                    className="relative flex items-center gap-1 rounded-xl border border-emerald-400/50 bg-slate-950/90 hover:bg-slate-800 px-2 py-1.5 text-[10px] sm:text-[11px] font-bold text-emerald-300 whitespace-nowrap shadow-lg"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    {incomingGifts.length > 0 && (
                      <span className="rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                        {incomingGifts.length}
                      </span>
                    )}
                  </button>
                )}

                {/* Pause Button (top right) */}
                <button
                  type="button"
                  onClick={() => {
                    setPauseOpen((v) => !v);
                    setCamPanelOpen(false);
                    setWeatherPanelOpen(false);
                    setLofiOpen(false);
                    setRpMenuOpen(false);
                    setMoreOpen(false);
                  }}
                  aria-label="Pause Menu"
                  title="Pause Game"
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/35 bg-slate-950/92 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-white shadow-xl"
                >
                  <Pause className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span className="hidden sm:inline">Pause</span>
                </button>
              </div>

              {/* Right-Edge Vehicle Settings + Lo-Fi Radio + Weather + Settings + Headlights + Exit/Enter Car */}
              <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLofiOpen((v) => !v);
                      setWeatherPanelOpen(false);
                      setCamPanelOpen(false);
                    }}
                    title={`Lo-Fi Radio: ${currentLofiTrack.title}`}
                    aria-label="Lo-Fi Radio"
                    className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[10px] font-bold shadow-xl whitespace-nowrap transition-colors ${
                      lofiPlaying && audioOn
                        ? 'border-violet-300/75 bg-violet-600/90 text-white hover:bg-violet-500'
                        : 'border-white/25 bg-slate-950/90 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Lo-Fi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWeatherPanelOpen((v) => !v);
                      setLofiOpen(false);
                      setCamPanelOpen(false);
                    }}
                    title="Weather & Time of Day"
                    aria-label="Weather & Time"
                    className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[10px] font-bold shadow-xl whitespace-nowrap transition-colors ${
                      weatherPanelOpen
                        ? 'border-amber-300 bg-amber-500 text-slate-950'
                        : 'border-white/25 bg-slate-950/90 text-amber-300 hover:bg-slate-800'
                    }`}
                  >
                    <WeatherIcon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{hud.clockLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGarageOpen(true)}
                    title="Vehicle Settings, Garage & Cars"
                    className="flex items-center gap-1.5 rounded-xl border border-white/30 bg-slate-950/90 hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xl whitespace-nowrap"
                  >
                    <Warehouse className="w-3.5 h-3.5 text-amber-400" />
                    <span>Vehicle</span>
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    title="Steering & Button Size Settings"
                    aria-label="Controls Settings"
                    className="w-8 h-8 rounded-lg border border-white/25 bg-slate-950/88 hover:bg-slate-800 flex items-center justify-center text-sky-400 shadow-lg"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                  {hud.inCar && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleLights()}
                      aria-label="Toggle headlights"
                      title="Headlights"
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shadow-lg transition-colors ${
                        hud.lightsOn
                          ? 'border-amber-300 bg-amber-500 text-slate-950'
                          : 'border-white/25 bg-slate-950/88 text-white hover:bg-slate-800'
                      }`}
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleExitEnterCar()}
                    disabled={!hud.inCar && !hud.nearCarId}
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-bold whitespace-nowrap shadow-lg transition-colors ${
                      !hud.inCar && hud.nearCarId
                        ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                        : !hud.inCar
                          ? 'border-white/15 bg-slate-950/75 text-slate-400 cursor-not-allowed'
                          : 'border-white/25 bg-slate-950/88 text-white hover:bg-slate-800'
                    }`}
                  >
                    {hud.inCar ? <DoorOpen className="w-3.5 h-3.5 text-rose-400" /> : <CarFront className="w-3.5 h-3.5" />}
                    {hud.inCar
                      ? 'Exit'
                      : hud.nearCarId
                        ? `Enter`
                        : 'Walk'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sleek Pause Menu Overlay (keeps all original modes, RP stores, friends, weather, audio & main menu!) */}
          {pauseOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
            >
              <div className="w-full max-w-lg rounded-2xl border border-white/20 bg-slate-950 p-4 sm:p-5 text-white shadow-2xl max-h-[90vh] overflow-y-auto space-y-3.5">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div>
                    <h2 className="font-display text-xl font-bold leading-tight">Paused</h2>
                    <p className="text-[11px] text-slate-400">
                      {activeSpec.name} · {hud.playScope === 'online' ? `Online (${connectedPlayerCount})` : 'Offline'} · {hud.clockLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPauseOpen(false)}
                    className="flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950"
                  >
                    <Play className="w-3.5 h-3.5 fill-slate-950" />
                    Resume
                  </button>
                </div>

                {/* Game Mode & Offline/Online Switch */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white/10 bg-slate-900 p-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Game Mode</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(['free', 'parking', 'race'] as GameMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            handleSelectMode(m);
                            setPauseOpen(false);
                          }}
                          className={`rounded-lg py-1.5 text-[10px] font-bold capitalize transition-colors ${
                            hud.gameMode === m
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-950 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {m === 'free' ? 'Free' : m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-slate-900 p-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Network</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => handleSwitchScope('offline')}
                        className={`rounded-lg py-1.5 text-[10px] font-bold ${
                          hud.playScope === 'offline' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        Offline
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleSwitchScope('online');
                          setPauseOpen(false);
                        }}
                        className={`rounded-lg py-1.5 text-[10px] font-bold ${
                          hud.playScope === 'online' ? 'bg-sky-500 text-slate-950' : 'bg-slate-950 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        Online
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick Actions Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPauseOpen(false);
                      setGarageOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 py-2 text-xs font-bold text-amber-300"
                  >
                    <Warehouse className="w-3.5 h-3.5" />
                    Garage &amp; Cars
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPauseOpen(false);
                      setSettingsOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 py-2 text-xs font-bold text-sky-300"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Controls &amp; Size
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPauseOpen(false);
                      setCamPanelOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 py-2 text-xs font-bold text-white"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                    Camera Zoom
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPauseOpen(false);
                      setSocialInitialTab('rooms');
                      setSocialOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 py-2 text-xs font-bold text-white"
                  >
                    <Users className="w-3.5 h-3.5 text-sky-400" />
                    Friends &amp; Rooms
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPauseOpen(false);
                      setSocialInitialTab('gifts');
                      setSocialOpen(true);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-slate-900 hover:bg-slate-800 py-2 text-xs font-bold text-emerald-300"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    Gift Money
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !audioOn;
                      setAudioOn(next);
                      engineRef.current?.setAudioEnabled(next);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 py-2 text-xs font-bold text-white"
                  >
                    {audioOn ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-rose-400" />}
                    {audioOn ? 'Sound On' : 'Muted'}
                  </button>
                </div>

                {/* RP Places Teleport */}
                <div className="rounded-xl border border-white/10 bg-slate-900 p-2.5 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-400" />
                    RP Stores &amp; Places
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {RP_PLACES.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          setPauseOpen(false);
                          engineRef.current?.teleportToRpPlace(pl.id);
                        }}
                        className="rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 px-2 py-1.5 text-[10px] font-bold text-white truncate"
                      >
                        Go · {pl.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chill Lo-Fi Radio */}
                <div className="rounded-xl border border-violet-400/25 bg-slate-900 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Headphones className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">
                          {currentLofiTrack.title}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {currentLofiTrack.vibe} · {currentLofiTrack.bpm} BPM
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => stepLofiTrack(-1)}
                        aria-label="Previous Lo-Fi track"
                        className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLofiPlaying((v) => !v)}
                        aria-label={lofiPlaying ? 'Pause Lo-Fi' : 'Play Lo-Fi'}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold ${
                          lofiPlaying
                            ? 'bg-violet-500 text-white hover:bg-violet-400'
                            : 'bg-slate-950 border border-white/20 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {lofiPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => stepLofiTrack(1)}
                        aria-label="Next Lo-Fi track"
                        className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-300">
                    <span className="w-9 shrink-0">Vol</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(lofiVolume * 100)}
                      onChange={(e) => setLofiVolume(Number(e.target.value) / 100)}
                      className="flex-1 accent-violet-400"
                    />
                    <span className="font-mono-num w-8 text-right">{Math.round(lofiVolume * 100)}%</span>
                  </div>
                </div>

                {/* Chill Lo-Fi Radio */}
                <div className="rounded-xl border border-violet-400/25 bg-slate-900 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Headphones className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">
                          {currentLofiTrack.title}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {currentLofiTrack.vibe} · {currentLofiTrack.bpm} BPM
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => stepLofiTrack(-1)}
                        aria-label="Previous Lo-Fi track"
                        className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLofiPlaying((v) => !v)}
                        aria-label={lofiPlaying ? 'Pause Lo-Fi' : 'Play Lo-Fi'}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold ${
                          lofiPlaying
                            ? 'bg-violet-500 text-white hover:bg-violet-400'
                            : 'bg-slate-950 border border-white/20 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {lofiPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => stepLofiTrack(1)}
                        aria-label="Next Lo-Fi track"
                        className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-300">
                    <span className="w-9 shrink-0">Vol</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(lofiVolume * 100)}
                      onChange={(e) => setLofiVolume(Number(e.target.value) / 100)}
                      className="flex-1 accent-violet-400"
                    />
                    <span className="font-mono-num w-8 text-right">{Math.round(lofiVolume * 100)}%</span>
                  </div>
                </div>

                {/* Weather & Time Controls */}
                <div className="rounded-xl border border-white/10 bg-slate-900 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-400">
                    <span>Weather &amp; Time</span>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.setAutoCycle(!hud.autoCycle)}
                      className={hud.autoCycle ? 'text-emerald-400' : 'text-slate-400'}
                    >
                      Auto: {hud.autoCycle ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {weatherOptions.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => engineRef.current?.setWeather(id, true)}
                        className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-bold border ${
                          hud.weather === id
                            ? 'border-amber-300 bg-amber-500 text-slate-950'
                            : 'border-white/10 bg-slate-950 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {timeOptions.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => engineRef.current?.setTimeOfDay(id, true)}
                        className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-bold border ${
                          hud.timeOfDay === id
                            ? 'border-sky-300 bg-sky-500 text-slate-950'
                            : 'border-white/10 bg-slate-950 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleReturnToMenu}
                    className="flex items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2 text-xs font-bold text-rose-200"
                  >
                    <Home className="w-3.5 h-3.5" />
                    Main Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPauseOpen(false);
                      setShopOpen(true);
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-amber-300"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Store
                  </button>
                  <PWAInstallButton compact />
                </div>
              </div>
            </div>
          )}

          {/* Weather & Day/Night Popover (Top-Right below controls) */}
          {weatherPanelOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto self-end mt-1.5 w-60 sm:w-64 rounded-xl border border-white/30 bg-slate-950/95 p-3 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <div className="flex items-center gap-1.5">
                  <span>Weather &amp; Time</span>
                  <span className="font-mono-num text-amber-300">{hud.clockLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setWeatherPanelOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  Done
                </button>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Weather
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {weatherOptions.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => engineRef.current?.setWeather(id, true)}
                      className={`flex flex-col items-center gap-0.5 px-1.5 py-1.5 rounded-lg text-[10px] font-semibold transition-colors border ${
                        hud.weather === id
                          ? 'border-amber-300 bg-amber-500 text-slate-950'
                          : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Time of Day
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {timeOptions.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => engineRef.current?.setTimeOfDay(id, true)}
                      className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-semibold transition-colors border ${
                        hud.timeOfDay === id
                          ? 'border-sky-300 bg-sky-500 text-slate-950'
                          : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.setAutoCycle(!hud.autoCycle)}
                className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  hud.autoCycle
                    ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                    : 'border-white/20 bg-slate-900 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {hud.autoCycle ? 'Auto Cycle: ON' : 'Auto Cycle: OFF (Manual)'}
              </button>
            </div>
          )}

          {/* Lo-Fi Chillhop Radio Popover (Top-Right below controls) */}
          {lofiOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto self-end mt-1.5 w-64 sm:w-72 rounded-xl border border-violet-400/45 bg-slate-950/95 p-3 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <div className="flex items-center gap-1.5 text-violet-300">
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Lo-Fi Chill Radio</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLofiOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  Done
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{currentLofiTrack.title}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {currentLofiTrack.vibe} · {currentLofiTrack.bpm} BPM
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepLofiTrack(-1)}
                    aria-label="Previous song"
                    className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLofiPlaying((v) => !v)}
                    aria-label={lofiPlaying ? 'Pause music' : 'Play music'}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      lofiPlaying
                        ? 'bg-violet-500 text-white hover:bg-violet-400'
                        : 'border border-white/20 bg-slate-950 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {lofiPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => stepLofiTrack(1)}
                    aria-label="Next song"
                    className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[10px] text-slate-300">
                <span>Volume</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(lofiVolume * 100)}
                  onChange={(e) => setLofiVolume(Number(e.target.value) / 100)}
                  className="flex-1 accent-violet-400"
                />
                <span className="font-mono-num w-8 text-right">{Math.round(lofiVolume * 100)}%</span>
              </div>

              <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                {LOFI_TRACKS.map((track, idx) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      setLofiTrackIdx(idx);
                      setLofiPlaying(true);
                    }}
                    className={`w-full flex items-center justify-between rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      idx === lofiTrackIdx
                        ? 'border-violet-400 bg-violet-500/20 text-white'
                        : 'border-white/10 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="text-[11px] font-semibold truncate">{track.title}</span>
                    <span className="text-[9px] text-slate-400 font-mono-num shrink-0 ml-2">
                      {track.bpm} BPM
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Lo-Fi Chillhop Radio Popover (Top-Right below controls) */}
          {lofiOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto self-end mt-1.5 w-64 sm:w-72 rounded-xl border border-violet-400/45 bg-slate-950/95 p-3 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <div className="flex items-center gap-1.5 text-violet-300">
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Lo-Fi Chill Radio</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLofiOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  Done
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{currentLofiTrack.title}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {currentLofiTrack.vibe} · {currentLofiTrack.bpm} BPM
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepLofiTrack(-1)}
                    aria-label="Previous song"
                    className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLofiPlaying((v) => !v)}
                    aria-label={lofiPlaying ? 'Pause music' : 'Play music'}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      lofiPlaying
                        ? 'bg-violet-500 text-white hover:bg-violet-400'
                        : 'border border-white/20 bg-slate-950 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {lofiPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => stepLofiTrack(1)}
                    aria-label="Next song"
                    className="w-7 h-7 rounded-lg border border-white/15 bg-slate-950 hover:bg-slate-800 flex items-center justify-center text-white"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[10px] text-slate-300">
                <span>Volume</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(lofiVolume * 100)}
                  onChange={(e) => setLofiVolume(Number(e.target.value) / 100)}
                  className="flex-1 accent-violet-400"
                />
                <span className="font-mono-num w-8 text-right">{Math.round(lofiVolume * 100)}%</span>
              </div>

              <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                {LOFI_TRACKS.map((track, idx) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      setLofiTrackIdx(idx);
                      setLofiPlaying(true);
                    }}
                    className={`w-full flex items-center justify-between rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      idx === lofiTrackIdx
                        ? 'border-violet-400 bg-violet-500/20 text-white'
                        : 'border-white/10 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="text-[11px] font-semibold truncate">{track.title}</span>
                    <span className="text-[9px] text-slate-400 font-mono-num shrink-0 ml-2">
                      {track.bpm} BPM
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Adjustable Camera Popover (Top-Right below controls) */}
          {hud.inCar && camPanelOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto self-end mt-1.5 w-60 sm:w-64 rounded-xl border border-white/30 bg-slate-950/95 p-3 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Camera Adjustment</span>
                <button
                  type="button"
                  onClick={() => setCamPanelOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  Done
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {cameraModes.map((cm) => (
                  <button
                    key={cm.id}
                    type="button"
                    onClick={() => updateCam({ mode: cm.id })}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                      camSettings.mode === cm.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {cm.label}
                  </button>
                ))}
              </div>
              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-1">
                  <span>Distance</span>
                  <span className="font-mono-num">{camSettings.distance.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={1.65}
                  step={0.05}
                  value={camSettings.distance}
                  onChange={(e) => updateCam({ distance: Number(e.target.value) })}
                  className="sim-slider"
                />
              </label>
              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-1">
                  <span>Height</span>
                  <span className="font-mono-num">{camSettings.height >= 0 ? `+${camSettings.height.toFixed(1)}` : camSettings.height.toFixed(1)}m</span>
                </div>
                <input
                  type="range"
                  min={-0.6}
                  max={2.2}
                  step={0.1}
                  value={camSettings.height}
                  onChange={(e) => updateCam({ height: Number(e.target.value) })}
                  className="sim-slider"
                />
              </label>
              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-1">
                  <span>Field of View</span>
                  <span className="font-mono-num">{camSettings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={85}
                  step={1}
                  value={camSettings.fov}
                  onChange={(e) => updateCam({ fov: Number(e.target.value) })}
                  className="sim-slider"
                />
              </label>
            </div>
          )}

          {/* BOTTOM ROW: Controls */}
          <div className="flex items-end justify-between gap-3">
            {/* Bottom-Left: Steering Control (Wheel / Arrows / Phone Tilt) OR Virtual Joystick */}
            <div
              className="pointer-events-auto flex items-end gap-3"
              style={{
                transform: `scale(${buttonScale})`,
                transformOrigin: 'bottom left',
              }}
            >
              {hud.inCar ? (
                steerMode === 'arrows' ? (
                  <SteeringArrows onSteerChange={handleSteerChange} />
                ) : steerMode === 'tilt' ? (
                  <TiltSteeringBadge
                    steerNorm={tiltSteerVis}
                    status={tiltStatus}
                    onCalibrate={handleCalibrateTilt}
                    onEnableTilt={() => void requestTiltPermission()}
                  />
                ) : (
                  <SteeringWheel
                    externalAngleNorm={hud.steerVisual}
                    onSteerChange={handleSteerChange}
                  />
                )
              ) : (
                <div className="flex items-end gap-2.5">
                  <TouchJoystick onMove={handleJoystickMove} />
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSprinting(true);
                      if (engineRef.current) engineRef.current.inputs.sprint = true;
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      setSprinting(false);
                      if (engineRef.current) engineRef.current.inputs.sprint = false;
                    }}
                    onPointerCancel={() => {
                      setSprinting(false);
                      if (engineRef.current) engineRef.current.inputs.sprint = false;
                    }}
                    className={`h-12 px-4 rounded-xl border text-xs font-bold transition-colors ${
                      sprinting
                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                        : 'border-white/20 bg-slate-950/80 text-white'
                    }`}
                  >
                    Sprint
                  </button>
                </div>
              )}
            </div>

            {/* Bottom-Center: Contextual RP Place Prompt (speedometer is at top-center) */}
            <div className="flex flex-col items-center gap-1.5">
              {hud.nearRpPlace && !rpPlaceOpen && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setRpPlaceOpen(hud.nearRpPlace)}
                  className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-2xl whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {hud.inCar
                    ? `Shop ${RP_PLACE_MAP[hud.nearRpPlace].shortLabel}`
                    : `Buy at ${RP_PLACE_MAP[hud.nearRpPlace].shortLabel} Counter`}
                </button>
              )}
            </div>

            {/* Bottom-Right: Pedals + Handbrake + Gear Shifter (In-Car) OR Enter Car prompt (On-Foot) */}
            {hud.inCar ? (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto flex items-end gap-1.5 sm:gap-2"
                style={{
                  transform: `scale(${buttonScale})`,
                  transformOrigin: 'bottom right',
                }}
              >
                {/* Handbrake + Brake + Gas Pedals */}
                <div className="flex items-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setHandbrake(!hud.handbrakeOn)}
                    className={`compact-hud-pedal-hb w-10 h-12 md:w-12 md:h-14 rounded-lg border text-[11px] font-display font-bold transition-all shadow-xl ${
                      hud.handbrakeOn
                        ? 'border-rose-200 bg-rose-600 text-white'
                        : 'border-white/35 bg-slate-950/92 text-rose-400 hover:bg-slate-900'
                    }`}
                    title="Handbrake (Space)"
                  >
                    HB
                  </button>

                  {/* Brake / Stop Pedal */}
                  <button
                    type="button"
                    onPointerDown={handleBrakeDown}
                    onPointerUp={handleBrakeUp}
                    onPointerCancel={handleBrakeUp}
                    className={`compact-hud-pedal-brake w-12 h-[68px] md:w-14 md:h-20 rounded-lg border-2 flex flex-col items-center justify-end pb-1.5 md:pb-2 transition-transform shadow-2xl ${
                      brakePressed || hud.brake > 0.1
                        ? 'border-rose-300 bg-gradient-to-t from-rose-700 to-rose-500 scale-95'
                        : 'border-slate-300/75 bg-gradient-to-t from-slate-950 via-slate-800 to-slate-600'
                    }`}
                  >
                    <div className="flex flex-col gap-1 mb-1 w-6 md:w-8">
                      <span className="h-0.5 rounded bg-white/60" />
                      <span className="h-0.5 rounded bg-white/60" />
                      <span className="h-0.5 rounded bg-white/60" />
                    </div>
                    <span className="text-[9px] md:text-[10px] font-bold text-white">BRAKE</span>
                  </button>

                  {/* Gas / Throttle Pedal */}
                  <button
                    type="button"
                    onPointerDown={handleGasDown}
                    onPointerUp={handleGasUp}
                    onPointerCancel={handleGasUp}
                    className={`compact-hud-pedal-gas w-12 h-[88px] md:w-14 md:h-28 rounded-lg border-2 flex flex-col items-center justify-end pb-2 md:pb-2.5 transition-transform shadow-2xl ${
                      gasPressed || hud.throttle > 0.1
                        ? 'border-emerald-200 bg-gradient-to-t from-emerald-700 to-emerald-500 scale-95'
                        : 'border-slate-200/80 bg-gradient-to-t from-slate-950 via-slate-800 to-slate-500'
                    }`}
                  >
                    <div className="flex flex-col gap-1.5 mb-1.5 w-6 md:w-8">
                      <span className="h-0.5 rounded bg-white/65" />
                      <span className="h-0.5 rounded bg-white/65" />
                      <span className="h-0.5 rounded bg-white/65" />
                      <span className="h-0.5 rounded bg-white/65" />
                    </div>
                    <span className="text-[9px] md:text-[10px] font-bold text-white">GAS</span>
                  </button>
                </div>

                {/* Gear Shifter (PRND Lever in Auto / H-Gate in Manual) */}
                <GearShifter
                  transmission={hud.transmission}
                  autoGear={hud.autoGear}
                  manualGear={hud.manualGear}
                  maxManualGears={activeSpec.manualGears}
                  onAutoGear={handleAutoGear}
                  onManualGear={handleManualGear}
                  onToggleTransmission={handleTransmission}
                />
              </div>
            ) : (
              hud.nearCarId && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => engineRef.current?.toggleExitEnterCar()}
                  className="pointer-events-auto flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 font-display text-sm font-bold text-slate-950 shadow-2xl"
                >
                  <CarFront className="w-4 h-4" />
                  Enter {CAR_SPECS[hud.nearCarId].name}
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Race Countdown & Finish Podium */}
      {hud.started && hud.gameMode === 'race' && (
        <RaceOverlay
          countdown={hud.raceCountdown}
          running={hud.raceRunning}
          finished={hud.raceFinished}
          lap={hud.raceLap}
          totalLaps={hud.raceTotalLaps}
          position={hud.racePosition}
          totalRacers={hud.raceTotalRacers}
          elapsedSec={hud.raceElapsedSec}
          results={hud.raceResults}
          won={hud.raceWon}
          playScope={hud.playScope}
          onRaceAgain={() => handleSelectMode('race')}
          onExitToFree={() => handleSelectMode('free')}
        />
      )}

      {/* Online Rooms & Friends Modal */}
      <SocialModal
        open={socialOpen}
        onClose={() => setSocialOpen(false)}
        userSignedIn={userSignedIn}
        authLoading={authLoading}
        profile={profile}
        authError={authError}
        onSignInGoogle={() => void handleSignInGoogle()}
        onSignOut={() => void handleSignOut()}
        onProfileUpdated={(next) => {
          setProfile(next);
          showToast(`Username @${next.displayName} claimed!`);
        }}
        friendRelations={friendRelations}
        publicRooms={publicRooms}
        connectedRoomId={connectedRoomId}
        connectedPlayerCount={connectedPlayerCount}
        chatMessages={chatMessages}
        onJoinRoom={handleJoinRoom}
        onLeaveRoom={handleLeaveRoom}
        onStartOnlineRace={handleStartOnlineRace}
        onSendChat={handleSendChat}
        onStartOfflineRace={handleStartOfflineRace}
        initialTab={socialInitialTab}
        wallet={wallet}
        incomingGifts={incomingGifts}
        onGiftSent={(nextCash, msg) => {
          if (typeof nextCash === 'number' && !walletRef.current.isCreator) {
            const next = { ...walletRef.current, cash: nextCash };
            walletRef.current = next;
            setWallet(next);
          }
          showToast(msg);
        }}
        onGiftClaimed={(newCash, msg) => {
          if (!walletRef.current.isCreator) {
            const next = { ...walletRef.current, cash: newCash };
            walletRef.current = next;
            setWallet(next);
          }
          showToast(msg);
        }}
      />

      {/* Apex Garage Showroom Modal */}
      <GarageModal
        open={garageOpen}
        activeCarId={hud.activeCarId}
        selectedPaints={selectedPaints}
        transmission={hud.transmission}
        ownedCars={wallet.ownedCars}
        isCreator={wallet.isCreator}
        onClose={() => setGarageOpen(false)}
        onSelectCar={handleSelectCar}
        onSelectPaint={handleSelectPaint}
        onSetTransmission={handleTransmission}
        onTeleportToGarage={() => engineRef.current?.teleportToGarage()}
        onOpenDealership={() => setRpPlaceOpen('dealership')}
      />

      {/* Interactive RP Place Modal (Supermarket, Dealership, Café & Fuel) */}
      <RpPlaceModal
        placeId={rpPlaceOpen}
        wallet={wallet}
        activeCarId={hud.activeCarId}
        activeDeliveryTarget={hud.activeDeliveryTarget}
        shiftCooldownRemaining={
          rpPlaceOpen ? Math.max(0, Math.ceil((shiftEndsAt[rpPlaceOpen] - nowMs) / 1000)) : 0
        }
        userSignedIn={userSignedIn}
        onClose={() => setRpPlaceOpen(null)}
        onTeleport={(id) => engineRef.current?.teleportToRpPlace(id)}
        onBuyCar={handleBuyCar}
        onDriveCar={handleSelectCar}
        onBuyItem={handleBuyItem}
        onRefillFuel={handleRefillFuel}
        onWorkShift={handleWorkShift}
        onStartDelivery={handleStartDelivery}
        onSignInPrompt={() => setSocialOpen(true)}
      />

      {/* Store & Support Modal */}
      <MonetizationModal
        open={shopOpen}
        onClose={() => setShopOpen(false)}
        onOpenLegal={() => {
          setShopOpen(false);
          setLegalOpen(true);
        }}
      />

      {/* Privacy Policy & Terms of Service Modal */}
      <LegalModal
        open={legalOpen}
        onClose={() => setLegalOpen(false)}
      />

      {/* Game Settings: Button Size & Steering Mode */}
      <ControlSettingsModal
        open={settingsOpen}
        buttonScale={buttonScale}
        steerMode={steerMode}
        tiltSensitivity={tiltSensitivity}
        tiltStatus={tiltStatus}
        onClose={() => setSettingsOpen(false)}
        onChangeButtonScale={handleChangeButtonScale}
        onChangeSteerMode={handleChangeSteerMode}
        onChangeTiltSensitivity={handleChangeTiltSensitivity}
        onRequestTiltPermission={() => void requestTiltPermission()}
        onCalibrateTilt={handleCalibrateTilt}
        onResetDefaults={handleResetControlSettings}
        inGame={hud.started}
        onReturnToMenu={handleReturnToMenu}
      />

      <OfflineIndicator />
    </div>
  );
}
