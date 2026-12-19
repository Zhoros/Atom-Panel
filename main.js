import path from 'path';
import http from 'http';
import express from 'express';
import compression from 'compression';

import handleConnections from './connections.js';
import handleMetrics from './metrics.js'
import handleProcesses from './processes.js'
import handleFiles from './files.js'
import handleTerminal from './terminal.js'
import handleDocker from './docker.js'
import handleLogs from './logs.js';

import { randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/terminal' });

app.use(compression());
app.use(express.json());
app.use(express.static('./public'));

let connections = new Map();

//handlers
handleConnections(app, connections)
handleMetrics(app)
handleProcesses(app)
handleFiles(app, connections)
handleTerminal(app, express, wss, connections)
handleDocker(app)
handleLogs(app)

//In case I mess up somewhere, don't crash on prod
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err, origin) => {
  console.error(`Uncaught Exception (${origin}):`, err);
});

server.listen(80, () => {
  console.log(`Server listening on port 80`);
});
