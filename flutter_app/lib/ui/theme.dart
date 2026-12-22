import 'package:flutter/material.dart';

class AppColors {
  static const Color bgWood = Color(0xFF1C110A);
  static const Color cardDark = Color(0xFF2B170C);
  static const Color cardDeep = Color(0xFF231208);
  static const Color cardActive = Color(0xFF3B2111);
  static const Color cardInactive = Color(0xFF26150B);
  static const Color gold = Color(0xFFDBA958);
  static const Color goldBright = Color(0xFFF2C56B);
  static const Color goldLight = Color(0xFFF8E6BE);
  static const Color cream = Color(0xFFEFE0C6);
  static const Color mutedGold = Color(0xFFD9BE94);
  static const Color subtleGold = Color(0xFFC7AA7C);
  static const Color darkInk = Color(0xFF1F1005);
  static const Color emerald = Color(0xFF45C47D);
  static const Color emeraldLight = Color(0xFF72F5A9);
  static const Color crimsonAccent = Color(0xFFE06558);
}

class AppFonts {
  static const String display = 'Spectral';
  static const String ui = 'VarelaRound';
}

enum GameButtonStyle { primary, secondary, accent, selected, ghost }

class GameButton extends StatefulWidget {
  const GameButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.style = GameButtonStyle.secondary,
    this.height = 44,
    this.fontSize,
    this.padding = const EdgeInsets.symmetric(horizontal: 12),
    this.expanded = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final GameButtonStyle style;
  final double height;
  final double? fontSize;
  final EdgeInsetsGeometry padding;
  final bool expanded;

  @override
  State<GameButton> createState() => _GameButtonState();
}

class _GameButtonState extends State<GameButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final style = widget.style;
    final enabled = widget.onPressed != null;

    final Color bgColor;
    final Color borderColor;
    final double borderWidth;
    final Color textColor;

    switch (style) {
      case GameButtonStyle.primary:
        bgColor = _pressed ? const Color(0xFFF2CA74) : const Color(0xFFDCA94E);
        borderColor = const Color(0xE6FFF0C4);
        borderWidth = 2;
        textColor = AppColors.darkInk;
      case GameButtonStyle.accent:
        bgColor = _pressed ? const Color(0xFF62E39A) : AppColors.emerald;
        borderColor = const Color(0xD9C7FFDE);
        borderWidth = 2;
        textColor = AppColors.darkInk;
      case GameButtonStyle.selected:
        bgColor = _pressed ? const Color(0xFF63391D) : const Color(0xFF542E16);
        borderColor = const Color(0xFAF2C56B);
        borderWidth = 2.4;
        textColor = const Color(0xFFFFF4D4);
      case GameButtonStyle.ghost:
        bgColor = _pressed ? const Color(0xFF3E2212) : const Color(0x9926150B);
        borderColor = const Color(0x66C99C58);
        borderWidth = 1.2;
        textColor = AppColors.mutedGold;
      case GameButtonStyle.secondary:
        bgColor = _pressed ? const Color(0xFF4A2A17) : const Color(0xF2331C0F);
        borderColor = const Color(0xB8C99C58);
        borderWidth = 1.5;
        textColor = const Color(0xFFF7E9CE);
    }

    final fontSize =
        widget.fontSize ?? (style == GameButtonStyle.primary ? 16 : 14);

    final child = AnimatedScale(
      scale: _pressed ? 0.96 : 1.0,
      duration: const Duration(milliseconds: 65),
      child: GestureDetector(
        onTapDown: enabled ? (_) => setState(() => _pressed = true) : null,
        onTapUp: enabled
            ? (_) {
                setState(() => _pressed = false);
                widget.onPressed?.call();
              }
            : null,
        onTapCancel: enabled ? () => setState(() => _pressed = false) : null,
        child: Container(
          height: widget.height,
          padding: widget.padding,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: enabled ? bgColor : bgColor.withValues(alpha: 0.5),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: borderColor, width: borderWidth),
            boxShadow: style == GameButtonStyle.ghost
                ? null
                : const [
                    BoxShadow(
                      color: Color(0x57000000),
                      offset: Offset(0, 3),
                      blurRadius: 4,
                    ),
                  ],
          ),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              widget.label,
              maxLines: 1,
              softWrap: false,
              style: TextStyle(
                fontFamily: AppFonts.ui,
                fontSize: fontSize,
                fontWeight: FontWeight.w500,
                letterSpacing: 0.35,
                color: enabled ? textColor : textColor.withValues(alpha: 0.6),
              ),
            ),
          ),
        ),
      ),
    );

    if (widget.expanded) {
      return SizedBox(width: double.infinity, child: child);
    }
    return child;
  }
}

class OverlayBackdrop extends StatelessWidget {
  const OverlayBackdrop({
    super.key,
    required this.child,
    this.dimColor = const Color(0xC20D0602),
    this.maxWidth = 416,
    this.borderColor = AppColors.gold,
    this.padding = const EdgeInsets.fromLTRB(20, 20, 20, 18),
  });

  final Widget child;
  final Color dimColor;
  final double maxWidth;
  final Color borderColor;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: dimColor,
      child: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: ConstrainedBox(
              constraints: BoxConstraints(maxWidth: maxWidth),
              child: Container(
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Color(0xF8331C0F), Color(0xFA231208)],
                  ),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: borderColor, width: 2.2),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0xA6000000),
                      offset: Offset(0, 14),
                      blurRadius: 32,
                    ),
                  ],
                ),
                child: Container(
                  margin: const EdgeInsets.all(5),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(11),
                    border: Border.all(
                      color: const Color(0x70704825),
                      width: 1,
                    ),
                  ),
                  child: SingleChildScrollView(
                    padding: padding,
                    child: child,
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
