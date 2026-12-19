import path from 'path';

export default function handleTerminal(app, express, wss, connections) {
  app.use('/xterm',  express.static(path.resolve('node_modules/@xterm/xterm')));
  app.use('/xterm-fit', express.static(path.resolve('node_modules/@xterm/addon-fit')));
  wss.on('connection', (ws, req) => {
    let shellStream = null;
    let started = false;

    const cleanup = () => {
      if (shellStream) {
        shellStream.close();
        shellStream.destroy();
        shellStream = null;
      }
    };

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === 'open' && !started) {
        const entry = connections.get(msg.id);
        if (!entry || !entry.conn) {
          if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid or expired connection ID' }));
          }
          return;
        }

        started = true;
        const cols = Math.max(1, Number(msg.cols) || 80);
        const rows = Math.max(1, Number(msg.rows) || 24);

        entry.conn.shell({ term: 'xterm-256color', cols, rows }, (err, stream) => {
          if (err) {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'error', message: err.message }));
            }
            return;
          }

          shellStream = stream;
          if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({ type: 'ready' }));
          }

          stream.on('data', (chunk) => {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'data', data: chunk.toString('utf8') }));
            }
          });

          stream.stderr.on('data', (chunk) => {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'data', data: chunk.toString('utf8') }));
            }
          });

          stream.on('close', () => {
            shellStream = null;
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'exit' }));
            }
          });
        });
      } else if (msg.type === 'input' && shellStream) {
        shellStream.write(msg.data);
      } else if (msg.type === 'resize' && shellStream) {
        const cols = Math.max(1, Number(msg.cols) || 80);
        const rows = Math.max(1, Number(msg.rows) || 24);
        shellStream.setWindow(rows, cols, 0, 0);
      }
    });

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });
}
