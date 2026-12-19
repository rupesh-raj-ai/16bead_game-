import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  runApp(const HexapawnClashApp());
}

class HexapawnClashApp extends StatelessWidget {
  const HexapawnClashApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Hexapawn Clash',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF1C110A),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFFDBA958),
          surface: Color(0xFF26150B),
        ),
      ),
      home: const GameShellPage(),
    );
  }
}

class _LocalAssetServer {
  HttpServer? _server;

  Future<int> start() async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    _server = server;
    server.listen(_handleRequest);
    return server.port;
  }

  Future<void> _handleRequest(HttpRequest request) async {
    var reqPath = request.uri.path;
    if (reqPath == '/' || reqPath.isEmpty) {
      reqPath = '/index.html';
    }
    final cleanPath = reqPath.startsWith('/') ? reqPath.substring(1) : reqPath;
    if (cleanPath.contains('..')) {
      request.response.statusCode = HttpStatus.forbidden;
      await request.response.close();
      return;
    }

    final assetKey = 'assets/web/$cleanPath';
    try {
      final data = await rootBundle.load(assetKey);
      final bytes = data.buffer.asUint8List(
        data.offsetInBytes,
        data.lengthInBytes,
      );
      request.response.headers.set(
        HttpHeaders.contentTypeHeader,
        _mimeTypeFor(cleanPath),
      );
      request.response.headers.set(HttpHeaders.cacheControlHeader, 'no-cache');
      request.response.add(bytes);
    } catch (_) {
      request.response.statusCode = HttpStatus.notFound;
    }
    await request.response.close();
  }

  String _mimeTypeFor(String path) {
    final lower = path.toLowerCase();
    if (lower.endsWith('.html')) return 'text/html; charset=utf-8';
    if (lower.endsWith('.js')) return 'application/javascript; charset=utf-8';
    if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
    if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.ttf')) return 'font/ttf';
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.wav')) return 'audio/wav';
    if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
    return 'application/octet-stream';
  }

  Future<void> stop() async {
    await _server?.close(force: true);
    _server = null;
  }
}

class GameShellPage extends StatefulWidget {
  const GameShellPage({super.key});

  @override
  State<GameShellPage> createState() => _GameShellPageState();
}

class _GameShellPageState extends State<GameShellPage>
    with WidgetsBindingObserver {
  final _assetServer = _LocalAssetServer();
  final _appLinks = AppLinks();

  WebViewController? _controller;
  StreamSubscription<Uri>? _linkSub;
  String? _pendingInviteCode;
  bool _pageLoaded = false;
  DateTime? _lastBackPressAt;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    final port = await _assetServer.start();
    String? initialCode;
    try {
      final initialUri = await _appLinks.getInitialLink();
      if (initialUri != null) {
        initialCode = _extractInviteCode(initialUri);
      }
    } catch (_) {
      // Ignore invalid startup links
    }

    _linkSub = _appLinks.uriLinkStream.listen((uri) {
      final code = _extractInviteCode(uri);
      if (code != null) {
        _deliverInviteCode(code);
      }
    });

    final controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF1C110A))
      ..addJavaScriptChannel(
        'HexapawnBridge',
        onMessageReceived: _onBridgeMessage,
      )
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (_) async {
            _pageLoaded = true;
            await _injectNativeBridgeShim();
            if (_pendingInviteCode != null) {
              final code = _pendingInviteCode!;
              _pendingInviteCode = null;
              await _deliverInviteCode(code);
            }
          },
          onNavigationRequest: (request) {
            final uri = Uri.tryParse(request.url);
            if (uri != null &&
                (uri.host == '127.0.0.1' || uri.host == 'localhost')) {
              return NavigationDecision.navigate;
            }
            return NavigationDecision.prevent;
          },
        ),
      );

    final platformController = controller.platform;
    if (platformController is AndroidWebViewController) {
      await platformController.setMediaPlaybackRequiresUserGesture(false);
    }

    final targetUrl = initialCode != null
        ? 'http://127.0.0.1:$port/index.html?code=${Uri.encodeQueryComponent(initialCode)}'
        : 'http://127.0.0.1:$port/index.html';

    await controller.loadRequest(Uri.parse(targetUrl));

    if (mounted) {
      setState(() {
        _controller = controller;
      });
    }
  }

  Future<void> _injectNativeBridgeShim() async {
    final controller = _controller;
    if (controller == null) return;
    await controller.runJavaScript('''
      window.AndroidBridge = {
        shareInvite: function(text, title) {
          if (window.HexapawnBridge) {
            window.HexapawnBridge.postMessage(JSON.stringify({
              action: 'share',
              text: String(text || ''),
              title: String(title || 'Hexapawn Clash Invite')
            }));
          }
        },
        copyText: function(text) {
          if (window.HexapawnBridge) {
            window.HexapawnBridge.postMessage(JSON.stringify({
              action: 'copy',
              text: String(text || '')
            }));
          }
        },
        openPrivacyPolicy: function() {
          if (window.HexapawnBridge) {
            window.HexapawnBridge.postMessage(JSON.stringify({ action: 'privacy' }));
          }
        },
        exitApp: function() {
          if (window.HexapawnBridge) {
            window.HexapawnBridge.postMessage(JSON.stringify({ action: 'exit' }));
          }
        }
      };
    ''');
  }

  Future<void> _onBridgeMessage(JavaScriptMessage msg) async {
    try {
      final decoded = jsonDecode(msg.message);
      if (decoded is! Map<String, dynamic>) return;
      final action = decoded['action'] as String?;
      if (action == 'share') {
        final text = (decoded['text'] as String?) ?? '';
        final title = (decoded['title'] as String?) ?? 'Hexapawn Clash Invite';
        if (text.isNotEmpty) {
          await Share.share(text, subject: title);
        }
      } else if (action == 'copy') {
        final text = (decoded['text'] as String?) ?? '';
        if (text.isNotEmpty) {
          await Clipboard.setData(ClipboardData(text: text));
        }
      } else if (action == 'privacy' && mounted) {
        _showPrivacyPolicyDialog();
      } else if (action == 'exit') {
        await SystemNavigator.pop();
      }
    } catch (_) {
      // Ignore malformed bridge payloads
    }
  }

  String? _extractInviteCode(Uri uri) {
    var raw = uri.queryParameters['code'] ?? uri.queryParameters['room'];
    if ((raw == null || raw.isEmpty) && uri.pathSegments.isNotEmpty) {
      final last = uri.pathSegments.last;
      if (last.toLowerCase() != 'join') {
        raw = last;
      }
    }
    if (raw == null) return null;
    final cleaned = raw.trim().toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
    if (cleaned.length < 4) return null;
    return cleaned.substring(0, cleaned.length > 8 ? 8 : cleaned.length);
  }

  Future<void> _deliverInviteCode(String code) async {
    final controller = _controller;
    if (controller == null || !_pageLoaded) {
      _pendingInviteCode = code;
      return;
    }
    await controller.runJavaScript(
      "window.handleHexapawnInvite && window.handleHexapawnInvite('$code');",
    );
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
    _linkSub?.cancel();
    _assetServer.stop();
    super.dispose();
  }

  void _showPrivacyPolicyDialog() {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: const Color(0xFF2B170C),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xFFDBA958), width: 1.5),
        ),
        title: const Text(
          'Privacy Policy & App Info',
          style: TextStyle(color: Color(0xFFF8E6BE), fontWeight: FontWeight.bold),
        ),
        content: const SingleChildScrollView(
          child: Text(
            'Hexapawn Clash respects your privacy:\n\n'
            '1. Local Data Only: Game statistics, preferences, and your optional display nickname are stored locally on your device.\n\n'
            '2. Online Room Multiplayer: When you create or join an online match, only your room code, chosen nickname, and game moves are transmitted in real time over encrypted TLS WebSockets (WSS). No accounts, emails, phone numbers, or personal profiles are collected.\n\n'
            '3. No Ads or Tracking: This app contains zero third-party advertising SDKs, zero analytics trackers, and zero location/contact/camera permissions.\n\n'
            '4. Children & Safety: No chat or user-generated media is shared between players—only board moves and room handshakes.',
            style: TextStyle(color: Color(0xFFE7D0A7), height: 1.4, fontSize: 13.5),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text(
              'Close',
              style: TextStyle(color: Color(0xFFF5CD78), fontWeight: FontWeight.bold),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _handleBackPressed() async {
    final controller = _controller;
    if (controller != null) {
      try {
        final handled = await controller.runJavaScriptReturningResult(
          'window.handleNativeBack ? window.handleNativeBack() : false',
        );
        if (handled == true || handled.toString() == 'true') {
          return;
        }
      } catch (_) {
        // Fall through if WebView isn't ready
      }
      if (await controller.canGoBack()) {
        await controller.goBack();
        return;
      }
    }
    final now = DateTime.now();
    if (_lastBackPressAt == null ||
        now.difference(_lastBackPressAt!) > const Duration(seconds: 2)) {
      _lastBackPressAt = now;
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Press back again to exit Hexapawn Clash'),
            duration: Duration(seconds: 2),
          ),
        );
      }
      return;
    }
    await SystemNavigator.pop();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          _handleBackPressed();
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF1C110A),
        body: SafeArea(
          child: Stack(
            children: [
              if (controller != null)
                WebViewWidget(controller: controller)
              else
                const Center(
                  child: CircularProgressIndicator(
                    color: Color(0xFFDBA958),
                  ),
                ),
              Positioned(
                right: 10,
                bottom: 8,
                child: Material(
                  color: Colors.black.withValues(alpha: 0.45),
                  borderRadius: BorderRadius.circular(14),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: _showPrivacyPolicyDialog,
                    child: const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.privacy_tip_outlined,
                            size: 13,
                            color: Color(0xFFD9BE94),
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Privacy',
                            style: TextStyle(
                              fontSize: 11,
                              color: Color(0xFFD9BE94),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
