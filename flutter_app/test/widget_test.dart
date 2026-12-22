import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hexapawn_clash/game/ai.dart';
import 'package:hexapawn_clash/game/board.dart';
import 'package:hexapawn_clash/game/models.dart';
import 'package:hexapawn_clash/main.dart';
import 'package:hexapawn_clash/online/online_manager.dart';
import 'package:hexapawn_clash/ui/board_painter.dart';

void main() {
  group('Bead 16 board rules', () {
    test('initial board has 37 nodes and 16 beads per player', () {
      final state = createInitialBoardState();
      expect(boardNodes.length, 37);
      expect(countRemaining(state.occupants, PlayerId.ivory), 16);
      expect(countRemaining(state.occupants, PlayerId.crimson), 16);
      expect(state.occupants[centerNodeId], isNull);
    });

    test('valid step moves work from row 5 to empty middle row 4', () {
      final state = createInitialBoardState();
      final from = nodeIdAt(2, 5)!;
      final moves = getValidMovesForNode(state, from);
      expect(moves.any((m) => m.to == centerNodeId && !m.isJump), isTrue);
    });

    test('jump capture removes enemy bead and awards capture point', () {
      final occupants = List<PlayerId?>.filled(boardNodes.length, null);
      final from = nodeIdAt(2, 5)!;
      final enemy = nodeIdAt(2, 4)!;
      final land = nodeIdAt(2, 3)!;
      final otherEnemy = nodeIdAt(0, 0)!;
      occupants[from] = PlayerId.ivory;
      occupants[enemy] = PlayerId.crimson;
      occupants[otherEnemy] = PlayerId.crimson;

      final state = BoardState(
        occupants: occupants,
        currentPlayer: PlayerId.ivory,
        turnsEnabled: true,
      );

      final moves = getValidMovesForNode(state, from);
      final jump = moves.firstWhere((m) => m.to == land);
      expect(jump.isJump, isTrue);
      expect(jump.captured, enemy);

      final res = executeMove(state, jump);
      expect(res.captured, isTrue);
      expect(state.occupants[enemy], isNull);
      expect(state.occupants[land], PlayerId.ivory);
      expect(state.capturedBy[PlayerId.ivory], 1);
    });

    test('AI returns a legal move across all difficulties', () {
      final state = createInitialBoardState()
        ..currentPlayer = PlayerId.crimson;
      for (final diff in AiDifficulty.values) {
        final plan = chooseAiMove(state, PlayerId.crimson, diff);
        expect(plan, isNotNull);
        expect(plan!.steps, isNotEmpty);
        final legal = getValidMovesForNode(state, plan.steps.first.from);
        expect(legal.any((m) => m.to == plan.steps.first.to), isTrue);
      }
    });
  });

  group('Online helpers', () {
    test('extractRoomCode handles raw codes and invite URLs', () {
      expect(extractRoomCode('ab12cd'), 'AB12CD');
      expect(
        extractRoomCode('https://hexapawnclash.app/join?code=X9K4P2'),
        'X9K4P2',
      );
      expect(
        extractRoomCode('Join my match! Room Code: Q7W3M8\nhttps://example.com'),
        'Q7W3M8',
      );
    });

    test('sanitizeChatText trims control chars and enforces length limit', () {
      expect(sanitizeChatText('  hello\n\tworld  '), 'hello world');
      expect(sanitizeChatText('   \n  '), '');
      final long = List.filled(200, 'a').join();
      expect(sanitizeChatText(long).length, maxChatLength);
    });
  });

  group('Board perspective', () {
    test('flipBoard puts Crimson at the bottom and Ivory at the top', () {
      final normal = BoardMetrics.compute(400, 800, EdgeInsets.zero);
      final flipped =
          BoardMetrics.compute(400, 800, EdgeInsets.zero, flipBoard: true);
      final crimsonTop = nodeIdAt(2, 0)!;
      final ivoryBottom = nodeIdAt(2, 8)!;

      expect(normal.nodePos(ivoryBottom).dy, greaterThan(normal.nodePos(crimsonTop).dy));
      expect(flipped.nodePos(crimsonTop).dy, greaterThan(flipped.nodePos(ivoryBottom).dy));
      expect(flipped.nodePos(centerNodeId), normal.nodePos(centerNodeId));
    });
  });

  testWidgets('App boots to native Title screen without WebView',
      (tester) async {
    await tester.pumpWidget(const HexapawnClashApp());
    await tester.pump();
    expect(find.text('BEADX'), findsOneWidget);
    expect(find.text('Pass & Play'), findsOneWidget);
    expect(find.text('vs Computer'), findsOneWidget);
    expect(find.text('Online Match'), findsOneWidget);
    expect(find.text('Play Match'), findsOneWidget);
  });
}
