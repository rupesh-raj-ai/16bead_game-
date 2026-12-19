import Phaser from 'phaser';
import { chooseAIMove, type RecentMoveRecord } from '../ai';
import {
  BOARD_EDGES,
  BOARD_NODES,
  CENTER_NODE_ID,
  countRemaining,
  createInitialBoardState,
  executeMove,
  finishTurn,
  getValidMovesForNode,
  isGameOver,
  NO_CAPTURE_DRAW_LIMIT,
  opponentOf,
} from '../board';
import { extractRoomCode, getInitialInviteCodeFromUrl, OnlineManager } from '../online';
import { OnlineLobbyUI } from '../onlineLobbyUI';
import { loadStats, saveStats } from '../platform';
import type {
  AIDifficulty,
  BoardState,
  GameMode,
  GameScreen,
  GroupTable,
  MoveOption,
  OnlineLobbyTab,
  OnlineRole,
  OnlineStatus,
  PlayerId,
  SavedStats,
} from '../types';

const FONT_DISPLAY = "'Spectral', Georgia, serif";
const FONT_UI = "'Varela Round', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const TEXT_RES = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);

interface BeadVisual {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  player: PlayerId;
  nodeId: number;
}

interface LayoutMetrics {
  width: number;
  height: number;
  isPortrait: boolean;
  step: number;
  boardCx: number;
  boardCy: number;
  boardW: number;
  boardH: number;
  beadDiameter: number;
  hitRadius: number;
}

type ButtonStyle = 'primary' | 'secondary' | 'accent' | 'selected';

interface UIButton {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  sublabel?: Phaser.GameObjects.Text;
  width: number;
  height: number;
  style: ButtonStyle;
  onClick: () => void;
  hovered: boolean;
}

type QueuedRemoteAction =
  | { kind: 'move'; move: MoveOption }
  | { kind: 'end_chain' };

export class GameScene extends Phaser.Scene {
  public screen: GameScreen = 'title';
  public mode: GameMode = 'pass_and_play';
  public difficulty: AIDifficulty = 'medium';
  public turnsEnabled = true;
  public onlineStatus: OnlineStatus = 'idle';
  public onlineRoomCode: string | null = null;
  public onlineRole: OnlineRole = null;
  public aiThinking = false;
  public boardState: BoardState = createInitialBoardState(true);
  public rulesOpen = false;
  public quitOpen = false;
  private quitMode: 'match' | 'app' = 'match';
  public stats: SavedStats = {
    ivoryWins: 0,
    crimsonWins: 0,
    draws: 0,
    muted: false,
    preferredMode: 'pass_and_play',
    preferredDifficulty: 'medium',
    turnsEnabled: true,
  };

  private layout!: LayoutMetrics;
  private isAnimating = false;
  private pulseTime = 0;
  private bgmStarted = false;
  private bgmSound: Phaser.Sound.BaseSound | null = null;

  // AI & Online state
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private aiQueuedSteps: MoveOption[] = [];
  private aiRecentMoves: RecentMoveRecord[] = [];
  private onlineManager!: OnlineManager;
  private onlineLobbyUI!: OnlineLobbyUI;
  private remoteQueue: QueuedRemoteAction[] = [];
  private disconnectOpen = false;
  private rematchLocalRequested = false;
  private rematchRemoteRequested = false;

  // Layers
  private tabletopImage!: Phaser.GameObjects.Image;
  private tabletopVignette!: Phaser.GameObjects.Graphics;
  private boardLayer!: Phaser.GameObjects.Container;
  private boardShadowGfx!: Phaser.GameObjects.Graphics;
  private boardWoodImage!: Phaser.GameObjects.Image;
  private boardFrameGfx!: Phaser.GameObjects.Graphics;
  private boardLinesGfx!: Phaser.GameObjects.Graphics;
  private highlightGfx!: Phaser.GameObjects.Graphics;
  private beadLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;

  // Bead visuals indexed by nodeId (0..36)
  private beadVisuals: (BeadVisual | null)[] = new Array(37).fill(null);
  private currentValidMoves: MoveOption[] = [];

  // HUD
  private hudLayer!: Phaser.GameObjects.Container;
  private modeBadgeBg!: Phaser.GameObjects.Graphics;
  private modeBadgeText!: Phaser.GameObjects.Text;
  private modeBadge!: Phaser.GameObjects.Container;
  private p1Card!: Phaser.GameObjects.Container;
  private p2Card!: Phaser.GameObjects.Container;
  private p1CardBg!: Phaser.GameObjects.Graphics;
  private p2CardBg!: Phaser.GameObjects.Graphics;
  private p1Icon!: Phaser.GameObjects.Image;
  private p2Icon!: Phaser.GameObjects.Image;
  private p1Title!: Phaser.GameObjects.Text;
  private p2Title!: Phaser.GameObjects.Text;
  private p1StatsText!: Phaser.GameObjects.Text;
  private p2StatsText!: Phaser.GameObjects.Text;
  private p1TurnBadge!: Phaser.GameObjects.Text;
  private p2TurnBadge!: Phaser.GameObjects.Text;
  private p1TrayGfx!: Phaser.GameObjects.Graphics;
  private p2TrayGfx!: Phaser.GameObjects.Graphics;
  private chainBanner!: Phaser.GameObjects.Container;
  private chainBannerBg!: Phaser.GameObjects.Graphics;
  private chainBannerText!: Phaser.GameObjects.Text;

  // Utility buttons
  private btnMenu!: UIButton;
  private btnRules!: UIButton;
  private btnRestart!: UIButton;
  private btnMute!: UIButton;
  private btnHudTurns!: UIButton;
  private btnEndTurn!: UIButton;

  // Title Overlay
  private titleOverlay!: Phaser.GameObjects.Container;
  private titleDim!: Phaser.GameObjects.Rectangle;
  private titleCard!: Phaser.GameObjects.Container;
  private titleCardBg!: Phaser.GameObjects.Graphics;
  private titleHeading!: Phaser.GameObjects.Text;
  private titleSub!: Phaser.GameObjects.Text;
  private titleRecord!: Phaser.GameObjects.Text;
  private btnModePass!: UIButton;
  private btnModeAI!: UIButton;
  private btnModeOnline!: UIButton;
  private difficultyRow!: Phaser.GameObjects.Container;
  private btnDiffEasy!: UIButton;
  private btnDiffMedium!: UIButton;
  private btnDiffHard!: UIButton;
  private btnTitleTurns!: UIButton;
  private btnPlayMatch!: UIButton;
  private btnTitleRules!: UIButton;
  private btnTitleExit!: UIButton;

  // Rules Overlay
  private rulesOverlay!: Phaser.GameObjects.Container;
  private rulesDim!: Phaser.GameObjects.Rectangle;
  private rulesCard!: Phaser.GameObjects.Container;
  private rulesCardBg!: Phaser.GameObjects.Graphics;
  private rulesTitle!: Phaser.GameObjects.Text;
  private rulesBody!: Phaser.GameObjects.Text;
  private btnRulesClose!: UIButton;

  // Victory Overlay
  private victoryOverlay!: Phaser.GameObjects.Container;
  private victoryDim!: Phaser.GameObjects.Rectangle;
  private victoryCard!: Phaser.GameObjects.Container;
  private victoryCardBg!: Phaser.GameObjects.Graphics;
  private victoryIcon!: Phaser.GameObjects.Image;
  private victoryTitle!: Phaser.GameObjects.Text;
  private victoryReason!: Phaser.GameObjects.Text;
  private victorySummary!: Phaser.GameObjects.Text;
  private btnPlayAgain!: UIButton;
  private btnVictoryMenu!: UIButton;

  // Disconnect Overlay
  private disconnectOverlay!: Phaser.GameObjects.Container;
  private disconnectDim!: Phaser.GameObjects.Rectangle;
  private disconnectCard!: Phaser.GameObjects.Container;
  private disconnectCardBg!: Phaser.GameObjects.Graphics;
  private disconnectTitle!: Phaser.GameObjects.Text;
  private disconnectBody!: Phaser.GameObjects.Text;
  private btnContinueAI!: UIButton;
  private btnDisconnectMenu!: UIButton;

  // Quit Match Confirmation Overlay
  private quitOverlay!: Phaser.GameObjects.Container;
  private quitDim!: Phaser.GameObjects.Rectangle;
  private quitCard!: Phaser.GameObjects.Container;
  private quitCardBg!: Phaser.GameObjects.Graphics;
  private quitTitle!: Phaser.GameObjects.Text;
  private quitBody!: Phaser.GameObjects.Text;
  private btnQuitConfirm!: UIButton;
  private btnQuitResume!: UIButton;

  private resizeHandler?: (gameSize: Phaser.Structs.Size) => void;

  constructor() {
    super({ key: 'GameScene' });
  }

  preload(): void {
    this.load.image('tabletop', 'assets/backgrounds/tabletop.png');
    this.load.image('board_wood', 'assets/backgrounds/board_wood.png');
    this.load.image('bead_ivory', 'assets/sprites/bead_ivory.png');
    this.load.image('bead_crimson', 'assets/sprites/bead_crimson.png');

    this.load.audio('bgm_tabletop', 'assets/audio/bgm_tabletop.mp3');
    this.load.audio('sfx_select', 'assets/audio/select.wav');
    this.load.audio('sfx_move', 'assets/audio/move.wav');
    this.load.audio('sfx_capture', 'assets/audio/capture.wav');
    this.load.audio('sfx_chain', 'assets/audio/chain.wav');
    this.load.audio('sfx_victory', 'assets/audio/victory.wav');
    this.load.audio('sfx_ui', 'assets/audio/ui_click.wav');
  }

  create(): void {
    // Reset per-run flags
    this.screen = 'title';
    this.mode = 'pass_and_play';
    this.difficulty = 'medium';
    this.turnsEnabled = true;
    this.onlineStatus = 'idle';
    this.onlineRoomCode = null;
    this.onlineRole = null;
    this.aiThinking = false;
    this.aiTimer = null;
    this.aiQueuedSteps = [];
    this.aiRecentMoves = [];
    this.remoteQueue = [];
    this.disconnectOpen = false;
    this.rematchLocalRequested = false;
    this.rematchRemoteRequested = false;

    this.boardState = createInitialBoardState(this.turnsEnabled);
    this.rulesOpen = false;
    this.quitOpen = false;
    this.isAnimating = false;
    this.pulseTime = 0;
    this.currentValidMoves = [];
    this.beadVisuals = new Array(37).fill(null);

    this.initOnlineSystems();

    this.ensureSparkTexture();
    this.buildLayers();
    this.buildHud();
    this.buildTitleOverlay();
    this.buildRulesOverlay();
    this.buildVictoryOverlay();
    this.buildDisconnectOverlay();
    this.buildQuitOverlay();

    this.layout = this.computeLayout(this.scale.width, this.scale.height);
    this.applyLayout();
    this.rebuildBeadVisuals();
    this.refreshTitleSelectionUI();
    this.refreshHud();
    this.refreshOverlays();

    // Pointer interaction on board
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.unlockAudio();
      if (
        this.screen !== 'playing' ||
        this.rulesOpen ||
        this.quitOpen ||
        this.disconnectOpen ||
        this.isLobbyOpen() ||
        this.isAnimating
      ) {
        return;
      }
      this.handleBoardPointerDown(pointer.x, pointer.y);
    });

    // Keyboard shortcuts (ignored while typing inside the online lobby room code input)
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.isLobbyOpen()) return;
      this.unlockAudio();
      if (this.rulesOpen) {
        this.toggleRules(false);
      } else if (this.disconnectOpen) {
        this.returnToMenu();
      } else if (this.screen === 'title') {
        this.handlePrimaryTitleAction();
      } else if (this.screen === 'gameover') {
        this.handlePlayAgainClick();
      }
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (this.isLobbyOpen()) return;
      this.unlockAudio();
      if (this.rulesOpen) {
        this.toggleRules(false);
      } else if (this.screen === 'title') {
        this.handlePrimaryTitleAction();
      } else if (this.screen === 'gameover') {
        this.handlePlayAgainClick();
      } else if (this.screen === 'playing' && this.boardState.chainNode !== null) {
        this.endChainTurn();
      }
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.quitOpen) {
        this.toggleQuitConfirm(false);
      } else if (this.isLobbyOpen()) {
        this.closeOnlineLobby();
      } else if (this.rulesOpen) {
        this.toggleRules(false);
      } else if (this.screen === 'playing') {
        this.toggleQuitConfirm(true);
      }
    });

    // Responsive resize listener
    this.resizeHandler = (gameSize: Phaser.Structs.Size) => {
      if (!this.scene.isActive()) return;
      this.layout = this.computeLayout(gameSize.width, gameSize.height);
      this.applyLayout();
      this.syncBeadPositionsImmediate();
      this.refreshHud();
      this.refreshOverlays();
    };
    this.scale.on('resize', this.resizeHandler);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cancelAI();
      if (this.resizeHandler) {
        this.scale.off('resize', this.resizeHandler);
        this.resizeHandler = undefined;
      }
      this.onlineLobbyUI?.destroy();
      this.onlineManager?.destroy();
      if (window.handleHexapawnInvite) {
        delete window.handleHexapawnInvite;
      }
      if (window.handleNativeBack) {
        delete window.handleNativeBack;
      }
      this.bgmSound?.stop();
      this.bgmSound = null;
      this.bgmStarted = false;
    });

    // Hydrate saved stats asynchronously without blocking boot
    void loadStats().then((loaded) => {
      if (!this.scene.isActive()) return;
      this.stats = loaded;
      this.sound.mute = this.stats.muted;
      if (loaded.preferredDifficulty) {
        this.difficulty = loaded.preferredDifficulty;
      }
      if (loaded.preferredMode && loaded.preferredMode !== 'online') {
        this.mode = loaded.preferredMode;
      }
      if (typeof loaded.turnsEnabled === 'boolean') {
        this.turnsEnabled = loaded.turnsEnabled;
        this.boardState.turnsEnabled = loaded.turnsEnabled;
      }
      if (loaded.nickname && loaded.nickname.trim().length > 0) {
        this.onlineManager.setLocalName(loaded.nickname);
        this.onlineLobbyUI.setNickname(this.onlineManager.localName);
      }
      this.updateMuteLabel();
      this.updateTitleRecordText();
      this.refreshTitleSelectionUI();
      this.refreshHud();
      this.layoutOverlays();

      const pendingInviteCode = getInitialInviteCodeFromUrl();
      if (pendingInviteCode) {
        this.joinPrivateRoom(pendingInviteCode);
      }
    });

    window.handleHexapawnInvite = (rawCodeOrUrl: string) => {
      if (!this.scene.isActive()) return;
      const code = extractRoomCode(rawCodeOrUrl);
      if (code.length >= 4) {
        this.joinPrivateRoom(code);
      }
    };

    window.handleNativeBack = (): boolean => {
      if (!this.scene.isActive()) return false;
      if (this.quitOpen) {
        this.toggleQuitConfirm(false);
        return true;
      }
      if (this.rulesOpen) {
        this.toggleRules(false);
        return true;
      }
      if (this.isLobbyOpen()) {
        this.closeOnlineLobby();
        return true;
      }
      if (this.disconnectOpen) {
        this.returnToMenu();
        return true;
      }
      if (this.screen === 'playing') {
        this.toggleQuitConfirm(true);
        return true;
      }
      if (this.screen === 'gameover') {
        this.returnToMenu();
        return true;
      }
      return false;
    };
  }

  update(_time: number, delta: number): void {
    this.pulseTime += delta * 0.004;
    if (this.screen === 'playing') {
      this.drawHighlights();
    }
  }

  // ---------------------------------------------------------------------------
  // Online Multiplayer Integration
  // ---------------------------------------------------------------------------

  private initOnlineSystems(): void {
    this.onlineManager = new OnlineManager({
      onStatusChange: (status, message) => {
        this.onlineStatus = status;
        this.onlineRoomCode = this.onlineManager.roomCode;
        this.onlineRole = this.onlineManager.role;
        this.onlineLobbyUI.update(
          status,
          this.onlineManager.roomCode,
          message ?? '',
          this.turnsEnabled,
          this.onlineManager.activeTableNumber
        );
        if (this.screen === 'playing' && this.scene.isActive()) {
          this.refreshHud();
        }
      },
      onRelayStateChange: (relayState) => {
        this.onlineLobbyUI.setRelayState(relayState);
      },
      onMatchReady: (info) => {
        this.onlineRole = info.role;
        this.onlineRoomCode = info.roomCode;
        this.onlineStatus = 'connected';
        this.mode = 'online';
        if (typeof info.turnsEnabled === 'boolean') {
          this.turnsEnabled = info.turnsEnabled;
        }
        this.onlineLobbyUI.hide();
        this.startOnlineMatch(Boolean(info.isBotFallback));
      },
      onGroupTablesChange: (tables) => {
        this.onlineLobbyUI.updateGroupTables(tables);
      },
      onRemoteMove: (move) => {
        this.handleRemoteAction({ kind: 'move', move });
      },
      onRemoteEndChain: () => {
        this.handleRemoteAction({ kind: 'end_chain' });
      },
      onRemoteTurnsMode: (turnsEnabled) => {
        this.setTurnsEnabled(turnsEnabled, false);
      },
      onRematchRequested: () => {
        this.rematchRemoteRequested = true;
        if (this.rematchLocalRequested) {
          this.onlineManager.sendRematchAccept();
          this.startOnlineMatch(this.onlineManager.isBotFallback);
        } else if (this.screen === 'gameover') {
          this.refreshVictoryModal();
        }
      },
      onRematchAccepted: () => {
        this.startOnlineMatch(this.onlineManager.isBotFallback);
      },
      onOpponentDisconnected: () => {
        if (this.screen === 'playing' || this.screen === 'gameover') {
          this.cancelAI();
          this.quitOpen = false;
          this.disconnectOpen = true;
          this.refreshOverlays();
        }
      },
    });

    this.onlineLobbyUI = new OnlineLobbyUI({
      onQuickMatch: () => {
        this.unlockAudio();
        this.playSfx('sfx_ui');
        this.onlineManager.startQuickMatch(this.turnsEnabled);
      },
      onCreateRoom: () => {
        this.unlockAudio();
        this.playSfx('sfx_ui');
        this.onlineManager.createRoom(undefined, this.turnsEnabled);
      },
      onJoinRoom: (code) => {
        this.unlockAudio();
        this.playSfx('sfx_ui');
        this.onlineManager.joinRoom(code, this.turnsEnabled);
      },
      onCreateGroupTable: () => {
        this.unlockAudio();
        this.playSfx('sfx_ui');
        this.onlineManager.createGroupTable(this.turnsEnabled);
      },
      onJoinGroupTable: (tableId) => {
        this.unlockAudio();
        this.playSfx('sfx_ui');
        this.onlineManager.joinGroupTable(tableId, this.turnsEnabled);
      },
      onAutoPair: () => {
        this.unlockAudio();
        this.playSfx('sfx_ui');
        this.onlineManager.autoPairGroupTable(this.turnsEnabled);
      },
      onNicknameChange: (name) => {
        this.onlineManager.setLocalName(name);
        this.stats.nickname = this.onlineManager.localName;
        void saveStats(this.stats);
      },
      onToggleTurns: () => {
        this.toggleTurnsEnabled();
      },
      onPracticeBot: () => {
        this.unlockAudio();
        this.playSfx('sfx_ui');
        this.onlineManager.startPracticeBotMatch(this.turnsEnabled);
      },
      onCancelWait: () => {
        this.playSfx('sfx_ui');
        this.onlineManager.leaveSession(true);
      },
      onClose: () => {
        this.closeOnlineLobby();
      },
    });
  }

  public isLobbyOpen(): boolean {
    return this.onlineLobbyUI?.isOpen() ?? false;
  }

  public getLobbyTab(): OnlineLobbyTab {
    return this.onlineLobbyUI?.getActiveTab() ?? 'group';
  }

  public getGroupTableCount(): number {
    return this.onlineManager?.getGroupTables().length ?? 0;
  }

  public getActiveTableName(): string | null {
    return this.onlineManager?.getActiveTableLabel() ?? null;
  }

  public openOnlineLobby(tab: OnlineLobbyTab = 'private'): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.mode = 'online';
    this.rulesOpen = false;
    this.disconnectOpen = false;
    this.refreshTitleSelectionUI();
    this.onlineManager.leaveSession(false);
    this.onlineManager.refreshGroupLobby();
    this.onlineLobbyUI.setRelayState(this.onlineManager.relayState);
    this.onlineLobbyUI.show(
      'idle',
      null,
      '',
      this.turnsEnabled,
      this.onlineManager.localName,
      this.onlineManager.getGroupTables(),
      tab,
      null
    );
    this.refreshOverlays();
  }

  public closeOnlineLobby(): void {
    this.playSfx('sfx_ui');
    this.onlineManager.leaveSession(true);
    this.onlineLobbyUI.hide();
    this.refreshOverlays();
  }

  public createPrivateRoom(customCode?: string): string {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.mode = 'online';
    this.rulesOpen = false;
    this.disconnectOpen = false;
    this.refreshTitleSelectionUI();
    if (!this.isLobbyOpen()) {
      this.onlineLobbyUI.show(
        'idle',
        null,
        '',
        this.turnsEnabled,
        this.onlineManager.localName,
        this.onlineManager.getGroupTables(),
        'private',
        null
      );
    }
    const code = this.onlineManager.createRoom(customCode, this.turnsEnabled);
    this.refreshOverlays();
    return code;
  }

  public joinPrivateRoom(code: string): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.mode = 'online';
    this.rulesOpen = false;
    this.disconnectOpen = false;
    this.refreshTitleSelectionUI();
    if (!this.isLobbyOpen()) {
      this.onlineLobbyUI.show(
        'idle',
        null,
        '',
        this.turnsEnabled,
        this.onlineManager.localName,
        this.onlineManager.getGroupTables(),
        'private',
        null
      );
    }
    this.onlineManager.joinRoom(code, this.turnsEnabled);
    this.refreshOverlays();
  }

  public createGroupTable(): GroupTable {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.mode = 'online';
    this.rulesOpen = false;
    this.disconnectOpen = false;
    this.refreshTitleSelectionUI();
    if (!this.isLobbyOpen()) {
      this.onlineLobbyUI.show(
        'idle',
        null,
        '',
        this.turnsEnabled,
        this.onlineManager.localName,
        this.onlineManager.getGroupTables(),
        'group',
        null
      );
    }
    const table = this.onlineManager.createGroupTable(this.turnsEnabled);
    this.refreshOverlays();
    return table;
  }

  public joinGroupTable(tableId: string): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.mode = 'online';
    this.rulesOpen = false;
    this.disconnectOpen = false;
    this.refreshTitleSelectionUI();
    if (!this.isLobbyOpen()) {
      this.onlineLobbyUI.show(
        'idle',
        null,
        '',
        this.turnsEnabled,
        this.onlineManager.localName,
        this.onlineManager.getGroupTables(),
        'group',
        null
      );
    }
    this.onlineManager.joinGroupTable(tableId, this.turnsEnabled);
    this.refreshOverlays();
  }

  public autoPairGroupTable(): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.mode = 'online';
    this.rulesOpen = false;
    this.disconnectOpen = false;
    this.refreshTitleSelectionUI();
    if (!this.isLobbyOpen()) {
      this.onlineLobbyUI.show(
        'idle',
        null,
        '',
        this.turnsEnabled,
        this.onlineManager.localName,
        this.onlineManager.getGroupTables(),
        'group',
        null
      );
    }
    this.onlineManager.autoPairGroupTable(this.turnsEnabled);
    this.refreshOverlays();
  }

  private startOnlineMatch(_isBotFallback: boolean): void {
    this.cancelAI();
    this.aiRecentMoves = [];
    this.remoteQueue = [];
    this.rematchLocalRequested = false;
    this.rematchRemoteRequested = false;
    this.disconnectOpen = false;
    this.quitOpen = false;
    this.rulesOpen = false;
    this.screen = 'playing';
    this.boardState = createInitialBoardState(this.turnsEnabled);
    this.currentValidMoves = [];
    this.isAnimating = false;
    this.tweens.killAll();
    this.rebuildBeadVisuals();
    this.drawHighlights();
    this.refreshHud();
    this.refreshOverlays();
    this.playSfx('sfx_ui');
  }

  private handleRemoteAction(action: QueuedRemoteAction): void {
    if (this.screen !== 'playing' || this.mode !== 'online') return;
    if (this.isAnimating) {
      this.remoteQueue.push(action);
      return;
    }
    this.applyRemoteAction(action);
  }

  private applyRemoteAction(action: QueuedRemoteAction): void {
    if (this.screen !== 'playing') return;
    if (action.kind === 'move') {
      const legalMoves = getValidMovesForNode(this.boardState, action.move.from);
      const matched = legalMoves.find(
        (m) => m.to === action.move.to && m.type === action.move.type
      );
      if (matched) {
        this.performMoveAnimated(matched, true);
      }
    } else if (action.kind === 'end_chain') {
      if (this.boardState.chainNode !== null) {
        this.playSfx('sfx_ui');
        finishTurn(this.boardState);
        this.currentValidMoves = [];
        this.drawHighlights();
        this.refreshHud();
        if (isGameOver(this.boardState)) {
          this.handleVictory();
        }
      }
    }
  }

  private drainRemoteQueue(): void {
    if (this.remoteQueue.length === 0 || this.isAnimating) return;
    const next = this.remoteQueue.shift();
    if (next) {
      this.applyRemoteAction(next);
    }
  }

  // ---------------------------------------------------------------------------
  // Public API (also wired to window.game)
  // ---------------------------------------------------------------------------

  public setMode(mode: GameMode): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.mode = mode;
    if (mode !== 'online') {
      this.stats.preferredMode = mode;
      void saveStats(this.stats);
    }
    this.refreshTitleSelectionUI();
    this.layoutOverlays();
  }

  public setDifficulty(difficulty: AIDifficulty): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.difficulty = difficulty;
    this.stats.preferredDifficulty = difficulty;
    void saveStats(this.stats);
    this.refreshTitleSelectionUI();
  }

  public setTurnsEnabled(enabled: boolean, broadcast = true): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.turnsEnabled = enabled;
    this.boardState.turnsEnabled = enabled;
    this.stats.turnsEnabled = enabled;
    void saveStats(this.stats);

    if (!enabled) {
      // Switching to Free Play: release any active chain lock or pending AI move
      this.boardState.chainNode = null;
      this.boardState.selectedNode = null;
      this.currentValidMoves = [];
      this.resetBeadLifts();
      this.cancelAI();
    }

    if (broadcast) {
      this.onlineManager.setHostTurnsEnabled(enabled);
    }

    this.onlineLobbyUI.setTurnsEnabled(enabled);
    this.refreshTitleSelectionUI();
    this.refreshHud();
    if (this.screen === 'playing') {
      this.drawHighlights();
      if (enabled) {
        this.maybeTriggerAITurn();
      }
    }
  }

  public toggleTurnsEnabled(): void {
    this.setTurnsEnabled(!this.turnsEnabled, true);
  }

  private handlePrimaryTitleAction(): void {
    if (this.mode === 'online') {
      this.openOnlineLobby();
    } else {
      this.startGame();
    }
  }

  public startGame(): void {
    if (this.mode === 'online' && this.onlineStatus !== 'connected') {
      this.openOnlineLobby();
      return;
    }
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.cancelAI();
    this.aiRecentMoves = [];
    this.remoteQueue = [];
    this.disconnectOpen = false;
    this.quitOpen = false;
    this.screen = 'playing';
    this.rulesOpen = false;
    this.boardState = createInitialBoardState(this.turnsEnabled);
    this.currentValidMoves = [];
    this.isAnimating = false;
    this.tweens.killAll();
    this.rebuildBeadVisuals();
    this.drawHighlights();
    this.refreshHud();
    this.refreshOverlays();
    this.maybeTriggerAITurn();
  }

  public restartGame(): void {
    if (this.mode === 'online' && !this.onlineManager.isBotFallback) {
      // In live online mode, return to lobby or request rematch
      if (this.screen === 'gameover') {
        this.handlePlayAgainClick();
        return;
      }
      this.toggleQuitConfirm(true);
      return;
    }
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.cancelAI();
    this.aiRecentMoves = [];
    this.remoteQueue = [];
    this.disconnectOpen = false;
    this.quitOpen = false;
    this.screen = 'playing';
    this.rulesOpen = false;
    this.boardState = createInitialBoardState(this.turnsEnabled);
    this.currentValidMoves = [];
    this.isAnimating = false;
    this.tweens.killAll();
    this.rebuildBeadVisuals();
    this.drawHighlights();
    this.refreshHud();
    this.refreshOverlays();
    this.maybeTriggerAITurn();
  }

  public returnToMenu(): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.cancelAI();
    this.aiRecentMoves = [];
    this.remoteQueue = [];
    this.disconnectOpen = false;
    this.quitOpen = false;
    this.rulesOpen = false;
    this.rematchLocalRequested = false;
    this.rematchRemoteRequested = false;
    this.onlineLobbyUI.hide();
    if (this.onlineManager.status !== 'idle') {
      this.onlineManager.leaveSession(true);
    }
    this.screen = 'title';
    this.isAnimating = false;
    this.tweens.killAll();
    this.boardState = createInitialBoardState(this.turnsEnabled);
    this.currentValidMoves = [];
    this.rebuildBeadVisuals();
    this.highlightGfx.clear();
    this.refreshTitleSelectionUI();
    this.layoutOverlays();
    this.refreshOverlays();
  }

  private continueVsComputerAfterDisconnect(): void {
    this.playSfx('sfx_ui');
    this.onlineManager.leaveSession(false);
    this.disconnectOpen = false;
    this.mode = 'vs_computer';
    this.refreshHud();
    this.refreshOverlays();
    this.maybeTriggerAITurn();
  }

  private handlePlayAgainClick(): void {
    if (this.mode === 'online' && !this.onlineManager.isBotFallback) {
      if (this.onlineStatus !== 'connected') {
        this.returnToMenu();
        return;
      }
      this.playSfx('sfx_ui');
      if (this.rematchRemoteRequested) {
        this.onlineManager.sendRematchAccept();
        this.startOnlineMatch(false);
      } else if (!this.rematchLocalRequested) {
        this.rematchLocalRequested = true;
        this.onlineManager.sendRematchRequest();
        this.refreshVictoryModal();
      }
      return;
    }
    this.restartGame();
  }

  public toggleRules(open?: boolean): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    this.rulesOpen = open !== undefined ? open : !this.rulesOpen;
    this.refreshOverlays();
  }

  public toggleQuitConfirm(open?: boolean): void {
    this.unlockAudio();
    this.playSfx('sfx_ui');
    const next = open !== undefined ? open : !this.quitOpen;
    if (next && this.screen === 'gameover') {
      this.returnToMenu();
      return;
    }
    this.quitOpen = next;
    if (this.quitOpen) {
      this.quitMode = this.screen === 'title' ? 'app' : 'match';
      if (this.quitMode === 'app') {
        this.quitTitle?.setText('Quit Game?');
        this.quitBody?.setText('Are you sure you want to exit Hexapawn Clash?');
        this.btnQuitConfirm?.label.setText('Quit Game');
        this.btnQuitResume?.label.setText('Stay');
      } else {
        const isLiveOnline = this.mode === 'online' && !this.onlineManager.isBotFallback;
        this.quitTitle?.setText('Quit Match?');
        this.quitBody?.setText(
          isLiveOnline
            ? 'Quit this online match and return to the Home Page? Your opponent will be notified.'
            : 'Quit this match and return to the Home Page?'
        );
        this.btnQuitConfirm?.label.setText('Quit to Home');
        this.btnQuitResume?.label.setText('Resume Match');
      }
    }
    this.refreshOverlays();
  }

  private confirmQuitAction(): void {
    if (this.quitMode === 'app') {
      this.playSfx('sfx_ui');
      if (window.AndroidBridge?.exitApp) {
        window.AndroidBridge.exitApp();
        return;
      }
      window.close();
      this.quitTitle?.setText('Game Closed');
      this.quitBody?.setText('You can now close this browser tab, or tap Stay to return Home.');
      return;
    }
    this.returnToMenu();
  }

  public toggleMute(): void {
    this.unlockAudio();
    this.stats.muted = !this.stats.muted;
    this.sound.mute = this.stats.muted;
    if (!this.stats.muted) {
      this.playSfx('sfx_ui');
      this.ensureBgmPlaying();
    }
    this.updateMuteLabel();
    void saveStats(this.stats);
  }

  private isLocalPlayersTurn(): boolean {
    if (!this.turnsEnabled) {
      if (this.mode === 'online') {
        return this.onlineStatus === 'connected';
      }
      return true;
    }
    if (this.mode === 'pass_and_play') return true;
    if (this.mode === 'vs_computer') return this.boardState.currentPlayer === 1;
    if (this.mode === 'online') {
      if (this.onlineStatus !== 'connected') return false;
      return this.boardState.currentPlayer === this.onlineManager.getLocalPlayerId();
    }
    return true;
  }

  private isAIControlledTurn(): boolean {
    if (!this.turnsEnabled) return false;
    if (this.screen !== 'playing' || isGameOver(this.boardState)) return false;
    if (this.mode === 'vs_computer') {
      return this.boardState.currentPlayer === 2;
    }
    if (this.mode === 'online' && this.onlineManager.isBotFallback) {
      return this.boardState.currentPlayer === 2;
    }
    return false;
  }

  public endChainTurn(): boolean {
    if (this.screen !== 'playing' || this.isAnimating || this.disconnectOpen) return false;
    if (!this.turnsEnabled) return false;
    if (!this.isLocalPlayersTurn()) return false;
    if (this.boardState.chainNode === null) return false;

    this.playSfx('sfx_ui');
    const currentTurnCount = this.boardState.turnCount;
    finishTurn(this.boardState);
    if (this.mode === 'online') {
      this.onlineManager.sendEndChain(currentTurnCount);
    }

    this.currentValidMoves = [];
    this.drawHighlights();
    this.refreshHud();
    if (isGameOver(this.boardState)) {
      this.handleVictory();
    } else {
      this.maybeTriggerAITurn();
    }
    return true;
  }

  public selectNode(nodeId: number): boolean {
    if (
      this.screen !== 'playing' ||
      this.rulesOpen ||
      this.quitOpen ||
      this.disconnectOpen ||
      this.isLobbyOpen() ||
      this.isAnimating
    ) {
      return false;
    }
    if (!this.isLocalPlayersTurn()) return false;
    if (nodeId < 0 || nodeId >= BOARD_NODES.length) return false;

    const state = this.boardState;

    // Check if clicking a valid destination for the currently selected bead
    if (state.selectedNode !== null) {
      const chosenMove = this.currentValidMoves.find((m) => m.to === nodeId);
      if (chosenMove) {
        if (this.mode === 'online') {
          this.onlineManager.sendMove(chosenMove, state.turnCount);
        }
        this.performMoveAnimated(chosenMove, false);
        return true;
      }
    }

    // If a chain is active (only under strict turns), player can only keep moving the chainNode
    if (state.turnsEnabled && state.chainNode !== null) {
      if (nodeId === state.chainNode) {
        state.selectedNode = nodeId;
        this.currentValidMoves = getValidMovesForNode(state, nodeId);
        this.playSfx('sfx_select');
        this.drawHighlights();
        return true;
      }
      return false;
    }

    // Otherwise, select a movable bead (own bead when turns are on, or any bead when turns are off)
    const occ = state.occupants[nodeId];
    if (occ !== null && (!state.turnsEnabled || occ === state.currentPlayer)) {
      if (state.selectedNode === nodeId) {
        // Deselect
        state.selectedNode = null;
        this.currentValidMoves = [];
        this.resetBeadLifts();
        this.drawHighlights();
        return true;
      }
      const moves = getValidMovesForNode(state, nodeId);
      state.selectedNode = nodeId;
      this.currentValidMoves = moves;
      this.playSfx('sfx_select');
      this.resetBeadLifts();
      this.liftSelectedBead(nodeId);
      this.drawHighlights();
      return true;
    }

    // Clicking empty non-valid node deselects
    if (state.selectedNode !== null) {
      state.selectedNode = null;
      this.currentValidMoves = [];
      this.resetBeadLifts();
      this.drawHighlights();
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // AI Turn Controller
  // ---------------------------------------------------------------------------

  private cancelAI(): void {
    if (this.aiTimer) {
      this.aiTimer.remove(false);
      this.aiTimer = null;
    }
    this.aiQueuedSteps = [];
    this.aiThinking = false;
  }

  private maybeTriggerAITurn(): void {
    if (!this.isAIControlledTurn() || this.isAnimating || this.disconnectOpen) return;

    this.cancelAI();
    this.aiThinking = true;
    this.refreshHud();

    const activeDiff: AIDifficulty =
      this.mode === 'online' && this.onlineManager.isBotFallback ? 'medium' : this.difficulty;
    const thinkDelayMs = activeDiff === 'easy' ? 600 : activeDiff === 'medium' ? 720 : 820;

    this.aiTimer = this.time.delayedCall(thinkDelayMs, () => {
      this.aiTimer = null;
      if (!this.isAIControlledTurn() || this.isAnimating) {
        this.aiThinking = false;
        this.refreshHud();
        return;
      }

      const plan = chooseAIMove(this.boardState, 2, activeDiff, this.aiRecentMoves);
      if (!plan || plan.steps.length === 0) {
        this.aiThinking = false;
        this.refreshHud();
        return;
      }

      const [firstStep, ...restSteps] = plan.steps;
      if (firstStep.type === 'jump') {
        this.aiRecentMoves = [];
      } else {
        this.aiRecentMoves.push({ from: firstStep.from, to: firstStep.to });
        if (this.aiRecentMoves.length > 10) {
          this.aiRecentMoves.shift();
        }
      }
      this.aiQueuedSteps = restSteps;
      this.performMoveAnimated(firstStep, false);
    });
  }

  private continueAIChainIfNeeded(): void {
    if (!this.isAIControlledTurn()) {
      this.aiThinking = false;
      this.aiQueuedSteps = [];
      return;
    }

    if (this.aiQueuedSteps.length > 0) {
      const nextStep = this.aiQueuedSteps.shift()!;
      this.aiTimer = this.time.delayedCall(380, () => {
        this.aiTimer = null;
        if (!this.isAIControlledTurn() || this.isAnimating) return;
        this.performMoveAnimated(nextStep, false);
      });
      return;
    }

    // AI planned to stop its multi-jump chain early
    if (this.boardState.chainNode !== null) {
      this.aiTimer = this.time.delayedCall(300, () => {
        this.aiTimer = null;
        if (this.screen !== 'playing' || this.boardState.chainNode === null) return;
        finishTurn(this.boardState);
        this.aiThinking = false;
        this.currentValidMoves = [];
        this.drawHighlights();
        this.refreshHud();
        if (isGameOver(this.boardState)) {
          this.handleVictory();
        }
      });
      return;
    }

    this.aiThinking = false;
  }

  // ---------------------------------------------------------------------------
  // Audio
  // ---------------------------------------------------------------------------

  private unlockAudio(): void {
    const soundMgr = this.sound as Phaser.Sound.WebAudioSoundManager;
    if (soundMgr.context && soundMgr.context.state === 'suspended') {
      void soundMgr.context.resume();
    }
    this.ensureBgmPlaying();
  }

  private ensureBgmPlaying(): void {
    if (this.bgmStarted || this.stats.muted) return;
    if (!this.cache.audio.exists('bgm_tabletop')) return;
    try {
      this.bgmSound = this.sound.add('bgm_tabletop', { loop: true, volume: 0.24 });
      this.bgmSound.play();
      this.bgmStarted = true;
    } catch {
      // Autoplay may still be gated until next pointer event
    }
  }

  private playSfx(key: string, volume = 0.72): void {
    if (this.stats.muted) return;
    if (!this.cache.audio.exists(key)) return;
    try {
      this.sound.play(key, { volume });
    } catch {
      // Ignore if audio context not ready
    }
  }

  // ---------------------------------------------------------------------------
  // Board Interaction & Animation
  // ---------------------------------------------------------------------------

  private handleBoardPointerDown(x: number, y: number): void {
    if (!this.isLocalPlayersTurn()) return;
    let closestId = -1;
    let closestDistSq = this.layout.hitRadius * this.layout.hitRadius;

    for (const node of BOARD_NODES) {
      const pos = this.nodeScreenPos(node.id);
      const dx = x - pos.x;
      const dy = y - pos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= closestDistSq) {
        closestDistSq = dSq;
        closestId = node.id;
      }
    }

    if (closestId !== -1) {
      this.selectNode(closestId);
    }
  }

  private performMoveAnimated(move: MoveOption, isRemote: boolean): void {
    const visual = this.beadVisuals[move.from];
    if (!visual) return;

    this.isAnimating = true;
    this.currentValidMoves = [];
    this.highlightGfx.clear();

    const startPos = this.nodeScreenPos(move.from);
    const endPos = this.nodeScreenPos(move.to);
    const isJump = move.type === 'jump' && move.captured !== undefined;
    const duration = isJump ? 300 : 210;

    // Bring moving bead to top of beadLayer
    this.beadLayer.bringToTop(visual.container);

    const capturedId = move.captured;
    const capturedVisual = capturedId !== undefined ? this.beadVisuals[capturedId] : null;
    let capturePopped = false;

    const result = executeMove(this.boardState, move);

    // Move reference in beadVisuals array
    this.beadVisuals[move.from] = null;
    this.beadVisuals[move.to] = visual;
    visual.nodeId = move.to;
    if (capturedId !== undefined) {
      this.beadVisuals[capturedId] = null;
    }

    const baseScale = this.layout.beadDiameter / 256;
    const arcHeight = isJump ? this.layout.step * 0.48 : this.layout.step * 0.08;

    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      ease: isJump ? 'Sine.easeInOut' : 'Cubic.easeOut',
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        const lift = Math.sin(Math.PI * t);
        const curX = Phaser.Math.Linear(startPos.x, endPos.x, t);
        const curY = Phaser.Math.Linear(startPos.y, endPos.y, t);

        visual.container.setPosition(curX, curY);
        visual.sprite.setY(-lift * arcHeight);
        visual.sprite.setScale(baseScale * (1 + lift * (isJump ? 0.22 : 0.05)));
        visual.shadow.setPosition(3 + lift * 8, 5 + lift * 10);
        visual.shadow.setAlpha(0.42 - lift * 0.14);

        // Pop captured bead right as jumper crosses over it
        if (isJump && !capturePopped && t >= 0.48 && capturedVisual && capturedId !== undefined) {
          capturePopped = true;
          this.animateCaptureBurst(capturedVisual, capturedId);
        }
      },
      onComplete: () => {
        visual.container.setPosition(endPos.x, endPos.y);
        visual.sprite.setPosition(0, 0);
        visual.sprite.setScale(baseScale);
        visual.shadow.setPosition(3, 5);
        visual.shadow.setAlpha(0.42);

        if (isJump && !capturePopped && capturedVisual && capturedId !== undefined) {
          this.animateCaptureBurst(capturedVisual, capturedId);
        }

        this.playSfx(isJump ? 'sfx_capture' : 'sfx_move');
        this.isAnimating = false;

        if (result.gameOver) {
          this.cancelAI();
          this.handleVictory();
        } else if (result.chainContinues && this.boardState.chainNode !== null) {
          if (this.isAIControlledTurn()) {
            this.playSfx('sfx_chain', 0.55);
            this.continueAIChainIfNeeded();
          } else if (this.isLocalPlayersTurn()) {
            this.currentValidMoves = getValidMovesForNode(
              this.boardState,
              this.boardState.chainNode
            );
            this.liftSelectedBead(this.boardState.chainNode);
            this.playSfx('sfx_chain', 0.55);
          } else {
            // Remote opponent is continuing a chain
            this.currentValidMoves = [];
            this.playSfx('sfx_chain', 0.55);
          }
        } else {
          this.currentValidMoves = [];
          if (!this.isAIControlledTurn()) {
            this.aiThinking = false;
            this.aiQueuedSteps = [];
          } else {
            this.maybeTriggerAITurn();
          }
        }

        this.drawHighlights();
        this.refreshHud();
        if (isRemote || this.remoteQueue.length > 0) {
          this.drainRemoteQueue();
        }
      },
    });
  }

  private animateCaptureBurst(capturedVisual: BeadVisual, capturedNodeId: number): void {
    const pos = this.nodeScreenPos(capturedNodeId);
    const tintColors =
      capturedVisual.player === 1
        ? [0xf7e7c4, 0xe8c47a, 0xffffff]
        : [0xd9383a, 0xf2b84b, 0x8c181b];

    // Subtle tactile camera micro-shake
    this.cameras.main.shake(95, 0.0022);

    // Burst particles
    const emitter = this.add.particles(pos.x, pos.y, 'spark', {
      speed: { min: 55, max: 165 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.75, end: 0 },
      alpha: { start: 0.95, end: 0 },
      lifespan: { min: 260, max: 460 },
      tint: tintColors,
      quantity: 16,
      emitting: false,
    });
    this.fxLayer.add(emitter);
    emitter.explode(16);
    this.time.delayedCall(520, () => emitter.destroy());

    // Shrink & fade captured bead
    this.tweens.add({
      targets: capturedVisual.container,
      scaleX: 0.15,
      scaleY: 0.15,
      alpha: 0,
      duration: 200,
      ease: 'Back.easeIn',
      onComplete: () => capturedVisual.container.destroy(),
    });
  }

  private handleVictory(): void {
    this.screen = 'gameover';
    this.rematchLocalRequested = false;
    this.rematchRemoteRequested = false;
    this.playSfx('sfx_victory', this.boardState.isDraw ? 0.55 : 0.8);
    if (this.boardState.isDraw) {
      this.stats.draws = (this.stats.draws ?? 0) + 1;
    } else if (this.boardState.winner === 1) {
      this.stats.ivoryWins += 1;
    } else if (this.boardState.winner === 2) {
      this.stats.crimsonWins += 1;
    }
    void saveStats(this.stats);
    this.updateTitleRecordText();
    this.refreshVictoryModal();
    this.refreshOverlays();
  }

  // ---------------------------------------------------------------------------
  // Visual Construction
  // ---------------------------------------------------------------------------

  private ensureSparkTexture(): void {
    if (this.textures.exists('spark')) return;
    const canvasTex = this.textures.createCanvas('spark', 24, 24);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    const grad = ctx.createRadialGradient(12, 12, 1, 12, 12, 11);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,235,180,0.75)');
    grad.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 24, 24);
    canvasTex.refresh();
  }

  private buildLayers(): void {
    this.tabletopImage = this.add.image(0, 0, 'tabletop').setOrigin(0.5, 0.5);
    this.tabletopVignette = this.add.graphics();

    this.boardLayer = this.add.container(0, 0);
    this.boardShadowGfx = this.add.graphics();
    this.boardWoodImage = this.add.image(0, 0, 'board_wood').setOrigin(0.5, 0.5);
    this.boardFrameGfx = this.add.graphics();
    this.boardLinesGfx = this.add.graphics();
    this.highlightGfx = this.add.graphics();

    this.boardLayer.add([
      this.boardShadowGfx,
      this.boardWoodImage,
      this.boardFrameGfx,
      this.boardLinesGfx,
      this.highlightGfx,
    ]);

    this.beadLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);
  }

  private buildHud(): void {
    this.hudLayer = this.add.container(0, 0);

    // Mode / Room info pill (landscape left column)
    this.modeBadgeBg = this.add.graphics();
    this.modeBadgeText = this.add
      .text(0, 0, 'Pass & Play', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#f2d9a6',
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);
    this.modeBadge = this.add.container(0, 0, [this.modeBadgeBg, this.modeBadgeText]);

    // Player 1 (Ivory) card
    this.p1CardBg = this.add.graphics();
    this.p1Icon = this.add.image(0, 0, 'bead_ivory');
    this.p1Title = this.add.text(0, 0, 'Ivory (P1)', {
      fontFamily: FONT_UI,
      fontSize: '15px',
      color: '#f8ebd2',
      resolution: TEXT_RES,
    });
    this.p1StatsText = this.add.text(0, 0, '16 left, 0 captured', {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#d9c39e',
      resolution: TEXT_RES,
    });
    this.p1TurnBadge = this.add
      .text(0, 0, 'YOUR TURN', {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#1f1208',
        backgroundColor: '#e6b85c',
        padding: { x: 9, y: 4 },
        resolution: TEXT_RES,
      })
      .setLetterSpacing(0.8);
    this.p1TrayGfx = this.add.graphics();
    this.p1Card = this.add.container(0, 0, [
      this.p1CardBg,
      this.p1Icon,
      this.p1Title,
      this.p1StatsText,
      this.p1TurnBadge,
      this.p1TrayGfx,
    ]);

    // Player 2 (Crimson) card
    this.p2CardBg = this.add.graphics();
    this.p2Icon = this.add.image(0, 0, 'bead_crimson');
    this.p2Title = this.add.text(0, 0, 'Crimson (P2)', {
      fontFamily: FONT_UI,
      fontSize: '15px',
      color: '#f8ebd2',
      resolution: TEXT_RES,
    });
    this.p2StatsText = this.add.text(0, 0, '16 left, 0 captured', {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#d9c39e',
      resolution: TEXT_RES,
    });
    this.p2TurnBadge = this.add
      .text(0, 0, 'YOUR TURN', {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#1f1208',
        backgroundColor: '#e6b85c',
        padding: { x: 9, y: 4 },
        resolution: TEXT_RES,
      })
      .setLetterSpacing(0.8);
    this.p2TrayGfx = this.add.graphics();
    this.p2Card = this.add.container(0, 0, [
      this.p2CardBg,
      this.p2Icon,
      this.p2Title,
      this.p2StatsText,
      this.p2TurnBadge,
      this.p2TrayGfx,
    ]);

    // Chain jump prompt banner
    this.chainBannerBg = this.add.graphics();
    this.chainBannerText = this.add
      .text(0, 0, 'Chain Jump Ready', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        color: '#fff4d6',
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);
    this.chainBanner = this.add.container(0, 0, [this.chainBannerBg, this.chainBannerText]);
    this.chainBanner.setVisible(false);

    // Utility buttons
    this.btnMenu = this.createButton('Home', 88, 44, 'secondary', () => {
      if (this.screen === 'playing') {
        this.toggleQuitConfirm(true);
      } else {
        this.returnToMenu();
      }
    });
    this.btnRules = this.createButton('Rules', 88, 44, 'secondary', () => this.toggleRules(true));
    this.btnRestart = this.createButton('Restart', 88, 44, 'secondary', () => this.restartGame());
    this.btnMute = this.createButton('Sound', 96, 44, 'secondary', () => this.toggleMute());
    this.btnHudTurns = this.createButton('Turn Order: On', 180, 44, 'secondary', () =>
      this.toggleTurnsEnabled()
    );
    this.btnEndTurn = this.createButton('End Turn', 136, 44, 'accent', () => {
      this.endChainTurn();
    });
    this.btnEndTurn.container.setVisible(false);

    this.hudLayer.add([
      this.modeBadge,
      this.p1Card,
      this.p2Card,
      this.chainBanner,
      this.btnMenu.container,
      this.btnRules.container,
      this.btnRestart.container,
      this.btnMute.container,
      this.btnHudTurns.container,
      this.btnEndTurn.container,
    ]);
  }

  private buildTitleOverlay(): void {
    this.titleDim = this.add
      .rectangle(0, 0, 100, 100, 0x100803, 0.66)
      .setOrigin(0, 0)
      .setInteractive();

    this.titleCardBg = this.add.graphics();
    this.titleHeading = this.add
      .text(0, 0, 'HEXAPAWN CLASH', {
        fontFamily: FONT_DISPLAY,
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#f8e6be',
        stroke: '#261206',
        strokeThickness: 4,
        resolution: TEXT_RES,
      })
      .setLetterSpacing(1.2)
      .setOrigin(0.5, 0.5);

    this.titleSub = this.add
      .text(0, 0, 'Bead 16 Strategy', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        color: '#e0c492',
        resolution: TEXT_RES,
      })
      .setLetterSpacing(0.6)
      .setOrigin(0.5, 0.5);

    this.titleRecord = this.add
      .text(0, 0, 'Choose a game mode', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#c7aa7c',
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);

    // Mode selector buttons
    this.btnModePass = this.createButton('Pass & Play', 310, 42, 'selected', () =>
      this.setMode('pass_and_play')
    );
    this.btnModeAI = this.createButton('vs Computer', 310, 42, 'secondary', () =>
      this.setMode('vs_computer')
    );
    this.btnModeOnline = this.createButton('Online Match', 310, 42, 'secondary', () =>
      this.setMode('online')
    );

    // Difficulty selector row (visible when vs_computer is selected)
    this.btnDiffEasy = this.createButton('Easy', 96, 36, 'secondary', () =>
      this.setDifficulty('easy')
    );
    this.btnDiffMedium = this.createButton('Medium', 96, 36, 'selected', () =>
      this.setDifficulty('medium')
    );
    this.btnDiffHard = this.createButton('Hard', 96, 36, 'secondary', () =>
      this.setDifficulty('hard')
    );
    this.difficultyRow = this.add.container(0, 0, [
      this.btnDiffEasy.container,
      this.btnDiffMedium.container,
      this.btnDiffHard.container,
    ]);

    // Turns On / Off toggle
    this.btnTitleTurns = this.createButton('Turn Order: Standard', 310, 40, 'secondary', () =>
      this.toggleTurnsEnabled()
    );

    this.btnPlayMatch = this.createButton('Play Match', 240, 46, 'primary', () =>
      this.handlePrimaryTitleAction()
    );

    this.btnTitleRules = this.createButton('How to Play', 150, 40, 'secondary', () =>
      this.toggleRules(true)
    );
    this.btnTitleExit = this.createButton('Quit Game', 150, 40, 'secondary', () =>
      this.toggleQuitConfirm(true)
    );

    this.titleCard = this.add.container(0, 0, [
      this.titleCardBg,
      this.titleHeading,
      this.titleSub,
      this.titleRecord,
      this.btnModePass.container,
      this.btnModeAI.container,
      this.btnModeOnline.container,
      this.difficultyRow,
      this.btnTitleTurns.container,
      this.btnPlayMatch.container,
      this.btnTitleRules.container,
      this.btnTitleExit.container,
    ]);

    this.titleOverlay = this.add.container(0, 0, [this.titleDim, this.titleCard]);
  }

  private buildRulesOverlay(): void {
    this.rulesDim = this.add
      .rectangle(0, 0, 100, 100, 0x0d0602, 0.74)
      .setOrigin(0, 0)
      .setInteractive();

    this.rulesCardBg = this.add.graphics();
    this.rulesTitle = this.add
      .text(0, -145, 'How to Play', {
        fontFamily: FONT_DISPLAY,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#f8e6be',
        resolution: TEXT_RES,
      })
      .setLetterSpacing(0.8)
      .setOrigin(0.5, 0.5);

    const rulesCopy = [
      '• Goal: Capture all 16 opponent beads, or leave them with no legal moves.',
      '• Move: Select a bead, then tap an adjacent empty point along any line.',
      '• Capture: Jump straight over an adjacent opponent bead into the empty point beyond.',
      '• Chain Jumps: After capturing, keep jumping with the same bead or tap End Turn.',
      '• Threefold Repetition: Repeating the exact same board position (with the same player to move) 3 times immediately ends the match in a Draw.',
      `• No-Capture Draw: If ${NO_CAPTURE_DRAW_LIMIT} consecutive moves occur without a capture, the match ends in a Draw.`,
      '• Free Play: Switch Turn Order to Free Play to move any bead without turn limits.',
    ].join('\n\n');

    this.rulesBody = this.add
      .text(0, -10, rulesCopy, {
        fontFamily: FONT_UI,
        fontSize: '14px',
        color: '#efe0c6',
        lineSpacing: 4,
        wordWrap: { width: 340 },
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);

    this.btnRulesClose = this.createButton('Got It', 152, 44, 'primary', () =>
      this.toggleRules(false)
    );
    this.btnRulesClose.container.setPosition(0, 148);

    this.rulesCard = this.add.container(0, 0, [
      this.rulesCardBg,
      this.rulesTitle,
      this.rulesBody,
      this.btnRulesClose.container,
    ]);

    this.rulesOverlay = this.add.container(0, 0, [this.rulesDim, this.rulesCard]);
    this.rulesOverlay.setVisible(false);
  }

  private buildVictoryOverlay(): void {
    this.victoryDim = this.add
      .rectangle(0, 0, 100, 100, 0x0d0602, 0.76)
      .setOrigin(0, 0)
      .setInteractive();

    this.victoryCardBg = this.add.graphics();
    this.victoryIcon = this.add.image(0, -114, 'bead_ivory').setDisplaySize(58, 58);
    this.victoryTitle = this.add
      .text(0, -58, 'Ivory Wins!', {
        fontFamily: FONT_DISPLAY,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#f8e6be',
        resolution: TEXT_RES,
      })
      .setLetterSpacing(0.6)
      .setOrigin(0.5, 0.5);

    this.victoryReason = this.add
      .text(0, -8, 'All 16 opponent beads captured', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        color: '#e6c88e',
        align: 'center',
        lineSpacing: 3,
        wordWrap: { width: 340 },
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);

    this.victorySummary = this.add
      .text(0, 34, 'Turn 0', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#cbb28a',
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);

    this.btnPlayAgain = this.createButton('Play Again', 210, 46, 'primary', () =>
      this.handlePlayAgainClick()
    );
    this.btnPlayAgain.container.setPosition(0, 82);

    this.btnVictoryMenu = this.createButton('Home Page', 210, 42, 'secondary', () =>
      this.returnToMenu()
    );
    this.btnVictoryMenu.container.setPosition(0, 136);

    this.victoryCard = this.add.container(0, 0, [
      this.victoryCardBg,
      this.victoryIcon,
      this.victoryTitle,
      this.victoryReason,
      this.victorySummary,
      this.btnPlayAgain.container,
      this.btnVictoryMenu.container,
    ]);

    this.victoryOverlay = this.add.container(0, 0, [this.victoryDim, this.victoryCard]);
    this.victoryOverlay.setVisible(false);
  }

  private buildDisconnectOverlay(): void {
    this.disconnectDim = this.add
      .rectangle(0, 0, 100, 100, 0x0d0602, 0.76)
      .setOrigin(0, 0)
      .setInteractive();

    this.disconnectCardBg = this.add.graphics();
    this.disconnectTitle = this.add
      .text(0, -76, 'Opponent Disconnected', {
        fontFamily: FONT_DISPLAY,
        fontSize: '25px',
        fontStyle: 'bold',
        color: '#f8e6be',
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);

    this.disconnectBody = this.add
      .text(
        0,
        -24,
        'Your opponent left the match. Continue against the Computer or return to the main menu.',
        {
          fontFamily: FONT_UI,
          fontSize: '14px',
          color: '#efe0c6',
          align: 'center',
          lineSpacing: 4,
          wordWrap: { width: 320 },
          resolution: TEXT_RES,
        }
      )
      .setOrigin(0.5, 0.5);

    this.btnContinueAI = this.createButton('Continue vs Computer', 236, 46, 'primary', () =>
      this.continueVsComputerAfterDisconnect()
    );
    this.btnContinueAI.container.setPosition(0, 44);

    this.btnDisconnectMenu = this.createButton('Home Page', 236, 42, 'secondary', () =>
      this.returnToMenu()
    );
    this.btnDisconnectMenu.container.setPosition(0, 98);

    this.disconnectCard = this.add.container(0, 0, [
      this.disconnectCardBg,
      this.disconnectTitle,
      this.disconnectBody,
      this.btnContinueAI.container,
      this.btnDisconnectMenu.container,
    ]);

    this.disconnectOverlay = this.add.container(0, 0, [this.disconnectDim, this.disconnectCard]);
    this.disconnectOverlay.setVisible(false);
  }

  private buildQuitOverlay(): void {
    this.quitDim = this.add
      .rectangle(0, 0, 100, 100, 0x0d0602, 0.78)
      .setOrigin(0, 0)
      .setInteractive();

    this.quitCardBg = this.add.graphics();
    this.quitTitle = this.add
      .text(0, -76, 'Quit Match?', {
        fontFamily: FONT_DISPLAY,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#f8e6be',
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);

    this.quitBody = this.add
      .text(0, -24, 'Quit this match and return to the Home Page?', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        color: '#efe0c6',
        align: 'center',
        lineSpacing: 4,
        wordWrap: { width: 320 },
        resolution: TEXT_RES,
      })
      .setOrigin(0.5, 0.5);

    this.btnQuitConfirm = this.createButton('Quit to Home', 236, 46, 'primary', () =>
      this.confirmQuitAction()
    );
    this.btnQuitConfirm.container.setPosition(0, 44);

    this.btnQuitResume = this.createButton('Resume Match', 236, 42, 'secondary', () =>
      this.toggleQuitConfirm(false)
    );
    this.btnQuitResume.container.setPosition(0, 98);

    this.quitCard = this.add.container(0, 0, [
      this.quitCardBg,
      this.quitTitle,
      this.quitBody,
      this.btnQuitConfirm.container,
      this.btnQuitResume.container,
    ]);

    this.quitOverlay = this.add.container(0, 0, [this.quitDim, this.quitCard]);
    this.quitOverlay.setVisible(false);
  }

  private createButton(
    text: string,
    width: number,
    height: number,
    style: ButtonStyle,
    onClick: () => void
  ): UIButton {
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, text, {
        fontFamily: FONT_UI,
        fontSize: style === 'primary' ? '17px' : '15px',
        color: this.textColorForStyle(style),
        resolution: TEXT_RES,
      })
      .setLetterSpacing(0.4)
      .setOrigin(0.5, 0.5);

    const container = this.add.container(0, 0, [bg, label]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const btn: UIButton = {
      container,
      bg,
      label,
      width,
      height,
      style,
      onClick,
      hovered: false,
    };

    this.drawButtonBg(btn);

    container.on('pointerover', () => {
      btn.hovered = true;
      this.drawButtonBg(btn);
    });
    container.on('pointerout', () => {
      btn.hovered = false;
      this.drawButtonBg(btn);
    });
    container.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event?.stopPropagation?.();
      this.tweens.add({
        targets: container,
        scaleX: 0.96,
        scaleY: 0.96,
        duration: 60,
        yoyo: true,
      });
      btn.onClick();
    });

    return btn;
  }

  private textColorForStyle(style: ButtonStyle): string {
    if (style === 'primary' || style === 'accent') return '#1f1005';
    if (style === 'selected') return '#fff4d4';
    return '#f7e9ce';
  }

  private setButtonStyle(btn: UIButton, style: ButtonStyle): void {
    btn.style = style;
    btn.label.setColor(this.textColorForStyle(style));
    this.drawButtonBg(btn);
  }

  private drawButtonBg(btn: UIButton): void {
    const g = btn.bg;
    const w = btn.width;
    const h = btn.height;
    const r = 10;
    g.clear();

    // Subtle drop shadow
    g.fillStyle(0x000000, 0.34);
    g.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r);

    if (btn.style === 'primary') {
      g.fillStyle(btn.hovered ? 0xf2ca74 : 0xdca94e, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
      g.lineStyle(2, 0xfff0c4, 0.9);
      g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
    } else if (btn.style === 'accent') {
      g.fillStyle(btn.hovered ? 0x62e39a : 0x45c47d, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
      g.lineStyle(2, 0xc7ffde, 0.85);
      g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
    } else if (btn.style === 'selected') {
      g.fillStyle(btn.hovered ? 0x63391d : 0x542e16, 0.98);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
      g.lineStyle(2.5, 0xf2c56b, 0.98);
      g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
    } else {
      g.fillStyle(btn.hovered ? 0x4a2a17 : 0x331c0f, 0.95);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
      g.lineStyle(1.5, 0xc99c58, 0.72);
      g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
    }
  }

  private resizeButton(btn: UIButton, width: number, height: number): void {
    btn.width = width;
    btn.height = height;
    btn.container.setSize(width, height);
    const hitArea = btn.container.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    if (hitArea) {
      hitArea.setTo(0, 0, width, height);
    }
    this.drawButtonBg(btn);
  }

  private refreshTitleSelectionUI(): void {
    this.setButtonStyle(
      this.btnModePass,
      this.mode === 'pass_and_play' ? 'selected' : 'secondary'
    );
    this.setButtonStyle(this.btnModeAI, this.mode === 'vs_computer' ? 'selected' : 'secondary');
    this.setButtonStyle(this.btnModeOnline, this.mode === 'online' ? 'selected' : 'secondary');

    this.difficultyRow.setVisible(this.mode === 'vs_computer');
    this.setButtonStyle(
      this.btnDiffEasy,
      this.difficulty === 'easy' ? 'selected' : 'secondary'
    );
    this.setButtonStyle(
      this.btnDiffMedium,
      this.difficulty === 'medium' ? 'selected' : 'secondary'
    );
    this.setButtonStyle(
      this.btnDiffHard,
      this.difficulty === 'hard' ? 'selected' : 'secondary'
    );

    if (this.turnsEnabled) {
      this.btnTitleTurns.label.setText('Turn Order: Standard');
      this.setButtonStyle(this.btnTitleTurns, 'secondary');
    } else {
      this.btnTitleTurns.label.setText('Turn Order: Free Play');
      this.setButtonStyle(this.btnTitleTurns, 'accent');
    }

    if (this.mode === 'online') {
      this.btnPlayMatch.label.setText('Online Lobby');
    } else {
      this.btnPlayMatch.label.setText('Play Match');
    }
  }

  // ---------------------------------------------------------------------------
  // Responsive Layout & Drawing
  // ---------------------------------------------------------------------------

  private computeLayout(width: number, height: number): LayoutMetrics {
    const isPortrait = height >= width * 1.02;

    let step: number;
    let boardCx: number;
    let boardCy: number;

    if (isPortrait) {
      const topReserve = 132;
      const bottomReserve = 86;
      const availW = Math.max(220, width - 24);
      const availH = Math.max(260, height - topReserve - bottomReserve);
      step = Math.min(availH / 9.25, availW / 5.4);
      boardCx = width * 0.5;
      boardCy = topReserve + availH * 0.5;
    } else {
      const sideReserve = Math.min(256, Math.max(196, Math.floor(width * 0.24)));
      const availW = Math.max(240, width - sideReserve * 2 - 24);
      const availH = Math.max(280, height - 32);
      step = Math.min(availH / 9.25, availW / 5.4);
      boardCx = width * 0.5;
      boardCy = height * 0.5;
    }

    const boardW = step * 5.36;
    const boardH = step * 9.2;
    const beadDiameter = Math.max(24, step * 0.72);
    const hitRadius = Math.max(22, step * 0.48);

    return {
      width,
      height,
      isPortrait,
      step,
      boardCx,
      boardCy,
      boardW,
      boardH,
      beadDiameter,
      hitRadius,
    };
  }

  private nodeScreenPos(nodeId: number): { x: number; y: number } {
    const node = BOARD_NODES[nodeId];
    const x = this.layout.boardCx + (node.col - 2) * this.layout.step;
    const y = this.layout.boardCy + (node.row - 4) * this.layout.step;
    return { x, y };
  }

  private applyLayout(): void {
    const { width, height, boardCx, boardCy, boardW, boardH, isPortrait } = this.layout;

    // 1. Tabletop background covering viewport
    this.tabletopImage.setPosition(width / 2, height / 2);
    const scaleX = width / this.tabletopImage.width;
    const scaleY = height / this.tabletopImage.height;
    this.tabletopImage.setScale(Math.max(scaleX, scaleY));

    // Soft ambient vignette
    this.tabletopVignette.clear();
    this.tabletopVignette.fillStyle(0x0c0603, 0.22);
    this.tabletopVignette.fillRect(0, 0, width, height);

    // 2. Wooden board slab + carved bezel
    this.boardShadowGfx.clear();
    this.boardShadowGfx.fillStyle(0x000000, 0.52);
    this.boardShadowGfx.fillRoundedRect(
      boardCx - boardW / 2 + 8,
      boardCy - boardH / 2 + 12,
      boardW,
      boardH,
      20
    );

    // Fit board_wood cleanly inside the carved wooden slab
    this.boardWoodImage.setPosition(boardCx, boardCy);
    this.boardWoodImage.setDisplaySize(boardW - 10, boardH - 10);

    // Carved dark walnut rim + antique brass inlay border + 4 corner brass rivets
    this.boardFrameGfx.clear();
    this.boardFrameGfx.lineStyle(12, 0x3b1f0e, 1);
    this.boardFrameGfx.strokeRoundedRect(
      boardCx - boardW / 2 + 4,
      boardCy - boardH / 2 + 4,
      boardW - 8,
      boardH - 8,
      16
    );
    this.boardFrameGfx.lineStyle(2.5, 0x1e0e05, 0.95);
    this.boardFrameGfx.strokeRoundedRect(
      boardCx - boardW / 2,
      boardCy - boardH / 2,
      boardW,
      boardH,
      18
    );
    this.boardFrameGfx.lineStyle(1.8, 0xd4a459, 0.72);
    this.boardFrameGfx.strokeRoundedRect(
      boardCx - boardW / 2 + 11,
      boardCy - boardH / 2 + 11,
      boardW - 22,
      boardH - 22,
      11
    );
    const inset = 19;
    const corners: [number, number][] = [
      [boardCx - boardW / 2 + inset, boardCy - boardH / 2 + inset],
      [boardCx + boardW / 2 - inset, boardCy - boardH / 2 + inset],
      [boardCx - boardW / 2 + inset, boardCy + boardH / 2 - inset],
      [boardCx + boardW / 2 - inset, boardCy + boardH / 2 - inset],
    ];
    for (const [cx, cy] of corners) {
      this.boardFrameGfx.fillStyle(0x210f05, 0.8);
      this.boardFrameGfx.fillCircle(cx + 1, cy + 1, 4.5);
      this.boardFrameGfx.fillStyle(0xdcb064, 0.95);
      this.boardFrameGfx.fillCircle(cx, cy, 3.6);
      this.boardFrameGfx.fillStyle(0xfff1c9, 0.8);
      this.boardFrameGfx.fillCircle(cx - 1, cy - 1, 1.3);
    }

    // 3. Engraved Sholo Guti lines & intersection dimples
    this.drawBoardLines();

    // 4. Layout HUD cards & buttons
    this.layoutHud(isPortrait);

    // 5. Layout Overlays
    this.layoutOverlays();
  }

  private drawBoardLines(): void {
    const g = this.boardLinesGfx;
    g.clear();

    // Engraved dark wood grooves
    g.lineStyle(5.2, 0x261206, 0.52);
    for (const [a, b] of BOARD_EDGES) {
      const pa = this.nodeScreenPos(a);
      const pb = this.nodeScreenPos(b);
      g.beginPath();
      g.moveTo(pa.x, pa.y);
      g.lineTo(pb.x, pb.y);
      g.strokePath();
    }

    // Crisp engraved inner line
    g.lineStyle(2.6, 0x1b0b03, 0.92);
    for (const [a, b] of BOARD_EDGES) {
      const pa = this.nodeScreenPos(a);
      const pb = this.nodeScreenPos(b);
      g.beginPath();
      g.moveTo(pa.x, pa.y);
      g.lineTo(pb.x, pb.y);
      g.strokePath();
    }

    // Fine burnished gold highlight along grooves
    g.lineStyle(1, 0xe4b96c, 0.36);
    for (const [a, b] of BOARD_EDGES) {
      const pa = this.nodeScreenPos(a);
      const pb = this.nodeScreenPos(b);
      g.beginPath();
      g.moveTo(pa.x + 0.8, pa.y + 0.8);
      g.lineTo(pb.x + 0.8, pb.y + 0.8);
      g.strokePath();
    }

    // Center medallion ring at (2, 4)
    const center = this.nodeScreenPos(CENTER_NODE_ID);
    const medR = this.layout.step * 0.28;
    g.lineStyle(2, 0xdcb064, 0.65);
    g.strokeCircle(center.x, center.y, medR);
    g.lineStyle(1, 0x261206, 0.7);
    g.strokeCircle(center.x, center.y, medR + 2);

    // Carved dimple at every intersection
    const dotR = Math.max(4, this.layout.step * 0.088);
    for (const node of BOARD_NODES) {
      const p = this.nodeScreenPos(node.id);
      g.fillStyle(0xd8a85c, 0.45);
      g.fillCircle(p.x, p.y, dotR + 1.5);
      g.fillStyle(0x210f05, 0.85);
      g.fillCircle(p.x, p.y, dotR);
    }
  }

  private drawHighlights(): void {
    const g = this.highlightGfx;
    g.clear();
    if (this.screen !== 'playing') return;

    const pulse = 0.5 + 0.5 * Math.sin(this.pulseTime * 2.4);
    const { step, beadDiameter } = this.layout;

    // Subtle last-move markers
    if (this.boardState.lastMove) {
      const fromPos = this.nodeScreenPos(this.boardState.lastMove.from);
      const toPos = this.nodeScreenPos(this.boardState.lastMove.to);
      g.lineStyle(2, 0xf2cf85, 0.35);
      g.strokeCircle(fromPos.x, fromPos.y, step * 0.19);
      g.lineStyle(2, 0xf2cf85, 0.48);
      g.strokeCircle(toPos.x, toPos.y, beadDiameter * 0.53);
    }

    // Selected bead glow ring
    if (this.boardState.selectedNode !== null) {
      const selPos = this.nodeScreenPos(this.boardState.selectedNode);
      const ringR = beadDiameter * (0.55 + pulse * 0.04);
      const isChain = this.boardState.chainNode !== null;
      g.lineStyle(4, isChain ? 0x52e08d : 0xffd36e, 0.88);
      g.strokeCircle(selPos.x, selPos.y, ringR);
      g.fillStyle(isChain ? 0x52e08d : 0xffd36e, 0.16);
      g.fillCircle(selPos.x, selPos.y, ringR);
    }

    // Valid target destinations
    for (const move of this.currentValidMoves) {
      const toPos = this.nodeScreenPos(move.to);
      if (move.type === 'jump' && move.captured !== undefined) {
        // Highlight enemy bead to be captured
        const capPos = this.nodeScreenPos(move.captured);
        g.lineStyle(3, 0xff6b57, 0.65 + pulse * 0.3);
        g.strokeCircle(capPos.x, capPos.y, beadDiameter * 0.54);

        // Landing reticle (vivid emerald-gold)
        const targetR = step * (0.24 + pulse * 0.05);
        g.fillStyle(0x4be08a, 0.3 + pulse * 0.16);
        g.fillCircle(toPos.x, toPos.y, targetR);
        g.lineStyle(3.2, 0x72f5a9, 0.95);
        g.strokeCircle(toPos.x, toPos.y, targetR);
        g.fillStyle(0xffffff, 0.85);
        g.fillCircle(toPos.x, toPos.y, 4.5);
      } else {
        // Step destination (warm gold)
        const targetR = step * (0.2 + pulse * 0.04);
        g.fillStyle(0xf5cd78, 0.28 + pulse * 0.14);
        g.fillCircle(toPos.x, toPos.y, targetR);
        g.lineStyle(2.6, 0xffe4a1, 0.92);
        g.strokeCircle(toPos.x, toPos.y, targetR);
      }
    }
  }

  private getLandscapeCardMetrics(): {
    cardW: number;
    cardH: number;
    btnH: number;
    btnGap: number;
    utilGap: number;
  } {
    const { width, height, boardCx, boardW } = this.layout;
    const boardLeft = boardCx - boardW / 2;
    const boardRight = boardCx + boardW / 2;
    const leftSpace = boardLeft - 24;
    const rightSpace = width - boardRight - 24;
    const cardW = Math.min(232, Math.max(172, Math.min(leftSpace, rightSpace) - 12));
    const compact = height < 480;
    const btnH = compact ? 38 : 44;
    const btnGap = compact ? 6 : 8;
    const utilGap = compact ? 10 : 14;
    const utilTotalH = utilGap + btnH * 3 + btnGap * 2;
    const cardH = Math.min(192, Math.max(114, height - utilTotalH - 32));
    return { cardW, cardH, btnH, btnGap, utilGap };
  }

  private layoutHud(isPortrait: boolean): void {
    const { width, height, boardCx, boardW } = this.layout;

    if (isPortrait) {
      // Top utility row: Home / Quit on top-left, utility buttons on the right
      const btnH = 44;
      const gap = 5;
      const leftEdge = 10;
      const rightEdge = width - 10;
      const homeW = Math.min(68, Math.floor(width * 0.19));
      const availRowW = Math.max(200, rightEdge - (leftEdge + homeW + 8));
      const turnsW = Math.min(72, Math.floor(availRowW * 0.28));
      const muteW = Math.min(58, Math.floor(availRowW * 0.24));
      const restartW = Math.min(56, Math.floor(availRowW * 0.24));
      const rulesW = Math.min(54, Math.floor(availRowW * 0.24));

      this.resizeButton(this.btnMute, muteW, btnH);
      this.resizeButton(this.btnRestart, restartW, btnH);
      this.resizeButton(this.btnHudTurns, turnsW, btnH);
      this.resizeButton(this.btnRules, rulesW, btnH);
      this.resizeButton(this.btnMenu, homeW, btnH);

      this.btnMute.label.setFontSize(12);
      this.btnRestart.label.setFontSize(12);
      this.btnHudTurns.label.setFontSize(12);
      this.btnRules.label.setFontSize(12);
      this.btnMenu.label.setFontSize(12);
      this.btnMenu.label.setText('Home');
      this.btnRestart.label.setText('Reset');

      const topBtnY = 30;
      this.btnMenu.container.setPosition(leftEdge + homeW / 2, topBtnY);
      let cursorX = rightEdge;
      this.btnMute.container.setPosition(cursorX - muteW / 2, topBtnY);
      cursorX -= muteW + gap;
      this.btnRestart.container.setPosition(cursorX - restartW / 2, topBtnY);
      cursorX -= restartW + gap;
      this.btnHudTurns.container.setPosition(cursorX - turnsW / 2, topBtnY);
      cursorX -= turnsW + gap;
      this.btnRules.container.setPosition(cursorX - rulesW / 2, topBtnY);

      this.modeBadge.setVisible(false);

      // Compact horizontal Player 2 (Crimson) bar at top
      const cardW = width - 24;
      const cardH = 60;
      this.p2Card.setPosition(12, 60);
      this.layoutHorizontalPlayerCard(
        this.p2CardBg,
        this.p2Icon,
        this.p2Title,
        this.p2StatsText,
        this.p2TurnBadge,
        this.p2TrayGfx,
        cardW,
        cardH
      );

      // Compact horizontal Player 1 (Ivory) bar at bottom
      this.p1Card.setPosition(12, height - cardH - 12);
      this.layoutHorizontalPlayerCard(
        this.p1CardBg,
        this.p1Icon,
        this.p1Title,
        this.p1StatsText,
        this.p1TurnBadge,
        this.p1TrayGfx,
        cardW,
        cardH
      );

      // End Turn button appears inside the active player's bar on the right
      this.resizeButton(this.btnEndTurn, 104, 42);
      this.btnEndTurn.label.setFontSize(13);
      const endY =
        this.boardState.currentPlayer === 1 ? height - cardH / 2 - 12 : 60 + cardH / 2;
      this.btnEndTurn.container.setPosition(width - 12 - 60, endY);
      this.chainBanner.setVisible(false);
    } else {
      // Landscape: Left panel (Mode pill + Player 1 Ivory) & Right panel (Player 2 Crimson + Controls)
      const boardLeft = boardCx - boardW / 2;
      const boardRight = boardCx + boardW / 2;
      const { cardW, cardH, btnH, btnGap, utilGap } = this.getLandscapeCardMetrics();

      const leftX = Math.max(16, (boardLeft - cardW) / 2);
      const rightX = Math.min(width - cardW - 16, boardRight + (width - boardRight - cardW) / 2);

      // Left side: Player 1 (Ivory) card centered vertically with top margin for modeBadge
      const p1Y = Math.max(52, height * 0.5 - cardH * 0.5);
      this.p1Card.setPosition(leftX, p1Y);
      this.layoutVerticalPlayerCard(
        this.p1CardBg,
        this.p1Icon,
        this.p1Title,
        this.p1StatsText,
        this.p1TurnBadge,
        this.p1TrayGfx,
        cardW,
        cardH
      );

      // Mode badge cleanly above Player 1 card
      this.modeBadge.setVisible(true);
      this.modeBadge.setPosition(leftX + cardW / 2, p1Y - 24);
      this.modeBadgeBg.clear();
      this.modeBadgeBg.fillStyle(0x28150b, 0.94);
      this.modeBadgeBg.fillRoundedRect(-cardW / 2, -15, cardW, 30, 8);
      this.modeBadgeBg.lineStyle(1.2, 0xc99c58, 0.72);
      this.modeBadgeBg.strokeRoundedRect(-cardW / 2, -15, cardW, 30, 8);

      // Right side: Player 2 (Crimson) card + utility buttons stacked and vertically centered
      const rightTotalH = cardH + utilGap + btnH * 3 + btnGap * 2;
      const p2Y = Math.max(16, Math.floor((height - rightTotalH) / 2));
      this.p2Card.setPosition(rightX, p2Y);
      this.layoutVerticalPlayerCard(
        this.p2CardBg,
        this.p2Icon,
        this.p2Title,
        this.p2StatsText,
        this.p2TurnBadge,
        this.p2TrayGfx,
        cardW,
        cardH
      );

      const utilTop = p2Y + cardH + utilGap;
      const halfBtnW = Math.floor((cardW - 8) / 2);
      const utilFontSize = btnH < 42 ? 13 : 14;

      this.btnMenu.label.setFontSize(utilFontSize);
      this.btnRules.label.setFontSize(utilFontSize);
      this.btnRestart.label.setFontSize(utilFontSize);
      this.btnMute.label.setFontSize(utilFontSize);
      this.btnHudTurns.label.setFontSize(utilFontSize);
      this.btnMenu.label.setText('Home');
      this.btnRestart.label.setText('Restart');

      this.resizeButton(this.btnMenu, halfBtnW, btnH);
      this.resizeButton(this.btnRules, halfBtnW, btnH);
      this.resizeButton(this.btnRestart, halfBtnW, btnH);
      this.resizeButton(this.btnMute, halfBtnW, btnH);
      this.resizeButton(this.btnHudTurns, cardW, btnH);

      const row1Y = utilTop + btnH / 2;
      const row2Y = row1Y + btnH + btnGap;
      const row3Y = row2Y + btnH + btnGap;

      this.btnMenu.container.setPosition(rightX + halfBtnW / 2, row1Y);
      this.btnRules.container.setPosition(rightX + cardW - halfBtnW / 2, row1Y);
      this.btnRestart.container.setPosition(rightX + halfBtnW / 2, row2Y);
      this.btnMute.container.setPosition(rightX + cardW - halfBtnW / 2, row2Y);
      this.btnHudTurns.container.setPosition(rightX + cardW / 2, row3Y);

      // End Turn & Chain Banner on the left below Player 1 card
      this.resizeButton(this.btnEndTurn, cardW, btnH);
      this.btnEndTurn.label.setFontSize(14);
      this.chainBannerBg.clear();
      this.chainBannerBg.fillStyle(0x1f4d32, 0.94);
      this.chainBannerBg.fillRoundedRect(-cardW / 2, -16, cardW, 32, 8);
      this.chainBannerBg.lineStyle(1.5, 0x6ce89e, 0.85);
      this.chainBannerBg.strokeRoundedRect(-cardW / 2, -16, cardW, 32, 8);

      const chainY = Math.min(height - btnH - 28, p1Y + cardH + 24);
      this.chainBanner.setPosition(leftX + cardW / 2, chainY);
      this.btnEndTurn.container.setPosition(leftX + cardW / 2, chainY + 24 + btnH / 2);
    }

    this.updateMuteLabel();
  }

  private layoutHorizontalPlayerCard(
    _bg: Phaser.GameObjects.Graphics,
    icon: Phaser.GameObjects.Image,
    title: Phaser.GameObjects.Text,
    stats: Phaser.GameObjects.Text,
    badge: Phaser.GameObjects.Text,
    _tray: Phaser.GameObjects.Graphics,
    w: number,
    h: number
  ): void {
    icon.setPosition(28, h / 2).setDisplaySize(34, 34);
    title.setPosition(54, 10).setFontSize(15);
    stats.setPosition(54, 33).setFontSize(13);
    badge.setOrigin(1, 0.5).setPosition(w - 12, h / 2);
  }

  private layoutVerticalPlayerCard(
    _bg: Phaser.GameObjects.Graphics,
    icon: Phaser.GameObjects.Image,
    title: Phaser.GameObjects.Text,
    stats: Phaser.GameObjects.Text,
    badge: Phaser.GameObjects.Text,
    _tray: Phaser.GameObjects.Graphics,
    w: number,
    _h: number
  ): void {
    icon.setPosition(28, 32).setDisplaySize(34, 34);
    title.setPosition(52, 14).setFontSize(15);
    stats.setPosition(52, 36).setFontSize(12);
    badge.setOrigin(0.5, 0.5).setPosition(w / 2, 78);
  }

  private layoutOverlays(): void {
    const { width, height, isPortrait } = this.layout;
    const safeW = Math.max(260, width - 28);
    const safeH = Math.max(240, height - 28);

    // 1. Title Overlay — compact, balanced rhythm with viewport-safe scale-to-fit
    this.titleDim.setSize(width, height);
    this.titleCard.setPosition(width / 2, height / 2);
    const tW = Math.min(416, safeW);
    const showDiff = this.mode === 'vs_computer';
    const tH = showDiff ? 470 : 424;

    this.titleCardBg.clear();
    this.titleCardBg.fillStyle(0x000000, 0.5);
    this.titleCardBg.fillRoundedRect(-tW / 2 + 5, -tH / 2 + 7, tW, tH, 16);
    this.titleCardBg.fillStyle(0x2b170c, 0.97);
    this.titleCardBg.fillRoundedRect(-tW / 2, -tH / 2, tW, tH, 16);
    this.titleCardBg.lineStyle(2.2, 0xdba958, 0.94);
    this.titleCardBg.strokeRoundedRect(-tW / 2 + 2, -tH / 2 + 2, tW - 4, tH - 4, 15);
    this.titleCardBg.lineStyle(1, 0x704825, 0.65);
    this.titleCardBg.strokeRoundedRect(-tW / 2 + 9, -tH / 2 + 9, tW - 18, tH - 18, 11);

    const top = -tH / 2;
    this.titleHeading.setPosition(0, top + 36).setFontSize(isPortrait ? 26 : 31);
    this.titleSub.setPosition(0, top + 66).setFontSize(14);
    this.titleRecord.setPosition(0, top + 89).setFontSize(13);

    const modeBtnW = Math.min(324, tW - 44);
    this.resizeButton(this.btnModePass, modeBtnW, 42);
    this.resizeButton(this.btnModeAI, modeBtnW, 42);
    this.resizeButton(this.btnModeOnline, modeBtnW, 42);
    this.resizeButton(this.btnTitleTurns, modeBtnW, 40);

    this.btnModePass.container.setPosition(0, top + 128);
    this.btnModeAI.container.setPosition(0, top + 178);
    this.btnModeOnline.container.setPosition(0, top + 228);

    if (showDiff) {
      const diffGap = 8;
      const diffW = Math.floor((modeBtnW - diffGap * 2) / 3);
      this.resizeButton(this.btnDiffEasy, diffW, 36);
      this.resizeButton(this.btnDiffMedium, diffW, 36);
      this.resizeButton(this.btnDiffHard, diffW, 36);
      this.btnDiffEasy.label.setFontSize(14);
      this.btnDiffMedium.label.setFontSize(14);
      this.btnDiffHard.label.setFontSize(14);
      this.btnDiffEasy.container.setPosition(-(diffW + diffGap), 0);
      this.btnDiffMedium.container.setPosition(0, 0);
      this.btnDiffHard.container.setPosition(diffW + diffGap, 0);
      this.difficultyRow.setPosition(0, top + 275);

      this.btnTitleTurns.container.setPosition(0, top + 322);
      this.resizeButton(this.btnPlayMatch, Math.min(244, modeBtnW), 46);
      this.btnPlayMatch.container.setPosition(0, top + 377);
      const bottomGap = 8;
      const bottomBtnW = Math.floor((modeBtnW - bottomGap) / 2);
      this.resizeButton(this.btnTitleRules, bottomBtnW, 40);
      this.resizeButton(this.btnTitleExit, bottomBtnW, 40);
      this.btnTitleRules.label.setFontSize(14);
      this.btnTitleExit.label.setFontSize(14);
      this.btnTitleRules.container.setPosition(-(bottomBtnW + bottomGap) / 2, top + 430);
      this.btnTitleExit.container.setPosition((bottomBtnW + bottomGap) / 2, top + 430);
    } else {
      this.btnTitleTurns.container.setPosition(0, top + 278);
      this.resizeButton(this.btnPlayMatch, Math.min(244, modeBtnW), 46);
      this.btnPlayMatch.container.setPosition(0, top + 333);
      const bottomGap = 8;
      const bottomBtnW = Math.floor((modeBtnW - bottomGap) / 2);
      this.resizeButton(this.btnTitleRules, bottomBtnW, 40);
      this.resizeButton(this.btnTitleExit, bottomBtnW, 40);
      this.btnTitleRules.label.setFontSize(14);
      this.btnTitleExit.label.setFontSize(14);
      this.btnTitleRules.container.setPosition(-(bottomBtnW + bottomGap) / 2, top + 386);
      this.btnTitleExit.container.setPosition((bottomBtnW + bottomGap) / 2, top + 386);
    }

    const titleScale = Math.min(1, safeH / tH, safeW / tW);
    this.titleCard.setScale(titleScale);

    // 2. Rules Overlay — content-fitted height + viewport-safe scale-to-fit
    this.rulesDim.setSize(width, height);
    this.rulesCard.setPosition(width / 2, height / 2);
    const rW = Math.min(448, safeW);
    this.rulesBody.setFontSize(isPortrait ? 13 : 14).setWordWrapWidth(rW - 48);
    const bodyH = this.rulesBody.height;
    const rH = Math.max(300, Math.ceil(bodyH + 148));

    this.rulesCardBg.clear();
    this.rulesCardBg.fillStyle(0x000000, 0.5);
    this.rulesCardBg.fillRoundedRect(-rW / 2 + 5, -rH / 2 + 7, rW, rH, 16);
    this.rulesCardBg.fillStyle(0x2a160b, 0.97);
    this.rulesCardBg.fillRoundedRect(-rW / 2, -rH / 2, rW, rH, 16);
    this.rulesCardBg.lineStyle(2.2, 0xdba958, 0.92);
    this.rulesCardBg.strokeRoundedRect(-rW / 2 + 2, -rH / 2 + 2, rW - 4, rH - 4, 14);
    this.rulesTitle.setPosition(0, -rH / 2 + 34).setFontSize(isPortrait ? 22 : 25);
    this.rulesBody.setPosition(0, -rH / 2 + 62 + bodyH / 2);
    this.btnRulesClose.container.setPosition(0, rH / 2 - 38);
    this.rulesCard.setScale(Math.min(1, safeH / rH, safeW / rW));

    // 3. Victory / Draw Overlay — viewport-safe scale-to-fit
    this.victoryDim.setSize(width, height);
    this.victoryCard.setPosition(width / 2, height / 2);
    const vW = Math.min(404, safeW);
    const vH = 362;
    this.victoryCardBg.clear();
    this.victoryCardBg.fillStyle(0x000000, 0.5);
    this.victoryCardBg.fillRoundedRect(-vW / 2 + 5, -vH / 2 + 7, vW, vH, 16);
    this.victoryCardBg.fillStyle(0x2a160b, 0.97);
    this.victoryCardBg.fillRoundedRect(-vW / 2, -vH / 2, vW, vH, 16);
    this.victoryCardBg.lineStyle(2.2, 0xe8bc66, 0.95);
    this.victoryCardBg.strokeRoundedRect(-vW / 2 + 2, -vH / 2 + 2, vW - 4, vH - 4, 15);
    this.victoryReason.setWordWrapWidth(vW - 44);
    this.victoryCard.setScale(Math.min(1, safeH / vH, safeW / vW));

    // 4. Disconnect Overlay — viewport-safe scale-to-fit
    this.disconnectDim.setSize(width, height);
    this.disconnectCard.setPosition(width / 2, height / 2);
    const dW = Math.min(392, safeW);
    const dH = 280;
    this.disconnectCardBg.clear();
    this.disconnectCardBg.fillStyle(0x000000, 0.5);
    this.disconnectCardBg.fillRoundedRect(-dW / 2 + 5, -dH / 2 + 7, dW, dH, 16);
    this.disconnectCardBg.fillStyle(0x2a160b, 0.97);
    this.disconnectCardBg.fillRoundedRect(-dW / 2, -dH / 2, dW, dH, 16);
    this.disconnectCardBg.lineStyle(2.2, 0xe06558, 0.92);
    this.disconnectCardBg.strokeRoundedRect(-dW / 2 + 2, -dH / 2 + 2, dW - 4, dH - 4, 15);
    this.disconnectBody.setWordWrapWidth(dW - 44);
    this.disconnectCard.setScale(Math.min(1, safeH / dH, safeW / dW));

    // 5. Quit Match Overlay — viewport-safe scale-to-fit
    this.quitDim.setSize(width, height);
    this.quitCard.setPosition(width / 2, height / 2);
    const qW = Math.min(392, safeW);
    const qH = 280;
    this.quitCardBg.clear();
    this.quitCardBg.fillStyle(0x000000, 0.5);
    this.quitCardBg.fillRoundedRect(-qW / 2 + 5, -qH / 2 + 7, qW, qH, 16);
    this.quitCardBg.fillStyle(0x2a160b, 0.97);
    this.quitCardBg.fillRoundedRect(-qW / 2, -qH / 2, qW, qH, 16);
    this.quitCardBg.lineStyle(2.2, 0xdba958, 0.94);
    this.quitCardBg.strokeRoundedRect(-qW / 2 + 2, -qH / 2 + 2, qW - 4, qH - 4, 15);
    this.quitBody.setWordWrapWidth(qW - 44);
    this.quitCard.setScale(Math.min(1, safeH / qH, safeW / qW));
  }

  // ---------------------------------------------------------------------------
  // Bead Visual Management & HUD Sync
  // ---------------------------------------------------------------------------

  private rebuildBeadVisuals(): void {
    for (let i = 0; i < this.beadVisuals.length; i++) {
      this.beadVisuals[i]?.container.destroy();
      this.beadVisuals[i] = null;
    }

    const baseScale = this.layout.beadDiameter / 256;
    for (let id = 0; id < BOARD_NODES.length; id++) {
      const owner = this.boardState.occupants[id];
      if (!owner) continue;

      const pos = this.nodeScreenPos(id);
      const shadow = this.add.ellipse(
        3,
        5,
        this.layout.beadDiameter * 0.94,
        this.layout.beadDiameter * 0.9,
        0x000000,
        0.42
      );
      const texKey = owner === 1 ? 'bead_ivory' : 'bead_crimson';
      const sprite = this.add.image(0, 0, texKey).setScale(baseScale);
      const container = this.add.container(pos.x, pos.y, [shadow, sprite]);
      this.beadLayer.add(container);

      this.beadVisuals[id] = {
        container,
        shadow,
        sprite,
        player: owner,
        nodeId: id,
      };
    }
  }

  private syncBeadPositionsImmediate(): void {
    const baseScale = this.layout.beadDiameter / 256;
    for (let id = 0; id < this.beadVisuals.length; id++) {
      const v = this.beadVisuals[id];
      if (!v) continue;
      const pos = this.nodeScreenPos(id);
      v.container.setPosition(pos.x, pos.y);
      v.sprite.setScale(baseScale);
      v.shadow.setSize(this.layout.beadDiameter * 0.94, this.layout.beadDiameter * 0.9);
    }
    if (this.boardState.selectedNode !== null) {
      this.liftSelectedBead(this.boardState.selectedNode);
    }
  }

  private resetBeadLifts(): void {
    const baseScale = this.layout.beadDiameter / 256;
    for (const v of this.beadVisuals) {
      if (!v) continue;
      v.sprite.setPosition(0, 0);
      v.sprite.setScale(baseScale);
      v.shadow.setPosition(3, 5);
    }
  }

  private liftSelectedBead(nodeId: number): void {
    const v = this.beadVisuals[nodeId];
    if (!v) return;
    const baseScale = this.layout.beadDiameter / 256;
    this.beadLayer.bringToTop(v.container);
    v.sprite.setPosition(0, -4);
    v.sprite.setScale(baseScale * 1.07);
    v.shadow.setPosition(5, 8);
  }

  private difficultyLabel(diff: AIDifficulty): string {
    return diff === 'easy' ? 'Easy' : diff === 'medium' ? 'Medium' : 'Hard';
  }

  private refreshHud(): void {
    const { isPortrait, width, height } = this.layout;
    const state = this.boardState;
    const p1Rem = countRemaining(state.occupants, 1);
    const p2Rem = countRemaining(state.occupants, 2);
    const p1Cap = state.capturedBy[1];
    const p2Cap = state.capturedBy[2];

    // Update Turns toggle button in HUD
    if (isPortrait) {
      this.btnHudTurns.label.setText(this.turnsEnabled ? 'Turns' : 'Free');
    } else {
      this.btnHudTurns.label.setText(
        this.turnsEnabled ? 'Turn Order: Standard' : 'Turn Order: Free Play'
      );
    }
    this.setButtonStyle(this.btnHudTurns, this.turnsEnabled ? 'secondary' : 'accent');

    // Update mode badge & player labels
    if (this.mode === 'pass_and_play') {
      this.modeBadgeText.setText(this.turnsEnabled ? 'Pass & Play' : 'Pass & Play (Free)');
      this.p1Title.setText('Ivory (P1)');
      this.p2Title.setText('Crimson (P2)');
      this.p1TurnBadge.setText(this.turnsEnabled ? 'YOUR TURN' : 'FREE PLAY');
      this.p2TurnBadge.setText(this.turnsEnabled ? 'YOUR TURN' : 'FREE PLAY');
    } else if (this.mode === 'vs_computer') {
      const diffLbl = this.difficultyLabel(this.difficulty);
      this.modeBadgeText.setText(
        this.turnsEnabled ? `vs Computer (${diffLbl})` : 'vs Computer (Free)'
      );
      this.p1Title.setText('You (Ivory)');
      this.p2Title.setText(`Computer (${diffLbl})`);
      this.p1TurnBadge.setText(this.turnsEnabled ? 'YOUR TURN' : 'FREE PLAY');
      this.p2TurnBadge.setText(
        !this.turnsEnabled ? 'FREE PLAY' : this.aiThinking ? 'THINKING…' : 'AI TURN'
      );
    } else {
      const tableLabel = this.onlineManager.getActiveTableLabel();
      const codeStr = this.onlineRoomCode ? ` (${this.onlineRoomCode})` : '';
      const freeSuffix = this.turnsEnabled ? '' : ' · Free';
      if (tableLabel) {
        this.modeBadgeText.setText(`${tableLabel}${freeSuffix}`);
      } else {
        this.modeBadgeText.setText(
          this.onlineManager.isBotFallback
            ? `Online Bot${freeSuffix}`
            : `Online${codeStr}${freeSuffix}`
        );
      }
      const oppName = this.onlineManager.opponentName || 'Opponent';
      if (this.onlineRole === 'guest') {
        this.p1Title.setText(`${oppName} (Ivory)`);
        this.p2Title.setText('You (Crimson)');
        this.p1TurnBadge.setText(this.turnsEnabled ? 'OPPONENT' : 'FREE PLAY');
        this.p2TurnBadge.setText(this.turnsEnabled ? 'YOUR TURN' : 'FREE PLAY');
      } else {
        this.p1Title.setText('You (Ivory)');
        this.p2Title.setText(`${oppName} (Crimson)`);
        this.p1TurnBadge.setText(this.turnsEnabled ? 'YOUR TURN' : 'FREE PLAY');
        this.p2TurnBadge.setText(
          !this.turnsEnabled
            ? 'FREE PLAY'
            : this.onlineManager.isBotFallback && this.aiThinking
              ? 'THINKING…'
              : 'OPPONENT'
        );
      }
    }

    this.p1StatsText.setText(`${p1Rem} left, ${p1Cap} captured`);
    this.p2StatsText.setText(`${p2Rem} left, ${p2Cap} captured`);

    const p1Active =
      this.screen === 'playing' && (!this.turnsEnabled || state.currentPlayer === 1);
    const p2Active =
      this.screen === 'playing' && (!this.turnsEnabled || state.currentPlayer === 2);
    const localChainActive =
      this.screen === 'playing' &&
      this.turnsEnabled &&
      state.chainNode !== null &&
      this.isLocalPlayersTurn();

    if (isPortrait) {
      const cardW = width - 24;
      const cardH = 60;
      this.drawPlayerCardFrame(this.p1CardBg, cardW, cardH, p1Active);
      this.drawPlayerCardFrame(this.p2CardBg, cardW, cardH, p2Active);
      this.p1TrayGfx.clear();
      this.p2TrayGfx.clear();

      this.p1TurnBadge.setVisible(p1Active && !localChainActive);
      this.p2TurnBadge.setVisible(p2Active && !localChainActive);
      this.btnEndTurn.container.setVisible(localChainActive);
      if (localChainActive) {
        const endY = state.currentPlayer === 1 ? height - cardH / 2 - 12 : 60 + cardH / 2;
        this.btnEndTurn.container.setPosition(width - 12 - 60, endY);
      }
      this.chainBanner.setVisible(false);
    } else {
      const { cardW, cardH } = this.getLandscapeCardMetrics();
      this.drawPlayerCardFrame(this.p1CardBg, cardW, cardH, p1Active);
      this.drawPlayerCardFrame(this.p2CardBg, cardW, cardH, p2Active);

      // Draw captured bead trays (up to 16 pips in 2 neat rows of 8) when card height allows
      this.drawCapturedTray(this.p1TrayGfx, cardW, cardH, p1Cap, 0xb82428, 0xe8b263);
      this.drawCapturedTray(this.p2TrayGfx, cardW, cardH, p2Cap, 0xf2e3c2, 0xc49c5a);

      this.p1TurnBadge.setVisible(p1Active);
      this.p2TurnBadge.setVisible(p2Active);
      this.btnEndTurn.container.setVisible(localChainActive);

      const showRepWarning =
        this.screen === 'playing' &&
        this.turnsEnabled &&
        !localChainActive &&
        state.repetitionWarning;

      if (localChainActive) {
        this.chainBannerBg.clear();
        this.chainBannerBg.fillStyle(0x1f4d32, 0.94);
        this.chainBannerBg.fillRoundedRect(-cardW / 2, -16, cardW, 32, 8);
        this.chainBannerBg.lineStyle(1.5, 0x6ce89e, 0.85);
        this.chainBannerBg.strokeRoundedRect(-cardW / 2, -16, cardW, 32, 8);
        this.chainBannerText.setText('Chain Jump Ready').setColor('#fff4d6');
        this.chainBanner.setVisible(true);
      } else if (showRepWarning) {
        this.chainBannerBg.clear();
        this.chainBannerBg.fillStyle(0x52340f, 0.95);
        this.chainBannerBg.fillRoundedRect(-cardW / 2, -16, cardW, 32, 8);
        this.chainBannerBg.lineStyle(1.5, 0xf2bc57, 0.9);
        this.chainBannerBg.strokeRoundedRect(-cardW / 2, -16, cardW, 32, 8);
        this.chainBannerText.setText('Repeated 2x — 3rd is Draw').setColor('#ffe7b0');
        this.chainBanner.setVisible(true);
      } else {
        this.chainBanner.setVisible(false);
      }
    }
  }

  private drawPlayerCardFrame(
    g: Phaser.GameObjects.Graphics,
    w: number,
    h: number,
    active: boolean
  ): void {
    g.clear();
    g.fillStyle(0x000000, 0.36);
    g.fillRoundedRect(3, 4, w, h, 12);
    g.fillStyle(active ? 0x3b2111 : 0x26150b, 0.94);
    g.fillRoundedRect(0, 0, w, h, 12);
    g.lineStyle(active ? 2.5 : 1.5, active ? 0xf0c264 : 0x8f6638, active ? 0.95 : 0.6);
    g.strokeRoundedRect(1, 1, w - 2, h - 2, 11);
  }

  private drawCapturedTray(
    g: Phaser.GameObjects.Graphics,
    cardW: number,
    cardH: number,
    capturedCount: number,
    beadColor: number,
    ringColor: number
  ): void {
    g.clear();
    const trayY = 102;
    const trayH = cardH - trayY - 12;
    if (trayH < 36) return;

    const trayX = 14;
    const trayW = cardW - 28;

    // Recessed wooden tray trough
    g.fillStyle(0x170b05, 0.72);
    g.fillRoundedRect(trayX, trayY, trayW, trayH, 8);
    g.lineStyle(1, 0x734e29, 0.5);
    g.strokeRoundedRect(trayX, trayY, trayW, trayH, 8);

    const cols = 8;
    const spacingX = (trayW - 20) / (cols - 1);
    const rowSpacing = Math.min(26, trayH * 0.42);
    const startY = trayY + (trayH - rowSpacing) / 2;
    const pipR = Math.min(7, spacingX * 0.35, rowSpacing * 0.36);

    for (let i = 0; i < 16; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const px = trayX + 10 + col * spacingX;
      const py = startY + row * rowSpacing;

      if (i < capturedCount) {
        g.fillStyle(beadColor, 1);
        g.fillCircle(px, py, pipR);
        g.lineStyle(1, ringColor, 0.85);
        g.strokeCircle(px, py, pipR * 0.55);
      } else {
        g.fillStyle(0x3a2112, 0.45);
        g.fillCircle(px, py, pipR * 0.52);
      }
    }
  }

  private refreshVictoryModal(): void {
    const isDraw = this.boardState.isDraw;
    const winner = this.boardState.winner;
    if (!isDraw && !winner) return;

    if (isDraw) {
      this.victoryIcon.setVisible(false);
      this.victoryTitle.setPosition(0, -86).setText('Match Drawn');
      const drawReasonText =
        this.boardState.winReason === 'no_capture_limit'
          ? `Draw — ${NO_CAPTURE_DRAW_LIMIT} moves without a capture`
          : 'Draw by Threefold Repetition — repeating the same position 3 times is not allowed';
      this.victoryReason.setPosition(0, -24).setText(drawReasonText);
    } else if (winner) {
      let winnerName = winner === 1 ? 'Ivory Wins!' : 'Crimson Wins!';
      if (this.mode === 'vs_computer') {
        winnerName = winner === 1 ? 'You Win!' : 'Computer Wins!';
      } else if (this.mode === 'online') {
        const localId = this.onlineManager.getLocalPlayerId();
        winnerName = winner === localId ? 'You Win!' : 'Opponent Wins!';
      }

      this.victoryIcon.setVisible(true).setTexture(winner === 1 ? 'bead_ivory' : 'bead_crimson');
      this.victoryTitle.setPosition(0, -58).setText(winnerName);

      const reasonText =
        this.boardState.winReason === 'no_moves'
          ? `${opponentOf(winner) === 1 ? 'Ivory' : 'Crimson'} has no legal moves`
          : 'All 16 opponent beads captured';
      this.victoryReason.setPosition(0, -8).setText(reasonText);
    }

    const p1Cap = this.boardState.capturedBy[1];
    const p2Cap = this.boardState.capturedBy[2];

    if (this.mode === 'online' && !this.onlineManager.isBotFallback) {
      if (this.rematchRemoteRequested) {
        this.victorySummary.setText('Opponent requested a rematch');
        this.btnPlayAgain.label.setText('Accept Rematch');
      } else if (this.rematchLocalRequested) {
        this.victorySummary.setText('Waiting for opponent…');
        this.btnPlayAgain.label.setText('Waiting…');
      } else {
        this.victorySummary.setText(
          `Ivory ${p1Cap} — Crimson ${p2Cap}  |  Turn ${this.boardState.turnCount}`
        );
        this.btnPlayAgain.label.setText('Rematch');
      }
    } else {
      this.victorySummary.setText(
        `Ivory ${p1Cap} — Crimson ${p2Cap}  |  Turn ${this.boardState.turnCount}`
      );
      this.btnPlayAgain.label.setText('Play Again');
    }
  }

  private refreshOverlays(): void {
    const lobbyOpen = this.isLobbyOpen();
    this.titleOverlay.setVisible(
      this.screen === 'title' && !this.rulesOpen && !lobbyOpen && !this.quitOpen
    );
    this.rulesOverlay.setVisible(this.rulesOpen);
    this.victoryOverlay.setVisible(
      this.screen === 'gameover' && !this.rulesOpen && !this.disconnectOpen
    );
    this.disconnectOverlay.setVisible(this.disconnectOpen && !this.rulesOpen);
    this.quitOverlay.setVisible(
      this.quitOpen && (this.screen === 'playing' || this.screen === 'title') && !this.rulesOpen
    );
    this.hudLayer.setVisible(this.screen !== 'title');
  }

  private updateMuteLabel(): void {
    this.btnMute.label.setText(this.stats.muted ? 'Muted' : 'Sound');
  }

  private updateTitleRecordText(): void {
    const draws = this.stats.draws ?? 0;
    const total = this.stats.ivoryWins + this.stats.crimsonWins + draws;
    if (total > 0) {
      const drawPart = draws > 0 ? ` — Draws ${draws}` : '';
      this.titleRecord.setText(
        `Wins: Ivory ${this.stats.ivoryWins} — Crimson ${this.stats.crimsonWins}${drawPart}`
      );
    } else {
      this.titleRecord.setText('Choose a game mode');
    }
  }
}
