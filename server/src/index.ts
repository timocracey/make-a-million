import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import {
  RoomManager,
  broadcastRoomViews,
  registerSocketHandlers,
} from './rooms/roomManager.js';

const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const BOT_DELAY_MS = Number(process.env.BOT_DELAY_MS ?? 450);
const TRICK_RESOLUTION_DELAY_MS = Number(
  process.env.TRICK_RESOLUTION_DELAY_MS ?? 2200,
);

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', game: 'make-a-million' });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
  },
});

const roomManager = new RoomManager({
  botDelayMs: BOT_DELAY_MS,
  trickResolutionDelayMs: TRICK_RESOLUTION_DELAY_MS,
  onRoomUpdated: (roomCode) => {
    broadcastRoomViews(io, roomManager, roomCode);
  },
});

registerSocketHandlers(io, roomManager);

httpServer.listen(PORT, () => {
  console.log(`Make a Million server listening on http://localhost:${PORT}`);
});
