import { execCmd } from '../helper.js';

const netRealtimeIoCmd = `sh -c '
  SIG="MON_SIG123"

  sample_net_bytes() {
    rx_bytes=0
    tx_bytes=0

    default_iface=""
    default_line=$(ip -o route show to default 2>/dev/null | head -n 1)
    if [ -n "$default_line" ]; then
      set -- $default_line
      while [ "$#" -gt 0 ]; do
        if [ "$1" = "dev" ] && [ -n "$2" ]; then
          default_iface=$2
          break
        fi
        shift
      done
    fi

    if [ -n "$default_iface" ] && [ -r /proc/net/dev ]; then
      while IFS= read -r line; do
        case "$line" in
          *:*)
            iface=\${line%%:*}
            iface=\$(printf "%s" "\$iface" | tr -d " ")
            if [ "\$iface" = "\$default_iface" ]; then
              rest=\${line#*:}
              set -- \$rest
              rx_bytes=\${1:-0}
              tx_bytes=\${9:-0}
              break
            fi
            ;;
        esac
      done < /proc/net/dev
    fi

    printf "%s %s\\n" "$rx_bytes" "$tx_bytes"
  }

  read -r rx1 tx1 <<EOF
$(sample_net_bytes)
EOF

  sleep 1

  read -r rx2 tx2 <<EOF
$(sample_net_bytes)
EOF

  rx_bps=$((rx2 - rx1))
  tx_bps=$((tx2 - tx1))

  [ "$rx_bps" -lt 0 ] && rx_bps=0
  [ "$tx_bps" -lt 0 ] && tx_bps=0

  printf "%s %s\\n" "$rx_bps" "$tx_bps"
'`;

export default function parseNET(conn) {
  return execCmd(conn, netRealtimeIoCmd).then((output) => {
    const [rx, tx] = output.trim().split(' ').map(Number);
    const net = { rx, tx };
    return net;
  });
}
