<script>
  import { onMount } from 'svelte';
  import { post } from './helper.js';

  const connId = new URLSearchParams(location.search).get('id');

  const FACILITY_LABELS = {
    0: 'kern',
    1: 'user',
    2: 'mail',
    3: 'daemon',
    4: 'auth',
    5: 'syslog',
    6: 'lpr',
    7: 'news',
    8: 'uucp',
    9: 'cron',
    10: 'authpriv',
    11: 'ftp',
    12: 'ntp',
    13: 'audit',
    14: 'alert',
    15: 'clock',
    16: 'local0',
    17: 'local1',
    18: 'local2',
    19: 'local3',
    20: 'local4',
    21: 'local5',
    22: 'local6',
    23: 'local7'
  };

  const PRIORITY_LABELS = {
    0: 'emergency',
    1: 'alert',
    2: 'critical',
    3: 'error',
    4: 'warning',
    5: 'notification',
    6: 'info',
    7: 'debug'
  };

  let keySeq = 0;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getTodayDate() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function formatTimeHHMM(d) {
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function getLastHourRange() {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    return {
      timeFrom: formatTimeHHMM(oneHourAgo),
      timeTo: formatTimeHHMM(now)
    };
  }

  const initialRange = getLastHourRange();

  let logs = [];
  let loading = true;
  let searching = false;
  let error = '';

  let search = '';
  let facilityFilter = 'all';
  let sortBy = 'time'; // 'time' | 'priority'
  let date = getTodayDate();
  let timeFrom = initialRange.timeFrom;
  let timeTo = initialRange.timeTo;

  function getSyslogLabel(facility) {
    if (facility === null || facility === undefined || Number.isNaN(Number(facility))) {
      return 'unknown';
    }
    const code = Number(facility);
    return FACILITY_LABELS[code] ?? `facility(${code})`;
  }

  function getPriorityLabel(priority) {
    if (priority === null || priority === undefined || Number.isNaN(Number(priority))) {
      return 'unknown';
    }
    const code = Number(priority);
    return PRIORITY_LABELS[code] ?? `prio(${code})`;
  }

  function getPriorityBadgeClass(priority) {
    const code = Number(priority);
    if (code >= 0 && code <= 2) {
      return 'border-red-500/50 bg-red-950/60 text-red-300';
    }
    if (code === 3 || code === 4) {
      return 'border-yellow-500/50 bg-yellow-950/50 text-yellow-300';
    }
    if (code === 5 || code === 6) {
      return 'border-blue-500/50 bg-blue-950/50 text-blue-300';
    }
    if (code === 7) {
      return 'border-zinc-300/40 bg-zinc-800/70 text-white';
    }
    return 'border-zinc-700 bg-zinc-900 text-zinc-400';
  }

  function parseTimestampMicros(ts) {
    if (!ts) return 0;
    const num = Number(ts);
    return Number.isFinite(num) ? num : 0;
  }

  function normalizeLog(item) {
    const tsMicros = parseTimestampMicros(item.realtimeTimestamp);
    const priority =
      item.priority !== null && item.priority !== undefined && !Number.isNaN(Number(item.priority))
        ? Number(item.priority)
        : null;
    const syslogFacility =
      item.syslogFacility !== null &&
      item.syslogFacility !== undefined &&
      !Number.isNaN(Number(item.syslogFacility))
        ? Number(item.syslogFacility)
        : null;
    const pid =
      item.pid !== null && item.pid !== undefined && !Number.isNaN(Number(item.pid))
        ? Number(item.pid)
        : null;

    keySeq += 1;

    return {
      _key: `log-${keySeq}`,
      realtimeTimestamp: item.realtimeTimestamp ?? null,
      tsMicros,
      systemdUnit: item.systemdUnit ?? null,
      priority,
      priorityLabel: getPriorityLabel(priority),
      syslogFacility,
      syslogLabel: getSyslogLabel(syslogFacility),
      pid,
      message: item.message !== null && item.message !== undefined ? String(item.message) : ''
    };
  }

  function fetchLogs(isInitial = false) {
    if (!connId) {
      error = 'Missing connection ID in URL.';
      loading = false;
      return;
    }

    if (isInitial) {
      loading = true;
    } else {
      searching = true;
    }
    error = '';

    post('/logs', { id: connId, date, timeFrom, timeTo }, (res) => {
      loading = false;
      searching = false;

      if (!Array.isArray(res)) {
        error = 'Failed to load journal logs.';
        return;
      }

      logs = res.map(normalizeLog);
    });
  }

  function setSort(column) {
    sortBy = column;
  }

  function formatTimestamp(tsMicros) {
    if (!tsMicros) return '—';
    const ms = Math.floor(tsMicros / 1000);
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '—';

    const dateStr = d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short'
    });
    const timeStr = d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const millis = String(d.getMilliseconds()).padStart(3, '0');

    return `${dateStr} ${timeStr}.${millis}`;
  }

  $: facilityOptions = (() => {
    const present = new Set();
    for (const entry of logs) {
      if (entry.syslogFacility !== null) {
        present.add(entry.syslogFacility);
      }
    }
    for (const key of Object.keys(FACILITY_LABELS)) {
      present.add(Number(key));
    }
    return Array.from(present)
      .sort((a, b) => a - b)
      .map((code) => ({
        value: String(code),
        code,
        label: getSyslogLabel(code)
      }));
  })();

  $: filteredLogs = (() => {
    const q = search.trim().toLowerCase();

    const list = logs.filter((entry) => {
      if (facilityFilter !== 'all') {
        if (String(entry.syslogFacility) !== facilityFilter) {
          return false;
        }
      }

      if (!q) return true;

      const haystack = [
        entry.message,
        entry.systemdUnit || '',
        entry.syslogLabel,
        entry.priorityLabel,
        entry.pid !== null ? String(entry.pid) : ''
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

    list.sort((a, b) => {
      if (sortBy === 'priority') {
        const pa = a.priority ?? Number.POSITIVE_INFINITY;
        const pb = b.priority ?? Number.POSITIVE_INFINITY;
        if (pa !== pb) return pa - pb;
        return a.tsMicros - b.tsMicros;
      }

      if (a.tsMicros !== b.tsMicros) return a.tsMicros - b.tsMicros;
      const pa = a.priority ?? Number.POSITIVE_INFINITY;
      const pb = b.priority ?? Number.POSITIVE_INFINITY;
      return pa - pb;
    });

    return list;
  })();

  $: errorCount = logs.filter((e) => e.priority !== null && e.priority <= 3).length;
  $: warningCount = logs.filter((e) => e.priority === 4).length;

  onMount(() => {
    fetchLogs(true);
  });
</script>

<div class="space-y-3 font-mono">
  <!-- Compact Summary Strip -->
  <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg px-3 py-2 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
    <div class="flex items-center gap-1.5">
      <span class="text-[11px] uppercase tracking-wider text-zinc-500">Entries</span>
      <span class="font-bold text-white">
        {filteredLogs.length}{#if filteredLogs.length !== logs.length}<span class="font-normal text-zinc-500">/{logs.length}</span>{/if}
      </span>
    </div>

    <div class="flex items-center gap-1.5">
      <span class="text-[11px] uppercase tracking-wider text-zinc-500">Err / Crit</span>
      <span class="font-bold text-red-300">{errorCount}</span>
    </div>

    <div class="flex items-center gap-1.5">
      <span class="text-[11px] uppercase tracking-wider text-zinc-500">Warnings</span>
      <span class="font-bold text-amber-300">{warningCount}</span>
    </div>
  </div>

  <!-- Sticky Controls Toolbar -->
  <div class="sticky top-0 z-20 bg-zinc-950/95 backdrop-blur-sm border border-zinc-800 rounded-lg p-2.5 sm:p-3 flex flex-col gap-2 shadow-sm">
    <!-- Row 1: Search -->
    <div class="relative w-full min-w-0">
      <input
        type="text"
        bind:value={search}
        placeholder="Filter message, unit, PID, syslog, or priority..."
        class="w-full bg-zinc-900/90 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-md px-2.5 py-1.5 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500"
      />
      {#if search}
        <button
          type="button"
          on:click={() => (search = '')}
          class="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 text-xs px-1 cursor-pointer"
          aria-label="Clear filter"
        >
          ✕
        </button>
      {/if}
    </div>

    <!-- Row 2: Date + Time From / Time To + Filters + Search Button -->
    <div class="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
      <label class="col-span-2 sm:col-span-auto inline-flex items-center justify-between sm:justify-start gap-1.5 text-[11px] text-zinc-400">
        <span class="uppercase tracking-wider text-zinc-500">Date</span>
        <input
          type="date"
          bind:value={date}
          aria-label="Log date"
          class="bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-md px-2 py-1 text-xs text-zinc-200 cursor-pointer"
        />
      </label>

      <label class="inline-flex items-center justify-between sm:justify-start gap-1.5 text-[11px] text-zinc-400">
        <span class="uppercase tracking-wider text-zinc-500">From</span>
        <input
          type="time"
          bind:value={timeFrom}
          aria-label="Time from"
          class="w-full sm:w-auto bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-md px-2 py-1 text-xs text-zinc-200 cursor-pointer"
        />
      </label>

      <label class="inline-flex items-center justify-between sm:justify-start gap-1.5 text-[11px] text-zinc-400">
        <span class="uppercase tracking-wider text-zinc-500">To</span>
        <input
          type="time"
          bind:value={timeTo}
          aria-label="Time to"
          class="w-full sm:w-auto bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-md px-2 py-1 text-xs text-zinc-200 cursor-pointer"
        />
      </label>

      <label class="inline-flex items-center justify-between sm:justify-start gap-1.5 text-[11px] text-zinc-400">
        <span class="uppercase tracking-wider text-zinc-500">Syslog</span>
        <select
          bind:value={facilityFilter}
          aria-label="Filter by syslog facility"
          class="w-full sm:w-auto bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-md px-2 py-1.5 text-xs text-zinc-200 cursor-pointer"
        >
          <option value="all">All facilities</option>
          {#each facilityOptions as fac (fac.value)}
            <option value={fac.value}>{fac.label} ({fac.code})</option>
          {/each}
        </select>
      </label>

      <label class="inline-flex items-center justify-between sm:justify-start gap-1.5 text-[11px] text-zinc-400">
        <span class="uppercase tracking-wider text-zinc-500">Sort</span>
        <select
          bind:value={sortBy}
          aria-label="Sort logs by"
          class="w-full sm:w-auto bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none rounded-md px-2 py-1.5 text-xs text-zinc-200 cursor-pointer"
        >
          <option value="time">Time ↑</option>
          <option value="priority">Priority ↑</option>
        </select>
      </label>

      <button
        type="button"
        on:click={() => fetchLogs(false)}
        disabled={loading || searching}
        class="col-span-2 sm:col-span-auto inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 hover:border-cyan-500/40 disabled:opacity-50 text-[11px] uppercase tracking-wider text-zinc-200 transition-colors cursor-pointer"
      >
        <span class={searching ? 'animate-spin' : ''}>⌕</span>
        <span>{searching ? 'Searching' : 'Search'}</span>
      </button>
    </div>
  </div>

  <!-- Error / Loading / Empty States -->
  {#if error}
    <div class="bg-red-950/40 border border-red-500/40 rounded-lg p-4 text-xs text-red-300 flex items-center justify-between gap-3">
      <span>{error}</span>
      <button
        type="button"
        on:click={() => fetchLogs(false)}
        class="px-2.5 py-1 rounded bg-red-900/50 hover:bg-red-900 border border-red-500/40 text-red-200 uppercase tracking-wider cursor-pointer shrink-0"
      >
        Retry
      </button>
    </div>
  {:else if loading && logs.length === 0}
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-8 text-center text-xs text-zinc-400">
      Loading system logs...
    </div>
  {:else if filteredLogs.length === 0}
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-8 text-center text-xs text-zinc-400">
      No matching log entries found.
    </div>
  {:else}
    <!-- Mobile Card View (< md) -->
    <div class="space-y-2.5 md:hidden">
      {#each filteredLogs as entry (entry._key)}
        <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-3.5 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded border font-semibold uppercase tracking-wider {getPriorityBadgeClass(entry.priority)}">
                {entry.priorityLabel}
              </span>
              <span class="px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-950/30 text-cyan-300">
                {entry.syslogLabel}
              </span>
            </div>
            <span class="text-zinc-400">{formatTimestamp(entry.tsMicros)}</span>
          </div>

          <div class="font-mono text-xs text-zinc-100 break-all leading-relaxed bg-zinc-900/70 border border-zinc-800/80 rounded p-2">
            {entry.message || '—'}
          </div>

          <div class="flex items-center justify-between pt-1.5 border-t border-zinc-800/70 text-[11px] text-zinc-400">
            <span class="truncate">{entry.systemdUnit || 'no-unit'}</span>
            <span class="shrink-0">PID: {entry.pid ?? '—'}</span>
          </div>
        </div>
      {/each}
    </div>

    <!-- Desktop Table View (>= md) -->
    <div class="hidden md:block bg-zinc-950/90 border border-zinc-800 rounded-lg overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-zinc-800 bg-zinc-900/70 text-[11px] uppercase tracking-wider text-zinc-400">
              <th class="py-2.5 px-3.5 w-44">
                <button
                  type="button"
                  on:click={() => setSort('time')}
                  class="inline-flex items-center gap-1 hover:text-cyan-300 cursor-pointer"
                >
                  <span>Time</span>
                  <span>{sortBy === 'time' ? '↑' : ''}</span>
                </button>
              </th>
              <th class="py-2.5 px-3.5 w-32">
                <button
                  type="button"
                  on:click={() => setSort('priority')}
                  class="inline-flex items-center gap-1 hover:text-cyan-300 cursor-pointer"
                >
                  <span>Priority</span>
                  <span>{sortBy === 'priority' ? '↑' : ''}</span>
                </button>
              </th>
              <th class="py-2.5 px-3.5 w-36">Syslog</th>
              <th class="py-2.5 px-3.5 w-44">Unit / PID</th>
              <th class="py-2.5 px-3.5">Message</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-800/70">
            {#each filteredLogs as entry (entry._key)}
              <tr class="hover:bg-zinc-900/60 transition-colors align-top">
                <td class="py-2.5 px-3.5 text-zinc-400 whitespace-nowrap" title="Timestamp (µs): {entry.realtimeTimestamp ?? '—'}">
                  {formatTimestamp(entry.tsMicros)}
                </td>
                <td class="py-2.5 px-3.5 whitespace-nowrap">
                  <span
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold uppercase tracking-wider {getPriorityBadgeClass(entry.priority)}"
                    title="Priority code: {entry.priority ?? '—'}"
                  >
                    {entry.priorityLabel}
                  </span>
                </td>
                <td class="py-2.5 px-3.5 whitespace-nowrap">
                  <span
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-950/30 text-cyan-300 text-[11px]"
                    title="Syslog facility code: {entry.syslogFacility ?? '—'}"
                  >
                    {entry.syslogLabel}
                  </span>
                </td>
                <td class="py-2.5 px-3.5 text-zinc-400 whitespace-nowrap">
                  <div class="text-zinc-200 truncate max-w-[11rem]" title={entry.systemdUnit || ''}>
                    {entry.systemdUnit || '—'}
                  </div>
                  <div class="text-[11px] text-zinc-500">
                    PID: {entry.pid ?? '—'}
                  </div>
                </td>
                <td class="py-2.5 px-3.5 text-zinc-100 break-all leading-relaxed">
                  {entry.message || '—'}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</div>
