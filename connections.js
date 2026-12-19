import { randomInt, randomBytes } from 'node:crypto';
import { Client } from 'ssh2';

export default function handleConnections(app, connections) {

  function closeConnection(connId) {
    const session = connections.get(connId);
    if (!session) return false;

    connections.delete(connId);
    session.sftp.end();
    session.conn.end();
    return true;
  }

  app.use((req, res, next) => {

    //specifically for initiating connection
    if (req.path === '/connect') {
      return next();
    }

    const id = req.query?.id ?? req.body?.id ?? null;

    if (connections.has(id)) {
      req.ssh = connections.get(id);
      return next();
    } else {
      return res.send('error'); //invalid id
    }
    return //anomaly
  })

  app.post('/connect', (req, res) => {
    let { host, name, username, password, publicKey } = req.body;
    let conn = new Client();
    conn
      .on('ready', () => {
        conn.sftp((err, sftp) => {
          if (err) {
            console.error('SFTP subsystem error:', err.message);
            return res.send('error');
          }
          let connId = Array.from({ length: 30 }, () => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'[randomInt(62)]).join('');
          
          let timeout = setTimeout(()=>{closeConnection(connId)}, 10000)
          connections.set(connId, { conn, sftp, timeout, data: { name, username, host, copyPath: '' } });
          res.send(connId);
        })
      })
      .on('error', (err) => {
        console.error('SSH connection error:', err.message);
        res.send('error');
      })
      .connect({
        host: host,
        port: 22,
        username: username,
        password: password,
        pubkey: publicKey,
      });
  });

  app.post('/ping', (req, res) => {
    let { id } = req.body
    let session = connections.get(id)
    if (!session) return res.send("error")
    clearTimeout(session.timeout)
    session.timeout = setTimeout(()=>{closeConnection(id)}, 10000)
    res.sendStatus(200)
  });
}
