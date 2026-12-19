import path from 'path';
import { promisify } from 'util';

const S_IFMT = 0o170000;
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;

function listFiles(sftp, reqPath = '/') {
  const targetPath = path.posix.normalize(reqPath || '/');
  const isVirtualRoot = /^\/(proc|sys|dev)(\/|$)/.test(targetPath);
  const readdir = promisify(sftp.readdir.bind(sftp));

  return readdir(targetPath).then((entries) =>
    (entries || [])
      .filter((item) => item.filename !== '.' && item.filename !== '..')
      .map((item) => {
        const mode = item.attrs?.mode ?? 0;
        const fmt = mode & S_IFMT;
        if (fmt === S_IFDIR) {
          return { name: item.filename, type: 'dir' };
        }
        if (fmt === S_IFREG && !isVirtualRoot) {
          return { name: item.filename, type: 'file' };
        }
        return null;
      })
      .filter(Boolean)
  );
}

function createFile(sftp, filePath) {
  const targetPath = path.posix.normalize(filePath || '');
  if (!targetPath || targetPath === '/') {
    return Promise.reject(new Error('Invalid file path'));
  }

  return new Promise((resolve, reject) => {
    sftp.open(targetPath, 'wx', 0o644, (err, handle) => {
      if (err) return reject(err);
      sftp.close(handle, (closeErr) => {
        if (closeErr) return reject(closeErr);
        resolve(true);
      });
    });
  });
}

function readFile(sftp, filePath) {
  const targetPath = path.posix.normalize(filePath || '');
  if (!targetPath || targetPath === '/') {
    return Promise.reject(new Error('Invalid file path'));
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = sftp.createReadStream(targetPath);
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

function writeFile(sftp, filePath, content = '') {
  const targetPath = path.posix.normalize(filePath || '');
  if (!targetPath || targetPath === '/') {
    return Promise.reject(new Error('Invalid file path'));
  }

  return new Promise((resolve, reject) => {
    const stream = sftp.createWriteStream(targetPath);
    stream.on('error', reject);
    stream.on('close', () => resolve(true));
    stream.end(Buffer.from(String(content), 'utf8'));
  });
}

function deleteFile(conn, filePath) {
  const targetPath = path.posix.normalize(filePath || '');
  if (!targetPath || targetPath === '/') {
    return Promise.reject(new Error('Invalid file path'));
  }

  return new Promise((resolve, reject) => {
    const safePath = targetPath.replace(/'/g, `'\\''`);
    conn.exec(`rm -rf -- '${safePath}'`, (err, stream) => {
      if (err) return reject(err);
      stream.resume();
      stream.on('exit', () => {
        resolve(true);
      });
      stream.on('error', reject);
    });
  });
}

function renameFile(sftp, oldPath, newPath) {
  const src = path.posix.normalize(oldPath || '');
  const dest = path.posix.normalize(newPath || '');
  if (!src || src === '/' || !dest || dest === '/') {
    return Promise.reject(new Error('Invalid file path'));
  }

  return new Promise((resolve, reject) => {
    sftp.rename(src, dest, (err) => {
      if (err) return reject(err);
      resolve(true);
    });
  });
}

function createFolder(sftp, folderPath) {
  const targetPath = path.posix.normalize(folderPath || '');
  if (!targetPath || targetPath === '/') {
    return Promise.reject(new Error('Invalid folder path'));
  }

  return new Promise((resolve, reject) => {
    sftp.mkdir(targetPath, { mode: 0o755 }, (err) => {
      if (err) return reject(err);
      resolve(true);
    });
  });
}

function copyFile(conn, srcPath, destDir) {
  const src = path.posix.normalize(srcPath || '');
  const destFolder = path.posix.normalize(destDir || '/');
  if (!src || src === '/' || !destFolder) {
    return Promise.reject(new Error('Invalid copy path'));
  }

  return new Promise((resolve, reject) => {
    const safeSrc = src.replace(/'/g, `'\\''`);
    const safeDest = destFolder.replace(/'/g, `'\\''`);
    conn.exec(`cp -r -- '${safeSrc}' '${safeDest}/'`, (err, stream) => {
      if (err) return reject(err);
      stream.resume();
      stream.on('exit', () => {
        resolve(true);
      });
      stream.on('error', reject);
    });
  });
}

function uploadFileStream(sftp, reqStream, destDir, fileName) {
  const cleanName = path.posix.basename(fileName || '');
  const targetDir = path.posix.normalize(destDir || '/');
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    return Promise.reject(new Error('Invalid file name'));
  }
  const remotePath = path.posix.join(targetDir, cleanName);

  return new Promise((resolve, reject) => {
    const writeStream = sftp.createWriteStream(remotePath);
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      writeStream.destroy();
      reject(err);
    };

    reqStream.on('aborted', () => fail(new Error('Upload aborted')));
    reqStream.on('error', fail);
    writeStream.on('error', fail);
    writeStream.on('close', () => {
      if (settled) return;
      settled = true;
      resolve(true);
    });

    reqStream.pipe(writeStream);
  });
}

function downloadFileStream(sftp, filePath) {
  const targetPath = path.posix.normalize(filePath || '');
  if (!targetPath || targetPath === '/') {
    throw new Error('Invalid file path');
  }

  return sftp.createReadStream(targetPath);
}

export default function handleFiles(app, connections) {
  app.post('/files', (req, res) => {
    const { id, path: targetPath = '/' } = req.body;
    listFiles(req.ssh.sftp, targetPath)
      .then((out) => res.json(out))
      .catch(() => res.send('error'));
  });

  app.post('/files/new', (req, res) => {
    const { id, path: filePath } = req.body;
    createFile(req.ssh.sftp, filePath)
      .then(() => res.send('ok'))
      .catch((err) => res.send('error'));
  });

  app.post('/files/read', (req, res) => {
    const { id, path: filePath } = req.body;
    readFile(req.ssh.sftp, filePath)
      .then((content) => res.json({ content }))
      .catch(() => res.send('error'));
  });

  app.post('/files/save', (req, res) => {
    const { id, path: filePath, content = '' } = req.body;
    writeFile(req.ssh.sftp, filePath, content)
      .then(() => res.send('ok'))
      .catch(() => res.send('error'));
  });

  app.post('/files/delete', (req, res) => {
    const { id, path: filePath } = req.body;
    deleteFile(req.ssh.conn, filePath)
      .then(() => res.send('ok'))
      .catch(() => res.send('error'));
  });

  app.post('/files/rename', (req, res) => {
    const { id, oldPath, newPath } = req.body;
    renameFile(req.ssh.sftp, oldPath, newPath)
      .then(() => res.send('ok'))
      .catch(() => res.send('error'));
  });

  app.post('/files/mkdir', (req, res) => {
    const { id, path: folderPath } = req.body;
    createFolder(req.ssh.sftp, folderPath)
      .then(() => res.send('ok'))
      .catch((err) => {
        console.error(err);
        res.send('error');
      });
  });

  app.post('/files/copy', (req, res) => {
    const { id, path: targetPath } = req.body;
    req.ssh.data.copyPath = path.posix.normalize(targetPath);
    res.send('ok');
  });

  app.post('/files/paste', (req, res) => {
    const { id, path: destDir = '/' } = req.body;
    copyFile(req.ssh.conn, req.ssh.data.copyPath, destDir)
      .then(() => {
        req.ssh.data.copyPath = '';
        res.send('ok');
      })
      .catch(() => res.send('error'));
  });

  app.post('/files/upload', (req, res) => {
    const connId = req.headers['x-conn-id'];
    const targetDir = decodeURIComponent(req.headers['x-dir-path'] || '/');
    const fileName = decodeURIComponent(req.headers['x-file-name'] || '');

    if (!fileName) {
      return res.status(400).send('error');
    }

    let finished = false;
    res.on('close', () => {
      if (!finished && !res.writableEnded) {
        req.destroy();
      }
    });

    uploadFileStream(req.ssh.sftp, req, targetDir, fileName)
    .then(() => {
      finished = true;
      if (!res.headersSent) res.send('ok');
    })
    .catch(() => {
      finished = true;
      if (!res.headersSent) res.send('error');
    });
  });

  app.get('/files/download', (req, res) => {
    const connId = req.query.id;
    const rawPath = req.query.path || '';

    const targetPath = path.posix.normalize(rawPath);
    const fileName = path.posix.basename(targetPath);
    if (!targetPath || targetPath === '/' || !fileName || fileName === '.' || fileName === '..') {
      return res.status(400).send('error');
    }

    let readStream;
    try {
      readStream = downloadFileStream(req.ssh.sftp, targetPath);
    } catch {
      return res.status(400).send('error');
    }

    const safeFileName = fileName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );

    let finished = false;
    const cleanup = () => {
      if (readStream && !readStream.destroyed) {
        readStream.destroy();
      }
    };

    res.on('close', () => {
      if (!finished) {
        cleanup();
      }
    });

    readStream.on('error', () => {
      console.log('error')
      cleanup();
      if (!res.headersSent) {
        res.status(500).send('error');
      } else if (!res.writableEnded) {
        res.destroy();
      }
    });

    readStream.on('end', () => {
      finished = true;
    });

    readStream.pipe(res);
  });

}
