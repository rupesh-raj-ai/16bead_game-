import type { AIDifficulty, GameMode, SavedStats } from './types';

const STORAGE_KEY = 'hexapawn_clash_stats_v1';
const memoryFallback = new Map<string, string>();

const DEFAULT_STATS: SavedStats = {
  ivoryWins: 0,
  crimsonWins: 0,
  draws: 0,
  muted: false,
  preferredMode: 'pass_and_play',
  preferredDifficulty: 'medium',
  turnsEnabled: true,
  nickname: '',
};

function isValidMode(val: unknown): val is GameMode {
  return val === 'pass_and_play' || val === 'vs_computer' || val === 'online';
}

function isValidDifficulty(val: unknown): val is AIDifficulty {
  return val === 'easy' || val === 'medium' || val === 'hard';
}

function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function safeLocalSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

export async function loadStats(): Promise<SavedStats> {
  try {
    let raw: string | null = null;
    if (window.pillowfort?.storage?.getItem) {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 600));
      raw = await Promise.race([window.pillowfort.storage.getItem(STORAGE_KEY), timeout]);
    } else {
      raw = safeLocalGet(STORAGE_KEY);
    }
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<SavedStats>;
    return {
      ivoryWins: typeof parsed.ivoryWins === 'number' ? parsed.ivoryWins : 0,
      crimsonWins: typeof parsed.crimsonWins === 'number' ? parsed.crimsonWins : 0,
      draws: typeof parsed.draws === 'number' ? parsed.draws : 0,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      preferredMode: isValidMode(parsed.preferredMode) ? parsed.preferredMode : 'pass_and_play',
      preferredDifficulty: isValidDifficulty(parsed.preferredDifficulty)
        ? parsed.preferredDifficulty
        : 'medium',
      turnsEnabled: typeof parsed.turnsEnabled === 'boolean' ? parsed.turnsEnabled : true,
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname.slice(0, 16) : '',
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export async function saveStats(stats: SavedStats): Promise<void> {
  const payload = JSON.stringify(stats);
  try {
    if (window.pillowfort?.storage?.setItem) {
      await window.pillowfort.storage.setItem(STORAGE_KEY, payload);
    } else {
      safeLocalSet(STORAGE_KEY, payload);
    }
  } catch {
    memoryFallback.set(STORAGE_KEY, payload);
  }
}
