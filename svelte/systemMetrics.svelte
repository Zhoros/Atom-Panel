<script>
  import { onMount, onDestroy } from 'svelte';
  import { post } from './helper.js';

  let metrics = null;
  const HISTORY_LEN = 30;
  const connId = new URLSearchParams(location.search).get('id');

  // Backend host metadata
  let sysInfo = {
    name: '',
    uptime: ''
  };

  if (connId) {
    post('/system', { id: connId }, (res) => {
      if (res && typeof res === 'object') {
        sysInfo = res;
      }
    });
  }

  // CPU data in percentage
  let cpu = {
    user: 0,
    system: 0,
    steal: 0,
    free: 100
  };

  // Memory in MB
  let ram = {
    used: 0,
    total: 0
  };

  let swap = {
    used: 0,
    total: 0
  };

  // Disk capacity in MB, read write rates in KB/s
  let disk = {
    read: 0,
    write: 0,
    used: 0,
    total: 0,
    free: 0
  };

  // Throughput history in KB/s
  let netSeries = Array.from({ length: HISTORY_LEN }, () => ({ rx: 0, tx: 0 }));
  let diskSeries = Array.from({ length: HISTORY_LEN }, () => ({ read: 0, write: 0 }));

  let timer = null;
  let isFetchingCpu = false;
  let isFetchingRam = false;
  let isFetchingNet = false;
  let isFetchingDisk = false;

  function fetchCpuStats() {
    if (isFetchingCpu) return;
    isFetchingCpu = true;

    post('/cpu', { id: connId }, (res) => {
      isFetchingCpu = false;
      cpu = res;
    });
  }

  function fetchRamStats() {
    if (isFetchingRam) return;
    isFetchingRam = true;

    post('/ram', { id: connId }, (res) => {
      isFetchingRam = false;

      ram = {
        used: Number(((res.used_kb) / 1000).toFixed(1)),
        total: Number(((res.total_kb) / 1000).toFixed(1))
      };

      swap = {
        used: Number(((res.swap_used_kb) / 1000).toFixed(1)),
        total: Number(((res.swap_total_kb) / 1000).toFixed(1))
      };
    });
  }

  function fetchNetStats() {
    if (isFetchingNet) return;
    isFetchingNet = true;

    post('/network', { id: connId }, (res) => {
      isFetchingNet = false;

      const rxBytes = res.rx
      const txBytes = res.tx
      const rxKb = Number((rxBytes / 1000).toFixed(1));
      const txKb = Number((txBytes / 1000).toFixed(1));

      netSeries = [...netSeries.slice(1), { rx: rxKb, tx: txKb }];
    });
  }

  function fetchDiskStats() {
    if (isFetchingDisk) return;
    isFetchingDisk = true;

    post('/disk', { id: connId }, (res) => {
      isFetchingDisk = false;

      const readBytes = Number(res.read);
      const writeBytes = Number(res.write);
      const usedBytes = Number(res.used);
      const totalBytes = Number(res.total);
      const freeBytes = Math.max(0, totalBytes - usedBytes);

      const readKb = Number((readBytes / 1000).toFixed(1));
      const writeKb = Number((writeBytes / 1000).toFixed(1));
      const usedMb = Number((usedBytes / (1000 * 1000)).toFixed(1));
      const totalMb = Number((totalBytes / (1000 * 1000)).toFixed(1));
      const freeMb = Number((freeBytes / (1000 * 1000)).toFixed(1));

      disk = {
        read: readKb,
        write: writeKb,
        used: usedMb,
        total: totalMb,
        free: freeMb
      };

      diskSeries = [...diskSeries.slice(1), { read: readKb, write: writeKb }];
    });
  }

  function pollMetrics() {
    if (!connId) return;
    fetchCpuStats();
    fetchRamStats();
    fetchNetStats();
    fetchDiskStats();
  }

  // Pie chart geometry (r = 44 inside 120x120 viewBox)
  const PIE_R = 44;
  const PIE_C = 2 * Math.PI * PIE_R;

  $: cpuTotalActive = Math.min(
    100,
    Number(((cpu.user) + (cpu.system) + (cpu.steal)).toFixed(2))
  );
  $: cpuIdle = Number(Math.max(0, 100 - cpuTotalActive).toFixed(2));

  $: cpuSegments = (() => {
    const parts = [
      { key: 'user', label: 'User', pct: cpu.user, stroke: '#22d3ee' },
      { key: 'system', label: 'System', pct: cpu.system, stroke: '#a855f7' },
      { key: 'steal', label: 'Steal', pct: cpu.steal, stroke: '#f59e0b' },
      { key: 'free', label: 'Free', pct: cpuIdle, stroke: '#27272a' }
    ];
    let offset = 0;
    return parts.map((p) => {
      const length = (p.pct / 100) * PIE_C;
      const seg = { ...p, length, dashOffset: -offset };
      offset += length;
      return seg;
    });
  })();

  // RAM, Swap & Disk percentages
  $: ramUsedPct = ram.total > 0 ? Math.min(100, Math.round((ram.used / ram.total) * 100)) : 0;
  $: swapUsedPct = swap.total > 0 ? Math.min(100, Math.round((swap.used / swap.total) * 100)) : 0;
  $: diskUsedPct = disk.total > 0 ? Math.min(100, Math.round((disk.used / disk.total) * 100)) : 0;

  // Latest rates
  $: latestNet = netSeries[netSeries.length - 1] || { rx: 0, tx: 0 };
  $: latestDisk = { read: disk.read, write: disk.write };

  function buildLinePath(series, key, width, height, maxVal) {
    if (!series.length) return '';
    const safeMax = maxVal > 0 ? maxVal : 1;
    return series
      .map((pt, idx) => {
        const x = series.length === 1 ? 0 : (idx / (series.length - 1)) * width;
        const val = Math.max(0, pt[key] || 0);
        const y = height - (Math.min(val, safeMax) / safeMax) * (height - 8) - 4;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }

  function buildAreaPath(series, key, width, height, maxVal) {
    const line = buildLinePath(series, key, width, height, maxVal);
    if (!line) return '';
    return `${line} L ${width} ${height} L 0 ${height} Z`;
  }

  const CHART_W = 420;
  const CHART_H = 110;

  $: netMax = Math.max(
    50,
    ...netSeries.map((d) => Math.max(d.rx, d.tx))
  );
  $: netRxLine = buildLinePath(netSeries, 'rx', CHART_W, CHART_H, netMax);
  $: netRxArea = buildAreaPath(netSeries, 'rx', CHART_W, CHART_H, netMax);
  $: netTxLine = buildLinePath(netSeries, 'tx', CHART_W, CHART_H, netMax);

  $: diskMax = Math.max(
    20,
    ...diskSeries.map((d) => Math.max(d.read, d.write))
  );
  $: diskReadLine = buildLinePath(diskSeries, 'read', CHART_W, CHART_H, diskMax);
  $: diskReadArea = buildAreaPath(diskSeries, 'read', CHART_W, CHART_H, diskMax);
  $: diskWriteLine = buildLinePath(diskSeries, 'write', CHART_W, CHART_H, diskMax);

  function formatGB(mb) {
    return `${(mb / 1000).toFixed(1)} GB`;
  }

  onMount(() => {
    pollMetrics();
    timer = setInterval(pollMetrics, 1500);
  });

  onDestroy(() => {
    if (timer) clearInterval(timer);
  });
</script>

<section class="space-y-5 font-mono">
  <!-- System Info Strip -->
  <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
    <div class="flex items-center gap-2 min-w-0">
      <span class="w-1.5 h-3.5 bg-cyan-400 rounded-xs shrink-0"></span>
      <span class="text-xs font-semibold text-zinc-100 truncate" title={sysInfo.name}>
        {sysInfo.name || 'Unknown Host'}
      </span>
    </div>

    <div class="flex items-center gap-2 text-[11px] shrink-0">
      <span class="text-cyan-300">{sysInfo.uptime || '-'}</span>
    </div>
  </div>

  <!-- Row 1: CPU Pie Chart + RAM & Swap Bar Charts -->
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <!-- CPU Usage (Pie Chart) -->
    <div class="lg:col-span-5 bg-zinc-950/90 border border-zinc-800 rounded-lg p-5 flex flex-col justify-between">
      <div class="flex items-center justify-between pb-3 mb-4 border-b border-zinc-800">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-cyan-300">
          CPU Usage
        </h2>
        <span class="text-sm font-bold text-white">{cpuTotalActive}%</span>
      </div>

      <div class="flex flex-col sm:flex-row items-center gap-6 my-auto">
        <div class="relative w-36 h-36 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="CPU usage pie chart">
            <circle
              cx="60"
              cy="60"
              r={PIE_R}
              fill="transparent"
              stroke="#18181b"
              stroke-width="24"
            />
            {#each cpuSegments as seg}
              {#if seg.length > 0.2}
                <circle
                  cx="60"
                  cy="60"
                  r={PIE_R}
                  fill="transparent"
                  stroke={seg.stroke}
                  stroke-width="24"
                  stroke-dasharray="{seg.length.toFixed(2)} {PIE_C.toFixed(2)}"
                  stroke-dashoffset={seg.dashOffset.toFixed(2)}
                />
              {/if}
            {/each}
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span class="text-base font-bold text-white">{cpuTotalActive}%</span>
            <span class="text-[10px] uppercase tracking-wider text-zinc-500">active</span>
          </div>
        </div>

        <ul class="w-full space-y-2.5 text-xs">
          {#each cpuSegments as seg}
            <li class="flex items-center justify-between gap-3">
              <span class="flex items-center gap-2 text-zinc-300">
                <span class="w-2.5 h-2.5 rounded-xs shrink-0" style="background-color: {seg.stroke};"></span>
                <span>{seg.label}</span>
              </span>
              <span class="text-zinc-200 font-semibold">{seg.pct}%</span>
            </li>
          {/each}
        </ul>
      </div>
    </div>

    <!-- RAM & Swap Usage (2 Bar Charts) -->
    <div class="lg:col-span-7 bg-zinc-950/90 border border-zinc-800 rounded-lg p-5 flex flex-col justify-between space-y-6">
      <div class="flex items-center justify-between pb-3 border-b border-zinc-800">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-cyan-300">
          Memory &amp; Swap
        </h2>
        <span class="text-xs text-zinc-400">
          {formatGB(ram.total)} Total RAM
        </span>
      </div>

      <!-- Bar Chart 1: Normal RAM -->
      <div class="space-y-2">
        <div class="flex items-baseline justify-between text-xs">
          <span class="uppercase tracking-wider text-zinc-200 font-semibold">Normal RAM</span>
          <span class="text-zinc-400">
            <strong class="text-cyan-300">{formatGB(ram.used)}</strong> used /
            <span>{formatGB(ram.total)}</span>
          </span>
        </div>

        <div class="w-full h-7 bg-zinc-900 border border-zinc-800 rounded overflow-hidden flex" role="progressbar" aria-valuenow={ramUsedPct} aria-valuemin="0" aria-valuemax="100" aria-label="Normal RAM usage">
          <div
            class="h-full bg-cyan-400/85 transition-all duration-300 flex items-center justify-end pr-2 text-[11px] font-bold text-zinc-950"
            style="width: {ramUsedPct}%;"
          >
            {#if ramUsedPct >= 14}{ramUsedPct}%{/if}
          </div>
        </div>

        <div class="flex items-center justify-between text-[11px] text-zinc-500">
          <span>Used: {ramUsedPct}%</span>
          <span>Free: {formatGB(Math.max(0, ram.total - ram.used))}</span>
        </div>
      </div>

      <!-- Bar Chart 2: Swap -->
      <div class="space-y-2 pt-2 border-t border-zinc-800/70">
        <div class="flex items-baseline justify-between text-xs">
          <span class="uppercase tracking-wider text-zinc-200 font-semibold">Swap</span>
          <span class="text-zinc-400">
            <strong class="text-amber-300">{formatGB(swap.used)}</strong> /
            <span>{formatGB(swap.total)}</span>
          </span>
        </div>

        <div class="w-full h-7 bg-zinc-900 border border-zinc-800 rounded overflow-hidden flex" role="progressbar" aria-valuenow={swapUsedPct} aria-valuemin="0" aria-valuemax="100" aria-label="Swap usage">
          <div
            class="h-full bg-amber-400/85 transition-all duration-300 flex items-center justify-end pr-2 text-[11px] font-bold text-zinc-950"
            style="width: {swapUsedPct}%;"
          >
            {#if swapUsedPct >= 12}{swapUsedPct}%{/if}
          </div>
        </div>

        <div class="flex items-center justify-between text-[11px] text-zinc-500">
          <span>Allocated: {swapUsedPct}%</span>
          <span>Free: {formatGB(Math.max(0, swap.total - swap.used))}</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Row 2: Network I/O & Disk Read/Write Rate Charts -->
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
    <!-- Network I/O (Dual-Series Rate Chart) -->
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-5 space-y-4">
      <div class="flex items-center justify-between pb-3 border-b border-zinc-800">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-cyan-300">
          Network I/O
        </h2>
      </div>

      <div class="grid grid-cols-2 gap-3 text-xs">
        <div class="bg-zinc-900/70 border border-zinc-800/80 rounded px-3 py-2">
          <div class="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span class="w-2 h-2 rounded-full bg-cyan-400"></span>
            <span>RX (Inbound)</span>
          </div>
          <div class="mt-1 text-sm font-bold text-cyan-300">{latestNet.rx} KB/s</div>
        </div>

        <div class="bg-zinc-900/70 border border-zinc-800/80 rounded px-3 py-2">
          <div class="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>TX (Outbound)</span>
          </div>
          <div class="mt-1 text-sm font-bold text-emerald-400">{latestNet.tx} KB/s</div>
        </div>
      </div>

      <div class="bg-zinc-950 border border-zinc-800/80 rounded p-2">
        <svg viewBox="0 0 {CHART_W} {CHART_H}" class="w-full h-28 overflow-visible" role="img" aria-label="Network RX and TX throughput chart">
          <line x1="0" y1={CHART_H * 0.5} x2={CHART_W} y2={CHART_H * 0.5} stroke="#27272a" stroke-dasharray="4 4" />
          <path d={netRxArea} fill="#22d3ee" fill-opacity="0.14" />
          <path d={netRxLine} fill="none" stroke="#22d3ee" stroke-width="2" />
          <path d={netTxLine} fill="none" stroke="#34d399" stroke-width="2" />
        </svg>
        <div class="flex justify-between text-[10px] text-zinc-500 px-1 pt-1">
          <span>-{HISTORY_LEN * 1.5}s</span>
          <span>Peak: {netMax.toFixed(0)} KB/s</span>
          <span>Now</span>
        </div>
      </div>
    </div>

    <!-- Disk Read / Write (Dual-Series Rate Chart) -->
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-5 space-y-4">
      <div class="flex items-center justify-between pb-3 border-b border-zinc-800">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-cyan-300">
          Disk Read / Write
        </h2>
        <span class="text-[11px] text-zinc-400">
          {formatGB(disk.used)} used / {formatGB(disk.total)} total
        </span>
      </div>

      <div class="grid grid-cols-2 gap-3 text-xs">
        <div class="bg-zinc-900/70 border border-zinc-800/80 rounded px-3 py-2">
          <div class="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span class="w-2 h-2 rounded-full bg-sky-400"></span>
            <span>Read Rate</span>
          </div>
          <div class="mt-1 text-sm font-bold text-sky-300">{latestDisk.read} KB/s</div>
        </div>

        <div class="bg-zinc-900/70 border border-zinc-800/80 rounded px-3 py-2">
          <div class="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span class="w-2 h-2 rounded-full bg-amber-400"></span>
            <span>Write Rate</span>
          </div>
          <div class="mt-1 text-sm font-bold text-amber-300">{latestDisk.write} KB/s</div>
        </div>
      </div>

      <div class="bg-zinc-950 border border-zinc-800/80 rounded p-2">
        <svg viewBox="0 0 {CHART_W} {CHART_H}" class="w-full h-28 overflow-visible" role="img" aria-label="Disk read and write throughput chart">
          <line x1="0" y1={CHART_H * 0.5} x2={CHART_W} y2={CHART_H * 0.5} stroke="#27272a" stroke-dasharray="4 4" />
          <path d={diskReadArea} fill="#38bdf8" fill-opacity="0.14" />
          <path d={diskReadLine} fill="none" stroke="#38bdf8" stroke-width="2" />
          <path d={diskWriteLine} fill="none" stroke="#fbbf24" stroke-width="2" />
        </svg>
        <div class="flex justify-between text-[10px] text-zinc-500 px-1 pt-1">
          <span>-{HISTORY_LEN * 1.5}s</span>
          <span>Peak: {diskMax.toFixed(0)} KB/s</span>
          <span>Now</span>
        </div>
      </div>
    </div>
  </div>
</section>
