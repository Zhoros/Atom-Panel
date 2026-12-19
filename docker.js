import { execCmd } from './helper.js';

function parseContainers(conn) {
  return execCmd(conn, "docker ps -a --format '{{json .}}'").then((output) => {
    const trimmed = (output || '').trim();
    if (!trimmed) return [];
    return trimmed.split('\n').map((line) => JSON.parse(line));
  });
}

function startContainer(conn, containerId) {
  return execCmd(conn, `docker start ${containerId}`);
}

function stopContainer(conn, containerId) {
  return execCmd(conn, `docker stop ${containerId}`);
}

function restartContainer(conn, containerId) {
  return execCmd(conn, `docker restart ${containerId}`);
}

function getContainerLogs(conn, containerId, tail = 100) {
  const safeTail = Number.isInteger(tail) && tail > 0 ? tail : 100;
  return execCmd(conn, `docker logs --tail ${safeTail} ${containerId}`);
}

export default function handleDocker(app) {
  app.post('/containers', (req, res) => {
    parseContainers(req.ssh.conn).then((out) => res.json(out));
  });

  app.post('/startContainer', (req, res) => {
    startContainer(req.ssh.conn, req.body.containerId).then(() => res.sendStatus(200));
  });

  app.post('/stopContainer', (req, res) => {
    stopContainer(req.ssh.conn, req.body.containerId).then(() => res.sendStatus(200));
  });

  app.post('/restartContainer', (req, res) => {
    restartContainer(req.ssh.conn, req.body.containerId).then(() => res.sendStatus(200));
  });

  app.post('/logsContainer', (req, res) => {
    getContainerLogs(req.ssh.conn, req.body.containerId, req.body.tail).then((out) => res.send(out));
  });
}
