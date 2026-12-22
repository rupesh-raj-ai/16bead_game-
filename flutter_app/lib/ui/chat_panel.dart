import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../game/models.dart';
import '../online/online_manager.dart';
import 'theme.dart';

const List<String> _quickPhrases = [
  'Good luck!',
  'Nice move!',
  'Well played',
  'Your turn',
  'GG!',
];

class ChatToggleButton extends StatelessWidget {
  const ChatToggleButton({
    super.key,
    required this.unreadCount,
    required this.onPressed,
  });

  final int unreadCount;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onPressed,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            height: 40,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(
              color: const Color(0xF2331C0F),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: unreadCount > 0 ? AppColors.emerald : AppColors.gold,
                width: 1.7,
              ),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x80000000),
                  offset: Offset(0, 3),
                  blurRadius: 6,
                ),
              ],
            ),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.chat_bubble_outline_rounded,
                  size: 16,
                  color: AppColors.goldLight,
                ),
                SizedBox(width: 6),
                Text(
                  'Chat',
                  style: TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 13,
                    color: AppColors.goldLight,
                  ),
                ),
              ],
            ),
          ),
          if (unreadCount > 0)
            Positioned(
              right: -5,
              top: -5,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: AppColors.emerald,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.darkInk, width: 1.2),
                ),
                child: Text(
                  unreadCount > 9 ? '9+' : '$unreadCount',
                  style: const TextStyle(
                    fontFamily: AppFonts.ui,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.darkInk,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class ChatToastBanner extends StatelessWidget {
  const ChatToastBanner({
    super.key,
    required this.message,
    required this.onTap,
  });

  final ChatMessage message;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 260),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
          decoration: BoxDecoration(
            color: const Color(0xF226150B),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.gold, width: 1.4),
            boxShadow: const [
              BoxShadow(
                color: Color(0x99000000),
                offset: Offset(0, 4),
                blurRadius: 10,
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                message.senderName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontFamily: AppFonts.ui,
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.goldBright,
                ),
              ),
              const SizedBox(height: 1),
              Text(
                message.text,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontFamily: AppFonts.ui,
                  fontSize: 12.5,
                  color: AppColors.cream,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class InGameChatOverlay extends StatefulWidget {
  const InGameChatOverlay({
    super.key,
    required this.opponentName,
    required this.messages,
    required this.opponentMuted,
    required this.onSend,
    required this.onToggleMuteOpponent,
    required this.onClose,
  });

  final String opponentName;
  final List<ChatMessage> messages;
  final bool opponentMuted;
  final void Function(String text) onSend;
  final VoidCallback onToggleMuteOpponent;
  final VoidCallback onClose;

  @override
  State<InGameChatOverlay> createState() => _InGameChatOverlayState();
}

class _InGameChatOverlayState extends State<InGameChatOverlay> {
  final TextEditingController _input = TextEditingController();
  final ScrollController _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollToBottomSoon();
  }

  @override
  void didUpdateWidget(covariant InGameChatOverlay oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.messages.length != oldWidget.messages.length) {
      _scrollToBottomSoon();
    }
  }

  void _scrollToBottomSoon() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOut,
        );
      }
    });
  }

  void _submit(String raw) {
    final clean = sanitizeChatText(raw);
    if (clean.isEmpty) return;
    widget.onSend(clean);
    _input.clear();
  }

  void _showReportDialog(BuildContext context) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.cardDark,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: AppColors.gold, width: 1.5),
        ),
        title: const Text(
          'Report & Mute Player',
          style: TextStyle(
            fontFamily: AppFonts.display,
            color: AppColors.goldLight,
            fontWeight: FontWeight.w700,
          ),
        ),
        content: Text(
          "Mute ${widget.opponentName}'s chat for this match? Because match chat is never stored on our servers, you can also email a report to rajrupesh824143@gmail.com (we will copy the address for you).",
          style: const TextStyle(
            fontFamily: AppFonts.ui,
            color: AppColors.cream,
            height: 1.4,
            fontSize: 13.5,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text(
              'Cancel',
              style: TextStyle(
                fontFamily: AppFonts.ui,
                color: AppColors.mutedGold,
              ),
            ),
          ),
          TextButton(
            onPressed: () async {
              await Clipboard.setData(
                const ClipboardData(text: 'rajrupesh824143@gmail.com'),
              );
              if (!widget.opponentMuted) {
                widget.onToggleMuteOpponent();
              }
              if (ctx.mounted) {
                Navigator.of(ctx).pop();
                ScaffoldMessenger.of(ctx).showSnackBar(
                  const SnackBar(
                    content: Text(
                      'Opponent muted. Support email copied: rajrupesh824143@gmail.com',
                    ),
                    duration: Duration(seconds: 3),
                  ),
                );
              }
            },
            child: const Text(
              'Mute & Copy Email',
              style: TextStyle(
                fontFamily: AppFonts.ui,
                color: AppColors.crimsonAccent,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return ColoredBox(
      color: const Color(0x8A0D0602),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: widget.onClose,
        child: SafeArea(
          child: Align(
            alignment: Alignment.bottomCenter,
            child: Padding(
              padding: EdgeInsets.fromLTRB(12, 12, 12, 12 + bottomInset),
              child: GestureDetector(
                onTap: () {},
                child: ConstrainedBox(
                  constraints: const BoxConstraints(
                    maxWidth: 400,
                    maxHeight: 390,
                  ),
                  child: Container(
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [Color(0xFA331C0F), Color(0xFC211108)],
                      ),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.gold, width: 2),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0xB3000000),
                          offset: Offset(0, 10),
                          blurRadius: 28,
                        ),
                      ],
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        // Header
                        Padding(
                          padding: const EdgeInsets.fromLTRB(14, 10, 8, 6),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.chat_bubble_outline_rounded,
                                size: 17,
                                color: AppColors.goldBright,
                              ),
                              const SizedBox(width: 7),
                              Expanded(
                                child: Text(
                                  'Match Chat · ${widget.opponentName}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontFamily: AppFonts.display,
                                    fontSize: 17,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.goldLight,
                                  ),
                                ),
                              ),
                              IconButton(
                                visualDensity: VisualDensity.compact,
                                tooltip: 'Report opponent',
                                onPressed: () => _showReportDialog(context),
                                icon: const Icon(
                                  Icons.flag_outlined,
                                  size: 19,
                                  color: AppColors.mutedGold,
                                ),
                              ),
                              IconButton(
                                visualDensity: VisualDensity.compact,
                                tooltip: widget.opponentMuted
                                    ? 'Unmute opponent chat'
                                    : 'Mute opponent chat',
                                onPressed: widget.onToggleMuteOpponent,
                                icon: Icon(
                                  widget.opponentMuted
                                      ? Icons.speaker_notes_off_outlined
                                      : Icons.volume_up_outlined,
                                  size: 19,
                                  color: widget.opponentMuted
                                      ? AppColors.crimsonAccent
                                      : AppColors.mutedGold,
                                ),
                              ),
                              IconButton(
                                visualDensity: VisualDensity.compact,
                                tooltip: 'Close chat',
                                onPressed: widget.onClose,
                                icon: const Icon(
                                  Icons.close_rounded,
                                  size: 20,
                                  color: AppColors.goldLight,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Padding(
                          padding: EdgeInsets.symmetric(horizontal: 14),
                          child: Align(
                            alignment: Alignment.centerLeft,
                            child: Text(
                              'Keep chat respectful · Live only · Deleted when match ends',
                              style: TextStyle(
                                fontFamily: AppFonts.ui,
                                fontSize: 10.5,
                                color: AppColors.subtleGold,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 6),
                        Divider(
                          height: 1,
                          color: AppColors.gold.withValues(alpha: 0.28),
                        ),
                        // Messages list
                        Flexible(
                          child: Container(
                            constraints: const BoxConstraints(minHeight: 110),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 8,
                            ),
                            child: widget.messages.isEmpty
                                ? Center(
                                    child: Text(
                                      widget.opponentMuted
                                          ? 'Opponent chat is muted for this match.'
                                          : 'Say hi or tap a quick message below.',
                                      textAlign: TextAlign.center,
                                      style: const TextStyle(
                                        fontFamily: AppFonts.ui,
                                        fontSize: 12.5,
                                        color: AppColors.subtleGold,
                                      ),
                                    ),
                                  )
                                : ListView.separated(
                                    controller: _scroll,
                                    itemCount: widget.messages.length,
                                    separatorBuilder: (_, _) =>
                                        const SizedBox(height: 6),
                                    itemBuilder: (context, idx) {
                                      final msg = widget.messages[idx];
                                      return Align(
                                        alignment: msg.isLocal
                                            ? Alignment.centerRight
                                            : Alignment.centerLeft,
                                        child: Container(
                                          constraints: const BoxConstraints(
                                            maxWidth: 270,
                                          ),
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 11,
                                            vertical: 7,
                                          ),
                                          decoration: BoxDecoration(
                                            color: msg.isLocal
                                                ? const Color(0xFF5A3418)
                                                : const Color(0xCC170B05),
                                            borderRadius:
                                                BorderRadius.circular(11),
                                            border: Border.all(
                                              color: msg.isLocal
                                                  ? const Color(0xAADBA958)
                                                  : const Color(0x66C99C58),
                                            ),
                                          ),
                                          child: Column(
                                            crossAxisAlignment: msg.isLocal
                                                ? CrossAxisAlignment.end
                                                : CrossAxisAlignment.start,
                                            children: [
                                              if (!msg.isLocal) ...[
                                                Text(
                                                  msg.senderName,
                                                  style: const TextStyle(
                                                    fontFamily: AppFonts.ui,
                                                    fontSize: 10,
                                                    color: AppColors.goldBright,
                                                  ),
                                                ),
                                                const SizedBox(height: 1),
                                              ],
                                              Text(
                                                msg.text,
                                                style: const TextStyle(
                                                  fontFamily: AppFonts.ui,
                                                  fontSize: 13,
                                                  color: AppColors.cream,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      );
                                    },
                                  ),
                          ),
                        ),
                        // Quick phrases
                        SizedBox(
                          height: 34,
                          child: ListView.separated(
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            scrollDirection: Axis.horizontal,
                            itemCount: _quickPhrases.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(width: 6),
                            itemBuilder: (_, idx) {
                              final phrase = _quickPhrases[idx];
                              return ActionChip(
                                visualDensity: VisualDensity.compact,
                                backgroundColor: const Color(0xCC26150B),
                                side: const BorderSide(
                                  color: Color(0x80C99C58),
                                ),
                                label: Text(
                                  phrase,
                                  style: const TextStyle(
                                    fontFamily: AppFonts.ui,
                                    fontSize: 11.5,
                                    color: AppColors.goldLight,
                                  ),
                                ),
                                onPressed: () => _submit(phrase),
                              );
                            },
                          ),
                        ),
                        // Input row
                        Padding(
                          padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                          child: Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: _input,
                                  maxLength: maxChatLength,
                                  textInputAction: TextInputAction.send,
                                  onSubmitted: _submit,
                                  style: const TextStyle(
                                    fontFamily: AppFonts.ui,
                                    fontSize: 13.5,
                                    color: AppColors.goldLight,
                                  ),
                                  decoration: InputDecoration(
                                    counterText: '',
                                    isDense: true,
                                    hintText: 'Message opponent…',
                                    hintStyle: TextStyle(
                                      fontFamily: AppFonts.ui,
                                      fontSize: 12.5,
                                      color: AppColors.subtleGold
                                          .withValues(alpha: 0.7),
                                    ),
                                    filled: true,
                                    fillColor: const Color(0xCC170B05),
                                    contentPadding: const EdgeInsets.symmetric(
                                      horizontal: 11,
                                      vertical: 10,
                                    ),
                                    enabledBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(10),
                                      borderSide: const BorderSide(
                                        color: Color(0x80C99C58),
                                      ),
                                    ),
                                    focusedBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(10),
                                      borderSide: const BorderSide(
                                        color: AppColors.gold,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              SizedBox(
                                width: 68,
                                child: GameButton(
                                  label: 'Send',
                                  style: GameButtonStyle.primary,
                                  height: 40,
                                  fontSize: 13,
                                  onPressed: () => _submit(_input.text),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
