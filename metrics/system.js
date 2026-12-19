import { execCmd } from '../helper.js';

const sysCmd = 'out=$(uname -n -m && uptime -p) && printf \'%s\\n\' "$out"';

export default function parseSYSTEM(conn) {
  return execCmd(conn, sysCmd).then((output) => {
    const lines = output.split('\n');
    return { name: lines[0], uptime: lines[1] };
  });
}
