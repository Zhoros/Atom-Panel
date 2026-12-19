<script>
  import { onMount } from 'svelte';
  import { post } from './helper.js'

  const STORAGE_KEY = 'servers';

  let servers = [];
  let loaded = false;

  onMount(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        servers = Array.isArray(parsed)
          ? parsed.map(({ connecting, ...rest }) => ({ ...rest, connecting: false }))
          : [];
      } catch {
        servers = [];
      }
    }
    loaded = true;
  });

  $: if (loaded && typeof localStorage !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(servers));
  }

  let showModal = false;
  let mode = 'add';
  let editIndex = null;

  let name = '';
  let host = '';
  let username = '';
  let password = '';
  let publicKey = '';

  let deleteIndex = null;

  let connectionError = false;

  function closeConnectionError() {
    connectionError = false;
  }

  function openAddModal() {
    mode = 'add';
    editIndex = null;
    name = '';
    host = '';
    username = '';
    password = '';
    publicKey = '';
    showModal = true;
  }

  function openEditModal(index) {
    const server = servers[index];
    if (!server) return;

    mode = 'edit';
    editIndex = index;
    name = server.name;
    host = server.host;
    username = server.username;
    password = server.password || '';
    publicKey = server.publicKey || '';
    showModal = true;
  }

  function closeModal() {
    showModal = false;
    editIndex = null;
  }

  function saveServer() {
    if (!name.trim() || !host.trim() || !username.trim()) return;

    const serverData = {
      name: name.trim(),
      host: host.trim(),
      username: username.trim(),
      password,
      publicKey: publicKey.trim(),
      connecting: false
    };

    if (mode === 'edit' && editIndex !== null) {
      servers = servers.map((s, i) => (i === editIndex ? serverData : s));
    } else {
      servers = [...servers, serverData];
    }

    closeModal();
  }

  function promptDelete(index) {
    deleteIndex = index;
  }

  function cancelDelete() {
    deleteIndex = null;
  }

  function confirmDelete() {
    if (deleteIndex === null) return;
    servers = servers.filter((_, i) => i !== deleteIndex);
    deleteIndex = null;
  }

  function openServer(server, index) {
    servers = servers.map((s, i) => (i === index ? { ...s, connecting: true } : s));
    // Handle open server
    post('/connect', server, (res) => {
      if (res != 'error') {
        servers = servers.map((s, i) => (i === index ? { ...s, connecting: false } : s));
        open(`dashboard.html?id=${res}`)
      } else {
        servers = servers.map((s, i) => (i === index ? { ...s, connecting: false } : s));
        connectionError = true;
      }
    })
  }
</script>

<div class="min-h-screen bg-[#070709] text-zinc-100 p-4 sm:p-6 lg:p-8 selection:bg-cyan-500/30 selection:text-cyan-200 relative overflow-hidden">
  <div
    class="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,#18181b_1px,transparent_1px),linear-gradient(to_bottom,#18181b_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_60%,transparent_100%)] opacity-45"
  ></div>

  <div class="relative max-w-7xl mx-auto">
    <header class="flex items-center justify-between pb-6 mb-8 border-b border-zinc-800">
      <h1 class="text-xl sm:text-2xl font-bold tracking-wider uppercase font-mono text-white">
        Hosts
      </h1>

      <button
        type="button"
        on:click={openAddModal}
        class="inline-flex items-center gap-2 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:border-cyan-400 text-xs sm:text-sm font-mono uppercase tracking-wider px-4 py-2 rounded-md transition-colors cursor-pointer"
      >
        <span class="text-cyan-400 font-bold text-base leading-none">+</span>
        Add server
      </button>
    </header>

    <main class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {#each servers as server, index}
        <div
          class="group bg-zinc-950/90 backdrop-blur-sm border border-zinc-800 hover:border-cyan-500/50 rounded-lg p-5 flex flex-col justify-between transition-colors duration-200"
        >
          <div>
            <div class="flex items-center gap-2.5 min-w-0 mb-4">
              <span class="w-1.5 h-4 bg-cyan-500/70 group-hover:bg-cyan-400 rounded-xs transition-colors shrink-0"></span>
              <h2 class="text-base font-semibold tracking-wide text-zinc-100 truncate">
                {server.name}
              </h2>
            </div>

            <div class="bg-zinc-950/90 border border-zinc-800 rounded px-3 py-2.5 font-mono text-xs sm:text-sm flex items-center overflow-x-auto">
              <span class="text-cyan-500 select-none pr-2">$</span>
              <span class="text-emerald-400">{server.username}</span><span class="text-zinc-600">@</span><span class="text-zinc-200">{server.host}</span>
            </div>
          </div>

          <div class="mt-5 flex items-center gap-2">
            <button
              type="button"
              on:click={() => promptDelete(index)}
              class="inline-flex items-center justify-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/30 hover:border-rose-500/50 text-xs font-mono uppercase tracking-wider px-3 py-2.5 rounded transition-colors cursor-pointer"
            >
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <span>Delete</span>
            </button>

            <button
              type="button"
              on:click={() => openEditModal(index)}
              class="inline-flex items-center justify-center gap-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 hover:text-amber-200 border border-amber-500/30 hover:border-amber-500/50 text-xs font-mono uppercase tracking-wider px-3 py-2.5 rounded transition-colors cursor-pointer"
            >
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              <span>Edit</span>
            </button>

            <button
              type="button"
              on:click={() => openServer(server, index)}
              disabled={server.connecting}
              class="flex-1 inline-flex items-center justify-center gap-2 bg-zinc-900 hover:bg-cyan-500/15 disabled:bg-zinc-950 disabled:text-zinc-500 disabled:border-zinc-800/60 disabled:opacity-60 disabled:cursor-not-allowed disabled:pointer-events-none text-zinc-200 hover:text-cyan-300 border border-zinc-800 hover:border-cyan-500/50 text-xs font-mono uppercase tracking-widest py-2.5 rounded transition-colors cursor-pointer"
            >
              <span>{server.connecting ? 'Connecting...' : 'Open'}</span>
              <span class="text-cyan-400 transition-transform group-hover:translate-x-0.5">&rarr;</span>
            </button>
          </div>
        </div>
      {/each}
    </main>
  </div>

  {#if showModal}
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="server-modal-title"
    >
      <div class="w-full max-w-lg bg-[#0b0b0e] border border-zinc-800 rounded-lg p-5 sm:p-6">
        <div class="flex items-center justify-between pb-4 mb-5 border-b border-zinc-800">
          <h2 id="server-modal-title" class="text-base sm:text-lg font-mono font-bold uppercase tracking-wider text-white">
            {mode === 'edit' ? 'Edit Server' : 'Add Server'}
          </h2>
          <button
            type="button"
            on:click={closeModal}
            class="text-zinc-400 hover:text-zinc-200 font-mono text-sm px-2 py-1 rounded transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form on:submit|preventDefault={saveServer} class="space-y-4">
          <div>
            <label for="server-name" class="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
              Server Name
            </label>
            <input
              id="server-name"
              type="text"
              bind:value={name}
              required
              placeholder="Production 01"
              class="w-full bg-zinc-950 border border-zinc-800 focus:border-cyan-400 focus:outline-none rounded px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 font-mono"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="server-host" class="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
                IP / Domain
              </label>
              <input
                id="server-host"
                type="text"
                bind:value={host}
                required
                placeholder="example.com"
                class="w-full bg-zinc-950 border border-zinc-800 focus:border-cyan-400 focus:outline-none rounded px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 font-mono"
              />
            </div>

            <div>
              <label for="server-user" class="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
                User
              </label>
              <input
                id="server-user"
                type="text"
                bind:value={username}
                required
                placeholder="root"
                class="w-full bg-zinc-950 border border-zinc-800 focus:border-cyan-400 focus:outline-none rounded px-3 py-2 text-sm text-emerald-400 placeholder:text-zinc-600 font-mono"
              />
            </div>
          </div>

          <div>
            <label for="server-password" class="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
              Password
            </label>
            <input
              id="server-password"
              type="password"
              bind:value={password}
              placeholder="••••••••••••"
              class="w-full bg-zinc-950 border border-zinc-800 focus:border-cyan-400 focus:outline-none rounded px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 font-mono"
            />
          </div>

          <div>
            <label for="server-pubkey" class="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
              Public Key
            </label>
            <textarea
              id="server-pubkey"
              rows="3"
              bind:value={publicKey}
              placeholder="ssh-ed25519 AAAA..."
              class="w-full bg-zinc-950 border border-zinc-800 focus:border-cyan-400 focus:outline-none rounded px-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 font-mono resize-y"
            ></textarea>
          </div>

          <div class="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800">
            <button
              type="button"
              on:click={closeModal}
              class="bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 text-xs font-mono uppercase tracking-wider px-4 py-2 rounded transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 hover:border-cyan-400 text-xs font-mono uppercase tracking-wider px-4 py-2 rounded transition-colors cursor-pointer"
            >
              {mode === 'edit' ? 'Save Changes' : 'Add Server'}
            </button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  {#if deleteIndex !== null && servers[deleteIndex]}
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
      on:click|self={cancelDelete}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-server-title"
    >
      <div class="w-full max-w-md bg-[#0b0b0e] border border-zinc-800 rounded-lg p-5 sm:p-6">
        <div class="flex items-center justify-between pb-4 mb-4 border-b border-zinc-800">
          <h2 id="delete-server-title" class="text-base sm:text-lg font-mono font-bold uppercase tracking-wider text-rose-400">
            Delete Server
          </h2>
          <button
            type="button"
            on:click={cancelDelete}
            class="text-zinc-400 hover:text-zinc-200 font-mono text-sm px-2 py-1 rounded transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p class="text-sm text-zinc-300 mb-3">
          Are you sure you want to delete <span class="font-semibold text-white">{servers[deleteIndex].name}</span>?
        </p>

        <div class="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 font-mono text-xs text-zinc-400 mb-6">
          <span class="text-emerald-400">{servers[deleteIndex].username}</span><span class="text-zinc-600">@</span><span class="text-zinc-200">{servers[deleteIndex].host}</span>
        </div>

        <div class="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800">
          <button
            type="button"
            on:click={cancelDelete}
            class="bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 text-xs font-mono uppercase tracking-wider px-4 py-2 rounded transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            on:click={confirmDelete}
            class="bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 hover:text-rose-300 border border-rose-500/40 hover:border-rose-400 text-xs font-mono uppercase tracking-wider px-4 py-2 rounded transition-colors cursor-pointer"
          >
            Confirm Delete
          </button>
        </div>
      </div>
    </div>
  {/if}

  {#if connectionError}
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
      on:click|self={closeConnectionError}
      role="dialog"
      aria-modal="true"
      aria-labelledby="connection-error-title"
    >
      <div class="w-full max-w-md bg-[#0b0b0e] border border-zinc-800 rounded-lg p-5 sm:p-6">
        <div class="flex items-center justify-between pb-4 mb-4 border-b border-zinc-800">
          <h2 id="connection-error-title" class="text-base sm:text-lg font-mono font-bold uppercase tracking-wider text-rose-400">
            error
          </h2>
          <button
            type="button"
            on:click={closeConnectionError}
            class="text-zinc-400 hover:text-zinc-200 font-mono text-sm px-2 py-1 rounded transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p class="text-sm text-zinc-300 mb-6">
          Cannot establish connection to the target host
        </p>

        <div class="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800">
          <button
            type="button"
            on:click={closeConnectionError}
            class="bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 hover:text-rose-300 border border-rose-500/40 hover:border-rose-400 text-xs font-mono uppercase tracking-wider px-4 py-2 rounded transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>
