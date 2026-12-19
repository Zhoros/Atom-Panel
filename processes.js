import { execCmd } from './helper.js';

const psRealtimeCmd = `
  sh -c '
  SIG="MON_SIG123"
  self="$$"
  now=$(date +%s)

  ps -eo pid=,pcpu=,pmem=,rss=,etimes=,args= | {
    out=""
    mem_total=0
    mem_avail=0

    if [ -r /proc/meminfo ]; then
      while IFS=":" read -r key val; do
        case "$key" in
          MemTotal)
            set -- $val
            mem_total="$1"
            ;;
          MemAvailable)
            set -- $val
            mem_avail="$1"
            ;;
        esac
      done < /proc/meminfo
    fi

    while IFS= read -r line; do
      set -- $line
      pid="$1"
      if [ "$pid" = "$self" ] || [ "$pid" = "$$" ]; then
        continue
      fi

      pcpu="$2"
      pmem="$3"
      rss="$4"
      etimes="$5"
      shift 5
      args="$*"

      case "$args" in
        *"$SIG"*|"ps -eo pid=,pcpu=,pmem=,rss=,etimes=,args="*)
          continue
          ;;
      esac

      start_ts=$((now - etimes))
      if [ "$start_ts" -lt 0 ]; then
        start_ts=0
      fi

      out="\${out}\${pid} \${pcpu} \${pmem} \${rss} \${start_ts} \${args}
"
    done

    out="\${out}__MEM__ \${mem_total:-0} \${mem_avail:-0}
"
    [ -n "$out" ] && printf "%s" "$out"
  }
'
`;

function killProcess(conn, pid) {
  return execCmd(conn, `kill -9 ${pid}`).then((output) => {
    return null
  })
}

function parseProcess(conn, onData) {
  return execCmd(conn, psRealtimeCmd).then((output) => {
    const lines = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    let memTotalKb = 0;
    let memAvailKb = 0;

    const rawProcesses = lines
      .map((line) => {
        const memMatch = line.match(/^__MEM__\s+(\d+)\s+(\d+)$/);
        if (memMatch) {
          memTotalKb = Number(memMatch[1]) || 0;
          memAvailKb = Number(memMatch[2]) || 0;
          return null;
        }

        const match = line.match(/^(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.*)$/);
        if (!match) return null;

        const [,pid, pcpu, pmem, rss, startTs, args] = match;
        return {
          pid: Number(pid),
          cpu: Number(pcpu),
          mem: Number(pmem),
          rssKb: Number(rss),
          start: Number(startTs),
          args,
        };
      })
      .filter(Boolean);

    const hasRealMem = memTotalKb > 0 && memAvailKb >= 0 && memTotalKb >= memAvailKb;
    const realUsedKb = hasRealMem ? memTotalKb - memAvailKb : 0;
    const realUsedPct = hasRealMem ? (realUsedKb / memTotalKb) * 100 : null;

    const rawMemSum = rawProcesses.reduce((acc, p) => acc + p.mem, 0);
    const rawRssSum = rawProcesses.reduce((acc, p) => acc + p.rssKb, 0);

    const processes = rawProcesses.map((p) => {
      if (realUsedPct === null || rawMemSum <= 0) {
        return p;
      }

      const scaledMem = Number(((p.mem / rawMemSum) * realUsedPct).toFixed(2));
      const scaledRssKb =
        rawRssSum > 0 ? Math.round((p.rssKb / rawRssSum) * realUsedKb) : p.rssKb;

      return {
        ...p,
        mem: scaledMem,
        rssKb: scaledRssKb,
      };
    });

    return processes;
  });
}

export default function handleProcesses(app) {
  app.post('/processes', (req, res) => {
    parseProcess(req.ssh.conn).then((out) => res.json(out));
  });

  app.post('/killProcess', (req, res) => {
    const { pid } = req.body;
    killProcess(req.ssh.conn, pid).then(() => res.sendStatus(200));
  });
}
