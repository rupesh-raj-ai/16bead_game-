import { MqttRelayClient, type RelayState } from './mqttRelay';
import type {
  GroupTable,
  MoveOption,
  OnlineRole,
  OnlineStatus,
  PlayerId,
} from './types';

const CHANNEL_NAME = 'hexapawn_clash_online_v1';
const STORAGE_WIRE_KEY = 'hexapawn_clash_wire_v1';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOPIC_LOBBY = 'hexapawn-clash/v1/lobby';
const TOPIC_ROOM_PREFIX = 'hexapawn-clash/v1/room/';

const SIM_BOT_NAMES = [
  'Aarav',
  'Maya',
  'Kiran',
  'Priya',
  'Leo',
  'Dev',
  'Zara',
  'Rohan',
  'Nadia',
  'Owen',
];

type WirePayload =
  | {
      type: 'room_host_ready';
      from: string;
      roomCode: string;
      turnsEnabled: boolean;
      hostName: string;
      tableNumber?: number;
    }
  | { type: 'room_join_req'; from: string; roomCode: string; guestName: string }
  | {
      type: 'room_join_ack';
      from: string;
      to: string;
      roomCode: string;
      turnsEnabled: boolean;
      hostName: string;
      tableNumber?: number;
    }
  | { type: 'room_full'; from: string; to: string; roomCode: string }
  | { type: 'quickmatch_seek'; from: string; ts: number; turnsEnabled: boolean; name: string }
  | {
      type: 'quickmatch_offer';
      from: string;
      to: string;
      roomCode: string;
      turnsEnabled: boolean;
      hostName: string;
      tableNumber?: number;
    }
  | { type: 'quickmatch_accept'; from: string; to: string; roomCode: string; guestName: string }
  | { type: 'group_lobby_query'; from: string }
  | { type: 'group_table_announce'; from: string; table: GroupTable }
  | { type: 'group_table_closed'; from: string; roomCode: string }
  | { type: 'move'; from: string; roomCode: string; move: MoveOption; turnCount: number }
  | { type: 'end_chain'; from: string; roomCode: string; turnCount: number }
  | { type: 'turns_mode'; from: string; roomCode: string; turnsEnabled: boolean }
  | { type: 'rematch_req'; from: string; roomCode: string }
  | { type: 'rematch_ack'; from: string; roomCode: string }
  | { type: 'ping'; from: string; roomCode: string }
  | { type: 'pong'; from: string; roomCode: string }
  | { type: 'leave'; from: string; roomCode: string };

type WireEnvelope = WirePayload & { msgId: string; sentAt: number };

export interface MatchReadyInfo {
  role: OnlineRole;
  roomCode: string;
  isBotFallback: boolean;
  turnsEnabled: boolean;
  opponentName: string;
  tableNumber: number | null;
}

export interface OnlineCallbacks {
  onStatusChange: (status: OnlineStatus, message?: string) => void;
  onRelayStateChange?: (state: RelayState) => void;
  onMatchReady: (info: MatchReadyInfo) => void;
  onGroupTablesChange: (tables: GroupTable[]) => void;
  onRemoteMove: (move: MoveOption, turnCount: number) => void;
  onRemoteEndChain: (turnCount: number) => void;
  onRemoteTurnsMode: (turnsEnabled: boolean) => void;
  onRematchRequested: () => void;
  onRematchAccepted: () => void;
  onOpponentDisconnected: () => void;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const queryMatch = trimmed.match(/[?&#](?:code|room)=([A-Za-z0-9]{4,8})/i);
  if (queryMatch?.[1]) {
    return normalizeRoomCode(queryMatch[1]);
  }
  const pathMatch = trimmed.match(/\/join\/([A-Za-z0-9]{4,8})(?:[/?#]|$)/i);
  if (pathMatch?.[1]) {
    return normalizeRoomCode(pathMatch[1]);
  }
  const labeledMatch = trimmed.match(/(?:room\s*code|code)\s*[:\-]\s*([A-Za-z0-9 ]{4,16})/i);
  if (labeledMatch?.[1]) {
    return normalizeRoomCode(labeledMatch[1]);
  }
  return normalizeRoomCode(trimmed);
}

export function getInitialInviteCodeFromUrl(): string | null {
  try {
    const href = window.location.href;
    const match = href.match(/(?:[?&#](?:code|room)=|\/join\/)([A-Za-z0-9]{4,8})/i);
    if (match?.[1]) {
      const code = normalizeRoomCode(match[1]);
      return code.length >= 4 ? code : null;
    }
  } catch {
    // Ignore URL parsing issues
  }
  return null;
}

export function buildInviteLink(roomCode: string): string {
  const code = normalizeRoomCode(roomCode);
  try {
    const { protocol, hostname, origin, pathname } = window.location;
    if (
      (protocol === 'http:' || protocol === 'https:') &&
      hostname !== 'appassets.androidplatform.net' &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1' &&
      !window.AndroidBridge
    ) {
      return `${origin}${pathname}?code=${code}`;
    }
  } catch {
    // Fallback to HTTPS invite URL
  }
  return `https://hexapawnclash.app/join?code=${code}`;
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function sanitizeNickname(raw: string, fallback = 'Player'): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 16);
  return cleaned.length > 0 ? cleaned : fallback;
}

export class OnlineManager {
  public status: OnlineStatus = 'idle';
  public role: OnlineRole = null;
  public roomCode: string | null = null;
  public isBotFallback = false;
  public hostTurnsEnabled = true;
  public localName: string;
  public opponentName = 'Opponent';
  public activeTableNumber: number | null = null;

  private readonly peerId: string;
  private opponentPeerId: string | null = null;
  private channel: BroadcastChannel | null = null;
  private relay: MqttRelayClient | null = null;
  public relayState: RelayState = 'disconnected';
  private activeRoomTopic: string | null = null;
  private callbacks: OnlineCallbacks;
  private seenMsgIds = new Set<string>();
  private msgSeq = 0;

  // Group tables state (real cross-tab tables + simulated hall tables)
  private realTables = new Map<string, GroupTable>();
  private simTables: GroupTable[] = [];
  private localHostedTable: GroupTable | null = null;

  private joinRetryId: number | null = null;
  private joinTimeoutId: number | null = null;
  private hostAnnounceId: number | null = null;
  private quickMatchIntervalId: number | null = null;
  private autoPairFallbackId: number | null = null;
  private heartbeatIntervalId: number | null = null;
  private tableSweepIntervalId: number | null = null;
  private lastPongAt = 0;
  private beforeUnloadHandler: (() => void) | null = null;
  private storageHandler: ((ev: StorageEvent) => void) | null = null;

  constructor(callbacks: OnlineCallbacks) {
    this.callbacks = callbacks;
    const tag = Math.floor(10 + Math.random() * 89);
    this.peerId = `p_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    this.localName = `Player ${tag}`;
    this.seedSimulatedTables();
    this.initTransports();
    this.startTableSweep();
  }

  public setLocalName(name: string): void {
    this.localName = sanitizeNickname(name, this.localName);
    if (this.localHostedTable) {
      this.localHostedTable.host.name = this.localName;
      this.localHostedTable.updatedAt = Date.now();
      this.broadcastLocalTable();
      this.emitGroupTables();
    }
  }

  public getLocalPlayerId(): PlayerId {
    return this.role === 'guest' ? 2 : 1;
  }

  public getActiveTableLabel(): string | null {
    if (this.activeTableNumber !== null) {
      return `Table ${this.activeTableNumber}`;
    }
    return null;
  }

  /**
   * Returns all active 2-player group tables: real cross-tab tables first,
   * followed by simulated hall tables so solo players can see and join pairs immediately.
   */
  public getGroupTables(): GroupTable[] {
    const list: GroupTable[] = [];
    const seenIds = new Set<string>();

    if (this.localHostedTable) {
      list.push(this.localHostedTable);
      seenIds.add(this.localHostedTable.id);
    }

    for (const table of this.realTables.values()) {
      if (!seenIds.has(table.id)) {
        list.push(table);
        seenIds.add(table.id);
      }
    }

    for (const sim of this.simTables) {
      if (!seenIds.has(sim.id)) {
        list.push(sim);
        seenIds.add(sim.id);
      }
    }

    return list.sort((a, b) => {
      // Real tables before simulated tables, then waiting before playing, then tableNumber
      const aSim = a.isSimulated ? 1 : 0;
      const bSim = b.isSimulated ? 1 : 0;
      if (aSim !== bSim) return aSim - bSim;
      if (a.status !== b.status) return a.status === 'waiting' ? -1 : 1;
      return a.tableNumber - b.tableNumber;
    });
  }

  public refreshGroupLobby(): void {
    this.pruneStaleTables();
    this.ensureRelay().subscribe(TOPIC_LOBBY);
    this.post({ type: 'group_lobby_query', from: this.peerId });
    this.emitGroupTables();
  }

  /**
   * Creates a new 2-player table in the Group Tables hall (also reachable by room code).
   */
  public createGroupTable(turnsEnabled = true): GroupTable {
    this.leaveSession(false);
    const code = generateRoomCode();
    const tableNumber = this.nextAvailableTableNumber();
    this.roomCode = code;
    this.role = 'host';
    this.isBotFallback = false;
    this.hostTurnsEnabled = turnsEnabled;
    this.activeTableNumber = tableNumber;
    this.opponentName = 'Waiting…';

    const table: GroupTable = {
      id: code,
      tableNumber,
      status: 'waiting',
      turnsEnabled,
      host: { peerId: this.peerId, name: this.localName, isBot: false },
      guest: null,
      updatedAt: Date.now(),
      isSimulated: false,
    };
    this.localHostedTable = table;
    this.subscribeRoomTopic(code);
    this.ensureRelay().subscribe(TOPIC_LOBBY);
    this.setStatus('waiting_room', `Table ${tableNumber} open. Waiting for Player 2…`);
    this.startHostAnnounce();
    this.broadcastLocalTable();
    this.emitGroupTables();
    return table;
  }

  /**
   * Joins an existing 2-player table from the Group Tables list.
   * Works for both real cross-tab tables and simulated waiting tables.
   */
  public joinGroupTable(tableId: string, turnsEnabled = true): void {
    const tables = this.getGroupTables();
    const target = tables.find((t) => t.id === tableId);
    if (!target) {
      this.setStatus('error', 'That table is no longer available.');
      return;
    }
    if (target.host.peerId === this.peerId) {
      return;
    }
    if (target.status !== 'waiting' || target.guest !== null) {
      this.setStatus('error', `Table ${target.tableNumber} already has 2 players.`);
      return;
    }

    if (target.isSimulated) {
      // Pair immediately with the waiting simulated player as a bot-backed online match
      this.leaveSession(false);
      this.roomCode = target.id;
      this.role = 'host';
      this.isBotFallback = true;
      this.hostTurnsEnabled = target.turnsEnabled;
      this.activeTableNumber = target.tableNumber;
      this.opponentPeerId = target.host.peerId;
      this.opponentName = target.host.name;

      // Update simulated table to 'playing'
      target.guest = { peerId: this.peerId, name: this.localName, isBot: false };
      target.status = 'playing';
      target.updatedAt = Date.now();
      this.emitGroupTables();

      this.setStatus('connected', `Joined Table ${target.tableNumber} vs ${target.host.name}`);
      this.callbacks.onMatchReady({
        role: 'host',
        roomCode: target.id,
        isBotFallback: true,
        turnsEnabled: target.turnsEnabled,
        opponentName: target.host.name,
        tableNumber: target.tableNumber,
      });
      return;
    }

    // Real cross-tab table: join via room code handshake
    this.activeTableNumber = target.tableNumber;
    this.joinRoom(target.id, turnsEnabled, target.tableNumber);
  }

  /**
   * Auto-Pair (2-by-2):
   * 1. Immediately joins any real waiting cross-tab table if available.
   * 2. Otherwise broadcasts a brief pair-seek so two real tabs pair into a fresh table.
   * 3. If solo testing and no other tab responds within 600ms, pairs into an open group table
   *    (or creates a paired table with a waiting hall opponent) so play starts smoothly.
   */
  public autoPairGroupTable(turnsEnabled = true): void {
    this.pruneStaleTables();
    // 1. Check for any real waiting cross-tab table
    for (const table of this.realTables.values()) {
      if (table.status === 'waiting' && table.host.peerId !== this.peerId) {
        this.joinGroupTable(table.id, turnsEnabled);
        return;
      }
    }

    // 2. Broadcast seek for another real player also auto-pairing
    this.leaveSession(false);
    this.isBotFallback = false;
    this.hostTurnsEnabled = turnsEnabled;
    this.ensureRelay().subscribe(TOPIC_LOBBY);
    this.setStatus('searching', 'Auto-pairing into a 2-player table…');

    const sendSeek = () => {
      if (this.status !== 'searching') return;
      this.post({
        type: 'quickmatch_seek',
        from: this.peerId,
        ts: Date.now(),
        turnsEnabled: this.hostTurnsEnabled,
        name: this.localName,
      });
    };

    sendSeek();
    this.quickMatchIntervalId = window.setInterval(sendSeek, 300);

    // 3. Fallback to an open simulated waiting table for instant solo play
    this.autoPairFallbackId = window.setTimeout(() => {
      if (this.status !== 'searching') return;
      const openSim = this.simTables.find((t) => t.status === 'waiting' && !t.guest);
      if (openSim) {
        openSim.turnsEnabled = turnsEnabled;
        this.joinGroupTable(openSim.id, turnsEnabled);
      } else {
        // Create a fresh paired table with a hall bot
        const tableNumber = this.nextAvailableTableNumber();
        const botName = SIM_BOT_NAMES[Math.floor(Math.random() * SIM_BOT_NAMES.length)];
        const newSim: GroupTable = {
          id: generateRoomCode(),
          tableNumber,
          status: 'waiting',
          turnsEnabled,
          host: { peerId: `bot_${tableNumber}`, name: botName, isBot: true },
          guest: null,
          updatedAt: Date.now(),
          isSimulated: true,
        };
        this.simTables.push(newSim);
        this.joinGroupTable(newSim.id, turnsEnabled);
      }
    }, 650);
  }

  /**
   * Creates and registers a private room code (auto-generated or custom 4-8 chars).
   */
  public createRoom(customCode?: string, turnsEnabled = true): string {
    this.leaveSession(false);
    const normalized = customCode ? extractRoomCode(customCode) : '';
    const code = normalized.length >= 4 ? normalized : generateRoomCode();
    this.roomCode = code;
    this.role = 'host';
    this.isBotFallback = false;
    this.hostTurnsEnabled = turnsEnabled;
    this.activeTableNumber = null;
    this.opponentName = 'Waiting…';
    this.subscribeRoomTopic(code);
    this.setStatus('waiting_room', 'Room ready. Share code or link with Player 2…');
    this.startHostAnnounce();
    return code;
  }

  /**
   * Joins a room by 4-8 character code or full invite link.
   */
  public joinRoom(rawCode: string, turnsEnabled = true, tableNumber: number | null = null): void {
    const code = extractRoomCode(rawCode);
    if (code.length < 4) {
      this.setStatus('error', 'Enter a valid 4–8 character room code or invite link.');
      return;
    }

    this.leaveSession(false);
    this.roomCode = code;
    this.role = 'guest';
    this.isBotFallback = false;
    this.hostTurnsEnabled = turnsEnabled;
    this.activeTableNumber = tableNumber;
    this.subscribeRoomTopic(code);
    this.setStatus('joining', `Connecting to room ${code}…`);

    const sendJoinReq = () => {
      if (this.status !== 'joining' || this.roomCode !== code) return;
      this.post({
        type: 'room_join_req',
        from: this.peerId,
        roomCode: code,
        guestName: this.localName,
      });
    };

    sendJoinReq();
    this.joinRetryId = window.setInterval(sendJoinReq, 1200);

    this.joinTimeoutId = window.setTimeout(() => {
      if (this.status === 'joining' && this.roomCode === code) {
        this.clearTimers();
        this.unsubscribeRoomTopic();
        this.roomCode = null;
        this.role = null;
        this.activeTableNumber = null;
        this.setStatus(
          'error',
          `No open room found for ${code}. Check the code/link or ask the host to create it first.`
        );
      }
    }, 25000);
  }

  public startQuickMatch(turnsEnabled = true): void {
    this.leaveSession(false);
    this.isBotFallback = false;
    this.hostTurnsEnabled = turnsEnabled;
    this.activeTableNumber = null;
    this.ensureRelay().subscribe(TOPIC_LOBBY);
    this.setStatus('searching', 'Searching for an opponent…');

    const sendSeek = () => {
      if (this.status !== 'searching') return;
      this.post({
        type: 'quickmatch_seek',
        from: this.peerId,
        ts: Date.now(),
        turnsEnabled: this.hostTurnsEnabled,
        name: this.localName,
      });
    };

    sendSeek();
    this.quickMatchIntervalId = window.setInterval(sendSeek, 1000);
  }

  public startPracticeBotMatch(turnsEnabled = true): void {
    const keepTable = this.activeTableNumber;
    const botName = SIM_BOT_NAMES[Math.floor(Math.random() * SIM_BOT_NAMES.length)];
    this.clearTimers();
    const code = this.roomCode ?? generateRoomCode();
    this.roomCode = code;
    this.role = 'host';
    this.isBotFallback = true;
    this.hostTurnsEnabled = turnsEnabled;
    this.opponentPeerId = 'practice_bot';
    this.opponentName = keepTable !== null ? `${botName} (Bot)` : 'Practice Bot';

    if (this.localHostedTable) {
      this.localHostedTable.guest = {
        peerId: 'practice_bot',
        name: this.opponentName,
        isBot: true,
      };
      this.localHostedTable.status = 'playing';
      this.localHostedTable.updatedAt = Date.now();
      this.broadcastLocalTable();
      this.emitGroupTables();
    }

    this.setStatus('connected', `Connected to ${this.opponentName}`);
    this.callbacks.onMatchReady({
      role: 'host',
      roomCode: code,
      isBotFallback: true,
      turnsEnabled,
      opponentName: this.opponentName,
      tableNumber: keepTable,
    });
  }

  public setHostTurnsEnabled(turnsEnabled: boolean): void {
    this.hostTurnsEnabled = turnsEnabled;
    if (this.localHostedTable) {
      this.localHostedTable.turnsEnabled = turnsEnabled;
      this.localHostedTable.updatedAt = Date.now();
      this.broadcastLocalTable();
      this.emitGroupTables();
    }
    if (this.status === 'connected' && this.roomCode && !this.isBotFallback) {
      this.post({
        type: 'turns_mode',
        from: this.peerId,
        roomCode: this.roomCode,
        turnsEnabled,
      });
    }
  }

  public sendMove(move: MoveOption, turnCount: number): void {
    if (this.status !== 'connected' || !this.roomCode || this.isBotFallback) return;
    this.post({
      type: 'move',
      from: this.peerId,
      roomCode: this.roomCode,
      move,
      turnCount,
    });
  }

  public sendEndChain(turnCount: number): void {
    if (this.status !== 'connected' || !this.roomCode || this.isBotFallback) return;
    this.post({
      type: 'end_chain',
      from: this.peerId,
      roomCode: this.roomCode,
      turnCount,
    });
  }

  public sendRematchRequest(): void {
    if (this.status !== 'connected' || !this.roomCode) return;
    if (this.isBotFallback) {
      window.setTimeout(() => this.callbacks.onRematchAccepted(), 350);
      return;
    }
    this.post({ type: 'rematch_req', from: this.peerId, roomCode: this.roomCode });
  }

  public sendRematchAccept(): void {
    if (this.status !== 'connected' || !this.roomCode || this.isBotFallback) return;
    this.post({ type: 'rematch_ack', from: this.peerId, roomCode: this.roomCode });
  }

  public leaveSession(notifyPeer = true, silent = false): void {
    if (notifyPeer && this.roomCode && this.status === 'connected' && !this.isBotFallback) {
      this.post({ type: 'leave', from: this.peerId, roomCode: this.roomCode });
    }
    if (this.localHostedTable) {
      this.post({
        type: 'group_table_closed',
        from: this.peerId,
        roomCode: this.localHostedTable.id,
      });
      this.localHostedTable = null;
    }
    // Release any simulated table seat we occupied
    for (const sim of this.simTables) {
      if (sim.guest?.peerId === this.peerId) {
        sim.guest = null;
        sim.status = 'waiting';
        sim.updatedAt = Date.now();
      }
    }

    this.clearTimers();
    this.unsubscribeRoomTopic();
    this.roomCode = null;
    this.role = null;
    this.opponentPeerId = null;
    this.opponentName = 'Opponent';
    this.activeTableNumber = null;
    this.isBotFallback = false;
    if (silent) {
      this.status = 'idle';
    } else {
      this.setStatus('idle');
      this.emitGroupTables();
    }
  }

  public destroy(): void {
    this.leaveSession(true, true);
    if (this.tableSweepIntervalId !== null) {
      window.clearInterval(this.tableSweepIntervalId);
      this.tableSweepIntervalId = null;
    }
    if (this.beforeUnloadHandler) {
      window.removeEventListener('beforeunload', this.beforeUnloadHandler);
      this.beforeUnloadHandler = null;
    }
    if (this.storageHandler) {
      window.removeEventListener('storage', this.storageHandler);
      this.storageHandler = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    this.shutdownRelay();
  }

  /**
   * Leaves the current session and closes the online connection, so that
   * local / AI play never keeps a socket (or a server) busy.
   */
  public exitOnlineMode(): void {
    this.leaveSession(true);
    this.shutdownRelay();
  }

  private shutdownRelay(): void {
    if (!this.relay) return;
    this.relay.destroy();
    this.relay = null;
    this.activeRoomTopic = null;
    if (this.relayState !== 'disconnected') {
      this.relayState = 'disconnected';
      this.callbacks.onRelayStateChange?.('disconnected');
    }
  }

  // ---------------------------------------------------------------------------
  // Internal transport & group table registry
  // ---------------------------------------------------------------------------

  private seedSimulatedTables(): void {
    const now = Date.now();
    this.simTables = [
      {
        id: 'GRP101',
        tableNumber: 1,
        status: 'playing',
        turnsEnabled: true,
        host: { peerId: 'sim_1a', name: 'Aarav', isBot: true },
        guest: { peerId: 'sim_1b', name: 'Maya', isBot: true },
        updatedAt: now,
        isSimulated: true,
      },
      {
        id: 'GRP202',
        tableNumber: 2,
        status: 'waiting',
        turnsEnabled: true,
        host: { peerId: 'sim_2a', name: 'Kiran', isBot: true },
        guest: null,
        updatedAt: now,
        isSimulated: true,
      },
      {
        id: 'GRP303',
        tableNumber: 3,
        status: 'playing',
        turnsEnabled: false,
        host: { peerId: 'sim_3a', name: 'Priya', isBot: true },
        guest: { peerId: 'sim_3b', name: 'Leo', isBot: true },
        updatedAt: now,
        isSimulated: true,
      },
      {
        id: 'GRP404',
        tableNumber: 4,
        status: 'waiting',
        turnsEnabled: false,
        host: { peerId: 'sim_4a', name: 'Dev', isBot: true },
        guest: null,
        updatedAt: now,
        isSimulated: true,
      },
    ];
  }

  private nextAvailableTableNumber(): number {
    const used = new Set<number>();
    if (this.localHostedTable) used.add(this.localHostedTable.tableNumber);
    for (const t of this.realTables.values()) used.add(t.tableNumber);
    for (const t of this.simTables) used.add(t.tableNumber);
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }

  private startTableSweep(): void {
    this.tableSweepIntervalId = window.setInterval(() => {
      const changed = this.pruneStaleTables();
      if (this.localHostedTable) {
        this.localHostedTable.updatedAt = Date.now();
        this.broadcastLocalTable();
      }
      if (changed) {
        this.emitGroupTables();
      }
    }, 5000);
  }

  private pruneStaleTables(): boolean {
    const cutoff = Date.now() - 6500;
    let changed = false;
    for (const [id, table] of this.realTables.entries()) {
      if (table.updatedAt < cutoff) {
        this.realTables.delete(id);
        changed = true;
      }
    }
    return changed;
  }

  private broadcastLocalTable(): void {
    if (!this.localHostedTable) return;
    this.post({
      type: 'group_table_announce',
      from: this.peerId,
      table: { ...this.localHostedTable, updatedAt: Date.now(), isSimulated: false },
    });
  }

  private emitGroupTables(): void {
    this.callbacks.onGroupTablesChange(this.getGroupTables());
  }

  private subscribeRoomTopic(roomCode: string): void {
    const topic = `${TOPIC_ROOM_PREFIX}${roomCode}`;
    if (this.activeRoomTopic && this.activeRoomTopic !== topic) {
      this.relay?.unsubscribe(this.activeRoomTopic);
    }
    this.activeRoomTopic = topic;
    this.ensureRelay().subscribe(topic);
  }

  private unsubscribeRoomTopic(): void {
    if (this.activeRoomTopic) {
      this.relay?.unsubscribe(this.activeRoomTopic);
      this.activeRoomTopic = null;
    }
  }

  /**
   * Creates the relay client on first use. Online play is the only mode that
   * talks to a server, so the socket is opened when the player enters online
   * play and torn down again by exitOnlineMode().
   */
  private ensureRelay(): MqttRelayClient {
    if (this.relay) return this.relay;
    this.relay = new MqttRelayClient({
      clientId: `hxc_${this.peerId.slice(2, 16)}`,
      onStateChange: (state) => {
        this.relayState = state;
        this.callbacks.onRelayStateChange?.(state);
        if (state === 'connected') {
          if (this.status === 'waiting_room' && this.role === 'host' && this.roomCode) {
            this.post({
              type: 'room_host_ready',
              from: this.peerId,
              roomCode: this.roomCode,
              turnsEnabled: this.hostTurnsEnabled,
              hostName: this.localName,
              tableNumber: this.activeTableNumber ?? undefined,
            });
          } else if (this.status === 'joining' && this.role === 'guest' && this.roomCode) {
            this.post({
              type: 'room_join_req',
              from: this.peerId,
              roomCode: this.roomCode,
              guestName: this.localName,
            });
          }
        }
      },
      onMessage: (_topic, payload) => {
        try {
          const parsed = JSON.parse(payload) as WireEnvelope;
          if (parsed && typeof parsed.type === 'string') {
            this.handleEnvelope(parsed);
          }
        } catch {
          // Ignore malformed relay payload
        }
      },
    });

    return this.relay;
  }

  private initTransports(): void {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (ev: MessageEvent<WireEnvelope>) => {
          if (ev.data) this.handleEnvelope(ev.data);
        };
      } catch {
        this.channel = null;
      }
    }

    this.storageHandler = (ev: StorageEvent) => {
      if (ev.key !== STORAGE_WIRE_KEY || !ev.newValue) return;
      try {
        const parsed = JSON.parse(ev.newValue) as WireEnvelope;
        if (parsed && typeof parsed.type === 'string') {
          this.handleEnvelope(parsed);
        }
      } catch {
        // Ignore malformed storage payload
      }
    };
    try {
      window.addEventListener('storage', this.storageHandler);
    } catch {
      this.storageHandler = null;
    }

    this.beforeUnloadHandler = () => {
      if (this.localHostedTable) {
        this.post({
          type: 'group_table_closed',
          from: this.peerId,
          roomCode: this.localHostedTable.id,
        });
      }
      if (this.roomCode && this.status === 'connected' && !this.isBotFallback) {
        this.post({ type: 'leave', from: this.peerId, roomCode: this.roomCode });
      }
    };
    window.addEventListener('beforeunload', this.beforeUnloadHandler);
  }

  private clearTimers(): void {
    if (this.joinRetryId !== null) {
      window.clearInterval(this.joinRetryId);
      this.joinRetryId = null;
    }
    if (this.joinTimeoutId !== null) {
      window.clearTimeout(this.joinTimeoutId);
      this.joinTimeoutId = null;
    }
    if (this.hostAnnounceId !== null) {
      window.clearInterval(this.hostAnnounceId);
      this.hostAnnounceId = null;
    }
    if (this.quickMatchIntervalId !== null) {
      window.clearInterval(this.quickMatchIntervalId);
      this.quickMatchIntervalId = null;
    }
    if (this.autoPairFallbackId !== null) {
      window.clearTimeout(this.autoPairFallbackId);
      this.autoPairFallbackId = null;
    }
    if (this.heartbeatIntervalId !== null) {
      window.clearInterval(this.heartbeatIntervalId);
      this.heartbeatIntervalId = null;
    }
  }

  private startHostAnnounce(): void {
    const announce = () => {
      if (this.status !== 'waiting_room' || !this.roomCode || this.role !== 'host') return;
      this.post({
        type: 'room_host_ready',
        from: this.peerId,
        roomCode: this.roomCode,
        turnsEnabled: this.hostTurnsEnabled,
        hostName: this.localName,
        tableNumber: this.activeTableNumber ?? undefined,
      });
      if (this.localHostedTable) {
        this.broadcastLocalTable();
      }
    };
    announce();
    this.hostAnnounceId = window.setInterval(announce, 3000);
  }

  private startHeartbeat(): void {
    this.lastPongAt = Date.now();
    if (this.heartbeatIntervalId !== null) {
      window.clearInterval(this.heartbeatIntervalId);
    }
    this.heartbeatIntervalId = window.setInterval(() => {
      if (this.status !== 'connected' || !this.roomCode || this.isBotFallback) return;
      if (Date.now() - this.lastPongAt > 30000) {
        this.handleDisconnect();
        return;
      }
      this.post({ type: 'ping', from: this.peerId, roomCode: this.roomCode });
    }, 10000);
  }

  private handleDisconnect(): void {
    if (this.status !== 'connected') return;
    this.clearTimers();
    this.opponentPeerId = null;
    if (this.localHostedTable) {
      this.post({
        type: 'group_table_closed',
        from: this.peerId,
        roomCode: this.localHostedTable.id,
      });
      this.localHostedTable = null;
      this.emitGroupTables();
    }
    this.setStatus('disconnected', 'Opponent disconnected.');
    this.callbacks.onOpponentDisconnected();
  }

  private setStatus(status: OnlineStatus, message?: string): void {
    this.status = status;
    this.callbacks.onStatusChange(status, message);
  }

  private post(msg: WirePayload): void {
    const envelope: WireEnvelope = {
      ...msg,
      msgId: `${this.peerId}_${++this.msgSeq}_${Math.random().toString(36).slice(2, 6)}`,
      sentAt: Date.now(),
    };
    const serialized = JSON.stringify(envelope);

    if (this.relay) {
      const topic =
        'roomCode' in msg &&
        msg.roomCode &&
        msg.type !== 'group_table_closed'
          ? `${TOPIC_ROOM_PREFIX}${msg.roomCode}`
          : TOPIC_LOBBY;
      this.relay.publish(topic, serialized, false);
    }

    if (this.channel) {
      try {
        this.channel.postMessage(envelope);
      } catch {
        // Ignore postMessage failures if channel closed
      }
    }

    try {
      window.localStorage.setItem(STORAGE_WIRE_KEY, serialized);
    } catch {
      // Ignore storage errors inside sandboxed iframes
    }
  }

  private handleEnvelope(envelope: WireEnvelope): void {
    if (!envelope || envelope.from === this.peerId) return;
    if (envelope.msgId) {
      if (this.seenMsgIds.has(envelope.msgId)) return;
      this.seenMsgIds.add(envelope.msgId);
      if (this.seenMsgIds.size > 320) {
        const first = this.seenMsgIds.values().next().value;
        if (first) this.seenMsgIds.delete(first);
      }
    }
    this.handleMessage(envelope);
  }

  private handleMessage(msg: WirePayload): void {
    switch (msg.type) {
      case 'group_lobby_query': {
        if (this.localHostedTable) {
          this.broadcastLocalTable();
        }
        break;
      }

      case 'group_table_announce': {
        const incoming: GroupTable = {
          ...msg.table,
          updatedAt: Date.now(),
          isSimulated: false,
        };
        this.realTables.set(incoming.id, incoming);
        this.emitGroupTables();
        break;
      }

      case 'group_table_closed': {
        if (this.realTables.delete(msg.roomCode)) {
          this.emitGroupTables();
        }
        break;
      }

      case 'room_host_ready': {
        if (this.roomCode !== msg.roomCode) return;
        if (this.status === 'joining') {
          this.post({
            type: 'room_join_req',
            from: this.peerId,
            roomCode: this.roomCode,
            guestName: this.localName,
          });
        } else if (this.status === 'waiting_room' && this.role === 'host') {
          if (this.peerId < msg.from) {
            this.clearTimers();
            this.opponentPeerId = msg.from;
            this.opponentName = sanitizeNickname(msg.hostName, 'Opponent');
            if (this.localHostedTable) {
              this.localHostedTable.guest = {
                peerId: msg.from,
                name: this.opponentName,
                isBot: false,
              };
              this.localHostedTable.status = 'playing';
              this.broadcastLocalTable();
              this.emitGroupTables();
            }
            this.post({
              type: 'room_join_ack',
              from: this.peerId,
              to: msg.from,
              roomCode: this.roomCode,
              turnsEnabled: this.hostTurnsEnabled,
              hostName: this.localName,
              tableNumber: this.activeTableNumber ?? undefined,
            });
            this.setStatus('connected', 'Both players ready!');
            this.startHeartbeat();
            this.callbacks.onMatchReady({
              role: 'host',
              roomCode: this.roomCode,
              isBotFallback: false,
              turnsEnabled: this.hostTurnsEnabled,
              opponentName: this.opponentName,
              tableNumber: this.activeTableNumber,
            });
          } else {
            this.post({
              type: 'room_join_req',
              from: this.peerId,
              roomCode: this.roomCode,
              guestName: this.localName,
            });
          }
        }
        break;
      }

      case 'room_join_req': {
        if (this.roomCode !== msg.roomCode || this.role !== 'host') return;
        if (this.status === 'waiting_room') {
          this.clearTimers();
          this.opponentPeerId = msg.from;
          this.opponentName = sanitizeNickname(msg.guestName, 'Player 2');
          if (this.localHostedTable) {
            this.localHostedTable.guest = {
              peerId: msg.from,
              name: this.opponentName,
              isBot: false,
            };
            this.localHostedTable.status = 'playing';
            this.localHostedTable.updatedAt = Date.now();
            this.broadcastLocalTable();
            this.emitGroupTables();
          }
          this.post({
            type: 'room_join_ack',
            from: this.peerId,
            to: msg.from,
            roomCode: this.roomCode,
            turnsEnabled: this.hostTurnsEnabled,
            hostName: this.localName,
            tableNumber: this.activeTableNumber ?? undefined,
          });
          this.setStatus('connected', `${this.opponentName} joined!`);
          this.startHeartbeat();
          this.callbacks.onMatchReady({
            role: 'host',
            roomCode: this.roomCode,
            isBotFallback: false,
            turnsEnabled: this.hostTurnsEnabled,
            opponentName: this.opponentName,
            tableNumber: this.activeTableNumber,
          });
        } else if (this.status === 'connected') {
          if (msg.from === this.opponentPeerId) {
            // Re-send ack if guest missed initial ack packet over network
            this.post({
              type: 'room_join_ack',
              from: this.peerId,
              to: msg.from,
              roomCode: this.roomCode,
              turnsEnabled: this.hostTurnsEnabled,
              hostName: this.localName,
              tableNumber: this.activeTableNumber ?? undefined,
            });
          } else {
            this.post({
              type: 'room_full',
              from: this.peerId,
              to: msg.from,
              roomCode: this.roomCode,
            });
          }
        }
        break;
      }

      case 'room_join_ack': {
        if (
          msg.to !== this.peerId ||
          (this.status !== 'joining' && this.status !== 'waiting_room') ||
          this.roomCode !== msg.roomCode
        ) {
          return;
        }
        this.clearTimers();
        this.opponentPeerId = msg.from;
        this.opponentName = sanitizeNickname(msg.hostName, 'Player 1');
        this.role = 'guest';
        this.hostTurnsEnabled = msg.turnsEnabled;
        if (typeof msg.tableNumber === 'number') {
          this.activeTableNumber = msg.tableNumber;
        }
        this.setStatus('connected', `Connected to ${this.opponentName}!`);
        this.startHeartbeat();
        this.callbacks.onMatchReady({
          role: 'guest',
          roomCode: this.roomCode,
          isBotFallback: false,
          turnsEnabled: msg.turnsEnabled,
          opponentName: this.opponentName,
          tableNumber: this.activeTableNumber,
        });
        break;
      }

      case 'room_full': {
        if (msg.to !== this.peerId || this.status !== 'joining') return;
        this.clearTimers();
        this.roomCode = null;
        this.role = null;
        this.activeTableNumber = null;
        this.setStatus('error', 'That table already has two players.');
        break;
      }

      case 'quickmatch_seek': {
        if (this.status !== 'searching') return;
        if (this.peerId < msg.from) {
          const code = generateRoomCode();
          const tableNumber = this.nextAvailableTableNumber();
          this.roomCode = code;
          this.subscribeRoomTopic(code);
          this.role = 'host';
          this.opponentPeerId = msg.from;
          this.opponentName = sanitizeNickname(msg.name, 'Opponent');
          this.activeTableNumber = tableNumber;
          this.clearTimers();
          this.localHostedTable = {
            id: code,
            tableNumber,
            status: 'playing',
            turnsEnabled: this.hostTurnsEnabled,
            host: { peerId: this.peerId, name: this.localName, isBot: false },
            guest: { peerId: msg.from, name: this.opponentName, isBot: false },
            updatedAt: Date.now(),
            isSimulated: false,
          };
          this.broadcastLocalTable();
          this.emitGroupTables();
          this.post({
            type: 'quickmatch_offer',
            from: this.peerId,
            to: msg.from,
            roomCode: code,
            turnsEnabled: this.hostTurnsEnabled,
            hostName: this.localName,
            tableNumber,
          });
        }
        break;
      }

      case 'quickmatch_offer': {
        if (msg.to !== this.peerId || this.status !== 'searching') return;
        this.clearTimers();
        this.roomCode = msg.roomCode;
        this.subscribeRoomTopic(msg.roomCode);
        this.role = 'guest';
        this.opponentPeerId = msg.from;
        this.opponentName = sanitizeNickname(msg.hostName, 'Opponent');
        this.hostTurnsEnabled = msg.turnsEnabled;
        this.activeTableNumber = typeof msg.tableNumber === 'number' ? msg.tableNumber : null;
        this.post({
          type: 'quickmatch_accept',
          from: this.peerId,
          to: msg.from,
          roomCode: msg.roomCode,
          guestName: this.localName,
        });
        this.setStatus('connected', 'Match found!');
        this.startHeartbeat();
        this.callbacks.onMatchReady({
          role: 'guest',
          roomCode: msg.roomCode,
          isBotFallback: false,
          turnsEnabled: msg.turnsEnabled,
          opponentName: this.opponentName,
          tableNumber: this.activeTableNumber,
        });
        break;
      }

      case 'quickmatch_accept': {
        if (msg.to !== this.peerId || this.roomCode !== msg.roomCode) return;
        this.clearTimers();
        this.opponentPeerId = msg.from;
        this.opponentName = sanitizeNickname(msg.guestName, this.opponentName);
        if (this.localHostedTable) {
          this.localHostedTable.guest = {
            peerId: msg.from,
            name: this.opponentName,
            isBot: false,
          };
          this.localHostedTable.status = 'playing';
          this.broadcastLocalTable();
          this.emitGroupTables();
        }
        this.setStatus('connected', 'Match found!');
        this.startHeartbeat();
        this.callbacks.onMatchReady({
          role: 'host',
          roomCode: msg.roomCode,
          isBotFallback: false,
          turnsEnabled: this.hostTurnsEnabled,
          opponentName: this.opponentName,
          tableNumber: this.activeTableNumber,
        });
        break;
      }

      case 'move': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        if (this.opponentPeerId && msg.from !== this.opponentPeerId) return;
        this.lastPongAt = Date.now();
        this.callbacks.onRemoteMove(msg.move, msg.turnCount);
        break;
      }

      case 'end_chain': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        if (this.opponentPeerId && msg.from !== this.opponentPeerId) return;
        this.lastPongAt = Date.now();
        this.callbacks.onRemoteEndChain(msg.turnCount);
        break;
      }

      case 'turns_mode': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        if (this.opponentPeerId && msg.from !== this.opponentPeerId) return;
        this.lastPongAt = Date.now();
        this.hostTurnsEnabled = msg.turnsEnabled;
        this.callbacks.onRemoteTurnsMode(msg.turnsEnabled);
        break;
      }

      case 'rematch_req': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        this.lastPongAt = Date.now();
        this.callbacks.onRematchRequested();
        break;
      }

      case 'rematch_ack': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        this.lastPongAt = Date.now();
        this.callbacks.onRematchAccepted();
        break;
      }

      case 'ping': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        this.lastPongAt = Date.now();
        this.post({ type: 'pong', from: this.peerId, roomCode: this.roomCode });
        break;
      }

      case 'pong': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        this.lastPongAt = Date.now();
        break;
      }

      case 'leave': {
        if (this.status !== 'connected' || msg.roomCode !== this.roomCode) return;
        this.handleDisconnect();
        break;
      }
    }
  }
}
