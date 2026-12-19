<script>
  import { onMount } from 'svelte';
  import { post } from './helper.js';

  let containers = [];
  let loading = true;
  let error = '';
  let searchQuery = '';

  let actionLoading = false;
  let selectedLogContainer = null;
  let logsContent = '';
  let logsLoading = false;

  const connId = new URLSearchParams(location.search).get('id');

  function fetchContainers() {
    loading = true;
    error = '';
    post('/containers', { id: connId }, (res) => {
      loading = false;
      if (res === 'error' || !Array.isArray(res)) {
        error = 'Failed to fetch Docker containers.';
        containers = [];
        return;
      }
      containers = res;
    });
  }

  onMount(fetchContainers);

  const actionEndpoints = {
    start: '/startContainer',
    stop: '/stopContainer',
    restart: '/restartContainer',
  };

  function handleAction(action, container) {
    const endpoint = actionEndpoints[action];
    if (!endpoint || actionLoading) return;

    actionLoading = true;
    post(endpoint, { id: connId, containerId: container.ID }, (res) => {
      actionLoading = false;
      if (res === 'error') {
        error = `Failed to ${action} container ${container.Names}.`;
        return;
      }
      fetchContainers();
    });
  }

  function openLogs(container) {
    selectedLogContainer = container;
    logsContent = '';
    logsLoading = true;

    post('/logsContainer', { id: connId, containerId: container.ID, tail: 100 }, (res) => {
      logsLoading = false;
      if (res === 'error') {
        logsContent = 'Failed to fetch container logs.';
        return;
      }
      logsContent = typeof res === 'string' ? res : JSON.stringify(res, null, 2);
    });
  }

  function isRunning(state = '') {
    return state.toLowerCase() === 'running';
  }

  $: filteredContainers = containers
    .filter((c) => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.Names.toLowerCase().includes(q) || c.Image.toLowerCase().includes(q)
      );
    })
    .slice()
    .sort((a, b) => Number(isRunning(b.State)) - Number(isRunning(a.State)));

  $: runningCount = containers.filter((c) => isRunning(c.State)).length;
</script>

<div class="space-y-4">
  <!-- Header & Search -->
  <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-4 sm:p-5 space-y-4">
    <div class="flex items-center justify-between gap-4 pb-4 border-b border-zinc-800">
      <div>
        <div class="flex items-center gap-2.5">
          <h2 class="font-mono text-sm font-semibold uppercase tracking-wider text-cyan-300">
            Docker Containers
          </h2>
          <span class="font-mono text-xs px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
            {runningCount} / {containers.length} running
          </span>
        </div>
        <p class="font-mono text-xs text-zinc-500 mt-1">
          Manage container lifecycle and inspect logs
        </p>
      </div>
    </div>

    <input
      type="text"
      bind:value={searchQuery}
      placeholder="Filter by name or image..."
      class="w-full bg-zinc-900/90 border border-zinc-800 focus:border-cyan-500/50 focus:outline-none rounded px-3 py-2 font-mono text-xs text-zinc-200 placeholder-zinc-500"
    />
  </div>

  <!-- Content States -->
  {#if loading && containers.length === 0}
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-8 text-center font-mono text-xs text-zinc-400">
      Loading containers...
    </div>
  {:else if error}
    <div class="bg-red-950/30 border border-red-500/40 rounded-lg p-5 font-mono text-xs text-red-300">
      {error}
    </div>
  {:else if filteredContainers.length === 0}
    <div class="bg-zinc-950/90 border border-zinc-800 rounded-lg p-8 text-center font-mono text-xs text-zinc-500">
      No containers found.
    </div>
  {:else}
    <!-- Container Cards List -->
    <div class="grid grid-cols-1 gap-3">
      {#each filteredContainers as container (container.ID)}
        {@const running = isRunning(container.State)}
        <div class="bg-zinc-950/90 border border-zinc-800 hover:border-zinc-700 rounded-lg p-4 transition-colors">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <!-- Left: Container Info -->
            <div class="min-w-0 space-y-2">
              <div class="flex items-center gap-2.5 flex-wrap">
                <span
                  class="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider px-2 py-0.5 rounded border {running
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-700'}"
                >
                  <span class="w-1.5 h-1.5 rounded-full {running ? 'bg-emerald-400' : 'bg-zinc-500'}"></span>
                  {container.State || 'unknown'}
                </span>

                <span class="font-mono text-sm font-bold text-white truncate">
                  {container.Names}
                </span>

                <span class="font-mono text-xs text-zinc-500">
                  #{container.ID?.slice(0, 12)}
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs text-zinc-400">
                <div class="truncate">
                  <span class="text-zinc-500">Image:</span>
                  <span class="text-zinc-200">{container.Image || '-'}</span>
                </div>
                <div class="truncate">
                  <span class="text-zinc-500">Status:</span>
                  <span class="text-zinc-300">{container.Status || '-'}</span>
                </div>
              </div>
            </div>

            <!-- Right: Action Buttons -->
            <div class="flex items-center gap-2 flex-wrap shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-zinc-800/80">
              <button
                type="button"
                on:click={() => handleAction('start', container)}
                disabled={running || actionLoading}
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded font-mono text-xs uppercase tracking-wider border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
              >
                <span>▶</span>
                <span>Start</span>
              </button>

              <button
                type="button"
                on:click={() => handleAction('stop', container)}
                disabled={!running || actionLoading}
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded font-mono text-xs uppercase tracking-wider border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed bg-red-500/10 hover:bg-red-500/20 text-red-300 border-red-500/30"
              >
                <span>■</span>
                <span>Stop</span>
              </button>

              <button
                type="button"
                on:click={() => handleAction('restart', container)}
                disabled={actionLoading}
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded font-mono text-xs uppercase tracking-wider border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30"
              >
                <span>↻</span>
                <span>Restart</span>
              </button>

              <button
                type="button"
                on:click={() => openLogs(container)}
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded font-mono text-xs uppercase tracking-wider border transition-colors cursor-pointer bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30"
              >
                <span>≡</span>
                <span>Logs</span>
              </button>
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<!-- Logs Viewer Modal -->
{#if selectedLogContainer}
  <div
    class="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
    on:click|self={() => (selectedLogContainer = null)}
    role="dialog"
    aria-modal="true"
  >
    <div class="w-full max-w-3xl bg-[#0b0b0e] border border-zinc-800 rounded-lg overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">
      <div class="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-4 bg-zinc-950">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
          <h3 class="font-mono text-xs sm:text-sm font-bold uppercase tracking-wider text-white truncate">
            Logs: {selectedLogContainer.Names}
          </h3>
          <span class="font-mono text-xs text-zinc-500">
            ({selectedLogContainer.ID?.slice(0, 12)})
          </span>
        </div>

        <button
          type="button"
          on:click={() => (selectedLogContainer = null)}
          class="font-mono text-xs text-zinc-400 hover:text-white px-2 py-1 rounded border border-zinc-800 hover:border-zinc-700 cursor-pointer"
        >
          Close ✕
        </button>
      </div>

      <div class="p-4 overflow-y-auto flex-1 bg-[#070709] font-mono text-xs text-zinc-300 space-y-1">
        {#if logsLoading}
          <p class="text-zinc-400">Loading logs...</p>
        {:else}
          <pre class="whitespace-pre-wrap break-all text-zinc-200">{logsContent || '(No logs returned)'}</pre>
        {/if}
      </div>
    </div>
  </div>
{/if}
