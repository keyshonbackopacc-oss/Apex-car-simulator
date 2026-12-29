import type { CarId } from '../game/types';

export interface RemotePlayerState {
  id: string;
  uid: string;
  name: string;
  carId: CarId;
  paintHex: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speedKmh: number;
  steer: number;
  inCar: boolean;
  braking: boolean;
  lap: number;
  checkpoint: number;
}

export interface ChatMessage {
  id: string;
  name: string;
  text: string;
  ts: number;
}

export interface MultiplayerCallbacks {
  onConnected: (roomId: string, selfId: string, players: RemotePlayerState[]) => void;
  onPlayerJoin: (player: RemotePlayerState) => void;
  onPlayerState: (player: RemotePlayerState) => void;
  onPlayerLeave: (id: string) => void;
  onStartRace: (startedAt: number) => void;
  onChat: (msg: ChatMessage) => void;
  onError?: (message: string) => void;
  onDisconnect: () => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerCallbacks;
  private selfId = '';
  private roomId = '';
  private connected = false;

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public getRoomId(): string {
    return this.roomId;
  }

  public connect(
    roomId: string,
    profile: { uid: string; name: string; carId: CarId; paintHex: string },
    initialPos: { x: number; y: number; z: number; heading: number },
  ): void {
    this.disconnect();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;
    this.roomId = roomId;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join',
          roomId,
          uid: profile.uid,
          name: profile.name,
          carId: profile.carId,
          paintHex: profile.paintHex,
          x: initialPos.x,
          y: initialPos.y,
          z: initialPos.z,
          heading: initialPos.heading,
        }),
      );
    };

    ws.onmessage = (ev) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(data.type || '');
      if (type === 'welcome') {
        this.connected = true;
        this.selfId = String(data.selfId || '');
        this.cb.onConnected(
          String(data.roomId || roomId),
          this.selfId,
          (data.players as RemotePlayerState[]) || [],
        );
      } else if (type === 'join' && data.player) {
        this.cb.onPlayerJoin(data.player as RemotePlayerState);
      } else if (type === 'state' && data.player) {
        this.cb.onPlayerState(data.player as RemotePlayerState);
      } else if (type === 'leave') {
        this.cb.onPlayerLeave(String(data.id || ''));
      } else if (type === 'start_race') {
        this.cb.onStartRace(Number(data.startedAt || Date.now() + 3000));
      } else if (type === 'chat') {
        this.cb.onChat({
          id: String(data.id || ''),
          name: String(data.name || 'Racer'),
          text: String(data.text || ''),
          ts: Number(data.ts || Date.now()),
        });
      } else if (type === 'error') {
        this.cb.onError?.(String(data.message || 'Could not join room.'));
      }
    };

    ws.onclose = () => {
      const wasConnected = this.connected;
      this.connected = false;
      this.ws = null;
      if (wasConnected) {
        this.cb.onDisconnect();
      }
    };

    ws.onerror = () => {
      // onclose will handle state reset
    };
  }

  public sendState(state: Omit<RemotePlayerState, 'id' | 'uid' | 'name'>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) return;
    this.ws.send(JSON.stringify({ type: 'state', ...state }));
  }

  public sendStartRace(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) return;
    this.ws.send(JSON.stringify({ type: 'start_race' }));
  }

  public sendChat(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) return;
    this.ws.send(JSON.stringify({ type: 'chat', text }));
  }

  public disconnect(): void {
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'leave' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.roomId = '';
  }
}
