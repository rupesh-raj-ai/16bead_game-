'use strict';

/**
 * Hexapawn Clash online relay.
 *
 * A tiny MQTT 3.1.1-over-WebSocket broker that carries the game's online
 * lobby / room / move messages. It speaks just enough MQTT for the game
 * client: CONNECT, SUBSCRIBE, UNSUBSCRIBE, PUBLISH (QoS 0), PINGREQ and
 * DISCONNECT, plus retained messages.
 *
 * Built for many small rooms on a small instance:
 * - topics are indexed (topic -> subscribers), so a publish touches only the
 *   players in that room instead of scanning every connection
 * - one outgoing frame is built per message and sent to each subscriber,
 *   payload bytes are never parsed, re-encoded or logged
 * - no compression, no UTF-8 validation, no ws-level client tracking
 */

const http = require('node:http');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 10000);
const IDLE_LIMIT_MS = 150000;
const SWEEP_MS = 60000;
const MAX_PAYLOAD = 64 * 1024;

const startedAt = Date.now();

/** @type {Set<Client>} */
const clients = new Set();
/** exact topic -> Set<Client> */
const topicSubs = new Map();
/** wildcard filter (+ / #) -> Set<Client> */
const wildcardSubs = new Map();
const retained = new Map();
let totalConnections = 0;
let totalMessages = 0;
let peakClients = 0;

class Client {
  constructor(ws) {
    this.ws = ws;
    this.subs = new Set();
    this.lastSeen = Date.now();
    this.buf = Buffer.alloc(0);
    this.clientId = '';
  }
}

function encodeRemainingLength(len, out) {
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return out;
}

const RL_SCRATCH = [];

function buildPacket(firstByte, parts, totalLen) {
  RL_SCRATCH.length = 0;
  encodeRemainingLength(totalLen, RL_SCRATCH);
  const head = Buffer.allocUnsafe(1 + RL_SCRATCH.length);
  head[0] = firstByte;
  for (let i = 0; i < RL_SCRATCH.length; i++) head[1 + i] = RL_SCRATCH[i];
  if (parts.length === 1) return Buffer.concat([head, parts[0]], head.length + totalLen);
  return Buffer.concat([head, ...parts], head.length + totalLen);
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

function sendBuffer(client, frame) {
  if (client.ws.readyState === 1) {
    client.ws.send(frame, { binary: true, compress: false });
  }
}

function addSub(client, filter) {
  client.subs.add(filter);
  const map = filter.indexOf('+') >= 0 || filter.indexOf('#') >= 0 ? wildcardSubs : topicSubs;
  let set = map.get(filter);
  if (!set) {
    set = new Set();
    map.set(filter, set);
  }
  set.add(client);
}

function removeSub(client, filter) {
  client.subs.delete(filter);
  const map = filter.indexOf('+') >= 0 || filter.indexOf('#') >= 0 ? wildcardSubs : topicSubs;
  const set = map.get(filter);
  if (set) {
    set.delete(client);
    if (set.size === 0) map.delete(filter);
  }
}

function dropClient(client) {
  for (const filter of client.subs) {
    const map = filter.indexOf('+') >= 0 || filter.indexOf('#') >= 0 ? wildcardSubs : topicSubs;
    const set = map.get(filter);
    if (set) {
      set.delete(client);
      if (set.size === 0) map.delete(filter);
    }
  }
  client.subs.clear();
  clients.delete(client);
}

function sendConnack(client) {
  sendBuffer(client, Buffer.from([0x20, 0x02, 0x00, 0x00]));
}

function handleSubscribe(client, body) {
  if (body.length < 2) return;
  const packetId = readUint16(body, 0);
  let off = 2;
  const filters = [];
  while (off < body.length) {
    const topic = decodeString(body, off);
    if (!topic) break;
    off = topic.next;
    if (off >= body.length) break;
    off += 1; // requested qos
    addSub(client, topic.value);
    filters.push(topic.value);
  }
  const ack = Buffer.allocUnsafe(2 + filters.length);
  ack.writeUInt16BE(packetId, 0);
  ack.fill(0x00, 2);
  sendBuffer(client, buildPacket(0x90, [ack], ack.length));

  for (const entry of retained) {
    const topic = entry[0];
    for (const filter of filters) {
      if (topicMatches(filter, topic)) {
        const topicBuf = Buffer.from(topic, 'utf8');
        const head = Buffer.allocUnsafe(2);
        head.writeUInt16BE(topicBuf.length, 0);
        sendBuffer(client, buildPacket(0x31, [head, topicBuf, entry[1]], 2 + topicBuf.length + entry[1].length));
        break;
      }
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
    removeSub(client, topic.value);
    off = topic.next;
  }
  const ack = Buffer.allocUnsafe(2);
  ack.writeUInt16BE(packetId, 0);
  sendBuffer(client, buildPacket(0xb0, [ack], 2));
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

  const topicBuf = Buffer.from(topic.value, 'utf8');
  const topicHead = Buffer.allocUnsafe(2);
  topicHead.writeUInt16BE(topicBuf.length, 0);
  const frame = buildPacket(0x30, [topicHead, topicBuf, payload], 2 + topicBuf.length + payload.length);

  let delivered = 0;
  const exact = topicSubs.get(topic.value);
  if (exact) {
    for (const other of exact) {
      if (other === client) continue;
      sendBuffer(other, frame);
      delivered += 1;
    }
  }
  if (wildcardSubs.size > 0) {
    for (const entry of wildcardSubs) {
      if (!topicMatches(entry[0], topic.value)) continue;
      for (const other of entry[1]) {
        if (other === client || (exact && exact.has(other))) continue;
        sendBuffer(other, frame);
        delivered += 1;
      }
    }
  }
  totalMessages += delivered;

  if (qos === 1) {
    const ack = Buffer.allocUnsafe(2);
    ack.writeUInt16BE(packetId, 0);
    sendBuffer(client, buildPacket(0x40, [ack], 2));
  }
}

function handlePacket(client, firstByte, body) {
  switch (firstByte >> 4) {
    case 1: {
      const proto = decodeString(body, 0);
      if (!proto || proto.value !== 'MQTT') {
        client.ws.close();
        return;
      }
      const clientId = decodeString(body, proto.next + 4);
      client.clientId = clientId ? clientId.value : '';
      sendConnack(client);
      return;
    }
    case 3:
      handlePublish(client, firstByte, body);
      return;
    case 8:
      handleSubscribe(client, body);
      return;
    case 10:
      handleUnsubscribe(client, body);
      return;
    case 12:
      sendBuffer(client, Buffer.from([0xd0, 0x00]));
      return;
    case 14:
      client.ws.close();
      return;
    default:
      return;
  }
}

function attach(ws) {
  const client = new Client(ws);
  clients.add(client);
  totalConnections += 1;
  if (clients.size > peakClients) peakClients = clients.size;
  try {
    ws._socket.setNoDelay(true);
  } catch {
    // ignore
  }

  ws.on('message', (data) => {
    client.lastSeen = Date.now();
    const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (client.buf.length === 0) {
      client.buf = chunk;
    } else {
      client.buf = Buffer.concat([client.buf, chunk]);
    }
    while (client.buf.length >= 2) {
      const firstByte = client.buf[0];
      const lenInfo = decodeRemainingLength(client.buf, 1);
      if (!lenInfo) return;
      const total = lenInfo.next + lenInfo.value;
      if (client.buf.length < total) return;
      const body = client.buf.subarray(lenInfo.next, total);
      client.buf = total === client.buf.length ? Buffer.alloc(0) : client.buf.subarray(total);
      handlePacket(client, firstByte, body);
    }
  });

  ws.on('close', () => dropClient(client));
  ws.on('error', () => {
    dropClient(client);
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
    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();
    const body = JSON.stringify({
      ok: true,
      service: 'hexapawn-relay',
      uptime_s: Math.round((Date.now() - startedAt) / 1000),
      clients: clients.size,
      peak_clients: peakClients,
      topics: topicSubs.size,
      connections: totalConnections,
      messages: totalMessages,
      rss_mb: Math.round((mem.rss / 1048576) * 10) / 10,
      heap_mb: Math.round((mem.heapUsed / 1048576) * 10) / 10,
      cpu_ms: Math.round((cpu.user + cpu.system) / 1000),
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

server.keepAliveTimeout = 65000;
server.headersTimeout = 70000;

const wss = new WebSocketServer({
  server,
  perMessageDeflate: false,
  clientTracking: false,
  skipUTF8Validation: true,
  maxPayload: MAX_PAYLOAD,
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
      dropClient(client);
    }
  }
}, SWEEP_MS).unref();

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
