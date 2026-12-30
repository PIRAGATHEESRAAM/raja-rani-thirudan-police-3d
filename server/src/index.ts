import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import {
  ROLE_DEFINITIONS,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@raja-rani/shared';
import { GameStateMachine } from './gameStateMachine.js';
import { RoomManager } from './roomManager.js';
import { registerSocketHandlers } from './socketHandlers.js';

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? '*';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
  },
  // Tolerate brief 4G/5G tower switches on mobile data without kicking players
  pingTimeout: 30000,
  pingInterval: 10000,
  perMessageDeflate: false,
});

const roomManager = new RoomManager();
const gameStateMachine = new GameStateMachine();

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'raja-rani-thirudan-police-server',
    activeRooms: roomManager.getRoomCount(),
    rolesLoaded: ROLE_DEFINITIONS.length,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/roles', (_req, res) => {
  res.json({ roles: ROLE_DEFINITIONS });
});

registerSocketHandlers(io, roomManager, gameStateMachine);

// Serve built web client automatically in unified cloud deployments (Render / Railway / Docker)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/socket.io/') ||
      req.path === '/health'
    ) {
      return next();
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.json({ ok: true, service: 'raja-rani-thirudan-police-server' });
  });
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`==================================================`);
  console.log(`  Raja Rani Thirudan Police 3D - Server Ready`);
  console.log(`  HTTP  : http://localhost:${PORT}/health`);
  console.log(`  Roles : ${ROLE_DEFINITIONS.length} configured`);
  console.log(`  Web   : ${fs.existsSync(clientDistDir) ? 'serving client/dist' : 'API + WS only'}`);
  console.log(`==================================================`);
});

const shutdown = () => {
  io.close();
  httpServer.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
