import { execCmd } from './helper.js';

function normalizeDate(val) {
  if (!val) return null;
  const match = String(val).trim().match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : null;
}

function normalizeTime(val) {
  if (!val) return null;
  const match = String(val).trim().match(/^(\d{2}:\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  return `${match[1]}:${match[2] ?? '00'}`;
}

function buildJournalCmd(date, timeFrom, timeTo) {
  const args = ['journalctl', '-o', 'json', '--no-pager', '-r'];
  const cleanDate = normalizeDate(date);
  const cleanFrom = normalizeTime(timeFrom);
  const cleanTo = normalizeTime(timeTo);

  if (cleanDate) {
    args.push('--since', `'${cleanDate} ${cleanFrom ?? '00:00:00'}'`);
    args.push('--until', `'${cleanDate} ${cleanTo ?? '23:59:59'}'`);
  }

  const cmd = args.join(' ');
  return `out=$(${cmd}) && printf '%s\\n' "$out"`;
}

function parseLogs(conn, date, timeFrom = '', timeTo = '') {
  const journalCmd = buildJournalCmd(date, timeFrom, timeTo);

  return execCmd(conn, journalCmd).then((output) => {
    const text = typeof output === 'string' ? output : '';
    const lines = text.split(/\r?\n/).filter(Boolean);
    const entries = [];

    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        entries.push({
          realtimeTimestamp: entry.__REALTIME_TIMESTAMP ?? null,
          systemdUnit: entry._SYSTEMD_UNIT ?? null,
          priority: entry.PRIORITY !== undefined ? Number(entry.PRIORITY) : null,
          syslogFacility: entry.SYSLOG_FACILITY !== undefined ? Number(entry.SYSLOG_FACILITY) : null,
          pid: entry._PID !== undefined ? Number(entry._PID) : null,
          message: entry.MESSAGE ?? null,
        });
      } catch (_) {
      }
    }

    return entries;
  });
}

export default function handleLogs(app) {
  app.post('/logs', (req, res) => {
    const { date, timeFrom, timeTo } = req.body;
    parseLogs(req.ssh.conn, date, timeFrom, timeTo).then((out) => res.json(out));
  });
}
