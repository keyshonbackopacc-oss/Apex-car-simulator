import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

interface PlayerNetState {
  id: string;
  uid: string;
  name: string;
  carId: 'jesko' | 'rx8' | 'faroza912' | 'trizenl';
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

interface ConnectedClient {
  ws: WebSocket;
  roomId: string;
  player: PlayerNetState;
}

const rooms = new Map<string, Map<string, ConnectedClient>>();

function sanitizeRoomId(raw: unknown): string {
  const s = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return s.slice(0, 24) || 'GLOBAL';
}

function broadcastRoom(roomId: string, payload: object, excludeId?: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  const msg = JSON.stringify(payload);
  room.forEach((client, id) => {
    if (id !== excludeId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  });
}

async function start() {
  const app = express();
  const server = http.createServer(app);

  // Live room headcounts endpoint (no PII)
  app.get('/api/rooms/stats', (_req, res) => {
    const counts: Record<string, number> = {};
    rooms.forEach((map, roomId) => {
      counts[roomId] = map.size;
    });
    res.json({ counts });
  });

  // WebSocket server on same port at /ws
  const wss = new WebSocketServer({ server, path: '/ws' });
  let nextClientId = 1;

  wss.on('connection', (ws) => {
    const clientId = `p_${nextClientId++}`;
    let currentRoomId: string | null = null;

    const cleanup = () => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (room) {
        room.delete(clientId);
        broadcastRoom(currentRoomId, { type: 'leave', id: clientId });
        if (room.size === 0) rooms.delete(currentRoomId);
      }
      currentRoomId = null;
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'join') {
        cleanup();
        const roomId = sanitizeRoomId(msg.roomId);
        currentRoomId = roomId;

        const player: PlayerNetState = {
          id: clientId,
          uid: String(msg.uid || clientId).slice(0, 128),
          name: String(msg.name || 'Racer').trim().slice(0, 32) || 'Racer',
          carId:
            msg.carId === 'rx8' || msg.carId === 'faroza912' || msg.carId === 'trizenl'
              ? msg.carId
              : 'jesko',
          paintHex: String(msg.paintHex || '#f2f4f7').slice(0, 12),
          x: Number(msg.x) || -48,
          y: Number(msg.y) || 0,
          z: Number(msg.z) || -6,
          heading: Number(msg.heading) || 0,
          speedKmh: 0,
          steer: 0,
          inCar: true,
          braking: false,
          lap: 1,
          checkpoint: 0,
        };

        if (!rooms.has(roomId)) rooms.set(roomId, new Map());
        const room = rooms.get(roomId)!;

        // Prevent duplicate usernames inside the same live room (case-insensitive)
        const nameKey = player.name.trim().toLowerCase();
        for (const existing of room.values()) {
          if (existing.player.uid !== player.uid && existing.player.name.trim().toLowerCase() === nameKey) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'error', message: 'That username is already in this room.' }));
            }
            return;
          }
        }

        // Send initial snapshot of all existing players in room
        const existingPlayers: PlayerNetState[] = [];
        room.forEach((c) => existingPlayers.push(c.player));
        room.set(clientId, { ws, roomId, player });

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'welcome', selfId: clientId, roomId, players: existingPlayers }));
        }
        broadcastRoom(roomId, { type: 'join', player }, clientId);
        return;
      }

      if (type === 'state' && currentRoomId) {
        const room = rooms.get(currentRoomId);
        const entry = room?.get(clientId);
        if (!entry) return;
        entry.player.carId =
          msg.carId === 'rx8' || msg.carId === 'faroza912' || msg.carId === 'trizenl'
            ? msg.carId
            : 'jesko';
        entry.player.paintHex = String(msg.paintHex || entry.player.paintHex).slice(0, 12);
        entry.player.x = Number(msg.x) || 0;
        entry.player.y = Number(msg.y) || 0;
        entry.player.z = Number(msg.z) || 0;
        entry.player.heading = Number(msg.heading) || 0;
        entry.player.speedKmh = Number(msg.speedKmh) || 0;
        entry.player.steer = Number(msg.steer) || 0;
        entry.player.inCar = Boolean(msg.inCar);
        entry.player.braking = Boolean(msg.braking);
        entry.player.lap = Number(msg.lap) || 1;
        entry.player.checkpoint = Number(msg.checkpoint) || 0;

        broadcastRoom(currentRoomId, { type: 'state', player: entry.player }, clientId);
        return;
      }

      if (type === 'start_race' && currentRoomId) {
        broadcastRoom(currentRoomId, { type: 'start_race', startedAt: Date.now() + 3200 });
        return;
      }

      if (type === 'chat' && currentRoomId) {
        const room = rooms.get(currentRoomId);
        const entry = room?.get(clientId);
        if (!entry) return;
        const text = String(msg.text || '').trim().slice(0, 120);
        if (!text) return;
        broadcastRoom(currentRoomId, {
          type: 'chat',
          id: clientId,
          name: entry.player.name,
          text,
          ts: Date.now(),
        });
        return;
      }

      if (type === 'leave') {
        cleanup();
      }
    });

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Drive server + WebSocket running on http://0.0.0.0:${PORT}`);
  });
}

void start();
