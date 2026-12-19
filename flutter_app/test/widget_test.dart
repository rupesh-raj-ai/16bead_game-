import 'package:flutter_test/flutter_test.dart';
import 'package:hexapawn_clash/main.dart';

void main() {
  testWidgets('HexapawnClashApp builds cleanly', (WidgetTester tester) async {
    await tester.pumpWidget(const HexapawnClashApp());
    expect(find.byType(GameShellPage), findsOneWidget);
  });
}
