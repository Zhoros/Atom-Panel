import { execCmd } from '../helper.js';

const ramCmd = `sh -c '
  total_kb=0
  free_kb=0
  avail_kb=0
  buffers_kb=0
  cached_kb=0
  sreclaim_kb=0
  swap_total_kb=0
  swap_free_kb=0

  if [ -r /proc/meminfo ]; then
    while read -r key val _; do
      case "$key" in
        MemTotal:)     total_kb=$val ;;
        MemFree:)      free_kb=$val ;;
        MemAvailable:) avail_kb=$val ;;
        Buffers:)      buffers_kb=$val ;;
        Cached:)       cached_kb=$val ;;
        SReclaimable:) sreclaim_kb=$val ;;
        SwapTotal:)    swap_total_kb=$val ;;
        SwapFree:)     swap_free_kb=$val ;;
      esac
    done < /proc/meminfo
  fi

  [ "$avail_kb" -eq 0 ] && avail_kb=$((free_kb + buffers_kb + cached_kb))

  cache_buf_kb=$((buffers_kb + cached_kb + sreclaim_kb))
  used_kb=$((total_kb - free_kb - cache_buf_kb))
  [ "$used_kb" -lt 0 ] && used_kb=$((total_kb - avail_kb))
  [ "$used_kb" -lt 0 ] && used_kb=0

  swap_used_kb=$((swap_total_kb - swap_free_kb))
  [ "$swap_used_kb" -lt 0 ] && swap_used_kb=0

  printf "%s %s %s %s\\n" \\
    "$total_kb" "$used_kb" "$swap_total_kb" "$swap_used_kb"
'`;

export default function parseRAM(conn) {
  return execCmd(conn, ramCmd).then((output) => {
    const [total_kb, used_kb, swap_total_kb, swap_used_kb] =
      String(output ?? '').trim().split(/\s+/).map(Number);
    return {
      total_kb,
      used_kb,
      swap_total_kb,
      swap_used_kb
    };
  });
}
