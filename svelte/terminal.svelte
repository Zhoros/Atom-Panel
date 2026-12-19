<script>
  import { onMount, onDestroy, tick } from 'svelte';
  import { Terminal } from '@xterm/xterm';
  import { FitAddon } from '@xterm/addon-fit';
  import '@xterm/xterm/css/xterm.css';

  export let connId = new URLSearchParams(location.search).get('id') || '';

  const MAX_TABS = 5;

  let tabs = [];
  let activeTabId = null;
  let nextTabNumber = 1;
  let resizeObserver;
  let wrapperEl;

  $: activeTab = tabs.find((t) => t.id === activeTabId);

  function sendResize(tab) {
    if (!tab?.term || !tab?.fitAddon || tab.id !== activeTabId) return;
    tab.fitAddon.fit();
    if (tab.ws && tab.ws.readyState === WebSocket.OPEN) {
      tab.ws.send(
        JSON.stringify({
          type: 'resize',
          cols: tab.term.cols,
          rows: tab.term.rows,
        })
      );
    }
  }

  function connectTab(tab) {
    if (!connId) {
      tab.term?.write('\r\n\x1b[31mError: Missing connection id.\x1b[0m\r\n');
      return;
    }

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}/ws/terminal`);
    tab.ws = ws;

    ws.onopen = () => {
      tab.fitAddon.fit();
      ws.send(
        JSON.stringify({
          type: 'open',
          id: connId,
          cols: tab.term.cols,
          rows: tab.term.rows,
        })
      );
    };

    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === 'data') {
        tab.term.write(msg.data);
      } else if (msg.type === 'error') {
        tab.term.write(`\r\n\x1b[31mError: ${msg.message}\x1b[0m\r\n`);
      } else if (msg.type === 'exit') {
        tab.term.write('\r\n\x1b[33mShell session closed.\x1b[0m\r\n');
      }
    };
  }

  async function addTab() {
    if (tabs.length >= MAX_TABS) return;

    const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    const newTab = {
      id,
      title: `Terminal ${nextTabNumber++}`,
      containerEl: null,
      term: null,
      fitAddon: null,
      ws: null,
    };

    tabs = [...tabs, newTab];
    activeTabId = id;

    await tick();

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontSize: 13,
      theme: {
        background: '#09090b',
        foreground: '#f4f4f5',
        cursor: '#ffffff',
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(newTab.containerEl);
    fitAddon.fit();
    term.focus();

    term.onData((data) => {
      if (newTab.ws && newTab.ws.readyState === WebSocket.OPEN) {
        newTab.ws.send(JSON.stringify({ type: 'input', data }));
      }
    });

    newTab.term = term;
    newTab.fitAddon = fitAddon;

    connectTab(newTab);
    tabs = tabs;
  }

  async function selectTab(id) {
    if (!id || activeTabId === id) return;
    activeTabId = id;
    await tick();

    const tab = tabs.find((t) => t.id === id);
    if (tab) {
      sendResize(tab);
      tab.term?.focus();
    }
  }

  function destroyTabResources(tab) {
    if (tab.ws) {
      tab.ws.onclose = null;
      tab.ws.close();
      tab.ws = null;
    }
    tab.term?.dispose();
  }

  async function closeTab(id, event) {
    event?.stopPropagation();
    if (tabs.length <= 1) return;

    const index = tabs.findIndex((t) => t.id === id);
    if (index === -1) return;

    const tabToClose = tabs[index];
    destroyTabResources(tabToClose);

    tabs = tabs.filter((t) => t.id !== id);

    if (activeTabId === id) {
      const nextTab = tabs[Math.min(index, tabs.length - 1)];
      await selectTab(nextTab.id);
    }
  }

  function reconnectActive() {
    if (!activeTab) return;
    if (activeTab.ws) {
      activeTab.ws.close();
      activeTab.ws = null;
    }
    activeTab.term?.reset();
    connectTab(activeTab);
    activeTab.term?.focus();
  }

  onMount(() => {
    resizeObserver = new ResizeObserver(() => {
      if (activeTab) {
        sendResize(activeTab);
      }
    });

    if (wrapperEl) {
      resizeObserver.observe(wrapperEl);
    }

    addTab();
  });

  onDestroy(() => {
    resizeObserver?.disconnect();
    tabs.forEach(destroyTabResources);
  });
</script>

<div class="bg-zinc-950/90 border border-zinc-800 rounded-lg overflow-hidden flex flex-col h-[calc(100vh-11rem)] min-h-[420px]">
  <!-- Header / Tab Bar -->
  <div class="px-3 py-2 border-b border-zinc-800 bg-zinc-900/60 flex items-center justify-between gap-2">
    <!-- Mobile Dropdown (< sm) -->
    <div class="flex sm:hidden items-center gap-1.5 min-w-0 flex-1">
      <div class="relative min-w-0 flex-1 max-w-[170px]">
        <select
          aria-label="Select terminal"
          value={activeTabId}
          on:change={(e) => selectTab(e.currentTarget.value)}
          class="w-full appearance-none font-mono text-xs bg-zinc-800 border border-zinc-700 text-zinc-100 rounded pl-2.5 pr-7 py-1.5 focus:outline-none focus:border-zinc-500 truncate cursor-pointer"
        >
          {#each tabs as tab (tab.id)}
            <option value={tab.id} class="bg-zinc-900 text-zinc-100">
              {tab.title}
            </option>
          {/each}
        </select>
        <span class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400">
          ▼
        </span>
      </div>

      {#if tabs.length > 1}
        <button
          type="button"
          on:click={() => closeTab(activeTabId)}
          title="Close active terminal"
          class="px-2 py-1.5 rounded border border-zinc-700/70 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-red-400 text-xs font-mono transition-colors cursor-pointer shrink-0"
        >
          ✕
        </button>
      {/if}

      {#if tabs.length < MAX_TABS}
        <button
          type="button"
          on:click={addTab}
          title="New Terminal ({tabs.length}/{MAX_TABS})"
          class="px-2.5 py-1.5 rounded border border-zinc-700/70 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-mono transition-colors cursor-pointer shrink-0"
        >
          +
        </button>
      {/if}
    </div>

    <!-- Desktop Tab Bar (>= sm) -->
    <div class="hidden sm:flex items-center gap-1.5 min-w-0">
      {#each tabs as tab (tab.id)}
        <div
          role="tab"
          tabindex="0"
          aria-selected={tab.id === activeTabId}
          on:click={() => selectTab(tab.id)}
          on:keydown={(e) => e.key === 'Enter' && selectTab(tab.id)}
          class="group flex items-center gap-2 px-3 py-1 rounded text-xs font-mono cursor-pointer transition-colors select-none border {tab.id === activeTabId
            ? 'bg-zinc-800 border-zinc-700 text-zinc-100'
            : 'bg-zinc-900/50 border-transparent text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'}"
        >
          <span>{tab.title}</span>
          {#if tabs.length > 1}
            <button
              type="button"
              title="Close tab"
              on:click={(e) => closeTab(tab.id, e)}
              class="text-zinc-500 hover:text-red-400 rounded p-0.5 transition-colors cursor-pointer"
            >
              ✕
            </button>
          {/if}
        </div>
      {/each}

      {#if tabs.length < MAX_TABS}
        <button
          type="button"
          on:click={addTab}
          title="New Terminal ({tabs.length}/{MAX_TABS})"
          class="px-2 py-1 rounded border border-zinc-700/70 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-mono transition-colors cursor-pointer shrink-0"
        >
          +
        </button>
      {/if}
    </div>

    <!-- Right Controls -->
    <div class="flex items-center gap-2.5 shrink-0">
      <span class="font-mono text-[11px] text-zinc-500 hidden md:inline">
        {tabs.length}/{MAX_TABS}
      </span>
      <button
        type="button"
        on:click={reconnectActive}
        class="font-mono text-xs uppercase tracking-wider px-2.5 py-1.5 sm:py-1 rounded border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 transition-colors cursor-pointer"
      >
        Reconnect
      </button>
    </div>
  </div>

  <!-- Terminal Containers -->
  <div bind:this={wrapperEl} class="relative flex-1 min-h-0 bg-[#09090b]">
    {#each tabs as tab (tab.id)}
      <div
        bind:this={tab.containerEl}
        class="h-full w-full p-2"
        class:hidden={tab.id !== activeTabId}
      ></div>
    {/each}
  </div>
</div>
