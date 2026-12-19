'use strict';

/**
 * Hexapawn Clash online relay.
 *
 * A tiny MQTT 3.1.1-over-WebSocket broker that carries the game's online
 * lobby / room / move messages. It speaks just enough MQTT for the game
 * client: CONNECT, SUBSCRIBE, UNSUBSCRIBE, PUBLISH (QoS 0), PINGREQ and
 * DISCONNECT, plus retained messages. Nothing else.
 */

const http = require('node:http');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 10000);
const IDLE_LIMIT_MS = 150000;
const startedAt = Date.now();

/** @type {Set<{ws: import('ws').WebSocket, subs: Set<string>, clientId: string, lastSeen: number}>} */
const clients = new Set();
const retained = new Map();
let totalConnections = 0;
let totalMessages = 0;

function encodeRemainingLength(len) {
  const out = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return Buffer.from(out);
}

function buildPacket(firstByte, body) {
  return Buffer.concat([Buffer.from([firstByte]), encodeRemainingLength(body.length), body]);
}

function readUint16(buf, off) {
  return (buf[off] << 8) | buf[off + 1];
}

function decodeString(buf, off) {
  if (off + 2 > buf.length) return null;
  const len = readUint16(buf, off);
  if (off + 2 + len > buf.length) return null;
  return { value: buf.toString('utf8', off + 2, off + 2 + len), next: off + 2 + len };
}

function decodeRemainingLength(buf, off) {
  let multiplier = 1;
  let value = 0;
  let i = off;
  while (i < buf.length) {
    const byte = buf[i++];
    value += (byte & 0x7f) * multiplier;
    if ((byte & 0x80) === 0) return { value, next: i };
    multiplier *= 128;
    if (multiplier > 128 * 128 * 128) return null;
  }
  return null;
}

function topicMatches(filter, topic) {
  if (filter === topic) return true;
  const f = filter.split('/');
  const t = topic.split('/');
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (i >= t.length) return false;
    if (f[i] !== '+' && f[i] !== t[i]) return false;
  }
  return f.length === t.length;
}

function sendRaw(client, buf) {
  if (client.ws.readyState === client.ws.OPEN) {
    client.ws.send(buf, { binary: true });
  }
}

function sendConnack(client) {
  sendRaw(client, buildPacket(0x20, Buffer.from([0x00, 0x00])));
}

function sendPublish(client, topic, payload, retain) {
  const topicBuf = Buffer.from(topic, 'utf8');
  const header = Buffer.alloc(2);
  header.writeUInt16BE(topicBuf.length, 0);
  sendRaw(client, buildPacket(retain ? 0x31 : 0x30, Buffer.concat([header, topicBuf, payload])));
}

function handleSubscribe(client, firstByte, body) {
  if (body.length < 2) return;
  const packetId = readUint16(body, 0);
  let off = 2;
  const granted = [];
  const filters = [];
  while (off < body.length) {
    const topic = decodeString(body, off);
    if (!topic) break;
    off = topic.next;
    if (off >= body.length) break;
    const qos = body[off] & 0x03;
    off += 1;
    client.subs.add(topic.value);
    filters.push(topic.value);
    granted.push(qos > 0 ? 0x00 : 0x00);
  }
  const ack = Buffer.alloc(2 + granted.length);
  ack.writeUInt16BE(packetId, 0);
  for (let i = 0; i < granted.length; i++) ack[2 + i] = granted[i];
  sendRaw(client, buildPacket(0x90, ack));

  for (const [topic, payload] of retained) {
    if (filters.some((f) => topicMatches(f, topic))) {
      sendPublish(client, topic, payload, true);
    }
  }
}

function handleUnsubscribe(client, body) {
  if (body.length < 2) return;
  const packetId = readUint16(body, 0);
  let off = 2;
  while (off < body.length) {
    const topic = decodeString(body, off);
    if (!topic) break;
    client.subs.delete(topic.value);
    off = topic.next;
  }
  const ack = Buffer.alloc(2);
  ack.writeUInt16BE(packetId, 0);
  sendRaw(client, buildPacket(0xb0, ack));
}

function handlePublish(client, firstByte, body) {
  const qos = (firstByte >> 1) & 0x03;
  const retain = (firstByte & 0x01) === 0x01;
  const topic = decodeString(body, 0);
  if (!topic) return;
  let off = topic.next;
  let packetId = 0;
  if (qos > 0) {
    if (off + 2 > body.length) return;
    packetId = readUint16(body, off);
    off += 2;
  }
  const payload = body.subarray(off);

  if (retain) {
    if (payload.length === 0) retained.delete(topic.value);
    else retained.set(topic.value, Buffer.from(payload));
  }

  for (const other of clients) {
    if (other === client) continue;
    for (const filter of other.subs) {
      if (topicMatches(filter, topic.value)) {
        sendPublish(other, topic.value, payload, false);
        totalMessages += 1;
        break;
      }
    }
  }

  if (qos === 1) {
    const ack = Buffer.alloc(2);
    ack.writeUInt16BE(packetId, 0);
    sendRaw(client, buildPacket(0x40, ack));
  }
}

function handlePacket(client, firstByte, body) {
  const type = firstByte >> 4;
  switch (type) {
    case 1: {
      const proto = decodeString(body, 0);
      if (!proto || proto.value !== 'MQTT') {
        client.ws.close();
        return;
      }
      let off = proto.next + 1 + 1 + 2; // level, flags, keepalive
      const clientId = decodeString(body, off);
      client.clientId = clientId ? clientId.value : '';
      sendConnack(client);
      return;
    }
    case 3:
      handlePublish(client, firstByte, body);
      return;
    case 8:
      handleSubscribe(client, firstByte, body);
      return;
    case 10:
      handleUnsubscribe(client, body);
      return;
    case 12:
      sendRaw(client, Buffer.from([0xd0, 0x00]));
      return;
    case 14:
      client.ws.close();
      return;
    default:
      return;
  }
}

function attach(ws) {
  const client = { ws, subs: new Set(), clientId: '', lastSeen: Date.now() };
  clients.add(client);
  totalConnections += 1;
  ws._buf = Buffer.alloc(0);

  ws.on('message', (data) => {
    client.lastSeen = Date.now();
    const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data);
    ws._buf = ws._buf.length === 0 ? chunk : Buffer.concat([ws._buf, chunk]);

    while (ws._buf.length >= 2) {
      const firstByte = ws._buf[0];
      const lenInfo = decodeRemainingLength(ws._buf, 1);
      if (!lenInfo) return;
      const total = lenInfo.next + lenInfo.value;
      if (ws._buf.length < total) return;
      const body = ws._buf.subarray(lenInfo.next, total);
      ws._buf = ws._buf.subarray(total);
      handlePacket(client, firstByte, body);
    }
  });

  ws.on('close', () => {
    clients.delete(client);
  });
  ws.on('error', () => {
    clients.delete(client);
    try {
      ws.terminate();
    } catch {
      // ignore
    }
  });
}

const server = http.createServer((req, res) => {
  const url = req.url || '/';
  if (url.startsWith('/health') || url === '/') {
    const body = JSON.stringify({
      ok: true,
      service: 'hexapawn-relay',
      uptime_s: Math.round((Date.now() - startedAt) / 1000),
      clients: clients.size,
      topics: retained.size,
      connections: totalConnections,
      messages: totalMessages,
    });
    res.writeHead(200, {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    });
    res.end(body);
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('not found');
});

const wss = new WebSocketServer({
  server,
  perMessageDeflate: false,
  maxPayload: 512 * 1024,
  handleProtocols: (protocols) => (protocols.has('mqtt') ? 'mqtt' : false),
});

wss.on('connection', (ws) => attach(ws));

setInterval(() => {
  const now = Date.now();
  for (const client of clients) {
    if (now - client.lastSeen > IDLE_LIMIT_MS) {
      try {
        client.ws.terminate();
      } catch {
        // ignore
      }
      clients.delete(client);
    }
  }
}, 30000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`hexapawn-relay listening on ${PORT}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    console.log(`${signal} received, closing`);
    try {
      wss.close();
      server.close(() => process.exit(0));
    } catch {
      process.exit(0);
    }
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
