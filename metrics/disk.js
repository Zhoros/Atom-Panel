import { execCmd } from '../helper.js';

const diskRealtimeIoCmd = `sh -c '
  SIG="MON_SIG123"

  sample_disk_bytes() {
    read_sectors=0
    write_sectors=0

    if [ -r /proc/diskstats ]; then
      while read -r _ _ dev r_ios _ r_sec _ w_ios _ w_sec _; do
        case "$dev" in
          loop* | ram* | sr* | dm-* | zram*)
            continue
            ;;
          nvme*n*p* | mmcblk*p*)
            continue
            ;;
          sd*[0-9] | vd*[0-9] | xvd*[0-9] | hd*[0-9])
            continue
            ;;
        esac

        if [ -n "$r_sec" ] && [ -n "$w_sec" ]; then
          read_sectors=$((read_sectors + r_sec))
          write_sectors=$((write_sectors + w_sec))
        fi
      done < /proc/diskstats
    fi

    r_bytes=$((read_sectors * 512))
    w_bytes=$((write_sectors * 512))
    printf "%s %s\\n" "$r_bytes" "$w_bytes"
  }

  sample_disk_usage() {
    total_kb=0
    used_kb=0
    seen_fs=" "

    if command -v df >/dev/null 2>&1; then
      while read -r fs blocks used _ _ mount; do
        case "$fs" in
          /dev/*)
            ;;
          *)
            continue
            ;;
        esac

        case "$fs" in
          /dev/loop*)
            continue
            ;;
        esac

        case "$mount" in
          /dev* | /proc* | /sys* | /run* | /snap*)
            continue
            ;;
        esac

        case "$blocks$used" in
          *[!0-9]* | "")
            continue
            ;;
        esac

        case "$seen_fs" in
          *" $fs "*)
            continue
            ;;
        esac
        seen_fs="$seen_fs$fs "

        total_kb=$((total_kb + blocks))
        used_kb=$((used_kb + used))
      done <<EOF
$(df -kP 2>/dev/null)
EOF
    fi

    printf "%s %s\\n" "$total_kb" "$used_kb"
  }

  read -r r1 w1 <<EOF
$(sample_disk_bytes)
EOF

  sleep 1

  read -r r2 w2 <<EOF
$(sample_disk_bytes)
EOF

  read -r total_kb used_kb <<EOF
$(sample_disk_usage)
EOF

  read_bps=$((r2 - r1))
  write_bps=$((w2 - w1))

  [ "$read_bps" -lt 0 ] && read_bps=0
  [ "$write_bps" -lt 0 ] && write_bps=0

  printf "%s %s %s %s\n" "$read_bps" "$write_bps" "$used_kb" "$total_kb"
'`;

export default function parseDISK(conn, onData) {
  return execCmd(conn, diskRealtimeIoCmd).then((output) => {
    const [read, write, usedKb, totalKb] = output.trim().split(' ').map(Number);
    const used = Number.isFinite(usedKb) ? usedKb * 1024 : 0;
    const total = Number.isFinite(totalKb) ? totalKb * 1024 : 0;
    const disk = { read, write, used, total };
    return disk;
  });
}
