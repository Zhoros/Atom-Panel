<script>
  import { onMount } from 'svelte';
  import { post, startPing } from './helper.js';
  import SystemMetrics from './systemMetrics.svelte';
  import Processes from './processes.svelte';
  import Terminal from './terminal.svelte';
  import Docker from './docker.svelte';
  import Logs from './logs.svelte';
  import File from './file.svelte';

  let name = '';
  let username = '';
  let host = '';

  const menus = ['system metrics', 'file', 'terminal', 'processes', 'docker', 'logs'];

  let activeMenu = 'system metrics';
  let sidebarOpen = false;

  $: statusText = `${username}@${host}`;

  function selectMenu(menu) {
    activeMenu = menu;
    sidebarOpen = false;
  }

  //make sure that user is still within active session
  onMount(() => {
    const id = new URLSearchParams(location.search).get('id');
    post('/info', { id }, (res) => {
      ({ name, username, host } = res);
    });
    startPing();
  });
</script>

<div class="h-full bg-[#070709] text-zinc-100 selection:bg-cyan-500/30 selection:text-cyan-200 relative flex">
  <div
    class="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,#18181b_1px,transparent_1px),linear-gradient(to_bottom,#18181b_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_60%,transparent_100%)] opacity-45"
    aria-hidden="true"
  ></div>

  {#if sidebarOpen}
    <div
      class="fixed inset-0 z-30 bg-black/75 backdrop-blur-xs lg:hidden"
      on:click={() => (sidebarOpen = false)}
      aria-hidden="true"
    ></div>
  {/if}

  <aside
    class="fixed lg:static inset-y-0 left-0 z-40 w-64 shrink-0 h-screen lg:h-full bg-[#0b0b0e]/95 lg:bg-zinc-950/90 backdrop-blur-md border-r border-zinc-800 flex flex-col justify-between overflow-hidden transition-transform duration-200 ease-out {sidebarOpen
      ? 'translate-x-0'
      : '-translate-x-full lg:translate-x-0'}"
  >
    <div class="min-h-0 flex-1 flex flex-col">
      <!-- Top host header -->
      <div class="px-4 py-4 border-b border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="w-1.5 h-4 bg-cyan-400 rounded-xs shrink-0"></span>
            <span class="font-mono text-sm font-bold uppercase tracking-wider text-white truncate">
              {name}
            </span>
          </div>
          <div class="mt-1 pl-3.5 font-mono text-xs text-zinc-400 truncate">
            <span class="text-emerald-400">{username}</span><span class="text-zinc-600">@</span><span>{host}</span>
          </div>
        </div>

        <button
          type="button"
          on:click={() => (sidebarOpen = false)}
          class="lg:hidden text-zinc-400 hover:text-zinc-200 font-mono text-sm px-2 py-1 rounded transition-colors cursor-pointer"
          aria-label="Close sidebar"
        >
          ✕
        </button>
      </div>

      <!-- Navigation -->
      <nav class="p-3 space-y-1 overflow-y-auto flex-1 cyber-scroll" aria-label="Server menus">
        {#each menus as menu}
          {@const isActive = activeMenu === menu}
          <button
            type="button"
            on:click={() => selectMenu(menu)}
            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-md font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer text-left {isActive
              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/80 border border-transparent'}"
          >
            <svg
              class="w-4 h-4 shrink-0 {isActive ? 'text-cyan-400' : 'text-zinc-500'}"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              {#if menu === 'system metrics'}
                <path d="M3 12h4l3-7 4 14 3-7h4" />
              {:else if menu === 'file'}
                <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
              {:else if menu === 'terminal'}
                <path d="M4 17l6-6-6-6M12 19h8" />
              {:else if menu === 'processes'}
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 15h3M1 9h3M1 15h3" />
              {:else if menu === 'docker'}
                <path d="M3 13h18c0 4.5-3.2 7-8.5 7S4 17.5 3 13z" />
                <path d="M6 10h3v3H6zM10 10h3v3h-3zM14 10h3v3h-3zM10 7h3v3h-3z" />
                <path d="M21 12c1.2-.4 1.8-1.2 1.8-2-.7.1-1.3.4-1.8 1z" />
              {:else if menu === 'logs'}
                <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
              {/if}
            </svg>
            <span class="truncate">{menu}</span>
          </button>
        {/each}
      </nav>
    </div>

    <div class="p-3 border-t border-zinc-800 shrink-0">
      <button
        type="button"
        on:click={() => close()}
        class="w-full flex items-center justify-center gap-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 font-mono text-xs uppercase tracking-wider px-3 py-2 rounded transition-colors cursor-pointer"
      >
        <span>&larr;</span>
        <span>Back to Hosts</span>
      </button>
    </div>
  </aside>

  <!-- Menu content area -->
  <div class="relative flex-1 min-w-0 flex flex-col lg:min-h-0">
    <header class="sticky top-0 z-20 h-14 shrink-0 px-4 sm:px-6 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-md flex items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <button
          type="button"
          on:click={() => (sidebarOpen = true)}
          class="lg:hidden inline-flex items-center justify-center p-2 rounded border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors cursor-pointer"
          aria-label="Open menu"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <h1 class="font-mono text-sm sm:text-base font-bold uppercase tracking-wider text-white truncate">
          {activeMenu}
        </h1>
      </div>

      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
        <span class="font-mono text-xs text-zinc-400 truncate max-w-[18rem]">{statusText}</span>
      </div>
    </header>

    <main class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 cyber-scroll">
      <div class="max-w-7xl w-full mx-auto">
        {#if activeMenu === 'system metrics'}
          <SystemMetrics />
        {:else if activeMenu === 'file'}
          <File />
        {:else if activeMenu === 'terminal'}
          <Terminal />
        {:else if activeMenu === 'processes'}
          <Processes />
        {:else if activeMenu === 'docker'}
          <Docker />
        {:else if activeMenu === 'logs'}
          <Logs />
        {/if}
      </div>
    </main>
  </div>
</div>

<!-- A bit messy to put here, but whatever -->
<style>
.cyber-scroll {
  scrollbar-width: thin;
  scrollbar-color: #27272a #09090b;
}

  .cyber-scroll::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  .cyber-scroll::-webkit-scrollbar-track {
    background: #09090b;
    border-left: 1px solid #18181b;
  }

  .cyber-scroll::-webkit-scrollbar-thumb {
    background-color: #27272a;
    border-radius: 2px;
    border: 2px solid #09090b;
  }

  .cyber-scroll::-webkit-scrollbar-corner {
    background: #09090b;
  }
</style>
