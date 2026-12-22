import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../game/board.dart';
import '../game/models.dart';

class BoardMetrics {
  const BoardMetrics({
    required this.width,
    required this.height,
    required this.isPortrait,
    required this.step,
    required this.boardCx,
    required this.boardCy,
    required this.boardW,
    required this.boardH,
    required this.beadDiameter,
    required this.hitRadius,
    this.flipBoard = false,
  });

  final double width;
  final double height;
  final bool isPortrait;
  final double step;
  final double boardCx;
  final double boardCy;
  final double boardW;
  final double boardH;
  final double beadDiameter;
  final double hitRadius;
  final bool flipBoard;

  Offset nodePos(int nodeId) {
    final node = boardNodes[nodeId];
    final col = flipBoard ? (4 - node.col) : node.col;
    final row = flipBoard ? (8 - node.row) : node.row;
    return Offset(
      boardCx + (col - 2) * step,
      boardCy + (row - 4) * step,
    );
  }

  Rect get boardRect => Rect.fromCenter(
        center: Offset(boardCx, boardCy),
        width: boardW,
        height: boardH,
      );

  static BoardMetrics compute(
    double width,
    double height,
    EdgeInsets padding, {
    bool flipBoard = false,
  }) {
    final innerW = max(220.0, width - padding.left - padding.right);
    final innerH = max(260.0, height - padding.top - padding.bottom);
    final isPortrait = innerH >= innerW * 1.02;

    final double step;
    final double boardCx;
    final double boardCy;

    if (isPortrait) {
      const topReserve = 152.0;
      const bottomReserve = 82.0;
      final availW = max(200.0, innerW - 20);
      final availH = max(240.0, innerH - topReserve - bottomReserve);
      step = min(availH / 9.25, availW / 5.4);
      boardCx = padding.left + innerW * 0.5;
      boardCy = padding.top + topReserve + availH * 0.5;
    } else {
      final sideReserve = min(256.0, max(192.0, innerW * 0.24));
      final availW = max(220.0, innerW - sideReserve * 2 - 20);
      final availH = max(240.0, innerH - 24);
      step = min(availH / 9.25, availW / 5.4);
      boardCx = padding.left + innerW * 0.5;
      boardCy = padding.top + innerH * 0.5;
    }

    final boardW = step * 5.36;
    final boardH = step * 9.2;
    final beadDiameter = max(24.0, step * 0.72);
    final hitRadius = max(22.0, step * 0.48);

    return BoardMetrics(
      width: width,
      height: height,
      isPortrait: isPortrait,
      step: step,
      boardCx: boardCx,
      boardCy: boardCy,
      boardW: boardW,
      boardH: boardH,
      beadDiameter: beadDiameter,
      hitRadius: hitRadius,
      flipBoard: flipBoard,
    );
  }
}

class BoardFramePainter extends CustomPainter {
  const BoardFramePainter(this.metrics);

  final BoardMetrics metrics;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = metrics.boardRect;

    // Slab drop shadow
    final shadowRect = rect.shift(const Offset(8, 12));
    canvas.drawRRect(
      RRect.fromRectAndRadius(shadowRect, const Radius.circular(20)),
      Paint()..color = const Color(0x85000000),
    );

    // Carved dark walnut rim
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect.deflate(4), const Radius.circular(16)),
      Paint()
        ..color = const Color(0xFF3B1F0E)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 12,
    );
    // Outer shadow outline
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect, const Radius.circular(18)),
      Paint()
        ..color = const Color(0xF21E0E05)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.5,
    );
    // Antique brass inlay border
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect.deflate(11), const Radius.circular(11)),
      Paint()
        ..color = const Color(0xB8D4A459)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.8,
    );

    // Four corner brass rivets
    const inset = 19.0;
    final corners = [
      Offset(rect.left + inset, rect.top + inset),
      Offset(rect.right - inset, rect.top + inset),
      Offset(rect.left + inset, rect.bottom - inset),
      Offset(rect.right - inset, rect.bottom - inset),
    ];
    for (final c in corners) {
      canvas.drawCircle(
        c + const Offset(1, 1),
        4.5,
        Paint()..color = const Color(0xCC210F05),
      );
      canvas.drawCircle(c, 3.6, Paint()..color = const Color(0xF2DCB064));
      canvas.drawCircle(
        c + const Offset(-1, -1),
        1.3,
        Paint()..color = const Color(0xCCFFF1C9),
      );
    }

    // Engraved Sholo Guti lines (3 layered passes)
    final groovePaint = Paint()
      ..color = const Color(0x85261206)
      ..strokeWidth = 5.2
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;
    final innerPaint = Paint()
      ..color = const Color(0xEB1B0B03)
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;
    final goldPaint = Paint()
      ..color = const Color(0x5CE4B96C)
      ..strokeWidth = 1.0
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;

    for (final (a, b) in boardEdges) {
      final pa = metrics.nodePos(a);
      final pb = metrics.nodePos(b);
      canvas.drawLine(pa, pb, groovePaint);
      canvas.drawLine(pa, pb, innerPaint);
      canvas.drawLine(
        pa + const Offset(0.8, 0.8),
        pb + const Offset(0.8, 0.8),
        goldPaint,
      );
    }

    // Center medallion ring at (2, 4)
    final center = metrics.nodePos(centerNodeId);
    final medR = metrics.step * 0.28;
    canvas.drawCircle(
      center,
      medR,
      Paint()
        ..color = const Color(0xA6DCB064)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
    canvas.drawCircle(
      center,
      medR + 2,
      Paint()
        ..color = const Color(0xB3261206)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1,
    );

    // Carved dimple at every intersection
    final dotR = max(4.0, metrics.step * 0.088);
    final dimpleRim = Paint()..color = const Color(0x73D8A85C);
    final dimpleCore = Paint()..color = const Color(0xD9210F05);
    for (final node in boardNodes) {
      final p = metrics.nodePos(node.id);
      canvas.drawCircle(p, dotR + 1.5, dimpleRim);
      canvas.drawCircle(p, dotR, dimpleCore);
    }
  }

  @override
  bool shouldRepaint(covariant BoardFramePainter oldDelegate) =>
      oldDelegate.metrics.width != metrics.width ||
      oldDelegate.metrics.height != metrics.height ||
      oldDelegate.metrics.step != metrics.step ||
      oldDelegate.metrics.boardCy != metrics.boardCy ||
      oldDelegate.metrics.flipBoard != metrics.flipBoard;
}

class HighlightsPainter extends CustomPainter {
  HighlightsPainter({
    required this.metrics,
    required this.boardState,
    required this.validMoves,
    required this.pulseListenable,
    required this.visible,
    required this.showSelection,
  }) : super(repaint: pulseListenable);

  final BoardMetrics metrics;
  final BoardState boardState;
  final List<MoveOption> validMoves;
  final ValueListenable<double> pulseListenable;
  final bool visible;
  final bool showSelection;

  @override
  void paint(Canvas canvas, Size size) {
    if (!visible) return;
    final step = metrics.step;
    final beadD = metrics.beadDiameter;
    final pulse = pulseListenable.value;

    // Last move subtle markers (static — never blink on opponent's turn)
    final lastMove = boardState.lastMove;
    if (lastMove != null) {
      final fromPos = metrics.nodePos(lastMove.from);
      final toPos = metrics.nodePos(lastMove.to);
      canvas.drawCircle(
        fromPos,
        step * 0.19,
        Paint()
          ..color = const Color(0x59F2CF85)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
      canvas.drawCircle(
        toPos,
        beadD * 0.53,
        Paint()
          ..color = const Color(0x7AF2CF85)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    }

    if (!showSelection) return;

    // Selected bead glow ring (only drawn on local player's turn)
    if (boardState.selectedNode != null) {
      final selPos = metrics.nodePos(boardState.selectedNode!);
      final ringR = beadD * (0.55 + pulse * 0.04);
      final isChain = boardState.chainNode != null;
      final col = isChain ? const Color(0xFF52E08D) : const Color(0xFFFFD36E);
      canvas.drawCircle(
        selPos,
        ringR,
        Paint()..color = col.withValues(alpha: 0.16),
      );
      canvas.drawCircle(
        selPos,
        ringR,
        Paint()
          ..color = col.withValues(alpha: 0.88)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4,
      );
    }

    // Valid moves (only drawn on local player's turn)
    for (final move in validMoves) {
      final toPos = metrics.nodePos(move.to);
      if (move.isJump && move.captured != null) {
        final capPos = metrics.nodePos(move.captured!);
        canvas.drawCircle(
          capPos,
          beadD * 0.54,
          Paint()
            ..color = Color.fromRGBO(255, 107, 87, 0.65 + pulse * 0.3)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 3,
        );
        final targetR = step * (0.24 + pulse * 0.05);
        canvas.drawCircle(
          toPos,
          targetR,
          Paint()..color = Color.fromRGBO(75, 224, 138, 0.30 + pulse * 0.16),
        );
        canvas.drawCircle(
          toPos,
          targetR,
          Paint()
            ..color = const Color(0xF272F5A9)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 3.2,
        );
        canvas.drawCircle(
          toPos,
          4.5,
          Paint()..color = const Color(0xD9FFFFFF),
        );
      } else {
        final targetR = step * (0.20 + pulse * 0.04);
        canvas.drawCircle(
          toPos,
          targetR,
          Paint()..color = Color.fromRGBO(245, 205, 120, 0.28 + pulse * 0.14),
        );
        canvas.drawCircle(
          toPos,
          targetR,
          Paint()
            ..color = const Color(0xEBFFE4A1)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.6,
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant HighlightsPainter oldDelegate) =>
      oldDelegate.metrics.flipBoard != metrics.flipBoard ||
      oldDelegate.metrics.step != metrics.step ||
      oldDelegate.visible != visible ||
      oldDelegate.showSelection != showSelection ||
      oldDelegate.boardState.selectedNode != boardState.selectedNode ||
      oldDelegate.boardState.lastMove != boardState.lastMove ||
      oldDelegate.validMoves.length != validMoves.length;
}

class SparkParticle {
  SparkParticle({
    required this.origin,
    required this.vx,
    required this.vy,
    required this.color,
    required this.lifeMs,
    required this.size,
  });

  final Offset origin;
  final double vx;
  final double vy;
  final Color color;
  final double lifeMs;
  final double size;
}

class CaptureBurst {
  CaptureBurst({
    required this.particles,
    required this.startedAtMs,
  });

  final List<SparkParticle> particles;
  final double startedAtMs;
}

class CaptureParticlesPainter extends CustomPainter {
  const CaptureParticlesPainter({
    required this.bursts,
    required this.nowMs,
  });

  final List<CaptureBurst> bursts;
  final double nowMs;

  @override
  void paint(Canvas canvas, Size size) {
    for (final burst in bursts) {
      final elapsed = nowMs - burst.startedAtMs;
      if (elapsed < 0) continue;
      for (final p in burst.particles) {
        final t = elapsed / p.lifeMs;
        if (t >= 1.0) continue;
        final alpha = (1.0 - t).clamp(0.0, 1.0);
        final pos = Offset(
          p.origin.dx + p.vx * (elapsed / 1000.0),
          p.origin.dy + p.vy * (elapsed / 1000.0),
        );
        final radius = p.size * (1.0 - t * 0.75);
        canvas.drawCircle(
          pos,
          radius,
          Paint()
            ..color = p.color.withValues(alpha: alpha * 0.92)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2.5),
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant CaptureParticlesPainter oldDelegate) =>
      bursts.isNotEmpty || oldDelegate.bursts.isNotEmpty;
}

class CapturedTrayPainter extends CustomPainter {
  const CapturedTrayPainter({
    required this.capturedCount,
    required this.beadColor,
    required this.ringColor,
  });

  final int capturedCount;
  final Color beadColor;
  final Color ringColor;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect, const Radius.circular(8)),
      Paint()..color = const Color(0xB8170B05),
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(rect, const Radius.circular(8)),
      Paint()
        ..color = const Color(0x80734E29)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1,
    );

    const cols = 8;
    final spacingX = (size.width - 20) / (cols - 1);
    final rowSpacing = min(26.0, size.height * 0.42);
    final startY = (size.height - rowSpacing) / 2;
    final pipR = min(7.0, min(spacingX * 0.35, rowSpacing * 0.36));

    for (var i = 0; i < 16; i++) {
      final col = i % cols;
      final row = i ~/ cols;
      final center = Offset(10 + col * spacingX, startY + row * rowSpacing);
      if (i < capturedCount) {
        canvas.drawCircle(center, pipR, Paint()..color = beadColor);
        canvas.drawCircle(
          center,
          pipR * 0.55,
          Paint()
            ..color = ringColor.withValues(alpha: 0.85)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1,
        );
      } else {
        canvas.drawCircle(
          center,
          pipR * 0.52,
          Paint()..color = const Color(0x733A2112),
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant CapturedTrayPainter oldDelegate) =>
      oldDelegate.capturedCount != capturedCount;
}
