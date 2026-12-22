import 'package:flutter/material.dart';

import '../game/board.dart';
import '../game/models.dart';
import 'theme.dart';

class TitleOverlay extends StatelessWidget {
  const TitleOverlay({
    super.key,
    required this.mode,
    required this.difficulty,
    required this.recordText,
    required this.onSelectMode,
    required this.onSelectDifficulty,
    required this.onPrimaryAction,
    required this.onShowRules,
    required this.onQuit,
  });

  final GameMode mode;
  final AiDifficulty difficulty;
  final String recordText;
  final ValueChanged<GameMode> onSelectMode;
  final ValueChanged<AiDifficulty> onSelectDifficulty;
  final VoidCallback onPrimaryAction;
  final VoidCallback onShowRules;
  final VoidCallback onQuit;

  @override
  Widget build(BuildContext context) {
    return OverlayBackdrop(
      dimColor: const Color(0xA8100803),
      maxWidth: 400,
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 18),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'BEADX',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 28,
              fontWeight: FontWeight.w700,
              letterSpacing: 1.2,
              color: AppColors.goldLight,
              shadows: [
                Shadow(
                  color: Color(0xFF261206),
                  offset: Offset(0, 2),
                  blurRadius: 4,
                ),
              ],
            ),
          ),
          const SizedBox(height: 3),
          const Text(
            'Bead 16 Strategy',
            style: TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 14,
              letterSpacing: 0.6,
              color: Color(0xFFE0C492),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            recordText,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 12.5,
              color: AppColors.subtleGold,
            ),
          ),
          const SizedBox(height: 16),
          GameButton(
            label: 'Pass & Play',
            style: mode == GameMode.passAndPlay
                ? GameButtonStyle.selected
                : GameButtonStyle.secondary,
            height: 42,
            onPressed: () => onSelectMode(GameMode.passAndPlay),
          ),
          const SizedBox(height: 8),
          GameButton(
            label: 'vs Computer',
            style: mode == GameMode.vsComputer
                ? GameButtonStyle.selected
                : GameButtonStyle.secondary,
            height: 42,
            onPressed: () => onSelectMode(GameMode.vsComputer),
          ),
          const SizedBox(height: 8),
          GameButton(
            label: 'Online Match',
            style: mode == GameMode.online
                ? GameButtonStyle.selected
                : GameButtonStyle.secondary,
            height: 42,
            onPressed: () => onSelectMode(GameMode.online),
          ),
          if (mode == GameMode.vsComputer) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                for (final diff in AiDifficulty.values) ...[
                  if (diff != AiDifficulty.easy) const SizedBox(width: 8),
                  Expanded(
                    child: GameButton(
                      label: diff.label,
                      style: difficulty == diff
                          ? GameButtonStyle.selected
                          : GameButtonStyle.secondary,
                      height: 36,
                      fontSize: 13.5,
                      onPressed: () => onSelectDifficulty(diff),
                    ),
                  ),
                ],
              ],
            ),
          ],
          const SizedBox(height: 14),
          SizedBox(
            width: 244,
            child: GameButton(
              label: mode == GameMode.online ? 'Online Lobby' : 'Play Match',
              style: GameButtonStyle.primary,
              height: 46,
              fontSize: 16.5,
              onPressed: onPrimaryAction,
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: GameButton(
                  label: 'How to Play',
                  style: GameButtonStyle.secondary,
                  height: 40,
                  fontSize: 13.5,
                  onPressed: onShowRules,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: GameButton(
                  label: 'Quit Game',
                  style: GameButtonStyle.secondary,
                  height: 40,
                  fontSize: 13.5,
                  onPressed: onQuit,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class RulesOverlay extends StatelessWidget {
  const RulesOverlay({super.key, required this.onClose});
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final bullets = [
      'Goal: Capture all 16 opponent beads, or leave them with no legal moves.',
      'Move: Select a bead, then tap an adjacent empty point along any line.',
      'Capture: Jump straight over an adjacent opponent bead into the empty point beyond.',
      'Chain Jumps: After capturing, keep jumping with the same bead or tap End Turn.',
      'Threefold Repetition: Repeating the exact same board position (with the same player to move) 3 times immediately ends the match in a Draw.',
      'No-Capture Draw: If $noCaptureDrawLimit consecutive moves occur without a capture, the match ends in a Draw.',
    ];

    return OverlayBackdrop(
      maxWidth: 440,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'How to Play',
            style: TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 25,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 12),
          for (final b in bullets)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    '•  ',
                    style: TextStyle(
                      fontFamily: AppFonts.ui,
                      fontSize: 14,
                      color: AppColors.goldBright,
                    ),
                  ),
                  Expanded(
                    child: Text(
                      b,
                      style: const TextStyle(
                        fontFamily: AppFonts.ui,
                        fontSize: 13.5,
                        height: 1.38,
                        color: AppColors.cream,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 8),
          SizedBox(
            width: 156,
            child: GameButton(
              label: 'Got It',
              style: GameButtonStyle.primary,
              height: 44,
              onPressed: onClose,
            ),
          ),
        ],
      ),
    );
  }
}

class VictoryOverlay extends StatelessWidget {
  const VictoryOverlay({
    super.key,
    required this.isDraw,
    required this.winner,
    required this.titleText,
    required this.reasonText,
    required this.summaryText,
    required this.playAgainLabel,
    required this.onPlayAgain,
    required this.onMenu,
  });

  final bool isDraw;
  final PlayerId? winner;
  final String titleText;
  final String reasonText;
  final String summaryText;
  final String playAgainLabel;
  final VoidCallback onPlayAgain;
  final VoidCallback onMenu;

  @override
  Widget build(BuildContext context) {
    return OverlayBackdrop(
      maxWidth: 396,
      borderColor: const Color(0xFFE8BC66),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (!isDraw && winner != null) ...[
            Image.asset(
              winner == PlayerId.ivory
                  ? 'assets/sprites/bead_ivory.png'
                  : 'assets/sprites/bead_crimson.png',
              width: 58,
              height: 58,
            ),
            const SizedBox(height: 10),
          ],
          Text(
            titleText,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 28,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            reasonText,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13.5,
              height: 1.35,
              color: Color(0xFFE6C88E),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            summaryText,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13,
              color: Color(0xFFCBB28A),
            ),
          ),
          const SizedBox(height: 18),
          SizedBox(
            width: 214,
            child: GameButton(
              label: playAgainLabel,
              style: GameButtonStyle.primary,
              height: 46,
              onPressed: onPlayAgain,
            ),
          ),
          const SizedBox(height: 10),
          SizedBox(
            width: 214,
            child: GameButton(
              label: 'Home Page',
              style: GameButtonStyle.secondary,
              height: 42,
              onPressed: onMenu,
            ),
          ),
        ],
      ),
    );
  }
}

class DisconnectOverlay extends StatelessWidget {
  const DisconnectOverlay({
    super.key,
    required this.onContinueAi,
    required this.onMenu,
  });

  final VoidCallback onContinueAi;
  final VoidCallback onMenu;

  @override
  Widget build(BuildContext context) {
    return OverlayBackdrop(
      maxWidth: 388,
      borderColor: AppColors.crimsonAccent,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'Opponent Disconnected',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 10),
          const Text(
            'Your opponent left the match. Continue against the Computer or return to the main menu.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13.5,
              height: 1.4,
              color: AppColors.cream,
            ),
          ),
          const SizedBox(height: 18),
          SizedBox(
            width: 236,
            child: GameButton(
              label: 'Continue vs Computer',
              style: GameButtonStyle.primary,
              height: 46,
              onPressed: onContinueAi,
            ),
          ),
          const SizedBox(height: 10),
          SizedBox(
            width: 236,
            child: GameButton(
              label: 'Home Page',
              style: GameButtonStyle.secondary,
              height: 42,
              onPressed: onMenu,
            ),
          ),
        ],
      ),
    );
  }
}

class QuitOverlay extends StatelessWidget {
  const QuitOverlay({
    super.key,
    required this.title,
    required this.body,
    required this.confirmLabel,
    required this.cancelLabel,
    required this.onConfirm,
    required this.onCancel,
  });

  final String title;
  final String body;
  final String confirmLabel;
  final String cancelLabel;
  final VoidCallback onConfirm;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    return OverlayBackdrop(
      maxWidth: 388,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 25,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            body,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13.5,
              height: 1.4,
              color: AppColors.cream,
            ),
          ),
          const SizedBox(height: 18),
          SizedBox(
            width: 236,
            child: GameButton(
              label: confirmLabel,
              style: GameButtonStyle.primary,
              height: 46,
              onPressed: onConfirm,
            ),
          ),
          const SizedBox(height: 10),
          SizedBox(
            width: 236,
            child: GameButton(
              label: cancelLabel,
              style: GameButtonStyle.secondary,
              height: 42,
              onPressed: onCancel,
            ),
          ),
        ],
      ),
    );
  }
}

void showPrivacyPolicyDialog(BuildContext context) {
  showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: AppColors.cardDark,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.gold, width: 1.5),
      ),
      title: const Text(
        'Privacy Policy & App Info',
        style: TextStyle(
          fontFamily: AppFonts.display,
          color: AppColors.goldLight,
          fontWeight: FontWeight.w700,
        ),
      ),
      content: const SingleChildScrollView(
        child: Text(
          'BeadX respects your privacy:\n\n'
          '1. Local Data Only: Game statistics, preferences, and your optional display nickname are stored locally on your device.\n\n'
          '2. Online Room Multiplayer: When you create or join an online match, only your room code, chosen nickname, game moves, and temporary match chat messages are transmitted in real time over encrypted TLS WebSockets (WSS). Chat messages are never stored on our server and are deleted from memory immediately when the match ends.\n\n'
          '3. No Ads or Tracking: This app contains zero third-party advertising SDKs, zero analytics trackers, zero WebViews, and zero location/contact/camera permissions.\n\n'
          '4. Safety Controls: You can mute or report an opponent at any time during chat. Practice bots in Group Tables are clearly labeled "(Bot)". Contact: rajrupesh824143@gmail.com.',
          style: TextStyle(
            fontFamily: AppFonts.ui,
            color: Color(0xFFE7D0A7),
            height: 1.4,
            fontSize: 13.5,
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(ctx).pop(),
          child: const Text(
            'Close',
            style: TextStyle(
              fontFamily: AppFonts.ui,
              color: Color(0xFFF5CD78),
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ],
    ),
  );
}
