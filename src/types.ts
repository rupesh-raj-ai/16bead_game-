export type PlayerId = 1 | 2; // 1 = Ivory (Bottom), 2 = Crimson (Top)

export type GameScreen = 'title' | 'playing' | 'gameover';

export type GameMode = 'pass_and_play' | 'vs_computer' | 'online';

export type AIDifficulty = 'easy' | 'medium' | 'hard';

export type OnlineStatus =
  | 'idle'
  | 'waiting_room'
  | 'joining'
  | 'searching'
  | 'connected'
  | 'disconnected'
  | 'error';

export type OnlineRole = 'host' | 'guest' | null;

export type OnlineLobbyTab = 'group' | 'private';

export type GroupTableStatus = 'waiting' | 'playing';

export interface GroupTableSeat {
  peerId: string;
  name: string;
  isBot: boolean;
}

export interface GroupTable {
  id: string; // unique roomCode for this 2-player table
  tableNumber: number; // 1, 2, 3...
  status: GroupTableStatus; // 'waiting' (1/2) or 'playing' (2/2)
  turnsEnabled: boolean;
  host: GroupTableSeat;
  guest: GroupTableSeat | null;
  updatedAt: number;
  isSimulated?: boolean;
}

export type WinReason =
  | 'all_captured'
  | 'no_moves'
  | 'threefold_repetition'
  | 'no_capture_limit'
  | null;

export interface BoardNode {
  id: number;
  col: number; // 0..4
  row: number; // 0..8
  neighbors: number[];
}

export interface MoveOption {
  type: 'step' | 'jump';
  from: number;
  to: number;
  captured?: number;
}

export interface BoardState {
  /** Map from nodeId (0..36) to occupying player (1 or 2) or null if empty */
  occupants: (PlayerId | null)[];
  currentPlayer: PlayerId;
  /** When false, players can freely move/capture any piece without turn-order restrictions */
  turnsEnabled: boolean;
  selectedNode: number | null;
  /** If non-null, current player just captured and may continue chaining jumps with this node */
  chainNode: number | null;
  capturedBy: Record<PlayerId, number>;
  turnCount: number;
  winner: PlayerId | null;
  isDraw: boolean;
  winReason: WinReason;
  lastMove: { from: number; to: number; captured?: number } | null;
  /** Counts how many times each (currentPlayer + board occupants) hash has occurred since last capture */
  positionCounts: Record<string, number>;
  /** Consecutive full turns completed without any bead capture */
  movesWithoutCapture: number;
  /** True when the current position has occurred twice (one more repetition triggers a draw) */
  repetitionWarning: boolean;
}

export interface SavedStats {
  ivoryWins: number;
  crimsonWins: number;
  draws?: number;
  muted: boolean;
  preferredMode?: GameMode;
  preferredDifficulty?: AIDifficulty;
  turnsEnabled?: boolean;
  nickname?: string;
}

export interface GameHandle {
  state: {
    screen: GameScreen;
    mode: GameMode;
    difficulty: AIDifficulty;
    turnsEnabled: boolean;
    onlineStatus: OnlineStatus;
    onlineRoomCode: string | null;
    onlineRole: OnlineRole;
    lobbyTab: OnlineLobbyTab;
    groupTableCount: number;
    activeTableName: string | null;
    score: number;
    lives: number;
    player: {
      currentTurn: PlayerId;
      ivoryRemaining: number;
      crimsonRemaining: number;
      ivoryCaptured: number;
      crimsonCaptured: number;
      chainActive: boolean;
      selectedNode: number | null;
    };
    winner: PlayerId | null;
    isDraw: boolean;
    winReason: WinReason;
    turnCount: number;
    movesWithoutCapture: number;
    repetitionCount: number;
    repetitionWarning: boolean;
    muted: boolean;
    rulesOpen: boolean;
    lobbyOpen: boolean;
    aiThinking: boolean;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startGame(): void;
  restartGame(): void;
  returnToMenu(): void;
  setMode(mode: GameMode): void;
  setDifficulty(difficulty: AIDifficulty): void;
  setTurnsEnabled(enabled: boolean): void;
  toggleTurnsEnabled(): void;
  openOnlineLobby(): void;
  closeOnlineLobby(): void;
  createPrivateRoom(customCode?: string): string;
  joinPrivateRoom(code: string): void;
  createGroupTable(): GroupTable;
  joinGroupTable(tableId: string): void;
  autoPairGroupTable(): void;
  selectNode(nodeId: number): boolean;
  endChainTurn(): boolean;
  toggleRules(open?: boolean): void;
  toggleMute(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    handleHexapawnInvite?: (rawCodeOrUrl: string) => void;
    handleNativeBack?: () => boolean;
    AndroidBridge?: {
      shareInvite?: (text: string, title?: string) => void;
      copyText?: (text: string) => void;
      exitApp?: () => void;
    };
    pillowfort?: {
      storage?: {
        getItem(key: string): Promise<string | null>;
        setItem(key: string, value: string): Promise<void>;
        removeItem?(key: string): Promise<void>;
      };
      gamepad?: {
        setControls?(config: unknown): void;
      };
    };
  }
}
