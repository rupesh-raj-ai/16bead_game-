import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../game/models.dart';
import '../online/mqtt_relay.dart';
import '../online/online_manager.dart';
import 'theme.dart';

class OnlineLobbyOverlay extends StatefulWidget {
  const OnlineLobbyOverlay({
    super.key,
    required this.activeTab,
    required this.status,
    required this.relayState,
    required this.roomCode,
    required this.tableNumber,
    required this.message,
    required this.nickname,
    required this.groupTables,
    required this.onTabChanged,
    required this.onQuickMatch,
    required this.onCreateRoom,
    required this.onJoinRoom,
    required this.onCreateGroupTable,
    required this.onJoinGroupTable,
    required this.onAutoPair,
    required this.onNicknameChange,
    required this.onPracticeBot,
    required this.onCancelWait,
    required this.onClose,
  });

  final OnlineLobbyTab activeTab;
  final OnlineStatus status;
  final RelayState relayState;
  final String? roomCode;
  final int? tableNumber;
  final String message;
  final String nickname;
  final List<GroupTable> groupTables;
  final ValueChanged<OnlineLobbyTab> onTabChanged;
  final VoidCallback onQuickMatch;
  final VoidCallback onCreateRoom;
  final ValueChanged<String> onJoinRoom;
  final VoidCallback onCreateGroupTable;
  final ValueChanged<String> onJoinGroupTable;
  final VoidCallback onAutoPair;
  final ValueChanged<String> onNicknameChange;
  final VoidCallback onPracticeBot;
  final VoidCallback onCancelWait;
  final VoidCallback onClose;

  @override
  State<OnlineLobbyOverlay> createState() => _OnlineLobbyOverlayState();
}

class _OnlineLobbyOverlayState extends State<OnlineLobbyOverlay> {
  late final TextEditingController _nameController;
  final TextEditingController _codeController = TextEditingController();
  String? _copiedKind;
  String? _pendingAutoCopy;
  Timer? _copyTimer;
  Timer? _slowRelayTimer;
  bool _slowRelay = false;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.nickname);
    _updateSlowRelayWatch();
  }

  @override
  void didUpdateWidget(covariant OnlineLobbyOverlay oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.nickname != widget.nickname &&
        _nameController.text != widget.nickname) {
      _nameController.text = widget.nickname;
    }
    if (oldWidget.relayState != widget.relayState) {
      _updateSlowRelayWatch();
    }
    if (widget.status == OnlineStatus.waitingRoom &&
        widget.roomCode != null &&
        _pendingAutoCopy != null) {
      final kind = _pendingAutoCopy!;
      _pendingAutoCopy = null;
      final text = kind == 'link'
          ? buildInviteLink(widget.roomCode!)
          : widget.roomCode!;
      unawaited(_copyText(text, kind));
    }
  }

  void _updateSlowRelayWatch() {
    if (widget.relayState == RelayState.connected) {
      _slowRelayTimer?.cancel();
      _slowRelayTimer = null;
      if (_slowRelay && mounted) {
        setState(() => _slowRelay = false);
      }
    } else if (widget.relayState == RelayState.connecting &&
        !_slowRelay &&
        _slowRelayTimer == null) {
      _slowRelayTimer = Timer(const Duration(seconds: 4), () {
        _slowRelayTimer = null;
        if (widget.relayState != RelayState.connected && mounted) {
          setState(() => _slowRelay = true);
        }
      });
    }
  }

  @override
  void dispose() {
    _copyTimer?.cancel();
    _slowRelayTimer?.cancel();
    _nameController.dispose();
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _copyText(String text, String kind) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    setState(() => _copiedKind = kind);
    _copyTimer?.cancel();
    _copyTimer = Timer(const Duration(milliseconds: 1800), () {
      if (mounted) setState(() => _copiedKind = null);
    });
  }

  Future<void> _shareInvite(String code, String link) async {
    final text = 'Join my BeadX match!\nRoom Code: $code\n$link';
    try {
      await Share.share(text, subject: 'BeadX Match Invite');
    } catch (_) {
      await _copyText(text, 'invite');
    }
  }

  String _relayConnectingLabel() => _slowRelay
      ? 'Waking game server · first match can take up to a minute'
      : 'Connecting Online Relay…';

  String _groupSummaryText() {
    var open = 0;
    var live = 0;
    for (final t in widget.groupTables) {
      if (!t.isSimulated) live++;
      if (t.status == GroupTableStatus.waiting && t.guest == null) open++;
    }
    return '$live Live · ${widget.groupTables.length} Tables ($open Open)';
  }

  @override
  Widget build(BuildContext context) {
    if (widget.status == OnlineStatus.waitingRoom && widget.roomCode != null) {
      return _buildWaitingRoom();
    }
    if (widget.status == OnlineStatus.searching) {
      return _buildSearching();
    }
    if (widget.status == OnlineStatus.joining) {
      return _buildJoining();
    }
    return _buildIdleLobby();
  }

  Widget _buildWaitingRoom() {
    final code = widget.roomCode!;
    final spaced = code.split('').join(' ');
    final link = buildInviteLink(code);
    final heading = widget.tableNumber != null
        ? 'Table ${widget.tableNumber} Open'
        : 'Room Created';
    final subtitle = widget.tableNumber != null
        ? 'Visible in Group Tables · or share code / link'
        : 'Send this code or invite link to Player 2';
    final relayConnected = widget.relayState == RelayState.connected;

    return OverlayBackdrop(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            heading,
            style: const TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 25,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13,
              color: AppColors.mutedGold,
            ),
          ),
          const SizedBox(height: 10),
          _StatusPill(
            text: relayConnected
                ? 'Online Relay Connected'
                : _relayConnectingLabel(),
            dotColor:
                relayConnected ? AppColors.emerald : AppColors.goldBright,
          ),
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 12),
            decoration: BoxDecoration(
              color: const Color(0xCC170B05),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0x80DBA958)),
            ),
            child: Column(
              children: [
                const Text(
                  'ROOM CODE',
                  style: TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 10,
                    letterSpacing: 1.4,
                    color: AppColors.subtleGold,
                  ),
                ),
                const SizedBox(height: 3),
                SelectableText(
                  spaced,
                  style: const TextStyle(
                    fontFamily: AppFonts.display,
                    fontSize: 26,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 2,
                    color: AppColors.goldLight,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 10),
            decoration: BoxDecoration(
              color: const Color(0x99170B05),
              borderRadius: BorderRadius.circular(9),
              border: Border.all(color: const Color(0x55C99C58)),
            ),
            child: Column(
              children: [
                const Text(
                  'INVITE LINK',
                  style: TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 10,
                    letterSpacing: 1.2,
                    color: AppColors.subtleGold,
                  ),
                ),
                const SizedBox(height: 2),
                SelectableText(
                  link,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 11.5,
                    color: AppColors.cream,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: GameButton(
                  label: _copiedKind == 'code' ? 'Code Copied!' : 'Copy Code',
                  style: GameButtonStyle.primary,
                  height: 40,
                  fontSize: 13.5,
                  onPressed: () => _copyText(code, 'code'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: GameButton(
                  label: _copiedKind == 'link' ? 'Link Copied!' : 'Copy Link',
                  style: GameButtonStyle.secondary,
                  height: 40,
                  fontSize: 13.5,
                  onPressed: () => _copyText(link, 'link'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          GameButton(
            label: _copiedKind == 'invite'
                ? 'Invite Copied!'
                : 'Send Invite (Share)',
            style: GameButtonStyle.accent,
            height: 40,
            fontSize: 13.5,
            onPressed: () => _shareInvite(code, link),
          ),
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 12),
            decoration: BoxDecoration(
              color: const Color(0x88170B05),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Column(
              children: [
                _PlayerRow(
                  name: '${widget.nickname} (Ivory)',
                  badge: 'Ready',
                  badgeColor: AppColors.emerald,
                ),
                const SizedBox(height: 6),
                const _PlayerRow(
                  name: 'Player 2 (Crimson)',
                  badge: 'Waiting…',
                  badgeColor: AppColors.goldBright,
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: GameButton(
                  label: 'Play Bot Now',
                  style: GameButtonStyle.secondary,
                  height: 38,
                  fontSize: 13.5,
                  onPressed: widget.onPracticeBot,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: GameButton(
                  label: 'Cancel',
                  style: GameButtonStyle.ghost,
                  height: 38,
                  fontSize: 13.5,
                  onPressed: widget.onCancelWait,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildSearching() {
    return OverlayBackdrop(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'Finding Pair',
            style: TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 25,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Matching players two-by-two',
            style: TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13,
              color: AppColors.mutedGold,
            ),
          ),
          const SizedBox(height: 12),
          _StatusPill(
            text: widget.message.isNotEmpty
                ? widget.message
                : 'Searching for an opponent…',
            dotColor: AppColors.goldBright,
          ),
          const SizedBox(height: 12),
          const Text(
            'Open BeadX on another device to pair live, or play a Practice Bot right away.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 12.5,
              color: AppColors.subtleGold,
            ),
          ),
          const SizedBox(height: 14),
          GameButton(
            label: 'Play Practice Bot',
            style: GameButtonStyle.accent,
            height: 42,
            onPressed: widget.onPracticeBot,
          ),
          const SizedBox(height: 8),
          GameButton(
            label: 'Cancel Search',
            style: GameButtonStyle.secondary,
            height: 40,
            onPressed: widget.onCancelWait,
          ),
        ],
      ),
    );
  }

  Widget _buildJoining() {
    final relayNote = widget.relayState == RelayState.connected
        ? 'Connected to online relay · Waiting for host…'
        : _relayConnectingLabel();
    return OverlayBackdrop(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'Joining Room',
            style: TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 25,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            widget.message.isNotEmpty ? widget.message : 'Connecting…',
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13,
              color: AppColors.mutedGold,
            ),
          ),
          const SizedBox(height: 12),
          _StatusPill(
            text: relayNote,
            dotColor: widget.relayState == RelayState.connected
                ? AppColors.emerald
                : AppColors.goldBright,
          ),
          const SizedBox(height: 14),
          GameButton(
            label: 'Cancel',
            style: GameButtonStyle.secondary,
            height: 42,
            onPressed: widget.onCancelWait,
          ),
        ],
      ),
    );
  }

  Widget _buildIdleLobby() {
    final isGroup = widget.activeTab == OnlineLobbyTab.group;

    return OverlayBackdrop(
      maxWidth: 432,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            isGroup ? 'Online Lobby' : 'Online Match',
            style: const TextStyle(
              fontFamily: AppFonts.display,
              fontSize: 25,
              fontWeight: FontWeight.w700,
              color: AppColors.goldLight,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            isGroup
                ? 'Play simultaneously in 2-player pairs'
                : 'Create a room and share the code or link to play together',
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13,
              color: AppColors.mutedGold,
            ),
          ),
          const SizedBox(height: 10),
          // Tabs
          Row(
            children: [
              Expanded(
                child: _TabButton(
                  label: 'Room Code & Link',
                  active: !isGroup,
                  onTap: () => widget.onTabChanged(OnlineLobbyTab.private),
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _TabButton(
                  label: 'Group Tables (2×2)',
                  active: isGroup,
                  onTap: () => widget.onTabChanged(OnlineLobbyTab.group),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          // Summary + Nickname bar
          Row(
            children: [
              Expanded(
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
                  decoration: BoxDecoration(
                    color: const Color(0x88170B05),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: const Color(0x55C99C58)),
                  ),
                  child: Text(
                    isGroup ? _groupSummaryText() : 'Encrypted WSS Play',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontFamily: AppFonts.ui,
                      fontSize: 11.5,
                      color: AppColors.goldLight,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              SizedBox(
                width: 136,
                child: TextField(
                  controller: _nameController,
                  maxLength: 16,
                  onChanged: widget.onNicknameChange,
                  style: const TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 13,
                    color: AppColors.goldLight,
                  ),
                  decoration: InputDecoration(
                    counterText: '',
                    isDense: true,
                    prefixText: 'Name: ',
                    prefixStyle: const TextStyle(
                      fontFamily: AppFonts.ui,
                      fontSize: 11,
                      color: AppColors.subtleGold,
                    ),
                    filled: true,
                    fillColor: const Color(0xCC170B05),
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 8,
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                      borderSide: const BorderSide(color: Color(0x66C99C58)),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                      borderSide: const BorderSide(color: AppColors.gold),
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (isGroup) ...[
            Row(
              children: [
                Expanded(
                  child: GameButton(
                    label: 'Auto-Pair (2×2)',
                    style: GameButtonStyle.primary,
                    height: 42,
                    fontSize: 13.5,
                    onPressed: widget.onAutoPair,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: GameButton(
                    label: 'Create Table',
                    style: GameButtonStyle.accent,
                    height: 42,
                    fontSize: 13.5,
                    onPressed: widget.onCreateGroupTable,
                  ),
                ),
              ],
            ),
            if (widget.status == OnlineStatus.error &&
                widget.message.isNotEmpty) ...[
              const SizedBox(height: 8),
              _ErrorBanner(widget.message),
            ],
            const SizedBox(height: 10),
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 205),
              child: widget.groupTables.isEmpty
                  ? const Padding(
                      padding: EdgeInsets.all(14),
                      child: Text(
                        'No active tables yet. Create a table or tap Auto-Pair.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: AppFonts.ui,
                          fontSize: 12.5,
                          color: AppColors.subtleGold,
                        ),
                      ),
                    )
                  : ListView.separated(
                      shrinkWrap: true,
                      itemCount: widget.groupTables.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 7),
                      itemBuilder: (context, idx) => _GroupTableRow(
                        table: widget.groupTables[idx],
                        onJoin: widget.onJoinGroupTable,
                      ),
                    ),
            ),
            const SizedBox(height: 10),
            GameButton(
              label: 'Back to Menu',
              style: GameButtonStyle.ghost,
              height: 38,
              fontSize: 13.5,
              onPressed: widget.onClose,
            ),
          ] else ...[
            Row(
              children: [
                Expanded(
                  child: GameButton(
                    label: 'Create Room (Code)',
                    style: GameButtonStyle.primary,
                    height: 42,
                    fontSize: 13.5,
                    onPressed: () {
                      _pendingAutoCopy = 'code';
                      widget.onCreateRoom();
                    },
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: GameButton(
                    label: 'Create Link',
                    style: GameButtonStyle.accent,
                    height: 42,
                    fontSize: 13.5,
                    onPressed: () {
                      _pendingAutoCopy = 'link';
                      widget.onCreateRoom();
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: Divider(
                    color: AppColors.gold.withValues(alpha: 0.35),
                  ),
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 8),
                  child: Text(
                    'JOIN BY CODE OR LINK',
                    style: TextStyle(
                      fontFamily: AppFonts.ui,
                      fontSize: 10.5,
                      letterSpacing: 1.0,
                      color: AppColors.subtleGold,
                    ),
                  ),
                ),
                Expanded(
                  child: Divider(
                    color: AppColors.gold.withValues(alpha: 0.35),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _codeController,
                    maxLength: 240,
                    onChanged: (val) {
                      if (val.length <= 8 &&
                          RegExp(r'^[A-Za-z0-9]+$').hasMatch(val)) {
                        final up = val.toUpperCase();
                        if (up != val) {
                          _codeController.value = TextEditingValue(
                            text: up,
                            selection: TextSelection.collapsed(
                              offset: up.length,
                            ),
                          );
                        }
                      }
                    },
                    onSubmitted: (raw) => widget.onJoinRoom(
                      extractRoomCode(raw).isNotEmpty
                          ? extractRoomCode(raw)
                          : raw,
                    ),
                    style: const TextStyle(
                      fontFamily: AppFonts.ui,
                      fontSize: 13.5,
                      color: AppColors.goldLight,
                    ),
                    decoration: InputDecoration(
                      counterText: '',
                      isDense: true,
                      hintText: 'ENTER CODE OR PASTE LINK',
                      hintStyle: TextStyle(
                        fontFamily: AppFonts.ui,
                        fontSize: 12,
                        color: AppColors.subtleGold.withValues(alpha: 0.65),
                      ),
                      filled: true,
                      fillColor: const Color(0xCC170B05),
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 11,
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(9),
                        borderSide: const BorderSide(color: Color(0x80C99C58)),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(9),
                        borderSide: const BorderSide(color: AppColors.gold),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                SizedBox(
                  width: 78,
                  child: GameButton(
                    label: 'Join',
                    style: GameButtonStyle.accent,
                    height: 42,
                    onPressed: () {
                      final raw = _codeController.text;
                      final extracted = extractRoomCode(raw);
                      widget.onJoinRoom(
                        extracted.isNotEmpty ? extracted : raw,
                      );
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            const Text(
              'Share a room code or invite link with a friend, or paste theirs here to play together.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: AppFonts.ui,
                fontSize: 11.5,
                color: AppColors.subtleGold,
              ),
            ),
            if (widget.status == OnlineStatus.error &&
                widget.message.isNotEmpty) ...[
              const SizedBox(height: 8),
              _ErrorBanner(widget.message),
            ],
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: GameButton(
                    label: 'Quick Match',
                    style: GameButtonStyle.secondary,
                    height: 38,
                    fontSize: 13,
                    onPressed: widget.onQuickMatch,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: GameButton(
                    label: 'Back to Menu',
                    style: GameButtonStyle.ghost,
                    height: 38,
                    fontSize: 13,
                    onPressed: widget.onClose,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: active ? const Color(0xFF542E16) : const Color(0xAA1F1007),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: active ? AppColors.goldBright : const Color(0x55C99C58),
            width: active ? 1.8 : 1,
          ),
        ),
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(
            label,
            style: TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 12.5,
              color: active ? AppColors.goldLight : AppColors.mutedGold,
            ),
          ),
        ),
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.text, required this.dotColor});
  final String text;
  final Color dotColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
      decoration: BoxDecoration(
        color: const Color(0xB3170B05),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: dotColor.withValues(alpha: 0.55)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
          ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              text,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontFamily: AppFonts.ui,
                fontSize: 12,
                color: AppColors.cream,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PlayerRow extends StatelessWidget {
  const _PlayerRow({
    required this.name,
    required this.badge,
    required this.badgeColor,
  });

  final String name;
  final String badge;
  final Color badgeColor;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            name,
            style: const TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 13,
              color: AppColors.cream,
            ),
          ),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
          decoration: BoxDecoration(
            color: badgeColor.withValues(alpha: 0.2),
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: badgeColor.withValues(alpha: 0.7)),
          ),
          child: Text(
            badge,
            style: TextStyle(
              fontFamily: AppFonts.ui,
              fontSize: 11,
              color: badgeColor,
            ),
          ),
        ),
      ],
    );
  }
}

class _GroupTableRow extends StatelessWidget {
  const _GroupTableRow({required this.table, required this.onJoin});
  final GroupTable table;
  final ValueChanged<String> onJoin;

  @override
  Widget build(BuildContext context) {
    final isOpen =
        table.status == GroupTableStatus.waiting && table.guest == null;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: isOpen ? const Color(0xCC362012) : const Color(0x99201208),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: isOpen ? const Color(0xAA45C47D) : const Color(0x44C99C58),
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      'Table ${table.tableNumber}',
                      style: const TextStyle(
                        fontFamily: AppFonts.ui,
                        fontSize: 13,
                        color: AppColors.goldLight,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      isOpen ? '1/2 Open' : '2/2 Playing',
                      style: TextStyle(
                        fontFamily: AppFonts.ui,
                        fontSize: 10.5,
                        color: isOpen
                            ? AppColors.emeraldLight
                            : AppColors.subtleGold,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 3),
                Text(
                  '● ${table.host.name} vs ● ${table.guest?.name ?? 'Waiting for 1 more…'}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 11.5,
                    color: AppColors.cream,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          if (isOpen)
            SizedBox(
              width: 64,
              child: GameButton(
                label: 'Join',
                style: GameButtonStyle.accent,
                height: 34,
                fontSize: 12.5,
                onPressed: () => onJoin(table.id),
              ),
            )
          else
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: const Color(0x88170B05),
                borderRadius: BorderRadius.circular(6),
              ),
              child: const Text(
                'Full',
                style: TextStyle(
                  fontFamily: AppFonts.ui,
                  fontSize: 11.5,
                  color: AppColors.subtleGold,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner(this.message);
  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: const Color(0xCC4A1914),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppColors.crimsonAccent),
      ),
      child: Text(
        message,
        textAlign: TextAlign.center,
        style: const TextStyle(
          fontFamily: AppFonts.ui,
          fontSize: 12,
          color: Color(0xFFFFD6D1),
        ),
      ),
    );
  }
}
