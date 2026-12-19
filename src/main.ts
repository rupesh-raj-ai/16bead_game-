import Phaser from 'phaser';
import { countRemaining, getPositionKey } from './board';
import { GameScene } from './scenes/GameScene';
import type { AIDifficulty, GameHandle, GameMode } from './types';

async function waitForFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 600)),
    ]);
  } catch {
    // Proceed cleanly if fonts API unavailable
  }
}

async function boot(): Promise<void> {
  await waitForFonts();

  const gameScene = new GameScene();

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game-root',
    backgroundColor: '#1c110a',
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    render: {
      antialias: true,
      mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
      roundPixels: false,
    },
    scene: [gameScene],
  };

  const game = new Phaser.Game(config);

  // Guard WebGL context loss cleanly
  game.events.once(Phaser.Core.Events.READY, () => {
    const canvas = game.canvas;
    if (canvas) {
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
      });
    }
  });

  // Expose typed window.game handle for deterministic testing & inspection
  const handle: GameHandle = {
    get state() {
      const bs = gameScene.boardState;
      const ivoryRem = countRemaining(bs.occupants, 1);
      const crimsonRem = countRemaining(bs.occupants, 2);
      const posKey = getPositionKey(bs.occupants, bs.currentPlayer);
      return {
        screen: gameScene.screen,
        mode: gameScene.mode,
        difficulty: gameScene.difficulty,
        turnsEnabled: gameScene.turnsEnabled,
        onlineStatus: gameScene.onlineStatus,
        onlineRoomCode: gameScene.onlineRoomCode,
        onlineRole: gameScene.onlineRole,
        lobbyTab: gameScene.getLobbyTab(),
        groupTableCount: gameScene.getGroupTableCount(),
        activeTableName: gameScene.getActiveTableName(),
        score: bs.capturedBy[1] + bs.capturedBy[2],
        lives: bs.currentPlayer === 1 ? ivoryRem : crimsonRem,
        player: {
          currentTurn: bs.currentPlayer,
          ivoryRemaining: ivoryRem,
          crimsonRemaining: crimsonRem,
          ivoryCaptured: bs.capturedBy[1],
          crimsonCaptured: bs.capturedBy[2],
          chainActive: bs.chainNode !== null,
          selectedNode: bs.selectedNode,
        },
        winner: bs.winner,
        isDraw: bs.isDraw,
        winReason: bs.winReason,
        turnCount: bs.turnCount,
        movesWithoutCapture: bs.movesWithoutCapture,
        repetitionCount: bs.positionCounts[posKey] ?? 0,
        repetitionWarning: bs.repetitionWarning,
        muted: gameScene.stats.muted,
        rulesOpen: gameScene.rulesOpen,
        lobbyOpen: gameScene.isLobbyOpen(),
        aiThinking: gameScene.aiThinking,
      };
    },
    sim(seconds: number) {
      const steps = Math.max(1, Math.round(seconds * 60));
      const dt = 1000 / 60;
      for (let i = 0; i < steps; i++) {
        game.loop.step(performance.now() + i * dt);
      }
    },
    pause() {
      game.scene.pause('GameScene');
    },
    resume() {
      game.scene.resume('GameScene');
    },
    startGame() {
      gameScene.startGame();
    },
    restartGame() {
      gameScene.restartGame();
    },
    returnToMenu() {
      gameScene.returnToMenu();
    },
    setMode(mode: GameMode) {
      gameScene.setMode(mode);
    },
    setDifficulty(difficulty: AIDifficulty) {
      gameScene.setDifficulty(difficulty);
    },
    setTurnsEnabled(enabled: boolean) {
      gameScene.setTurnsEnabled(enabled);
    },
    toggleTurnsEnabled() {
      gameScene.toggleTurnsEnabled();
    },
    openOnlineLobby() {
      gameScene.openOnlineLobby();
    },
    closeOnlineLobby() {
      gameScene.closeOnlineLobby();
    },
    createPrivateRoom(customCode?: string) {
      return gameScene.createPrivateRoom(customCode);
    },
    joinPrivateRoom(code: string) {
      gameScene.joinPrivateRoom(code);
    },
    createGroupTable() {
      return gameScene.createGroupTable();
    },
    joinGroupTable(tableId: string) {
      gameScene.joinGroupTable(tableId);
    },
    autoPairGroupTable() {
      gameScene.autoPairGroupTable();
    },
    selectNode(nodeId: number) {
      return gameScene.selectNode(nodeId);
    },
    endChainTurn() {
      return gameScene.endChainTurn();
    },
    toggleRules(open?: boolean) {
      gameScene.toggleRules(open);
    },
    toggleMute() {
      gameScene.toggleMute();
    },
  };

  window.game = handle;
}

void boot();
