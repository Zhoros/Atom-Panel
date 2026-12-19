import { execCmd } from '../helper.js';

const cpuUsageCmd = `sh -c '
  SIG="MON_SIG123"
  read -r _ u1 n1 s1 i1 w1 irq1 sirq1 st1 _ < /proc/stat
  t1=$((u1 + n1 + s1 + i1 + w1 + irq1 + sirq1 + st1))

  sleep 1

  read -r _ u2 n2 s2 i2 w2 irq2 sirq2 st2 _ < /proc/stat
  t2=$((u2 + n2 + s2 + i2 + w2 + irq2 + sirq2 + st2))

  dt=$((t2 - t1))
  du=$(((u2 + n2) - (u1 + n1)))
  ds=$((s2 - s1))
  dst=$((st2 - st1))
  dfree=$(((i2 + w2) - (i1 + w1)))

  if [ "$dt" -gt 0 ]; then
    half=$((dt / 2))
    u_bp=$(((du * 10000 + half) / dt))
    s_bp=$(((ds * 10000 + half) / dt))
    st_bp=$(((dst * 10000 + half) / dt))
    f_bp=$(((dfree * 10000 + half) / dt))

    printf "%d.%02d %d.%02d %d.%02d %d.%02d\\n" \\
      $((u_bp / 100)) $((u_bp % 100)) \\
      $((s_bp / 100)) $((s_bp % 100)) \\
      $((st_bp / 100)) $((st_bp % 100)) \\
      $((f_bp / 100)) $((f_bp % 100))
  else
    printf "0.00 0.00 0.00 0.00\\n"
  fi
'`;

export default function parseCPU(conn) {
  return execCmd(conn, cpuUsageCmd).then((output) => {
    const [user, system, steal, free] = output.trim().split(' ').map(Number);
    const cpu = { user, system, steal, free };
    return cpu;
  });
}
