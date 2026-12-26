import express from 'express';
import http from 'http';
import { WebSocketServer } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.get('/health', (_req, res) => res.status(200).send('ok'));
app.use(express.static(path.join(__dirname, 'dist')));

const rooms = new Map();

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getOrCreateRoom(code) {
  if (!rooms.has(code)) {
    rooms.set(code, {
      clients: new Map(),
      states: new Map(),
      buggy: { x: 8, y: 0.25, z: 4, ry: 0, driverId: null },
      pet: { x: -6, y: 0.25, z: 6, ry: 0, ownerId: null },
      depletedResources: new Set(),
      respawnTimers: new Map()
    });
  }
  return rooms.get(code);
}

function broadcast(room, data, excludeId = null) {
  const raw = JSON.stringify(data);
  for (const [id, ws] of room.clients.entries()) {
    if (id !== excludeId && ws.readyState === 1) {
      ws.send(raw);
    }
  }
}

function sendJoinedPayload(ws, playerId, code, room) {
  ws.send(JSON.stringify({
    type: 'joined',
    roomCode: code,
    playerId,
    buggy: room.buggy,
    pet: room.pet,
    depleted: Array.from(room.depletedResources),
    players: Array.from(room.states.entries())
  }));
}

wss.on('connection', (ws) => {
  const playerId = Math.random().toString(36).slice(2, 9);
  let currentRoomCode = null;

  ws.on('message', (msg) => {
    let data;
    try {
      data = JSON.parse(msg);
    } catch {
      return;
    }

    if (data.type === 'create') {
      let code = generateCode();
      while (rooms.has(code)) code = generateCode();
      currentRoomCode = code;
      const room = getOrCreateRoom(code);
      room.clients.set(playerId, ws);
      sendJoinedPayload(ws, playerId, code, room);
      return;
    }

    if (data.type === 'join') {
      const code = (data.roomCode || '').toUpperCase().trim();
      if (!rooms.has(code)) {
        ws.send(JSON.stringify({ type: 'error', message: 'Raum nicht gefunden!' }));
        return;
      }
      currentRoomCode = code;
      const room = rooms.get(code);
      room.clients.set(playerId, ws);
      sendJoinedPayload(ws, playerId, code, room);
      return;
    }

    if (!currentRoomCode || !rooms.has(currentRoomCode)) return;
    const room = rooms.get(currentRoomCode);

    if (data.type === 'state') {
      const nextState = {
        x: Number(data.x) || 0,
        y: Number(data.y) || 0.25,
        z: Number(data.z) || 0,
        ry: Number(data.ry) || 0,
        inCar: Boolean(data.inCar),
        name: String(data.name || 'Spieler').slice(0, 12)
      };
      room.states.set(playerId, nextState);
      broadcast(room, { type: 'player_update', id: playerId, state: nextState }, playerId);
      return;
    }

    if (data.type === 'buggy' && data.buggy) {
      room.buggy = {
        x: Number(data.buggy.x) || 0,
        y: Number(data.buggy.y) || 0.25,
        z: Number(data.buggy.z) || 0,
        ry: Number(data.buggy.ry) || 0,
        driverId: data.buggy.driverId ?? null
      };
      broadcast(room, { type: 'buggy_update', buggy: room.buggy }, playerId);
      return;
    }

    if (data.type === 'pet' && data.pet) {
      room.pet = {
        x: Number(data.pet.x) || 0,
        y: Number(data.pet.y) || 0.25,
        z: Number(data.pet.z) || 0,
        ry: Number(data.pet.ry) || 0,
        ownerId: data.pet.ownerId ?? null
      };
      broadcast(room, { type: 'pet_update', pet: room.pet }, playerId);
      return;
    }

    if (data.type === 'harvest') {
      const index = Number(data.index);
      if (!Number.isInteger(index) || index < 0) return;
      if (room.depletedResources.has(index)) return;

      room.depletedResources.add(index);
      broadcast(room, { type: 'resource_depleted', index });

      if (room.respawnTimers.has(index)) {
        clearTimeout(room.respawnTimers.get(index));
      }
      const timer = setTimeout(() => {
        room.respawnTimers.delete(index);
        if (!rooms.has(currentRoomCode)) return;
        room.depletedResources.delete(index);
        broadcast(room, { type: 'resource_respawn', index });
      }, 25000);
      room.respawnTimers.set(index, timer);
    }
  });

  ws.on('close', () => {
    if (!currentRoomCode || !rooms.has(currentRoomCode)) return;
    const room = rooms.get(currentRoomCode);
    room.clients.delete(playerId);
    room.states.delete(playerId);

    if (room.buggy.driverId === playerId) {
      room.buggy.driverId = null;
      broadcast(room, { type: 'buggy_update', buggy: room.buggy });
    }
    if (room.pet.ownerId === playerId) {
      room.pet.ownerId = null;
      broadcast(room, { type: 'pet_update', pet: room.pet });
    }

    broadcast(room, { type: 'player_left', id: playerId });

    if (room.clients.size === 0) {
      for (const timer of room.respawnTimers.values()) clearTimeout(timer);
      rooms.delete(currentRoomCode);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server läuft auf http://localhost:${PORT}`));
