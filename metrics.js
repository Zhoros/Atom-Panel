import parseCPU from './metrics/cpu.js';
import parseRAM from './metrics/ram.js';
import parseNET from './metrics/network.js';
import parseDISK from './metrics/disk.js';
import parseSYSTEM from './metrics/system.js';

export default function handleMetrics(app) {
  app.post('/info', (req, res) => {
    res.json(req.ssh.data);
  });

  app.post('/system', (req, res) => {
    parseSYSTEM(req.ssh.conn).then((out) => res.json(out));
  });

  app.post('/cpu', (req, res) => {
    parseCPU(req.ssh.conn).then((out) => res.json(out));
  });

  app.post('/ram', (req, res) => {
    parseRAM(req.ssh.conn).then((out) => res.json(out));
  });

  app.post('/network', (req, res) => {
    parseNET(req.ssh.conn).then((out) => res.json(out));
  });

  app.post('/disk', (req, res) => {
    parseDISK(req.ssh.conn).then((out) => res.json(out));
  });

}
