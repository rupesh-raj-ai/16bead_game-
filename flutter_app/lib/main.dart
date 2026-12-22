import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'ui/game_page.dart';
import 'ui/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  runApp(const HexapawnClashApp());
}

class HexapawnClashApp extends StatelessWidget {
  const HexapawnClashApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'BeadX',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        fontFamily: AppFonts.ui,
        scaffoldBackgroundColor: AppColors.bgWood,
        colorScheme: const ColorScheme.dark(
          primary: AppColors.gold,
          surface: AppColors.cardInactive,
        ),
      ),
      home: const GamePage(),
    );
  }
}
