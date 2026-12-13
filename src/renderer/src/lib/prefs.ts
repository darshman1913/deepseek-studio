/* Local UI metadata (pins, favorites, hidden, display names) kept in localStorage.
   Non-critical presentation state - never affects files on disk. */

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback } catch { return fallback }
}
function write(key: string, val: unknown) { try { localStorage.setItem(key, JSON.stringify(val)) } catch { /* ignore */ } }

const K = {
  pinnedProjects: 'ds.pinnedProjects',
  hiddenProjects: 'ds.hiddenProjects',
  projectNames: 'ds.projectNames',
  favModels: 'ds.favModels',
  reduceMotion: 'ds.reduceMotion'
}

export const prefs = {
  getPinned: () => read<string[]>(K.pinnedProjects, []),
  togglePinned(path: string) {
    const s = new Set(prefs.getPinned()); s.has(path) ? s.delete(path) : s.add(path)
    write(K.pinnedProjects, [...s]); return [...s]
  },
  getHidden: () => read<string[]>(K.hiddenProjects, []),
  hide(path: string) { const s = new Set(prefs.getHidden()); s.add(path); write(K.hiddenProjects, [...s]); return [...s] },
  unhide(path: string) { const s = new Set(prefs.getHidden()); s.delete(path); write(K.hiddenProjects, [...s]); return [...s] },
  getNames: () => read<Record<string, string>>(K.projectNames, {}),
  setName(path: string, name: string) { const m = prefs.getNames(); if (name.trim()) m[path] = name.trim(); else delete m[path]; write(K.projectNames, m); return m },
  getFavModels: () => read<string[]>(K.favModels, []),
  toggleFavModel(id: string) { const s = new Set(prefs.getFavModels()); s.has(id) ? s.delete(id) : s.add(id); write(K.favModels, [...s]); return [...s] },
  getReduceMotion: () => read<boolean>(K.reduceMotion, false),
  setReduceMotion(v: boolean) { write(K.reduceMotion, v); document.documentElement.setAttribute('data-reduce-motion', String(v)) }
}

/** Catalog of known model metadata, used only to enrich models actually reported by the proxy. */
export const MODEL_INFO: Record<string, { label: string; note: string; context?: string }> = {
  'deepseek-v4-1-flash': { label: 'DeepSeek V4.1 Flash', note: 'All-round coder', context: '~580k' },
  'deepseek-v4-1-flash-uncensored': { label: 'DeepSeek V4.1 Uncensored', note: 'Fewer refusals', context: '~300k' },
  'deepseek-v4-1-flash-classic': { label: 'DeepSeek V4.1 Classic', note: 'Classic sampling' },
  'z-ai-glm-5-3-flash': { label: 'GLM 5.3 Flash', note: 'Largest context, good for planning', context: '~640k' },
  'z-ai-glm-5-3-flash-classic': { label: 'GLM 5.3 Flash Classic', note: 'Classic sampling' },
  'zai-org-glm-5.2': { label: 'GLM 5.2', note: 'General purpose' },
  'deepseek-ai-DeepSeek-V3.2': { label: 'DeepSeek V3.2', note: 'Reasoning', context: '~40k' },
  'qwen3-coder-480b-a35b-instruct-turbo': { label: 'Qwen3 Coder 480B', note: 'Code-focused' },
  'qwen3-vl-235b-a22b': { label: 'Qwen3 VL 235B', note: 'Reads images and screenshots' },
  'nvidia-nemotron-3-ultra-550b-a55b': { label: 'Nemotron 3 Ultra', note: 'Large general model' }
}
export function modelLabel(id: string) { return MODEL_INFO[id]?.label ?? id }
