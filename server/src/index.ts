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
const HOST = '0.0.0.0';
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const BOT_DELAY_MS = Number(process.env.BOT_DELAY_MS ?? 450);
const TRICK_RESOLUTION_DELAY_MS = Number(
  process.env.TRICK_RESOLUTION_DELAY_MS ?? 2200,
);

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

const healthHandler: express.RequestHandler = (_req, res) => {
  res.status(200).json({ status: 'ok', game: 'make-a-million' });
};

// Expose standard health-check paths so Render probes (/, /health, /api/health) always get 200 OK
app.get('/', healthHandler);
app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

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

httpServer.listen(PORT, HOST, () => {
  console.log(`Make a Million server listening on http://${HOST}:${PORT}`);
});

const shutdown = () => {
  io.close(() => {
    httpServer.close(() => {
      process.exit(0);
    });
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
