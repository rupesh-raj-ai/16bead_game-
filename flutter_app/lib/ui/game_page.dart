import 'dart:async';
import 'dart:math';

import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../game/ai.dart';
import '../game/board.dart';
import '../game/models.dart';
import '../online/mqtt_relay.dart';
import '../online/online_manager.dart';
import '../services/audio_service.dart';
import '../services/storage_service.dart';
import 'board_painter.dart';
import 'chat_panel.dart';
import 'game_overlays.dart';
import 'online_lobby_dialog.dart';
import 'theme.dart';

class _ActiveMoveAnim {
  _ActiveMoveAnim({
    required this.move,
    required this.mover,
    required this.capturedPlayer,
    required this.isRemote,
    required this.durationMs,
    required this.startedAtMs,
    required this.result,
  });

  final MoveOption move;
  final PlayerId mover;
  final PlayerId? capturedPlayer;
  final bool isRemote;
  final double durationMs;
  final double startedAtMs;
  final MoveResult result;
  bool capturePopped = false;
}

class _RemoteAction {
  const _RemoteAction.move(this.move) : isEndChain = false;
  const _RemoteAction.endChain()
      : move = null,
        isEndChain = true;

  final MoveOption? move;
  final bool isEndChain;
}

class GamePage extends StatefulWidget {
  const GamePage({super.key});

  @override
  State<GamePage> createState() => _GamePageState();
}

class _GamePageState extends State<GamePage>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  final _audio = AudioService();
  final _appLinks = AppLinks();
  final _rng = Random();

  late final OnlineManager _onlineManager;
  late final Ticker _ticker;
  StreamSubscription<Uri>? _linkSub;

  double _nowMs = 0;
  double _pulseTime = 0;
  double _shakeUntilMs = 0;
  final ValueNotifier<double> _pulseNotifier = ValueNotifier<double>(0);

  bool get _isBoardFlipped =>
      _mode == GameMode.online && _onlineRole == OnlineRole.guest;

  GameScreen _screen = GameScreen.title;
  GameMode _mode = GameMode.passAndPlay;
  AiDifficulty _difficulty = AiDifficulty.medium;
  bool _turnsEnabled = true;
  OnlineStatus _onlineStatus = OnlineStatus.idle;
  OnlineRole? _onlineRole;
  String? _onlineRoomCode;
  String _onlineMessage = '';
  RelayState _relayState = RelayState.disconnected;
  bool _lobbyOpen = false;
  OnlineLobbyTab _lobbyTab = OnlineLobbyTab.private;
  List<GroupTable> _groupTables = [];

  BoardState _boardState = createInitialBoardState(turnsEnabled: true);
  List<MoveOption> _validMoves = [];
  SavedStats _stats = SavedStats();

  bool _rulesOpen = false;
  bool _quitOpen = false;
  bool _quitIsApp = false;
  bool _disconnectOpen = false;
  bool _rematchLocalRequested = false;
  bool _rematchRemoteRequested = false;

  bool _aiThinking = false;
  Timer? _aiTimer;
  List<MoveOption> _aiQueuedSteps = [];
  List<RecentMoveRecord> _aiRecentMoves = [];
  final List<_RemoteAction> _remoteQueue = [];

  _ActiveMoveAnim? _activeAnim;
  final List<CaptureBurst> _bursts = [];
  bool _audioUnlocked = false;

  // Ephemeral in-memory gameplay chat (never persisted or retained on server)
  final List<ChatMessage> _chatMessages = [];
  bool _chatOpen = false;
  int _unreadChat = 0;
  bool _opponentChatMuted = false;
  ChatMessage? _chatToast;
  Timer? _chatToastTimer;
  double _lastChatSentMs = -10000;
  int _chatSeq = 0;

  bool get _canUseChat =>
      _screen == GameScreen.playing && _mode == GameMode.online;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);

    _onlineManager = OnlineManager(
      callbacks: OnlineCallbacks(
        onStatusChange: (status, message) {
          if (!mounted) return;
          setState(() {
            _onlineStatus = status;
            _onlineRoomCode = _onlineManager.roomCode;
            _onlineRole = _onlineManager.role;
            _onlineMessage = message;
          });
        },
        onRelayStateChange: (state) {
          if (!mounted) return;
          setState(() => _relayState = state);
        },
        onMatchReady: (info) {
          if (!mounted) return;
          setState(() {
            _onlineRole = info.role;
            _onlineRoomCode = info.roomCode;
            _onlineStatus = OnlineStatus.connected;
            _mode = GameMode.online;
            _turnsEnabled = info.turnsEnabled;
            _lobbyOpen = false;
          });
          _startOnlineMatch();
        },
        onGroupTablesChange: (tables) {
          if (!mounted) return;
          setState(() => _groupTables = tables);
        },
        onRemoteMove: (move, _) {
          _handleRemoteAction(_RemoteAction.move(move));
        },
        onRemoteEndChain: (_) {
          _handleRemoteAction(const _RemoteAction.endChain());
        },
        onRemoteTurnsMode: (enabled) {
          _setTurnsEnabled(enabled, broadcast: false);
        },
        onRemoteChat: (senderName, text) {
          if (!mounted) return;
          _onRemoteChatReceived(senderName, text);
        },
        onRematchRequested: () {
          if (!mounted) return;
          _rematchRemoteRequested = true;
          if (_rematchLocalRequested) {
            _onlineManager.sendRematchAccept();
            _startOnlineMatch();
          } else if (_screen == GameScreen.gameover) {
            setState(() {});
          }
        },
        onRematchAccepted: () {
          if (!mounted) return;
          _startOnlineMatch();
        },
        onOpponentDisconnected: () {
          if (!mounted) return;
          _clearChat();
          if (_screen == GameScreen.playing || _screen == GameScreen.gameover) {
            _cancelAi();
            setState(() {
              _quitOpen = false;
              _disconnectOpen = true;
            });
          }
        },
      ),
    );
    _groupTables = _onlineManager.getGroupTables();

    _ticker = createTicker(_onTick)..start();
    unawaited(_hydrateAndListen());
  }

  Future<void> _hydrateAndListen() async {
    final loaded = await StorageService.loadStats();
    await _audio.init(muted: loaded.muted);
    if (!mounted) return;
    setState(() {
      _stats = loaded;
      _difficulty = loaded.preferredDifficulty;
      if (loaded.preferredMode != GameMode.online) {
        _mode = loaded.preferredMode;
      }
      _turnsEnabled = true;
      _boardState.turnsEnabled = true;
      if (loaded.nickname.trim().isNotEmpty) {
        _onlineManager.setLocalName(loaded.nickname);
      }
    });

    try {
      final initialUri = await _appLinks.getInitialLink();
      if (initialUri != null && mounted) {
        final code = extractRoomCode(initialUri.toString());
        if (code.length >= 4) {
          _joinPrivateRoom(code);
        }
      }
    } catch (_) {}

    _linkSub = _appLinks.uriLinkStream.listen((uri) {
      if (!mounted) return;
      final code = extractRoomCode(uri.toString());
      if (code.length >= 4) {
        _joinPrivateRoom(code);
      }
    });
  }

  void _onTick(Duration elapsed) {
    final ms = elapsed.inMicroseconds / 1000.0;
    final dt = _nowMs == 0 ? 16.0 : (ms - _nowMs).clamp(0.0, 50.0);
    _nowMs = ms;
    _pulseTime += dt * 0.004;

    var needsRebuild = false;

    final anim = _activeAnim;
    if (anim != null) {
      final progress = ((ms - anim.startedAtMs) / anim.durationMs).clamp(0.0, 1.0);
      if (anim.move.isJump &&
          !anim.capturePopped &&
          progress >= 0.48 &&
          anim.capturedPlayer != null) {
        anim.capturePopped = true;
        _spawnCaptureBurst(anim.move.captured!, anim.capturedPlayer!);
      }
      if (progress >= 1.0) {
        _finishMoveAnimation(anim);
      }
      needsRebuild = true;
    }

    if (_bursts.isNotEmpty) {
      _bursts.removeWhere((b) => ms - b.startedAtMs > 520);
      needsRebuild = true;
    }

    if (_screen == GameScreen.playing && _isLocalPlayersTurn()) {
      _pulseNotifier.value = 0.5 + 0.5 * sin(_pulseTime * 2.4);
    }

    if (needsRebuild || ms < _shakeUntilMs) {
      if (mounted) setState(() {});
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _cancelAi();
    _clearChat(updateUi: false);
    _linkSub?.cancel();
    _ticker.dispose();
    _pulseNotifier.dispose();
    _onlineManager.destroy();
    super.dispose();
  }

  // ---------------------------------------------------------------------------
  // Ephemeral Chat (in-memory only, wiped on game end / exit)
  // ---------------------------------------------------------------------------

  void _clearChat({bool updateUi = false}) {
    _chatToastTimer?.cancel();
    _chatToastTimer = null;
    _chatMessages.clear();
    _chatOpen = false;
    _unreadChat = 0;
    _opponentChatMuted = false;
    _chatToast = null;
    if (updateUi && mounted) setState(() {});
  }

  void _onRemoteChatReceived(String senderName, String text) {
    if (!_canUseChat || _opponentChatMuted) return;
    final msg = ChatMessage(
      id: 'in_${++_chatSeq}',
      senderName: senderName,
      text: text,
      isLocal: false,
      sentAt: DateTime.now(),
    );
    setState(() {
      _chatMessages.add(msg);
      if (_chatMessages.length > 50) _chatMessages.removeAt(0);
      if (!_chatOpen) {
        _unreadChat += 1;
        _chatToast = msg;
      }
    });
    if (!_chatOpen) {
      _playSfx('ui_click', volume: 0.45);
      _chatToastTimer?.cancel();
      _chatToastTimer = Timer(const Duration(milliseconds: 3500), () {
        if (mounted) setState(() => _chatToast = null);
      });
    }
  }

  void _sendChatMessage(String rawText) {
    if (!_canUseChat) return;
    if (_nowMs - _lastChatSentMs < 600) return;
    final sent = _onlineManager.isBotFallback
        ? sanitizeChatText(rawText)
        : _onlineManager.sendChat(rawText);
    if (sent == null || sent.isEmpty) return;
    _lastChatSentMs = _nowMs;
    setState(() {
      _chatMessages.add(ChatMessage(
        id: 'out_${++_chatSeq}',
        senderName: _onlineManager.localName,
        text: sent,
        isLocal: true,
        sentAt: DateTime.now(),
      ));
      if (_chatMessages.length > 50) _chatMessages.removeAt(0);
    });
  }

  void _openChatPanel() {
    if (!_canUseChat) return;
    _playSfx('ui_click');
    _chatToastTimer?.cancel();
    _chatToastTimer = null;
    setState(() {
      _chatOpen = true;
      _unreadChat = 0;
      _chatToast = null;
    });
  }

  // ---------------------------------------------------------------------------
  // Audio helper
  // ---------------------------------------------------------------------------

  void _unlockAudio() {
    if (!_audioUnlocked) {
      _audioUnlocked = true;
      unawaited(_audio.startBgm());
    }
  }

  void _playSfx(String key, {double volume = 0.72}) {
    unawaited(_audio.playSfx(key, volume: volume));
  }

  // ---------------------------------------------------------------------------
  // Mode / Settings / Navigation
  // ---------------------------------------------------------------------------

  void _setMode(GameMode mode) {
    _unlockAudio();
    _playSfx('ui_click');
    setState(() => _mode = mode);
    if (mode != GameMode.online) {
      _stats.preferredMode = mode;
      unawaited(StorageService.saveStats(_stats));
    }
  }

  void _setDifficulty(AiDifficulty diff) {
    _unlockAudio();
    _playSfx('ui_click');
    setState(() => _difficulty = diff);
    _stats.preferredDifficulty = diff;
    unawaited(StorageService.saveStats(_stats));
  }

  void _setTurnsEnabled(bool enabled, {bool broadcast = true}) {
    _unlockAudio();
    _playSfx('ui_click');
    setState(() {
      _turnsEnabled = enabled;
      _boardState.turnsEnabled = enabled;
      _stats.turnsEnabled = enabled;
      if (!enabled) {
        _boardState.chainNode = null;
        _boardState.selectedNode = null;
        _validMoves = [];
        _cancelAi();
      }
    });
    unawaited(StorageService.saveStats(_stats));
    if (broadcast) {
      _onlineManager.setHostTurnsEnabled(enabled);
    }
    if (_screen == GameScreen.playing && enabled) {
      _maybeTriggerAiTurn();
    }
  }

  void _toggleMute() {
    _unlockAudio();
    final next = !_stats.muted;
    setState(() => _stats.muted = next);
    unawaited(_audio.setMuted(next));
    if (!next) _playSfx('ui_click');
    unawaited(StorageService.saveStats(_stats));
  }

  void _handlePrimaryTitleAction() {
    if (_mode == GameMode.online) {
      _openOnlineLobby();
    } else {
      _startGame();
    }
  }

  void _openOnlineLobby({OnlineLobbyTab tab = OnlineLobbyTab.private}) {
    _unlockAudio();
    _playSfx('ui_click');
    _onlineManager.leaveSession(notifyPeer: false);
    _onlineManager.refreshGroupLobby();
    setState(() {
      _mode = GameMode.online;
      _rulesOpen = false;
      _disconnectOpen = false;
      _lobbyTab = tab;
      _lobbyOpen = true;
      _groupTables = _onlineManager.getGroupTables();
      _relayState = _onlineManager.relayState;
    });
  }

  void _closeOnlineLobby() {
    _playSfx('ui_click');
    _onlineManager.exitOnlineMode();
    setState(() => _lobbyOpen = false);
  }

  void _joinPrivateRoom(String code) {
    _unlockAudio();
    _playSfx('ui_click');
    setState(() {
      _mode = GameMode.online;
      _rulesOpen = false;
      _disconnectOpen = false;
      _lobbyTab = OnlineLobbyTab.private;
      _lobbyOpen = true;
    });
    _onlineManager.joinRoom(code, turnsEnabled: _turnsEnabled);
  }

  void _startGame() {
    if (_mode == GameMode.online && _onlineStatus != OnlineStatus.connected) {
      _openOnlineLobby();
      return;
    }
    _unlockAudio();
    _playSfx('ui_click');
    _cancelAi();
    _aiRecentMoves = [];
    _remoteQueue.clear();
    _bursts.clear();
    _activeAnim = null;
    _clearChat();
    setState(() {
      _disconnectOpen = false;
      _quitOpen = false;
      _rulesOpen = false;
      _screen = GameScreen.playing;
      _boardState = createInitialBoardState(turnsEnabled: _turnsEnabled);
      _validMoves = [];
    });
    _maybeTriggerAiTurn();
  }

  void _startOnlineMatch() {
    _cancelAi();
    _aiRecentMoves = [];
    _remoteQueue.clear();
    _bursts.clear();
    _activeAnim = null;
    _clearChat();
    setState(() {
      _rematchLocalRequested = false;
      _rematchRemoteRequested = false;
      _disconnectOpen = false;
      _quitOpen = false;
      _rulesOpen = false;
      _screen = GameScreen.playing;
      _boardState = createInitialBoardState(turnsEnabled: _turnsEnabled);
      _validMoves = [];
    });
    _playSfx('ui_click');
  }

  void _restartGame() {
    if (_mode == GameMode.online && !_onlineManager.isBotFallback) {
      if (_screen == GameScreen.gameover) {
        _handlePlayAgainClick();
      } else {
        _openQuitConfirm(true);
      }
      return;
    }
    _startGame();
  }

  void _returnToMenu() {
    _unlockAudio();
    _playSfx('ui_click');
    _cancelAi();
    _aiRecentMoves = [];
    _remoteQueue.clear();
    _bursts.clear();
    _activeAnim = null;
    _clearChat();
    _onlineManager.exitOnlineMode();
    setState(() {
      _disconnectOpen = false;
      _quitOpen = false;
      _rulesOpen = false;
      _lobbyOpen = false;
      _rematchLocalRequested = false;
      _rematchRemoteRequested = false;
      _screen = GameScreen.title;
      _boardState = createInitialBoardState(turnsEnabled: _turnsEnabled);
      _validMoves = [];
    });
  }

  void _openQuitConfirm(bool open) {
    _unlockAudio();
    _playSfx('ui_click');
    if (open && _screen == GameScreen.gameover) {
      _returnToMenu();
      return;
    }
    setState(() {
      _quitOpen = open;
      if (open) {
        _quitIsApp = _screen == GameScreen.title;
      }
    });
  }

  void _confirmQuit() {
    if (_quitIsApp) {
      _playSfx('ui_click');
      SystemNavigator.pop();
      return;
    }
    _returnToMenu();
  }

  void _handlePlayAgainClick() {
    if (_mode == GameMode.online && !_onlineManager.isBotFallback) {
      if (_onlineStatus != OnlineStatus.connected) {
        _returnToMenu();
        return;
      }
      _playSfx('ui_click');
      if (_rematchRemoteRequested) {
        _onlineManager.sendRematchAccept();
        _startOnlineMatch();
      } else if (!_rematchLocalRequested) {
        setState(() => _rematchLocalRequested = true);
        _onlineManager.sendRematchRequest();
      }
      return;
    }
    _restartGame();
  }

  void _continueVsComputerAfterDisconnect() {
    _playSfx('ui_click');
    _onlineManager.leaveSession(notifyPeer: false);
    setState(() {
      _disconnectOpen = false;
      _mode = GameMode.vsComputer;
    });
    _maybeTriggerAiTurn();
  }

  void _handleBackPressed() {
    if (_chatOpen) {
      setState(() => _chatOpen = false);
    } else if (_quitOpen) {
      _openQuitConfirm(false);
    } else if (_rulesOpen) {
      setState(() => _rulesOpen = false);
    } else if (_lobbyOpen) {
      _closeOnlineLobby();
    } else if (_disconnectOpen) {
      _returnToMenu();
    } else if (_screen == GameScreen.playing) {
      _openQuitConfirm(true);
    } else if (_screen == GameScreen.gameover) {
      _returnToMenu();
    } else {
      _openQuitConfirm(true);
    }
  }

  // ---------------------------------------------------------------------------
  // Turn / Move / AI Logic
  // ---------------------------------------------------------------------------

  bool _isLocalPlayersTurn() {
    if (!_turnsEnabled) {
      return _mode != GameMode.online || _onlineStatus == OnlineStatus.connected;
    }
    if (_mode == GameMode.passAndPlay) return true;
    if (_mode == GameMode.vsComputer) {
      return _boardState.currentPlayer == PlayerId.ivory;
    }
    if (_onlineStatus != OnlineStatus.connected) return false;
    return _boardState.currentPlayer == _onlineManager.getLocalPlayerId();
  }

  bool _isAiControlledTurn() {
    if (!_turnsEnabled || _screen != GameScreen.playing || isGameOver(_boardState)) {
      return false;
    }
    if (_mode == GameMode.vsComputer) {
      return _boardState.currentPlayer == PlayerId.crimson;
    }
    if (_mode == GameMode.online && _onlineManager.isBotFallback) {
      return _boardState.currentPlayer == PlayerId.crimson;
    }
    return false;
  }

  void _handleBoardTap(Offset localPos, BoardMetrics metrics) {
    _unlockAudio();
    if (_screen != GameScreen.playing ||
        _rulesOpen ||
        _quitOpen ||
        _disconnectOpen ||
        _lobbyOpen ||
        _chatOpen ||
        _activeAnim != null) {
      return;
    }
    if (!_isLocalPlayersTurn()) return;

    var closestId = -1;
    var bestDistSq = metrics.hitRadius * metrics.hitRadius;
    for (final node in boardNodes) {
      final p = metrics.nodePos(node.id);
      final dx = localPos.dx - p.dx;
      final dy = localPos.dy - p.dy;
      final dSq = dx * dx + dy * dy;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        closestId = node.id;
      }
    }
    if (closestId != -1) {
      _selectNode(closestId);
    }
  }

  void _selectNode(int nodeId) {
    final state = _boardState;
    if (state.selectedNode != null) {
      final chosen = _validMoves.where((m) => m.to == nodeId).firstOrNull;
      if (chosen != null) {
        if (_mode == GameMode.online) {
          _onlineManager.sendMove(chosen, state.turnCount);
        }
        _performMoveAnimated(chosen, isRemote: false);
        return;
      }
    }

    if (state.turnsEnabled && state.chainNode != null) {
      if (nodeId == state.chainNode) {
        setState(() {
          state.selectedNode = nodeId;
          _validMoves = getValidMovesForNode(state, nodeId);
        });
        _playSfx('select');
      }
      return;
    }

    final occ = state.occupants[nodeId];
    if (occ != null && (!state.turnsEnabled || occ == state.currentPlayer)) {
      if (state.selectedNode == nodeId) {
        setState(() {
          state.selectedNode = null;
          _validMoves = [];
        });
        return;
      }
      final moves = getValidMovesForNode(state, nodeId);
      setState(() {
        state.selectedNode = nodeId;
        _validMoves = moves;
      });
      _playSfx('select');
      return;
    }

    if (state.selectedNode != null) {
      setState(() {
        state.selectedNode = null;
        _validMoves = [];
      });
    }
  }

  void _endChainTurn() {
    if (_screen != GameScreen.playing ||
        _activeAnim != null ||
        _disconnectOpen ||
        !_turnsEnabled ||
        !_isLocalPlayersTurn() ||
        _boardState.chainNode == null) {
      return;
    }
    _playSfx('ui_click');
    final tc = _boardState.turnCount;
    finishTurn(_boardState);
    if (_mode == GameMode.online) {
      _onlineManager.sendEndChain(tc);
    }
    setState(() => _validMoves = []);
    if (isGameOver(_boardState)) {
      _handleVictory();
    } else {
      _maybeTriggerAiTurn();
    }
  }

  void _performMoveAnimated(MoveOption move, {required bool isRemote}) {
    final mover = _boardState.occupants[move.from];
    if (mover == null) return;
    final capturedPlayer =
        move.captured != null ? _boardState.occupants[move.captured!] : null;
    final result = executeMove(_boardState, move);
    setState(() {
      _validMoves = [];
      _activeAnim = _ActiveMoveAnim(
        move: move,
        mover: mover,
        capturedPlayer: capturedPlayer,
        isRemote: isRemote,
        durationMs: move.isJump ? 300 : 210,
        startedAtMs: _nowMs,
        result: result,
      );
    });
  }

  void _finishMoveAnimation(_ActiveMoveAnim anim) {
    if (anim.move.isJump && !anim.capturePopped && anim.capturedPlayer != null) {
      anim.capturePopped = true;
      _spawnCaptureBurst(anim.move.captured!, anim.capturedPlayer!);
    }
    _activeAnim = null;
    _playSfx(anim.move.isJump ? 'capture' : 'move');

    final result = anim.result;
    if (result.gameOver) {
      _cancelAi();
      _handleVictory();
    } else if (result.chainContinues && _boardState.chainNode != null) {
      if (_isAiControlledTurn()) {
        _boardState.selectedNode = null;
        _playSfx('chain', volume: 0.55);
        _continueAiChainIfNeeded();
      } else if (_isLocalPlayersTurn()) {
        _validMoves = getValidMovesForNode(_boardState, _boardState.chainNode!);
        _playSfx('chain', volume: 0.55);
      } else {
        _boardState.selectedNode = null;
        _validMoves = [];
        _playSfx('chain', volume: 0.55);
      }
    } else {
      _boardState.selectedNode = null;
      _validMoves = [];
      if (!_isAiControlledTurn()) {
        _aiThinking = false;
        _aiQueuedSteps = [];
      } else {
        _maybeTriggerAiTurn();
      }
    }

    if (anim.isRemote || _remoteQueue.isNotEmpty) {
      _drainRemoteQueue();
    }
  }

  void _spawnCaptureBurst(int nodeId, PlayerId player) {
    _shakeUntilMs = _nowMs + 100;
    final metrics = _lastMetrics;
    if (metrics == null) return;
    final origin = metrics.nodePos(nodeId);
    final colors = player == PlayerId.ivory
        ? const [Color(0xFFF7E7C4), Color(0xFFE8C47A), Colors.white]
        : const [Color(0xFFD9383A), Color(0xFFF2B84B), Color(0xFF8C181B)];
    final particles = List.generate(16, (_) {
      final angle = _rng.nextDouble() * pi * 2;
      final speed = 55 + _rng.nextDouble() * 110;
      return SparkParticle(
        origin: origin,
        vx: cos(angle) * speed,
        vy: sin(angle) * speed,
        color: colors[_rng.nextInt(colors.length)],
        lifeMs: 260 + _rng.nextDouble() * 200,
        size: 6 + _rng.nextDouble() * 5,
      );
    });
    _bursts.add(CaptureBurst(particles: particles, startedAtMs: _nowMs));
  }

  void _handleVictory() {
    // Wipe all temporary match chat immediately upon game completion
    _clearChat();
    _screen = GameScreen.gameover;
    _rematchLocalRequested = false;
    _rematchRemoteRequested = false;
    _playSfx('victory', volume: _boardState.isDraw ? 0.55 : 0.8);
    if (_boardState.isDraw) {
      _stats.draws += 1;
    } else if (_boardState.winner == PlayerId.ivory) {
      _stats.ivoryWins += 1;
    } else if (_boardState.winner == PlayerId.crimson) {
      _stats.crimsonWins += 1;
    }
    unawaited(StorageService.saveStats(_stats));
  }

  void _handleRemoteAction(_RemoteAction action) {
    if (_screen != GameScreen.playing || _mode != GameMode.online) return;
    if (_activeAnim != null) {
      _remoteQueue.add(action);
      return;
    }
    _applyRemoteAction(action);
  }

  void _applyRemoteAction(_RemoteAction action) {
    if (_screen != GameScreen.playing) return;
    if (!action.isEndChain && action.move != null) {
      final legal = getValidMovesForNode(_boardState, action.move!.from);
      final matched = legal
          .where((m) => m.to == action.move!.to && m.type == action.move!.type)
          .firstOrNull;
      if (matched != null) {
        _performMoveAnimated(matched, isRemote: true);
      }
    } else if (action.isEndChain && _boardState.chainNode != null) {
      _playSfx('ui_click');
      finishTurn(_boardState);
      setState(() => _validMoves = []);
      if (isGameOver(_boardState)) _handleVictory();
    }
  }

  void _drainRemoteQueue() {
    if (_remoteQueue.isEmpty || _activeAnim != null) return;
    _applyRemoteAction(_remoteQueue.removeAt(0));
  }

  void _cancelAi() {
    _aiTimer?.cancel();
    _aiTimer = null;
    _aiQueuedSteps = [];
    _aiThinking = false;
  }

  void _maybeTriggerAiTurn() {
    if (!_isAiControlledTurn() || _activeAnim != null || _disconnectOpen) return;
    _cancelAi();
    setState(() => _aiThinking = true);
    final activeDiff = (_mode == GameMode.online && _onlineManager.isBotFallback)
        ? AiDifficulty.medium
        : _difficulty;
    final delayMs = switch (activeDiff) {
      AiDifficulty.easy => 600,
      AiDifficulty.medium => 720,
      AiDifficulty.hard => 820,
    };
    _aiTimer = Timer(Duration(milliseconds: delayMs), () {
      _aiTimer = null;
      if (!mounted || !_isAiControlledTurn() || _activeAnim != null) {
        if (mounted) setState(() => _aiThinking = false);
        return;
      }
      final plan = chooseAiMove(
        _boardState,
        PlayerId.crimson,
        activeDiff,
        _aiRecentMoves,
      );
      if (plan == null || plan.steps.isEmpty) {
        setState(() => _aiThinking = false);
        return;
      }
      final first = plan.steps.first;
      if (first.isJump) {
        _aiRecentMoves = [];
      } else {
        _aiRecentMoves.add(RecentMoveRecord(from: first.from, to: first.to));
        if (_aiRecentMoves.length > 10) _aiRecentMoves.removeAt(0);
      }
      _aiQueuedSteps = plan.steps.skip(1).toList();
      _performMoveAnimated(first, isRemote: false);
    });
  }

  void _continueAiChainIfNeeded() {
    if (!_isAiControlledTurn()) {
      _aiThinking = false;
      _aiQueuedSteps = [];
      return;
    }
    if (_aiQueuedSteps.isNotEmpty) {
      final nextStep = _aiQueuedSteps.removeAt(0);
      _aiTimer = Timer(const Duration(milliseconds: 380), () {
        _aiTimer = null;
        if (!mounted || !_isAiControlledTurn() || _activeAnim != null) return;
        _performMoveAnimated(nextStep, isRemote: false);
      });
      return;
    }
    if (_boardState.chainNode != null) {
      _aiTimer = Timer(const Duration(milliseconds: 300), () {
        _aiTimer = null;
        if (!mounted ||
            _screen != GameScreen.playing ||
            _boardState.chainNode == null) {
          return;
        }
        finishTurn(_boardState);
        setState(() {
          _aiThinking = false;
          _validMoves = [];
        });
        if (isGameOver(_boardState)) _handleVictory();
      });
      return;
    }
    _aiThinking = false;
  }

  // ---------------------------------------------------------------------------
  // Label Helpers
  // ---------------------------------------------------------------------------

  String _recordText() {
    final total = _stats.ivoryWins + _stats.crimsonWins + _stats.draws;
    if (total == 0) return 'Choose a game mode';
    final drawPart = _stats.draws > 0 ? ' — Draws ${_stats.draws}' : '';
    return 'Wins: Ivory ${_stats.ivoryWins} — Crimson ${_stats.crimsonWins}$drawPart';
  }

  String _modeBadgeText() {
    if (_mode == GameMode.passAndPlay) {
      return 'Pass & Play';
    }
    if (_mode == GameMode.vsComputer) {
      return 'vs Computer (${_difficulty.label})';
    }
    final tableLabel = _onlineManager.getActiveTableLabel();
    if (tableLabel != null) return tableLabel;
    if (_onlineManager.isBotFallback) return 'Online Bot';
    final code = _onlineRoomCode != null ? ' ($_onlineRoomCode)' : '';
    return 'Online$code';
  }

  (String, String, String, String) _playerLabels() {
    if (_mode == GameMode.passAndPlay) {
      return ('Ivory (P1)', 'Crimson (P2)', 'YOUR TURN', 'YOUR TURN');
    }
    if (_mode == GameMode.vsComputer) {
      return (
        'You (Ivory)',
        'Computer (${_difficulty.label})',
        'YOUR TURN',
        _aiThinking ? 'THINKING…' : 'AI TURN',
      );
    }
    final opp = _onlineManager.opponentName;
    if (_onlineRole == OnlineRole.guest) {
      return ('$opp (Ivory)', 'You (Crimson)', 'OPPONENT', 'YOUR TURN');
    }
    return (
      'You (Ivory)',
      '$opp (Crimson)',
      'YOUR TURN',
      _onlineManager.isBotFallback && _aiThinking ? 'THINKING…' : 'OPPONENT',
    );
  }

  (String, Color) _turnBannerInfo() {
    final isChain = _boardState.chainNode != null;
    if (_mode == GameMode.passAndPlay) {
      final isIvory = _boardState.currentPlayer == PlayerId.ivory;
      final label = isIvory ? "IVORY'S TURN" : "CRIMSON'S TURN";
      return (
        isChain ? '$label — CHAIN JUMP!' : label,
        isIvory ? const Color(0xFFF5D89B) : const Color(0xFFFF8F85),
      );
    }
    if (_isLocalPlayersTurn()) {
      return (
        isChain ? 'YOUR TURN — CHAIN JUMP!' : 'YOUR TURN — Tap a bead',
        AppColors.emeraldLight,
      );
    }
    if (_mode == GameMode.vsComputer) {
      return (
        _aiThinking ? 'COMPUTER THINKING…' : "COMPUTER'S TURN",
        AppColors.goldBright,
      );
    }
    final opp = _onlineManager.opponentName;
    return (
      isChain
          ? "$opp'S TURN — CHAIN JUMP"
          : (_onlineManager.isBotFallback && _aiThinking
              ? '$opp THINKING…'
              : "WAITING FOR $opp…"),
      AppColors.goldBright,
    );
  }

  BoardMetrics? _lastMetrics;

  // ---------------------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------------------

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _handleBackPressed();
      },
      child: Scaffold(
        backgroundColor: AppColors.bgWood,
        body: LayoutBuilder(
          builder: (context, constraints) {
            final safePad = MediaQuery.paddingOf(context);
            final metrics = BoardMetrics.compute(
              constraints.maxWidth,
              constraints.maxHeight,
              safePad,
              flipBoard: _isBoardFlipped,
            );
            _lastMetrics = metrics;

            final shakeOffset = _nowMs < _shakeUntilMs
                ? Offset(
                    (_rng.nextDouble() - 0.5) * 4.5,
                    (_rng.nextDouble() - 0.5) * 4.5,
                  )
                : Offset.zero;

            return Stack(
              fit: StackFit.expand,
              children: [
                // Tabletop background + vignette
                Image.asset(
                  'assets/backgrounds/tabletop.webp',
                  fit: BoxFit.cover,
                  gaplessPlayback: true,
                ),
                const ColoredBox(color: Color(0x380C0603)),

                // Board + Beads + FX with subtle capture shake
                Transform.translate(
                  offset: shakeOffset,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTapDown: (details) =>
                        _handleBoardTap(details.localPosition, metrics),
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        // Wood board slab texture
                        Positioned.fromRect(
                          rect: metrics.boardRect.deflate(5),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(14),
                            child: Image.asset(
                              'assets/backgrounds/board_wood.webp',
                              fit: BoxFit.cover,
                              gaplessPlayback: true,
                            ),
                          ),
                        ),
                        // Frame + engraved lines
                        CustomPaint(painter: BoardFramePainter(metrics)),
                        // Interactive highlights (own repaint listener — never rebuilds beads)
                        CustomPaint(
                          painter: HighlightsPainter(
                            metrics: metrics,
                            boardState: _boardState,
                            validMoves: _validMoves,
                            pulseListenable: _pulseNotifier,
                            visible: _screen == GameScreen.playing,
                            showSelection: _isLocalPlayersTurn(),
                          ),
                        ),
                        // Beads layer
                        ..._buildBeadWidgets(metrics),
                        // Particle bursts
                        IgnorePointer(
                          child: CustomPaint(
                            painter: CaptureParticlesPainter(
                              bursts: _bursts,
                              nowMs: _nowMs,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // In-game HUD
                if (_screen != GameScreen.title)
                  _buildHud(metrics, safePad),

                // Title overlay
                if (_screen == GameScreen.title &&
                    !_rulesOpen &&
                    !_lobbyOpen &&
                    !_quitOpen)
                  TitleOverlay(
                    mode: _mode,
                    difficulty: _difficulty,
                    recordText: _recordText(),
                    onSelectMode: _setMode,
                    onSelectDifficulty: _setDifficulty,
                    onPrimaryAction: _handlePrimaryTitleAction,
                    onShowRules: () => setState(() => _rulesOpen = true),
                    onQuit: () => _openQuitConfirm(true),
                  ),

                // Online Lobby overlay
                if (_lobbyOpen)
                  OnlineLobbyOverlay(
                    activeTab: _lobbyTab,
                    status: _onlineStatus,
                    relayState: _relayState,
                    roomCode: _onlineRoomCode,
                    tableNumber: _onlineManager.activeTableNumber,
                    message: _onlineMessage,
                    nickname: _onlineManager.localName,
                    groupTables: _groupTables,
                    onTabChanged: (tab) => setState(() {
                      _lobbyTab = tab;
                      _onlineMessage = '';
                      if (_onlineStatus == OnlineStatus.error) {
                        _onlineStatus = OnlineStatus.idle;
                      }
                    }),
                    onQuickMatch: () {
                      _playSfx('ui_click');
                      _onlineManager.startQuickMatch(turnsEnabled: true);
                    },
                    onCreateRoom: () {
                      _playSfx('ui_click');
                      _onlineManager.createRoom(turnsEnabled: true);
                    },
                    onJoinRoom: (code) {
                      _playSfx('ui_click');
                      _onlineManager.joinRoom(code, turnsEnabled: true);
                    },
                    onCreateGroupTable: () {
                      _playSfx('ui_click');
                      _onlineManager.createGroupTable(turnsEnabled: true);
                    },
                    onJoinGroupTable: (id) {
                      _playSfx('ui_click');
                      _onlineManager.joinGroupTable(id, turnsEnabled: true);
                    },
                    onAutoPair: () {
                      _playSfx('ui_click');
                      _onlineManager.autoPairGroupTable(turnsEnabled: true);
                    },
                    onNicknameChange: (name) {
                      _onlineManager.setLocalName(name);
                      _stats.nickname = _onlineManager.localName;
                      unawaited(StorageService.saveStats(_stats));
                    },
                    onPracticeBot: () {
                      _playSfx('ui_click');
                      _onlineManager.startPracticeBotMatch(turnsEnabled: true);
                    },
                    onCancelWait: () {
                      _playSfx('ui_click');
                      _onlineManager.leaveSession(notifyPeer: true);
                    },
                    onClose: _closeOnlineLobby,
                  ),

                // Floating Chat button & incoming toast during live online match
                if (_canUseChat &&
                    !_chatOpen &&
                    !_rulesOpen &&
                    !_quitOpen &&
                    !_disconnectOpen) ...[
                  Positioned(
                    right: safePad.right + 12,
                    bottom: safePad.bottom + (metrics.isPortrait ? 72 : 12),
                    child: ChatToggleButton(
                      unreadCount: _unreadChat,
                      onPressed: _openChatPanel,
                    ),
                  ),
                  if (_chatToast != null)
                    Positioned(
                      right: safePad.right + 12,
                      bottom: safePad.bottom + (metrics.isPortrait ? 118 : 60),
                      child: ChatToastBanner(
                        message: _chatToast!,
                        onTap: _openChatPanel,
                      ),
                    ),
                ],

                // Ephemeral in-game chat drawer
                if (_chatOpen && _canUseChat)
                  InGameChatOverlay(
                    opponentName: _onlineManager.opponentName,
                    messages: _chatMessages,
                    opponentMuted: _opponentChatMuted,
                    onSend: _sendChatMessage,
                    onToggleMuteOpponent: () {
                      setState(() => _opponentChatMuted = !_opponentChatMuted);
                    },
                    onClose: () => setState(() => _chatOpen = false),
                  ),

                // Victory / Draw overlay
                if (_screen == GameScreen.gameover &&
                    !_rulesOpen &&
                    !_disconnectOpen)
                  _buildVictoryOverlay(),

                // Disconnect overlay
                if (_disconnectOpen && !_rulesOpen)
                  DisconnectOverlay(
                    onContinueAi: _continueVsComputerAfterDisconnect,
                    onMenu: _returnToMenu,
                  ),

                // Quit overlay
                if (_quitOpen && !_rulesOpen)
                  QuitOverlay(
                    title: _quitIsApp ? 'Quit Game?' : 'Quit Match?',
                    body: _quitIsApp
                        ? 'Are you sure you want to exit BeadX?'
                        : (_mode == GameMode.online &&
                                !_onlineManager.isBotFallback)
                            ? 'Quit this online match and return to the Home Page? Your opponent will be notified.'
                            : 'Quit this match and return to the Home Page?',
                    confirmLabel: _quitIsApp ? 'Quit Game' : 'Quit to Home',
                    cancelLabel: _quitIsApp ? 'Stay' : 'Resume Match',
                    onConfirm: _confirmQuit,
                    onCancel: () => _openQuitConfirm(false),
                  ),

                // Rules overlay
                if (_rulesOpen)
                  RulesOverlay(
                    onClose: () {
                      _playSfx('ui_click');
                      setState(() => _rulesOpen = false);
                    },
                  ),

                // Subtle Privacy info pill on Title screen
                if (_screen == GameScreen.title && !_lobbyOpen)
                  Positioned(
                    right: safePad.right + 12,
                    bottom: safePad.bottom + 10,
                    child: Material(
                      color: Colors.black.withValues(alpha: 0.48),
                      borderRadius: BorderRadius.circular(14),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () => showPrivacyPolicyDialog(context),
                        child: const Padding(
                          padding:
                              EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.privacy_tip_outlined,
                                size: 13,
                                color: AppColors.mutedGold,
                              ),
                              SizedBox(width: 4),
                              Text(
                                'Privacy',
                                style: TextStyle(
                                  fontFamily: AppFonts.ui,
                                  fontSize: 11,
                                  color: AppColors.mutedGold,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  List<Widget> _buildBeadWidgets(BoardMetrics metrics) {
    final widgets = <Widget>[];
    final d = metrics.beadDiameter;
    final anim = _activeAnim;
    final showLocalLift = _isLocalPlayersTurn();

    Widget makeBead({
      required Key key,
      required Offset pos,
      required PlayerId player,
      double lift = 0,
      double scale = 1.0,
      double shadowAlpha = 0.42,
      Offset shadowOffset = const Offset(3, 5),
      double opacity = 1.0,
    }) {
      final sprite = player == PlayerId.ivory
          ? 'assets/sprites/bead_ivory.png'
          : 'assets/sprites/bead_crimson.png';
      return Positioned(
        key: key,
        left: pos.dx - d / 2,
        top: pos.dy - d / 2,
        width: d,
        height: d,
        child: IgnorePointer(
          child: Opacity(
            opacity: opacity,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned(
                  left: shadowOffset.dx,
                  top: shadowOffset.dy,
                  width: d * 0.94,
                  height: d * 0.9,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: shadowAlpha),
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
                Transform.translate(
                  offset: Offset(0, -lift),
                  child: Transform.scale(
                    scale: scale,
                    child: Image.asset(
                      sprite,
                      width: d,
                      height: d,
                      gaplessPlayback: true,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    Widget? topBead;

    for (var id = 0; id < boardNodes.length; id++) {
      if (anim != null && id == anim.move.to) continue;
      final owner = _boardState.occupants[id];
      if (owner == null) continue;
      final isSelected = showLocalLift && _boardState.selectedNode == id;
      final w = makeBead(
        key: ValueKey('bead_$id'),
        pos: metrics.nodePos(id),
        player: owner,
        lift: isSelected ? 4 : 0,
        scale: isSelected ? 1.07 : 1.0,
        shadowOffset: isSelected ? const Offset(5, 8) : const Offset(3, 5),
      );
      if (isSelected) {
        topBead = w;
      } else {
        widgets.add(w);
      }
    }

    // Captured bead shrinking out during jump
    if (anim != null &&
        anim.move.isJump &&
        anim.capturedPlayer != null &&
        anim.move.captured != null) {
      final rawT = ((_nowMs - anim.startedAtMs) / anim.durationMs).clamp(0.0, 1.0);
      if (rawT < 0.72) {
        final shrink = rawT < 0.48 ? 1.0 : (1.0 - (rawT - 0.48) / 0.24).clamp(0.0, 1.0);
        widgets.add(makeBead(
          key: ValueKey('bead_cap_${anim.move.captured}'),
          pos: metrics.nodePos(anim.move.captured!),
          player: anim.capturedPlayer!,
          scale: 0.15 + 0.85 * shrink,
          opacity: shrink,
        ));
      }
    }

    if (topBead != null) widgets.add(topBead);

    // Moving bead drawn on top with jump arc
    if (anim != null) {
      final rawT = ((_nowMs - anim.startedAtMs) / anim.durationMs).clamp(0.0, 1.0);
      final eased = anim.move.isJump
          ? Curves.easeInOutSine.transform(rawT)
          : Curves.easeOutCubic.transform(rawT);
      final start = metrics.nodePos(anim.move.from);
      final end = metrics.nodePos(anim.move.to);
      final pos = Offset.lerp(start, end, eased)!;
      final arc = sin(pi * eased);
      final arcHeight = anim.move.isJump ? metrics.step * 0.48 : metrics.step * 0.08;
      widgets.add(makeBead(
        key: const ValueKey('bead_moving'),
        pos: pos,
        player: anim.mover,
        lift: arc * arcHeight,
        scale: 1 + arc * (anim.move.isJump ? 0.22 : 0.05),
        shadowAlpha: 0.42 - arc * 0.14,
        shadowOffset: Offset(3 + arc * 8, 5 + arc * 10),
      ));
    }

    return widgets;
  }

  Widget _buildHud(BoardMetrics metrics, EdgeInsets safePad) {
    final p1Rem = countRemaining(_boardState.occupants, PlayerId.ivory);
    final p2Rem = countRemaining(_boardState.occupants, PlayerId.crimson);
    final p1Cap = _boardState.capturedBy[PlayerId.ivory] ?? 0;
    final p2Cap = _boardState.capturedBy[PlayerId.crimson] ?? 0;
    final (p1Title, p2Title, p1Badge, p2Badge) = _playerLabels();
    final p1Active = _screen == GameScreen.playing &&
        (!_turnsEnabled || _boardState.currentPlayer == PlayerId.ivory);
    final p2Active = _screen == GameScreen.playing &&
        (!_turnsEnabled || _boardState.currentPlayer == PlayerId.crimson);
    final localChainActive = _screen == GameScreen.playing &&
        _turnsEnabled &&
        _boardState.chainNode != null &&
        _isLocalPlayersTurn();
    final showRepWarning = _screen == GameScreen.playing &&
        _turnsEnabled &&
        !localChainActive &&
        _boardState.repetitionWarning;
    final flipped = _isBoardFlipped;
    final (turnLabel, turnColor) = _turnBannerInfo();

    final bottomPlayer = flipped ? PlayerId.crimson : PlayerId.ivory;
    final topPlayer = flipped ? PlayerId.ivory : PlayerId.crimson;

    final bottomSprite = bottomPlayer == PlayerId.ivory
        ? 'assets/sprites/bead_ivory.png'
        : 'assets/sprites/bead_crimson.png';
    final topSprite = topPlayer == PlayerId.ivory
        ? 'assets/sprites/bead_ivory.png'
        : 'assets/sprites/bead_crimson.png';
    final bottomTitle = bottomPlayer == PlayerId.ivory ? p1Title : p2Title;
    final topTitle = topPlayer == PlayerId.ivory ? p1Title : p2Title;
    final bottomStats = bottomPlayer == PlayerId.ivory
        ? '$p1Rem left, $p1Cap captured'
        : '$p2Rem left, $p2Cap captured';
    final topStats = topPlayer == PlayerId.ivory
        ? '$p1Rem left, $p1Cap captured'
        : '$p2Rem left, $p2Cap captured';
    final bottomBadge = bottomPlayer == PlayerId.ivory ? p1Badge : p2Badge;
    final topBadge = topPlayer == PlayerId.ivory ? p1Badge : p2Badge;
    final bottomActive = bottomPlayer == PlayerId.ivory ? p1Active : p2Active;
    final topActive = topPlayer == PlayerId.ivory ? p1Active : p2Active;
    final bottomCap = bottomPlayer == PlayerId.ivory ? p1Cap : p2Cap;
    final topCap = topPlayer == PlayerId.ivory ? p1Cap : p2Cap;
    final bottomBeadColor = bottomPlayer == PlayerId.ivory
        ? const Color(0xFFB82428)
        : const Color(0xFFF2E3C2);
    final bottomRingColor = bottomPlayer == PlayerId.ivory
        ? const Color(0xFFE8B263)
        : const Color(0xFFC49C5A);
    final topBeadColor = topPlayer == PlayerId.ivory
        ? const Color(0xFFB82428)
        : const Color(0xFFF2E3C2);
    final topRingColor = topPlayer == PlayerId.ivory
        ? const Color(0xFFE8B263)
        : const Color(0xFFC49C5A);

    if (metrics.isPortrait) {
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          child: Column(
            children: [
              // Top utility row
              Row(
                children: [
                  SizedBox(
                    width: 64,
                    child: GameButton(
                      label: 'Home',
                      height: 38,
                      fontSize: 12,
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      onPressed: () => _openQuitConfirm(true),
                    ),
                  ),
                  const Spacer(),
                  SizedBox(
                    width: 64,
                    child: GameButton(
                      label: 'Rules',
                      height: 38,
                      fontSize: 12.5,
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      onPressed: () => setState(() => _rulesOpen = true),
                    ),
                  ),
                  const SizedBox(width: 6),
                  SizedBox(
                    width: 64,
                    child: GameButton(
                      label: 'Reset',
                      height: 38,
                      fontSize: 12.5,
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      onPressed: _restartGame,
                    ),
                  ),
                  const SizedBox(width: 6),
                  SizedBox(
                    width: 68,
                    child: GameButton(
                      label: _stats.muted ? 'Muted' : 'Sound',
                      height: 38,
                      fontSize: 12.5,
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      onPressed: _toggleMute,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              // Opponent / Top player compact bar
              _HorizontalPlayerCard(
                sprite: topSprite,
                title: topTitle,
                stats: topStats,
                badge: topBadge,
                active: topActive,
                showEndTurn:
                    localChainActive && _boardState.currentPlayer == topPlayer,
                onEndTurn: _endChainTurn,
              ),
              const SizedBox(height: 5),
              // Clear turn status pill
              if (_screen == GameScreen.playing)
                _TurnStatusPill(label: turnLabel, accentColor: turnColor),
              const Spacer(),
              if (showRepWarning)
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                    decoration: BoxDecoration(
                      color: const Color(0xF252340F),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: const Color(0xE6F2BC57)),
                    ),
                    child: const Text(
                      'Repeated 2× — 3rd is Draw',
                      style: TextStyle(
                        fontFamily: AppFonts.ui,
                        fontSize: 12,
                        color: Color(0xFFFFE7B0),
                      ),
                    ),
                  ),
                ),
              // Your / Bottom player compact bar
              _HorizontalPlayerCard(
                sprite: bottomSprite,
                title: bottomTitle,
                stats: bottomStats,
                badge: bottomBadge,
                active: bottomActive,
                showEndTurn:
                    localChainActive && _boardState.currentPlayer == bottomPlayer,
                onEndTurn: _endChainTurn,
              ),
            ],
          ),
        ),
      );
    }

    // Landscape layout
    final sideW = min(
      230.0,
      max(168.0, (metrics.boardRect.left - safePad.left - 24)),
    );
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            // Left panel: mode pill + Turn status + Your player card + Chain/End Turn
            SizedBox(
              width: sideW,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 8),
                    decoration: BoxDecoration(
                      color: const Color(0xF028150B),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: const Color(0xB8C99C58)),
                    ),
                    child: Text(
                      _modeBadgeText(),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontFamily: AppFonts.ui,
                        fontSize: 12.5,
                        color: Color(0xFFF2D9A6),
                      ),
                    ),
                  ),
                  if (_screen == GameScreen.playing) ...[
                    const SizedBox(height: 8),
                    _TurnStatusPill(label: turnLabel, accentColor: turnColor),
                  ],
                  const SizedBox(height: 10),
                  _VerticalPlayerCard(
                    sprite: bottomSprite,
                    title: bottomTitle,
                    stats: bottomStats,
                    badge: bottomBadge,
                    active: bottomActive,
                    capturedCount: bottomCap,
                    beadColor: bottomBeadColor,
                    ringColor: bottomRingColor,
                  ),
                  if (localChainActive) ...[
                    const SizedBox(height: 10),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      decoration: BoxDecoration(
                        color: const Color(0xF01F4D32),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: const Color(0xD96CE89E)),
                      ),
                      child: const Text(
                        'Chain Jump Ready',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: AppFonts.ui,
                          fontSize: 13,
                          color: Color(0xFFFFF4D6),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    GameButton(
                      label: 'End Turn',
                      style: GameButtonStyle.accent,
                      height: 40,
                      onPressed: _endChainTurn,
                    ),
                  ] else if (showRepWarning) ...[
                    const SizedBox(height: 10),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      decoration: BoxDecoration(
                        color: const Color(0xF252340F),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: const Color(0xE6F2BC57)),
                      ),
                      child: const Text(
                        'Repeated 2× — 3rd is Draw',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: AppFonts.ui,
                          fontSize: 12,
                          color: Color(0xFFFFE7B0),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const Spacer(),
            // Right panel: Opponent player card + utility buttons
            SizedBox(
              width: sideW,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  _VerticalPlayerCard(
                    sprite: topSprite,
                    title: topTitle,
                    stats: topStats,
                    badge: topBadge,
                    active: topActive,
                    capturedCount: topCap,
                    beadColor: topBeadColor,
                    ringColor: topRingColor,
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: GameButton(
                          label: 'Home',
                          height: 38,
                          fontSize: 13,
                          onPressed: () => _openQuitConfirm(true),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: GameButton(
                          label: 'Rules',
                          height: 38,
                          fontSize: 13,
                          onPressed: () => setState(() => _rulesOpen = true),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: GameButton(
                          label: 'Restart',
                          height: 38,
                          fontSize: 13,
                          onPressed: _restartGame,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: GameButton(
                          label: _stats.muted ? 'Muted' : 'Sound',
                          height: 38,
                          fontSize: 13,
                          onPressed: _toggleMute,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildVictoryOverlay() {
    final isDraw = _boardState.isDraw;
    final winner = _boardState.winner;

    String titleText;
    String reasonText;
    if (isDraw) {
      titleText = 'Match Drawn';
      reasonText = _boardState.winReason == WinReason.noCaptureLimit
          ? 'Draw — $noCaptureDrawLimit moves without a capture'
          : 'Draw by Threefold Repetition — repeating the same position 3 times is not allowed';
    } else if (winner != null) {
      if (_mode == GameMode.vsComputer) {
        titleText = winner == PlayerId.ivory ? 'You Win!' : 'Computer Wins!';
      } else if (_mode == GameMode.online) {
        titleText = winner == _onlineManager.getLocalPlayerId()
            ? 'You Win!'
            : 'Opponent Wins!';
      } else {
        titleText =
            winner == PlayerId.ivory ? 'Ivory Wins!' : 'Crimson Wins!';
      }
      reasonText = _boardState.winReason == WinReason.noMoves
          ? '${winner.opponent == PlayerId.ivory ? 'Ivory' : 'Crimson'} has no legal moves'
          : 'All 16 opponent beads captured';
    } else {
      titleText = 'Match Over';
      reasonText = '';
    }

    final p1Cap = _boardState.capturedBy[PlayerId.ivory] ?? 0;
    final p2Cap = _boardState.capturedBy[PlayerId.crimson] ?? 0;

    String summaryText =
        'Ivory $p1Cap — Crimson $p2Cap  |  Turn ${_boardState.turnCount}';
    String playAgainLabel = 'Play Again';

    if (_mode == GameMode.online && !_onlineManager.isBotFallback) {
      if (_rematchRemoteRequested) {
        summaryText = 'Opponent requested a rematch';
        playAgainLabel = 'Accept Rematch';
      } else if (_rematchLocalRequested) {
        summaryText = 'Waiting for opponent…';
        playAgainLabel = 'Waiting…';
      } else {
        playAgainLabel = 'Rematch';
      }
    }

    return VictoryOverlay(
      isDraw: isDraw,
      winner: winner,
      titleText: titleText,
      reasonText: reasonText,
      summaryText: summaryText,
      playAgainLabel: playAgainLabel,
      onPlayAgain: _handlePlayAgainClick,
      onMenu: _returnToMenu,
    );
  }
}

class _TurnStatusPill extends StatelessWidget {
  const _TurnStatusPill({
    required this.label,
    required this.accentColor,
  });

  final String label;
  final Color accentColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xEB1F1006),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: accentColor.withValues(alpha: 0.9), width: 1.4),
        boxShadow: [
          BoxShadow(
            color: accentColor.withValues(alpha: 0.22),
            blurRadius: 8,
            spreadRadius: 0.5,
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(
              color: accentColor,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
          Flexible(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                label,
                maxLines: 1,
                style: TextStyle(
                  fontFamily: AppFonts.ui,
                  fontSize: 11.5,
                  letterSpacing: 0.7,
                  fontWeight: FontWeight.w600,
                  color: accentColor,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _HorizontalPlayerCard extends StatelessWidget {
  const _HorizontalPlayerCard({
    required this.sprite,
    required this.title,
    required this.stats,
    required this.badge,
    required this.active,
    required this.showEndTurn,
    required this.onEndTurn,
  });

  final String sprite;
  final String title;
  final String stats;
  final String badge;
  final bool active;
  final bool showEndTurn;
  final VoidCallback onEndTurn;

  @override
  Widget build(BuildContext context) {
    return AnimatedOpacity(
      opacity: active ? 1.0 : 0.62,
      duration: const Duration(milliseconds: 180),
      child: Container(
        height: 58,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          color: active ? const Color(0xF53B2111) : const Color(0xE8221209),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: active ? const Color(0xFFF5C965) : const Color(0x778F6638),
            width: active ? 2.6 : 1.3,
          ),
          boxShadow: [
            const BoxShadow(
              color: Color(0x5C000000),
              offset: Offset(2, 3),
              blurRadius: 4,
            ),
            if (active)
              const BoxShadow(
                color: Color(0x40F2C56B),
                blurRadius: 10,
                spreadRadius: 0.5,
              ),
          ],
        ),
        child: Row(
          children: [
            Image.asset(sprite, width: 32, height: 32, gaplessPlayback: true),
            const SizedBox(width: 9),
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: AppFonts.ui,
                      fontSize: 14,
                      color: Color(0xFFF8EBD2),
                    ),
                  ),
                  Text(
                    stats,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: AppFonts.ui,
                      fontSize: 12,
                      color: Color(0xFFD9C39E),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            if (showEndTurn)
              SizedBox(
                width: 96,
                child: GameButton(
                  label: 'End Turn',
                  style: GameButtonStyle.accent,
                  height: 36,
                  fontSize: 12.5,
                  onPressed: onEndTurn,
                ),
              )
            else if (active)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: badge == 'YOUR TURN'
                      ? AppColors.emerald
                      : const Color(0xFFE6B85C),
                  borderRadius: BorderRadius.circular(5),
                ),
                child: Text(
                  badge,
                  style: const TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 10.5,
                    letterSpacing: 0.6,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFF1F1208),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _VerticalPlayerCard extends StatelessWidget {
  const _VerticalPlayerCard({
    required this.sprite,
    required this.title,
    required this.stats,
    required this.badge,
    required this.active,
    required this.capturedCount,
    required this.beadColor,
    required this.ringColor,
  });

  final String sprite;
  final String title;
  final String stats;
  final String badge;
  final bool active;
  final int capturedCount;
  final Color beadColor;
  final Color ringColor;

  @override
  Widget build(BuildContext context) {
    return AnimatedOpacity(
      opacity: active ? 1.0 : 0.62,
      duration: const Duration(milliseconds: 180),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: active ? const Color(0xF53B2111) : const Color(0xE8221209),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: active ? const Color(0xFFF5C965) : const Color(0x778F6638),
            width: active ? 2.6 : 1.3,
          ),
          boxShadow: [
            const BoxShadow(
              color: Color(0x5C000000),
              offset: Offset(2, 3),
              blurRadius: 4,
            ),
            if (active)
              const BoxShadow(
                color: Color(0x40F2C56B),
                blurRadius: 10,
                spreadRadius: 0.5,
              ),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Image.asset(sprite, width: 32, height: 32, gaplessPlayback: true),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontFamily: AppFonts.ui,
                          fontSize: 14,
                          color: Color(0xFFF8EBD2),
                        ),
                      ),
                      Text(
                        stats,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontFamily: AppFonts.ui,
                          fontSize: 11.5,
                          color: Color(0xFFD9C39E),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            SizedBox(
              height: 22,
              child: active
                  ? Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: badge == 'YOUR TURN'
                            ? AppColors.emerald
                            : const Color(0xFFE6B85C),
                        borderRadius: BorderRadius.circular(5),
                      ),
                      child: Text(
                        badge,
                        style: const TextStyle(
                          fontFamily: AppFonts.ui,
                          fontSize: 10.5,
                          letterSpacing: 0.7,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF1F1208),
                        ),
                      ),
                    )
                  : const SizedBox.shrink(),
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              height: 56,
              child: CustomPaint(
                painter: CapturedTrayPainter(
                  capturedCount: capturedCount,
                  beadColor: beadColor,
                  ringColor: ringColor,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
