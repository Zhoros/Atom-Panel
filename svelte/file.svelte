<script>
import { onMount, tick } from 'svelte';
import { post } from './helper.js';

const id = new URLSearchParams(location.search).get('id');

let currentPath = '/';
let copyPath = '';
let pasting = false;
let items = [];
let loading = false;
let error = '';
let openMenuName = null;
let menuPos = { top: 0, left: 0 };
let menuEl;

// Upload state
let fileInputEl;
let uploading = false;
let uploadProgress = 0;
let uploadFileName = '';
let uploadError = '';
let activeXhr = null;

// New folder modal state
let showNewFolderModal = false;
let newFolderName = '';
let newFolderError = '';
let creatingFolder = false;

// New file modal state
let showNewFileModal = false;
let newFileName = '';
let newFileError = '';
let creatingFile = false;

// Text editor modal state
let editorOpen = false;
let editingPath = '';
let editingContent = '';
let editorLoading = false;
let editorSaving = false;
let editorError = '';

// Delete confirmation modal state
let deleteTarget = null;
let deleting = false;
let deleteError = '';

// Rename modal state
let renameTarget = null;
let renameValue = '';
let renameError = '';
let renaming = false;

function triggerUpload() {
  if (loading || uploading || !fileInputEl) return;
  uploadError = '';
  fileInputEl.value = '';
  fileInputEl.click();
}

function handleFileSelect(e) {
  const file = e.currentTarget.files?.[0];
  if (!file) return;

  uploading = true;
  uploadProgress = 0;
  uploadFileName = file.name;
  uploadError = '';

  const xhr = new XMLHttpRequest();
  activeXhr = xhr;
  xhr.open('POST', '/files/upload');
  xhr.setRequestHeader('Content-Type', 'application/octet-stream');
  xhr.setRequestHeader('x-conn-id', id || '');
  xhr.setRequestHeader('x-dir-path', encodeURIComponent(currentPath));
  xhr.setRequestHeader('x-file-name', encodeURIComponent(file.name));

  xhr.upload.onprogress = (ev) => {
    if (ev.lengthComputable) {
      uploadProgress = Math.round((ev.loaded / ev.total) * 100);
    }
  };

  xhr.onload = () => {
    activeXhr = null;
    uploading = false;
    if (xhr.status === 200 && xhr.responseText === 'ok') {
      uploadProgress = 100;
      loadDir(currentPath);
    } else {
      uploadError = 'Upload failed.';
    }
  };

  xhr.onerror = () => {
    activeXhr = null;
    uploading = false;
    uploadError = 'Upload failed.';
  };

  xhr.onabort = () => {
    activeXhr = null;
    uploading = false;
    uploadProgress = 0;
  };

  xhr.send(file);
}

function cancelUpload() {
  if (activeXhr) {
    activeXhr.abort();
  }
}

function openRenameModal(item) {
  renameTarget = item;
  renameValue = item.name;
  renameError = '';
  renaming = false;
}

function closeRenameModal() {
  if (renaming) return;
  renameTarget = null;
  renameError = '';
}

function submitRename() {
  if (!renameTarget || renaming) return;
  const trimmed = renameValue.trim();
  if (!trimmed) {
    renameError = 'Please enter a new name.';
    return;
  }
  if (trimmed.includes('/')) {
    renameError = 'Name cannot contain "/".';
    return;
  }
  if (trimmed === renameTarget.name) {
    renameTarget = null;
    return;
  }

  renaming = true;
  renameError = '';
  const oldPath = joinRemotePath(currentPath, renameTarget.name);
  const newPath = joinRemotePath(currentPath, trimmed);

  post('/files/rename', { id, oldPath, newPath }, (res) => {
    renaming = false;
    if (res === 'ok') {
      renameTarget = null;
      loadDir(currentPath);
    } else {
      renameError = 'Failed to rename.';
    }
  });
}

function normalizePath(p) {
  if (!p || p === '/') return '/';
  const cleaned = ('/' + p).replace(/\/+/g, '/').replace(/\/+$/, '');
  return cleaned || '/';
}

function joinRemotePath(base, name) {
  const cleanBase = normalizePath(base);
  return cleanBase === '/' ? `/${name}` : `${cleanBase}/${name}`;
}

function loadDir(targetPath = '/') {
  const nextPath = normalizePath(targetPath);
  loading = true;
  error = '';
  items = [];
  openMenuName = null;

  post('/files', { id, path: nextPath }, (res) => {
    loading = false;
    if (!Array.isArray(res)) {
      error = 'Failed to load directory';
      items = [];
      return;
    }
    currentPath = nextPath;
    items = [...res].sort((a, b) => {
      if (a.type === 'dir' && b.type !== 'dir') return -1;
      if (a.type !== 'dir' && b.type === 'dir') return 1;
      return a.name.localeCompare(b.name);
    });
  });
}

function goUp() {
  if (currentPath === '/') return;
  const parts = currentPath.split('/').filter(Boolean);
  parts.pop();
  loadDir('/' + parts.join('/'));
}

function openItem(item) {
  if (item.type !== 'dir') return;
  loadDir(joinRemotePath(currentPath, item.name));
}

function confirmDelete(item) {
  deleteTarget = item;
  deleteError = '';
  deleting = false;
}

function cancelDelete() {
  if (deleting) return;
  deleteTarget = null;
  deleteError = '';
}

function removeItem() {
  if (!deleteTarget || deleting) return;
  deleting = true;
  deleteError = '';
  const targetPath = joinRemotePath(currentPath, deleteTarget.name);

  post('/files/delete', { id, path: targetPath }, (res) => {
    deleting = false;
    if (res === 'ok') {
      deleteTarget = null;
      loadDir(currentPath);
    } else {
      deleteError = 'Failed to delete item.';
    }
  });
}

function startCopy(item) {
  const targetPath = joinRemotePath(currentPath, item.name);
  post('/files/copy', { id, path: targetPath }, (res) => {
    if (res === 'ok') {
      copyPath = targetPath;
    }
  });
}

function pasteItem() {
  if (!copyPath || pasting) return;
  pasting = true;
  post('/files/paste', { id, path: currentPath }, (res) => {
    pasting = false;
    if (res === 'ok') {
      copyPath = '';
      loadDir(currentPath);
    }
  });
}

//need dynamic calculation to make sure that it doesnt go overflow when ur pressing things near the bottom
async function positionMenu(btn) {
  await tick();
  if (!btn || !menuEl) return;

  const margin = 8;
  const btnRect = btn.getBoundingClientRect();
  const menuRect = menuEl.getBoundingClientRect();

  let left = btnRect.right - menuRect.width;
  if (left < margin) left = margin;
  if (left + menuRect.width > window.innerWidth - margin) {
    left = window.innerWidth - menuRect.width - margin;
  }

  let top = btnRect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - margin) {
    top = btnRect.top - menuRect.height - 4;
  }
  if (top < margin) top = margin;

  menuPos = { top, left };
}

function toggleMenu(e, name) {
  e.stopPropagation();
  if (openMenuName === name) {
    openMenuName = null;
    return;
  }
  const btn = e.currentTarget;
  menuPos = { top: -9999, left: -9999 };
  openMenuName = name;
  positionMenu(btn);
}

function openNewFolderModal() {
  newFolderName = '';
  newFolderError = '';
  showNewFolderModal = true;
}

function submitNewFolder() {
  const trimmed = newFolderName.trim();
  if (!trimmed) {
    newFolderError = 'Please enter a folder name.';
    return;
  }
  if (trimmed.includes('/')) {
    newFolderError = 'Folder name cannot contain "/".';
    return;
  }

  creatingFolder = true;
  newFolderError = '';
  const folderPath = joinRemotePath(currentPath, trimmed);

  post('/files/mkdir', { id, path: folderPath }, (res) => {
    creatingFolder = false;
    if (res === 'ok') {
      showNewFolderModal = false;
      loadDir(currentPath);
    } else {
      newFolderError = 'Failed to create folder.';
    }
  });
}

function openNewFileModal() {
  newFileName = '';
  newFileError = '';
  showNewFileModal = true;
}

function submitNewFile() {
  const trimmed = newFileName.trim();
  if (!trimmed) {
    newFileError = 'Please enter a file name.';
    return;
  }
  if (trimmed.includes('/')) {
    newFileError = 'File name cannot contain "/".';
    return;
  }

  creatingFile = true;
  newFileError = '';
  const filePath = joinRemotePath(currentPath, trimmed);

  post('/files/new', { id, path: filePath }, (res) => {
    creatingFile = false;
    if (res === 'ok') {
      showNewFileModal = false;
      loadDir(currentPath);
    } else {
      newFileError = 'Failed to create file.';
    }
  });
}

function openEditor(item) {
  const filePath = joinRemotePath(currentPath, item.name);
  editingPath = filePath;
  editingContent = '';
  editorError = '';
  editorLoading = true;
  editorSaving = false;
  editorOpen = true;

  post('/files/read', { id, path: filePath }, (res) => {
    editorLoading = false;
    if (res && typeof res.content === 'string') {
      editingContent = res.content;
    } else {
      editorError = 'Failed to read file.';
    }
  });
}

function saveEditor() {
  if (editorSaving) return;
  editorSaving = true;
  editorError = '';

  post('/files/save', { id, path: editingPath, content: editingContent }, (res) => {
    editorSaving = false;
    if (res === 'ok') {
      editorOpen = false;
    } else {
      editorError = 'Failed to save file.';
    }
  });
}

function closeEditor() {
  if (editorSaving) return;
  editorOpen = false;
}

function downloadFile(item) {
  const filePath = joinRemotePath(currentPath, item.name);
  const params = new URLSearchParams({
    id: id || '',
    path: filePath,
  });

  const a = document.createElement('a');
  a.href = `/files/download?${params.toString()}`;
  a.download = item.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function handleAction(e, action, item) {
  console.log(action)
  e.stopPropagation();
  openMenuName = null;

  if (action === 'edit') {
    openEditor(item);
  }
  if (action === 'copy') {
    startCopy(item);
  }
  if (action === 'delete') {
    confirmDelete(item);
  }
  if (action === 'rename') {
    openRenameModal(item);
  }
  if (action === 'download') {
    downloadFile(item);
  }
}

onMount(() => {
  loadDir('/');
});
</script>

<svelte:window
  on:click={() => (openMenuName = null)}
  on:scroll|capture={() => (openMenuName = null)}
  on:resize={() => (openMenuName = null)}
/>

<input
  bind:this={fileInputEl}
  type="file"
  on:change={handleFileSelect}
  class="hidden"
/>

<div class="bg-zinc-950/90 border border-zinc-800 rounded-lg">
  <!-- Sticky Header & Path Bar -->
  <div class="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-zinc-950/95 backdrop-blur-xs border-b border-zinc-800 rounded-t-lg">
    <div class="flex items-center gap-2 min-w-0">
      <button
        type="button"
        on:click={goUp}
        disabled={currentPath === '/' || loading}
        class="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none border border-zinc-800 font-mono text-xs text-zinc-300 transition-colors cursor-pointer"
      >
        &larr; Up
      </button>

      <span class="font-mono text-xs text-cyan-300 truncate" title={currentPath}>
        {currentPath}
      </span>
    </div>

    <div class="flex items-center gap-2">
      {#if copyPath}
        <button
          type="button"
          on:click={pasteItem}
          disabled={loading || pasting}
          class="px-2.5 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-40 border border-cyan-500/40 font-mono text-xs uppercase tracking-wider text-cyan-300 transition-colors cursor-pointer"
        >
          {pasting ? 'Pasting...' : 'Paste'}
        </button>
      {/if}

      <button
        type="button"
        on:click={triggerUpload}
        disabled={loading || uploading}
        aria-label="Upload file"
        class="p-1.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-40 border border-cyan-500/40 text-cyan-300 transition-colors cursor-pointer"
      >
        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 19V5m0 0l-6 6m6-6l6 6" />
        </svg>
      </button>

      <button
        type="button"
        on:click={openNewFolderModal}
        disabled={loading}
        class="px-2.5 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-40 border border-cyan-500/40 font-mono text-xs uppercase tracking-wider text-cyan-300 transition-colors cursor-pointer"
      >
        + folder
      </button>

      <button
        type="button"
        on:click={openNewFileModal}
        disabled={loading}
        class="px-2.5 py-1 rounded bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-40 border border-cyan-500/40 font-mono text-xs uppercase tracking-wider text-cyan-300 transition-colors cursor-pointer"
      >
        + file
      </button>

      <button
        type="button"
        on:click={() => loadDir(currentPath)}
        disabled={loading}
        aria-label="Refresh"
        class="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 text-zinc-300 hover:text-cyan-300 transition-colors cursor-pointer"
      >
        <svg class="w-3.5 h-3.5 {loading ? 'animate-spin' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 12a9 9 0 11-2.64-6.36M21 3v6h-6" />
        </svg>
      </button>
    </div>
  </div>

  <!-- Upload Progress Bar -->
  {#if uploading}
    <div class="px-5 py-2.5 bg-zinc-900/70 border-b border-zinc-800 font-mono text-xs">
      <div class="flex items-center justify-between gap-3 mb-1.5">
        <span class="text-zinc-300 truncate">{uploadFileName} ({uploadProgress}%)</span>
        <button
          type="button"
          on:click={cancelUpload}
          class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 cursor-pointer shrink-0"
        >
          cancel
        </button>
      </div>
      <div class="w-full h-1.5 bg-zinc-800 rounded overflow-hidden">
        <div
          class="h-full bg-cyan-400 transition-all duration-150"
          style="width: {uploadProgress}%;"
        ></div>
      </div>
    </div>
  {:else if uploadError}
    <div class="px-5 py-2 bg-zinc-900/70 border-b border-zinc-800 font-mono text-xs text-rose-400">
      {uploadError}
    </div>
  {/if}

  <!-- Content -->
  <div class="p-5">
    {#if loading}
      <p class="font-mono text-xs text-zinc-400">Loading directory...</p>
    {:else if error}
      <p class="font-mono text-xs text-rose-400">{error}</p>
    {:else if items.length === 0}
      <p class="font-mono text-xs text-zinc-500">Empty directory.</p>
    {:else}
      <div class="divide-y divide-zinc-800/80 border border-zinc-800/80 rounded-md">
        {#each items as item}
          <div
            class="relative flex items-center justify-between gap-2 font-mono text-xs transition-colors {item.type === 'dir'
              ? 'hover:bg-zinc-900/90 text-zinc-100'
              : 'text-zinc-400 hover:bg-zinc-900/40'}"
          >
            <!-- Left + Middle: Icon, name, and space up to the 3-dot button open the folder -->
            {#if item.type === 'dir'}
              <button
                type="button"
                on:click={() => openItem(item)}
                class="flex items-center gap-2.5 min-w-0 flex-1 pl-3.5 py-2.5 pr-2 text-left cursor-pointer hover:text-cyan-300 transition-colors"
              >
                <svg class="w-4 h-4 shrink-0 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
                </svg>
                <span class="truncate">{item.name}</span>
              </button>
            {:else}
              <div class="flex items-center gap-2.5 min-w-0 flex-1 pl-3.5 py-2.5 pr-2 select-none">
                <svg class="w-4 h-4 shrink-0 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M7 3h7l5 5v13a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z" />
                </svg>
                <span class="truncate">{item.name}</span>
              </div>
            {/if}

            <!-- Right: 3-dot menu trigger -->
            <div class="relative shrink-0 pr-2">
              <button
                type="button"
                on:click={(e) => toggleMenu(e, item.name)}
                aria-label="Item actions"
                class="p-1.5 rounded text-zinc-400 hover:text-cyan-300 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="12" cy="5" r="1.75" />
                  <circle cx="12" cy="12" r="1.75" />
                  <circle cx="12" cy="19" r="1.75" />
                </svg>
              </button>

              {#if openMenuName === item.name}
                <div
                  bind:this={menuEl}
                  on:click|stopPropagation
                  on:keydown|stopPropagation
                  style="top: {menuPos.top}px; left: {menuPos.left}px;"
                  class="fixed w-32 bg-zinc-950 border border-zinc-800 rounded-md shadow-lg py-1 z-50"
                >
                  {#if item.type === 'file'}
                    <button
                      type="button"
                      on:click={(e) => handleAction(e, 'download', item)}
                      class="w-full px-3 py-1.5 text-left font-mono text-xs text-zinc-300 hover:bg-zinc-900 hover:text-cyan-300 transition-colors cursor-pointer"
                    >
                      download
                    </button>
                      <button
                        type="button"
                        on:click={(e) => handleAction(e, 'edit', item)}
                        class="w-full px-3 py-1.5 text-left font-mono text-xs text-zinc-300 hover:bg-zinc-900 hover:text-cyan-300 transition-colors cursor-pointer"
                      >
                      edit
                    </button>
                  {/if}
                  <button
                    type="button"
                    on:click={(e) => handleAction(e, 'copy', item)}
                    class="w-full px-3 py-1.5 text-left font-mono text-xs text-zinc-300 hover:bg-zinc-900 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    copy
                  </button>
                  <button
                    type="button"
                    on:click={(e) => handleAction(e, 'rename', item)}
                    class="w-full px-3 py-1.5 text-left font-mono text-xs text-zinc-300 hover:bg-zinc-900 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    rename
                  </button>
                  <button
                    type="button"
                    on:click={(e) => handleAction(e, 'delete', item)}
                    class="w-full px-3 py-1.5 text-left font-mono text-xs text-rose-400 hover:bg-zinc-900 hover:text-rose-300 transition-colors cursor-pointer"
                  >
                    delete
                  </button>
                </div>
              {/if}
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<!-- New Folder Modal -->
{#if showNewFolderModal}
  <div
    on:click={() => !creatingFolder && (showNewFolderModal = false)}
    class="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
  >
    <div
      on:click|stopPropagation
      class="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-lg p-5 font-mono text-xs"
    >
      <div class="flex items-center justify-between pb-3 mb-4 border-b border-zinc-800">
        <h3 class="text-sm font-semibold uppercase tracking-wider text-cyan-300">New Folder</h3>
        <button
          type="button"
          on:click={() => (showNewFolderModal = false)}
          disabled={creatingFolder}
          class="text-zinc-400 hover:text-zinc-200 cursor-pointer"
        >
          ✕
        </button>
      </div>

      <label class="block text-zinc-400 mb-1.5" for="new-folder-name">
        Folder name in <span class="text-cyan-300">{currentPath}</span>
      </label>
      <input
        id="new-folder-name"
        type="text"
        bind:value={newFolderName}
        on:keydown={(e) => e.key === 'Enter' && submitNewFolder()}
        placeholder="new-folder"
        class="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none text-zinc-100 placeholder:text-zinc-600"
      />

      {#if newFolderError}
        <p class="mt-2 text-rose-400">{newFolderError}</p>
      {/if}

      <div class="mt-4 flex justify-end gap-2">
        <button
          type="button"
          on:click={() => (showNewFolderModal = false)}
          disabled={creatingFolder}
          class="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          on:click={submitNewFolder}
          disabled={creatingFolder}
          class="px-3 py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 cursor-pointer"
        >
          {creatingFolder ? 'Creating...' : 'Create'}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Delete Confirmation Modal -->
{#if deleteTarget}
  <div
    on:click={cancelDelete}
    class="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
  >
    <div
      on:click|stopPropagation
      class="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-lg p-5 font-mono text-xs"
    >
      <div class="flex items-center justify-between pb-3 mb-4 border-b border-zinc-800">
        <h3 class="text-sm font-semibold uppercase tracking-wider text-rose-400">Confirm Delete</h3>
        <button
          type="button"
          on:click={cancelDelete}
          disabled={deleting}
          class="text-zinc-400 hover:text-zinc-200 cursor-pointer"
        >
          ✕
        </button>
      </div>

      <p class="text-zinc-300">
        Are you sure to delete <span class="text-cyan-300">{deleteTarget.name}</span>?
      </p>

      {#if deleteError}
        <p class="mt-2 text-rose-400">{deleteError}</p>
      {/if}

      <div class="mt-4 flex justify-end gap-2">
        <button
          type="button"
          on:click={cancelDelete}
          disabled={deleting}
          class="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
        >
          cancel
        </button>
        <button
          type="button"
          on:click={removeItem}
          disabled={deleting}
          class="px-3 py-1.5 rounded bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-40 border border-rose-500/40 text-rose-300 cursor-pointer"
        >
          {deleting ? 'deleting...' : 'delete'}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- New File Modal -->
{#if showNewFileModal}
  <div
    on:click={() => !creatingFile && (showNewFileModal = false)}
    class="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
  >
    <div
      on:click|stopPropagation
      class="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-lg p-5 font-mono text-xs"
    >
      <div class="flex items-center justify-between pb-3 mb-4 border-b border-zinc-800">
        <h3 class="text-sm font-semibold uppercase tracking-wider text-cyan-300">New File</h3>
        <button
          type="button"
          on:click={() => (showNewFileModal = false)}
          disabled={creatingFile}
          class="text-zinc-400 hover:text-zinc-200 cursor-pointer"
        >
          ✕
        </button>
      </div>

      <label class="block text-zinc-400 mb-1.5" for="new-file-name">
        File name in <span class="text-cyan-300">{currentPath}</span>
      </label>
      <input
        id="new-file-name"
        type="text"
        bind:value={newFileName}
        on:keydown={(e) => e.key === 'Enter' && submitNewFile()}
        placeholder="example.txt"
        class="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none text-zinc-100 placeholder:text-zinc-600"
      />

      {#if newFileError}
        <p class="mt-2 text-rose-400">{newFileError}</p>
      {/if}

      <div class="mt-4 flex justify-end gap-2">
        <button
          type="button"
          on:click={() => (showNewFileModal = false)}
          disabled={creatingFile}
          class="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          on:click={submitNewFile}
          disabled={creatingFile}
          class="px-3 py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 cursor-pointer"
        >
          {creatingFile ? 'Creating...' : 'Create'}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Text Editor Modal -->
{#if editorOpen}
  <div
    on:click={closeEditor}
    class="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
  >
    <div
      on:click|stopPropagation
      class="w-full max-w-3xl bg-zinc-950 border border-zinc-800 rounded-lg p-5 font-mono text-xs flex flex-col max-h-[85vh]"
    >
      <div class="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-zinc-800">
        <span class="text-cyan-300 truncate" title={editingPath}>{editingPath}</span>
        <button
          type="button"
          on:click={closeEditor}
          disabled={editorSaving}
          class="text-zinc-400 hover:text-zinc-200 cursor-pointer shrink-0"
        >
          ✕
        </button>
      </div>

      {#if editorLoading}
        <p class="text-zinc-400 py-8">Loading file...</p>
      {:else}
        <textarea
          bind:value={editingContent}
          disabled={editorSaving}
          rows="18"
          spellcheck="false"
          class="w-full flex-1 min-h-[16rem] p-3 rounded bg-zinc-900/90 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none text-zinc-100 resize-y cyber-scroll"
        ></textarea>
      {/if}

      {#if editorError}
        <p class="mt-2 text-rose-400">{editorError}</p>
      {/if}

      <div class="mt-4 flex justify-end gap-2">
        <button
          type="button"
          on:click={closeEditor}
          disabled={editorSaving}
          class="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
        >
          cancel
        </button>
        <button
          type="button"
          on:click={saveEditor}
          disabled={editorLoading || editorSaving}
          class="px-3 py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-40 border border-cyan-500/40 text-cyan-300 cursor-pointer"
        >
          {editorSaving ? 'saving...' : 'save'}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if renameTarget}
  <div
    on:click={closeRenameModal}
    class="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
  >
    <div
      on:click|stopPropagation
      class="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-lg p-5 font-mono text-xs"
    >
      <div class="flex items-center justify-between pb-3 mb-4 border-b border-zinc-800">
        <h3 class="text-sm font-semibold uppercase tracking-wider text-cyan-300">Rename</h3>
        <button
          type="button"
          on:click={closeRenameModal}
          disabled={renaming}
          class="text-zinc-400 hover:text-zinc-200 cursor-pointer"
        >
          ✕
        </button>
      </div>

      <label class="block text-zinc-400 mb-1.5" for="rename-input">
        New name in <span class="text-cyan-300">{currentPath}</span>
      </label>
      <input
        id="rename-input"
        type="text"
        bind:value={renameValue}
        on:keydown={(e) => e.key === 'Enter' && submitRename()}
        class="w-full px-3 py-2 rounded bg-zinc-900 border border-zinc-800 focus:border-cyan-500/60 focus:outline-none text-zinc-100"
      />

      {#if renameError}
        <p class="mt-2 text-rose-400">{renameError}</p>
      {/if}

      <div class="mt-4 flex justify-end gap-2">
        <button
          type="button"
          on:click={closeRenameModal}
          disabled={renaming}
          class="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
        >
          cancel
        </button>
        <button
          type="button"
          on:click={submitRename}
          disabled={renaming}
          class="px-3 py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-40 border border-cyan-500/40 text-cyan-300 cursor-pointer"
        >
          {renaming ? 'renaming...' : 'rename'}
        </button>
      </div>
    </div>
  </div>
{/if}
