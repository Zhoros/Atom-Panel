export function execCmd(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);

      const chunks = [];
      let settled = false;

      stream.on('data', (data) => {
        chunks.push(data);
      });

      stream.stderr.on('data', (data) => {
        chunks.push(data);
      });

      stream.on('close', () => {
        if (settled) return;
        settled = true;
        resolve(Buffer.concat(chunks).toString('utf8').trim());
      });

      stream.on('error', (streamErr) => {
        if (settled) return;
        settled = true;
        resolve(streamErr);
      });
    });
  });
}
