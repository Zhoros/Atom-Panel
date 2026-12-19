<script>
  import { onMount, onDestroy } from 'svelte';
  import { post } from './helper.js';

  const REFRESH_INTERVAL_MS = 2000;
  const connId = new URLSearchParams(location.search).get('id');

  let processes = [];
  let loading = true;
  let refreshing = false;
  let error = '';
  let lastUpdated = null;

  let search = '';
  let sortBy = 'cpu'; // 'cpu' | 'mem' | 'rssKb' | 'start' | 'args'
  let sortDir = 'desc'; // 'asc' | 'desc'
  let timer = null;
  let mounted = false;

  let pendingKill = null;
  let killing = false;

  function normalizeProcess(item) {
    return {
      pid: String(item.pid),
      cpu: Number(item.cpu),
      mem: Number(item.mem),
      rssKb: Number(item.rssKb),
      start: Number(item.start),
      args: String(item.args)
    };
  }

  function fetchProcesses(isInitial = false) {
    if (!connId) {
      error = 'Missing connection ID in URL.';
      loading = false;
      return;
    }

    if (isInitial) {
      loading = true;
    } else {
      refreshing = true;
    }
    error = '';

    post('/processes', { id: connId }, (res) => {
      loading = false;
      refreshing = false;
      processes = res.map(normalizeProcess);
      lastUpdated = new Date();
    });
  }

  function confirmKill(proc) {
    pendingKill = proc;
  }

  function cancelKill() {
    if (!killing) pendingKill = null;
  }

  function executeKill() {
    if (!pendingKill || killing) return;
    killing = true;
    const targetPid = pendingKill.pid;

    post('/killProcess', { id: connId, pid: targetPid }, () => {
      killing = false;
      pendingKill = null;
      fetchProcesses(false);
    });
  }

  function startTimer() {
    stopTimer();
    if (!connId || !mounted) return;
    timer = setInterval(() => {
      fetchProcesses(false);
    }, REFRESH_INTERVAL_MS);
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function toggleSort(column) {
    if (sortBy === column) {
      sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = column;
      sortDir = column === 'args' ? 'asc' : 'desc';
    }
  }

  function formatMemory(kb) {
    const num = Number(kb) || 0;
    if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(2)} GB`;
    if (num >= 1024) return `${(num / 1024).toFixed(1)} MB`;
    return `${num} KB`;
  }

  function formatStartTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts * 1000);
    if (Number.isNaN(d.getTime())) return '—';

    const timeStr = d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    if (sameDay) return timeStr;

    const dateStr = d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });

    return `${dateStr} ${timeStr}`;
  }

  function formatUptime(startTs) {
    if (!startTs) return '—';
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - startTs);
    const days = Math.floor(diff / 86400);
    const hours = Math.floor((diff % 86400) / 3600);
    const mins = Math.floor((diff % 3600) / 60);
    const secs = diff % 60;

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }

  $: filteredProcesses = (() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? processes.filter((p) => p.args.toLowerCase().includes(q))
      : [...processes];

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'args') {
        cmp = a.args.localeCompare(b.args);
      } else {
        cmp = (a[sortBy] ?? 0) - (b[sortBy] ?? 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  })();

  $: totalCpu = processes.reduce((sum, p) => sum + (Number(p.cpu) || 0), 0);
  $: totalMemPercent = processes.reduce((sum, p) => sum + (Number(p.mem) || 0), 0);
  $: totalRssKb = processes.reduce((sum, p) => sum + (Number(p.rssKb) || 0), 0);

  onMount(() => {
    mounted = true;
    fetchProcesses(true);
    startTimer();
  });

  onDestroy(() => {
    mounted = false;
    stopTimer();
  });
</script>

<div class="space-y-3">
  <!-- Compact Summary Strip -->
  <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 font-mono text-xs">
    <div class="flex items-center gap-1.5">
      <span class="text-[11px] uppercase tracking-wider text-zinc-500">Procs</span>
      <span class="font-bold text-white">
        {filteredProcesses.length}{#if filteredProcesses.length !== processes.length}<span class="font-normal text-zinc-500">/{processes.length}</span>{/if}
      </span>
    </div>

    <div class="flex items-center gap-1.5">
      <span class="text-[11px] uppercase tracking-wider text-zinc-500">CPU</span>
      <span class="font-bold text-cyan-300">{totalCpu.toFixed(1)}%</span>
    </div>

    <div class="flex items-center gap-1.5">
      <span class="text-[11px] uppercase tracking-wider text-zinc-500">MEM</span>
      <span class="font-bold text-emerald-300">{totalMemPercent.toFixed(1)}%</span>
    </div>

    <div class="flex items-center gap-1.5">
      <span class="text-[11px] uppercase tracking-wider text-zinc-500">RSS</span>
      <span class="font-bold text-zinc-100">{formatMemory(totalRssKb)}</span>
    </div>
  </div>

  <!-- Sticky Controls Toolbar -->
  <div class="sticky top-0 z-20 bg-zinc-950/95 backdrop-blur-sm border border-zinc-800 rounded-lg p-2.5 sm:p-3 flex flex-col gap-2 shadow-sm">
    <div class="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
      <!-- Search Input -->
      <div class="relative flex-1 min-w-0">
        <input
          type="text"
          bind:value={search}
          placeholder="Filter PID, command, or args..."
          class="w-full bg-zinc-900/90 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-md px-2.5 py-1.5 pr-7 font-mono text-xs text-zinc-100 placeholder:text-zinc-500"
        />
        {#if search}
          <button
            type="button"
            on:click={() => (search = '')}
            class="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 font-mono text-xs px-1 cursor-pointer"
            aria-label="Clear filter"
          >
            ✕
          </button>
        {/if}
      </div>

      <!-- Refresh Control -->
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          on:click={() => fetchProcesses(false)}
          disabled={loading || refreshing}
          class="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 hover:border-cyan-500/40 disabled:opacity-50 font-mono text-[11px] uppercase tracking-wider text-zinc-200 transition-colors cursor-pointer"
        >
          <span class={refreshing ? 'animate-spin' : ''}>↻</span>
          <span>{refreshing ? 'Syncing' : 'Refresh'}</span>
        </button>
      </div>
    </div>

    <!-- Mobile Sort Selector + Status Row -->
    <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/80 font-mono text-[11px] text-zinc-500">
      <div class="flex items-center gap-1.5 md:hidden">
        <span class="uppercase tracking-wider text-zinc-500">Sort:</span>
        <select
          bind:value={sortBy}
          aria-label="Sort processes by"
          class="bg-zinc-900 border border-zinc-800 rounded px-1.5 py-0.5 text-[11px] text-zinc-200 focus:outline-none"
        >
          <option value="cpu">CPU %</option>
          <option value="mem">MEM %</option>
          <option value="rssKb">RSS</option>
          <option value="start">Started</option>
          <option value="args">Command</option>
        </select>
        <button
          type="button"
          on:click={() => (sortDir = sortDir === 'asc' ? 'desc' : 'asc')}
          class="px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-900 text-zinc-300 cursor-pointer"
        >
          {sortDir === 'asc' ? '↑ Asc' : '↓ Desc'}
        </button>
      </div>

      <div class="ml-auto flex items-center gap-2">
        <span class="inline-flex items-center gap-1.5 text-cyan-300/90">
          <span class="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
          <span>Live (2s)</span>
        </span>
        <span>•</span>
        {#if lastUpdated}
          <span>Updated {lastUpdated.toLocaleTimeString('en-GB', { hour12: false })}</span>
        {:else}
          <span>Waiting for data...</span>
        {/if}
      </div>
    </div>
  </div>

  <!-- Error / Loading / Empty States -->
  {#if error}
    <div class="bg-red-950/40 border border-red-500/40 rounded-lg p-4 font-mono text-xs text-red-300 flex items-center justify-between gap-3">
      <span>{error}</span>
      <button
        type="button"
        on:click={() => fetchProcesses(false)}
        class="px-2.5 py-1 rounded bg-red-900/50 hover:bg-red-900 border border-red-500/40 text-red-200 uppercase tracking-wider cursor-pointer shrink-0"
      >
        Retry
      </button>
    </div>
  {:else if loading && processes.length === 0}
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-8 text-center font-mono text-xs text-zinc-400">
      Loading processes...
    </div>
  {:else if filteredProcesses.length === 0}
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-8 text-center font-mono text-xs text-zinc-400">
      No matching processes found.
    </div>
  {:else}
    <!-- Mobile Card View (< md) -->
    <div class="space-y-2.5 md:hidden">
      {#each filteredProcesses as proc, idx (proc.pid + '-' + proc.start + '-' + idx)}
        <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-3.5 space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="font-mono text-xs text-zinc-100 break-all leading-relaxed bg-zinc-900/70 border border-zinc-800/80 rounded p-2 flex-1">
              <span class="text-zinc-500 mr-1.5">[{proc.pid}]</span>{proc.args}
            </div>
            <button
              type="button"
              on:click={() => confirmKill(proc)}
              class="px-2.5 py-1.5 rounded border border-red-500/40 bg-red-950/50 hover:bg-red-900/70 text-red-300 font-mono text-[11px] uppercase tracking-wider shrink-0 cursor-pointer"
            >
              Kill
            </button>
          </div>

          <div class="grid grid-cols-3 gap-2 font-mono text-xs">
            <div>
              <div class="text-[10px] uppercase text-zinc-500">CPU</div>
              <div class="text-cyan-300 font-semibold">{proc.cpu.toFixed(1)}%</div>
            </div>
            <div>
              <div class="text-[10px] uppercase text-zinc-500">MEM</div>
              <div class="text-emerald-300 font-semibold">{proc.mem.toFixed(1)}%</div>
            </div>
            <div>
              <div class="text-[10px] uppercase text-zinc-500">RSS</div>
              <div class="text-zinc-200">{formatMemory(proc.rssKb)}</div>
            </div>
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-zinc-800/70 font-mono text-[11px] text-zinc-400">
            <span>Start: {formatStartTime(proc.start)}</span>
            <span>Up: {formatUptime(proc.start)}</span>
          </div>
        </div>
      {/each}
    </div>

    <!-- Desktop Table View (>= md) -->
    <div class="hidden md:block bg-zinc-950/90 border border-zinc-800 rounded-lg overflow-hidden">
      <div class="overflow-x-auto cyber-scroll">
        <table class="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr class="border-b border-zinc-800 bg-zinc-900/70 text-[11px] uppercase tracking-wider text-zinc-400">
              <th class="py-2.5 px-3.5 w-24">
                <button type="button" on:click={() => toggleSort('cpu')} class="inline-flex items-center gap-1 hover:text-cyan-300 cursor-pointer">
                  <span>CPU %</span>
                  <span>{sortBy === 'cpu' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</span>
                </button>
              </th>
              <th class="py-2.5 px-3.5 w-24">
                <button type="button" on:click={() => toggleSort('mem')} class="inline-flex items-center gap-1 hover:text-cyan-300 cursor-pointer">
                  <span>MEM %</span>
                  <span>{sortBy === 'mem' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</span>
                </button>
              </th>
              <th class="py-2.5 px-3.5 w-28">
                <button type="button" on:click={() => toggleSort('rssKb')} class="inline-flex items-center gap-1 hover:text-cyan-300 cursor-pointer">
                  <span>RSS</span>
                  <span>{sortBy === 'rssKb' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</span>
                </button>
              </th>
              <th class="py-2.5 px-3.5 w-36">
                <button type="button" on:click={() => toggleSort('start')} class="inline-flex items-center gap-1 hover:text-cyan-300 cursor-pointer">
                  <span>Started</span>
                  <span>{sortBy === 'start' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</span>
                </button>
              </th>
              <th class="py-2.5 px-3.5 w-24 text-zinc-400">Uptime</th>
              <th class="py-2.5 px-3.5">
                <button type="button" on:click={() => toggleSort('args')} class="inline-flex items-center gap-1 hover:text-cyan-300 cursor-pointer">
                  <span>Command</span>
                  <span>{sortBy === 'args' ? (sortDir === 'asc' ? '↑' : '↓') : ''}</span>
                </button>
              </th>
              <th class="py-2.5 px-3.5 w-20 text-right">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-800/70">
            {#each filteredProcesses as proc, idx (proc.pid + '-' + proc.start + '-' + idx)}
              <tr class="hover:bg-zinc-900/60 transition-colors">
                <td class="py-2.5 px-3.5 text-cyan-300 font-semibold whitespace-nowrap">
                  {proc.cpu.toFixed(1)}%
                </td>
                <td class="py-2.5 px-3.5 text-emerald-300 font-semibold whitespace-nowrap">
                  {proc.mem.toFixed(1)}%
                </td>
                <td class="py-2.5 px-3.5 text-zinc-200 whitespace-nowrap" title="{proc.rssKb} KB">
                  {formatMemory(proc.rssKb)}
                </td>
                <td class="py-2.5 px-3.5 text-zinc-400 whitespace-nowrap" title="Unix TS: {proc.start}">
                  {formatStartTime(proc.start)}
                </td>
                <td class="py-2.5 px-3.5 text-zinc-400 whitespace-nowrap">
                  {formatUptime(proc.start)}
                </td>
                <td class="py-2.5 px-3.5 text-zinc-100 break-all">
                  {proc.args}
                </td>
                <td class="py-2.5 px-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    on:click={() => confirmKill(proc)}
                    class="px-2 py-1 rounded border border-red-500/40 bg-red-950/40 hover:bg-red-900/70 text-red-300 text-[11px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    Kill
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}

  <!-- Kill Confirmation Dialog -->
  {#if pendingKill}
    <div class="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-lg p-4 space-y-4 font-mono text-xs shadow-xl">
        <div class="space-y-1.5">
          <div class="text-sm font-bold text-red-300">Kill Process?</div>
          <p class="text-zinc-400">
            Terminate PID <span class="text-zinc-100 font-semibold">{pendingKill.pid}</span>?
          </p>
          <div class="bg-zinc-900 border border-zinc-800 rounded p-2 text-zinc-200 break-all">
            {pendingKill.args}
          </div>
        </div>

        <div class="flex justify-end gap-2">
          <button
            type="button"
            on:click={cancelKill}
            disabled={killing}
            class="px-3 py-1.5 rounded border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            on:click={executeKill}
            disabled={killing}
            class="px-3 py-1.5 rounded border border-red-500/50 bg-red-900/70 hover:bg-red-800 text-red-100 font-semibold disabled:opacity-50 cursor-pointer"
          >
            {killing ? 'Killing...' : 'Kill'}
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>
