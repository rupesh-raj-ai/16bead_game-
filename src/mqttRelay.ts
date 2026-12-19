/**
 * Lightweight zero-dependency MQTT 3.1.1 over WebSocket (WSS) client
 * for real cross-device multiplayer room signaling & move synchronization.
 *
 * Connects to multiple public WSS brokers in parallel so:
 * - Connection succeeds as fast as the fastest reachable broker
 * - Two players never get stranded on different fallback brokers
 * - OnlineManager deduplicates envelopes via msgId
 */

export type RelayState = 'disconnected' | 'connecting' | 'connected';

export interface MqttRelayOptions {
  clientId: string;
  brokers?: string[];
  onStateChange?: (state: RelayState, brokerUrl?: string) => void;
  onMessage: (topic: string, payload: string) => void;
}

const DEFAULT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeUtf8(str: string): Uint8Array {
  return encoder.encode(str);
}

function encodeString(str: string): Uint8Array {
  const bytes = encodeUtf8(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeRemainingLength(len: number): Uint8Array {
  const out: number[] = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return new Uint8Array(out);
}

function concatBytes(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function buildPacket(firstByte: number, body: Uint8Array): Uint8Array<ArrayBuffer> {
  const rem = encodeRemainingLength(body.length);
  return concatBytes([new Uint8Array([firstByte]), rem, body]);
}

interface BrokerSlot {
  url: string;
  ws: WebSocket | null;
  state: RelayState;
  subscribedTopics: Set<string>;
  rxBuffer: Uint8Array;
  connectTimeoutId: number | null;
  pingIntervalId: number | null;
  reconnectTimerId: number | null;
  reconnectAttempts: number;
}

export class MqttRelayClient {
  private readonly clientId: string;
  private readonly brokers: string[];
  private readonly onStateChange?: (state: RelayState, brokerUrl?: string) => void;
  private readonly onMessage: (topic: string, payload: string) => void;

  private slots: BrokerSlot[] = [];
  private aggregateState: RelayState = 'disconnected';
  private wantedTopics = new Set<string>();
  private pendingPublish: Array<{ topic: string; payload: string; retain: boolean }> = [];
  private nextPacketId = 1;
  private destroyed = false;

  constructor(options: MqttRelayOptions) {
    this.clientId = options.clientId.slice(0, 23);
    this.brokers = options.brokers ?? DEFAULT_BROKERS;
    this.onStateChange = options.onStateChange;
    this.onMessage = options.onMessage;
    this.slots = this.brokers.map((url) => ({
      url,
      ws: null,
      state: 'disconnected',
      subscribedTopics: new Set<string>(),
      rxBuffer: new Uint8Array(0),
      connectTimeoutId: null,
      pingIntervalId: null,
      reconnectTimerId: null,
      reconnectAttempts: 0,
    }));
  }

  public getState(): RelayState {
    return this.aggregateState;
  }

  public ensureConnected(): void {
    if (this.destroyed) return;
    for (const slot of this.slots) {
      if (slot.state === 'disconnected' && slot.reconnectTimerId === null) {
        this.connectSlot(slot);
      }
    }
  }

  public subscribe(topic: string): void {
    this.wantedTopics.add(topic);
    this.ensureConnected();
    for (const slot of this.slots) {
      if (slot.state === 'connected' && !slot.subscribedTopics.has(topic)) {
        this.sendSubscribe(slot, topic);
      }
    }
  }

  public unsubscribe(topic: string): void {
    this.wantedTopics.delete(topic);
    for (const slot of this.slots) {
      if (slot.state === 'connected' && slot.subscribedTopics.has(topic)) {
        slot.subscribedTopics.delete(topic);
        this.sendUnsubscribe(slot, topic);
      }
    }
  }

  public publish(topic: string, payload: string, retain = false): void {
    this.ensureConnected();
    let sentAtLeastOnce = false;
    for (const slot of this.slots) {
      if (slot.state === 'connected' && slot.ws?.readyState === WebSocket.OPEN) {
        this.sendPublish(slot, topic, payload, retain);
        sentAtLeastOnce = true;
      }
    }
    if (!sentAtLeastOnce) {
      this.pendingPublish.push({ topic, payload, retain });
      if (this.pendingPublish.length > 40) {
        this.pendingPublish.shift();
      }
    }
  }

  public destroy(): void {
    this.destroyed = true;
    for (const slot of this.slots) {
      this.clearSlotTimers(slot);
      if (slot.ws) {
        try {
          if (slot.ws.readyState === WebSocket.OPEN) {
            slot.ws.send(new Uint8Array([0xe0, 0x00]));
          }
          slot.ws.close();
        } catch {
          // Ignore close errors
        }
        slot.ws = null;
      }
      slot.subscribedTopics.clear();
      slot.state = 'disconnected';
    }
    this.wantedTopics.clear();
    this.pendingPublish = [];
    this.updateAggregateState();
  }

  private updateAggregateState(connectedUrl?: string): void {
    let next: RelayState = 'disconnected';
    if (this.slots.some((s) => s.state === 'connected')) {
      next = 'connected';
    } else if (this.slots.some((s) => s.state === 'connecting')) {
      next = 'connecting';
    }
    if (this.aggregateState !== next || connectedUrl) {
      const changed = this.aggregateState !== next;
      this.aggregateState = next;
      if (changed) {
        this.onStateChange?.(next, connectedUrl);
      }
    }
  }

  private clearSlotTimers(slot: BrokerSlot): void {
    if (slot.connectTimeoutId !== null) {
      window.clearTimeout(slot.connectTimeoutId);
      slot.connectTimeoutId = null;
    }
    if (slot.pingIntervalId !== null) {
      window.clearInterval(slot.pingIntervalId);
      slot.pingIntervalId = null;
    }
    if (slot.reconnectTimerId !== null) {
      window.clearTimeout(slot.reconnectTimerId);
      slot.reconnectTimerId = null;
    }
  }

  private connectSlot(slot: BrokerSlot): void {
    if (this.destroyed || typeof WebSocket === 'undefined') return;
    this.clearSlotTimers(slot);
    slot.subscribedTopics.clear();
    slot.rxBuffer = new Uint8Array(0);
    slot.state = 'connecting';
    this.updateAggregateState();

    let ws: WebSocket;
    try {
      ws = new WebSocket(slot.url, 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch {
      this.scheduleSlotReconnect(slot);
      return;
    }
    slot.ws = ws;

    slot.connectTimeoutId = window.setTimeout(() => {
      if (slot.ws === ws && slot.state !== 'connected') {
        try {
          ws.close();
        } catch {
          // Ignore
        }
        this.scheduleSlotReconnect(slot);
      }
    }, 12000);

    ws.onopen = () => {
      if (slot.ws !== ws || this.destroyed) return;
      this.sendConnect(slot);
    };

    ws.onmessage = (ev: MessageEvent) => {
      if (slot.ws !== ws || this.destroyed) return;
      if (ev.data instanceof ArrayBuffer) {
        this.handleIncomingBytes(slot, new Uint8Array(ev.data));
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };

    ws.onclose = () => {
      if (slot.ws !== ws) return;
      slot.ws = null;
      slot.subscribedTopics.clear();
      slot.state = 'disconnected';
      this.updateAggregateState();
      if (!this.destroyed && (this.wantedTopics.size > 0 || this.pendingPublish.length > 0)) {
        this.scheduleSlotReconnect(slot);
      }
    };
  }

  private scheduleSlotReconnect(slot: BrokerSlot): void {
    if (this.destroyed) return;
    this.clearSlotTimers(slot);
    slot.state = 'disconnected';
    this.updateAggregateState();
    slot.reconnectAttempts++;
    const delay = Math.min(10000, 900 * Math.pow(1.4, Math.min(slot.reconnectAttempts, 6)));
    slot.reconnectTimerId = window.setTimeout(() => {
      slot.reconnectTimerId = null;
      if (!this.destroyed && (this.wantedTopics.size > 0 || this.pendingPublish.length > 0)) {
        this.connectSlot(slot);
      }
    }, delay);
  }

  private allocPacketId(): number {
    this.nextPacketId = (this.nextPacketId % 65535) + 1;
    return this.nextPacketId;
  }

  private sendRaw(slot: BrokerSlot, bytes: Uint8Array<ArrayBuffer>): void {
    if (slot.ws && slot.ws.readyState === WebSocket.OPEN) {
      slot.ws.send(bytes);
    }
  }

  private sendConnect(slot: BrokerSlot): void {
    const varHeader = new Uint8Array([
      0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, // "MQTT"
      0x04, // MQTT 3.1.1
      0x02, // Clean Session
      0x00, 0x1e, // Keep Alive = 30s
    ]);
    const payload = encodeString(this.clientId);
    this.sendRaw(slot, buildPacket(0x10, concatBytes([varHeader, payload])));
  }

  private sendSubscribe(slot: BrokerSlot, topic: string): void {
    const pid = this.allocPacketId();
    const varHeader = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
    const topicBytes = encodeString(topic);
    const qos = new Uint8Array([0x00]);
    slot.subscribedTopics.add(topic);
    this.sendRaw(slot, buildPacket(0x82, concatBytes([varHeader, topicBytes, qos])));
  }

  private sendUnsubscribe(slot: BrokerSlot, topic: string): void {
    const pid = this.allocPacketId();
    const varHeader = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
    const topicBytes = encodeString(topic);
    this.sendRaw(slot, buildPacket(0xa2, concatBytes([varHeader, topicBytes])));
  }

  private sendPublish(slot: BrokerSlot, topic: string, payload: string, retain: boolean): void {
    const topicBytes = encodeString(topic);
    const payloadBytes = encodeUtf8(payload);
    const firstByte = retain ? 0x31 : 0x30;
    this.sendRaw(slot, buildPacket(firstByte, concatBytes([topicBytes, payloadBytes])));
  }

  private startKeepalive(slot: BrokerSlot): void {
    if (slot.pingIntervalId !== null) {
      window.clearInterval(slot.pingIntervalId);
    }
    slot.pingIntervalId = window.setInterval(() => {
      if (slot.state === 'connected') {
        this.sendRaw(slot, new Uint8Array([0xc0, 0x00]));
      }
    }, 20000);
  }

  private handleIncomingBytes(slot: BrokerSlot, chunk: Uint8Array): void {
    slot.rxBuffer = concatBytes([slot.rxBuffer, chunk]);

    while (slot.rxBuffer.length >= 2) {
      const firstByte = slot.rxBuffer[0];
      let multiplier = 1;
      let remainingLength = 0;
      let pos = 1;
      let completeHeader = false;

      while (pos < slot.rxBuffer.length) {
        const encoded = slot.rxBuffer[pos++];
        remainingLength += (encoded & 0x7f) * multiplier;
        if ((encoded & 0x80) === 0) {
          completeHeader = true;
          break;
        }
        multiplier *= 128;
        if (pos > 4) {
          slot.rxBuffer = new Uint8Array(0);
          return;
        }
      }

      if (!completeHeader) return;
      const totalLen = pos + remainingLength;
      if (slot.rxBuffer.length < totalLen) return;

      const body = slot.rxBuffer.subarray(pos, totalLen);
      slot.rxBuffer = slot.rxBuffer.subarray(totalLen);
      this.handlePacket(slot, firstByte, body);
    }
  }

  private handlePacket(slot: BrokerSlot, firstByte: number, body: Uint8Array): void {
    const packetType = firstByte & 0xf0;

    if (packetType === 0x20) {
      // CONNACK
      if (body.length >= 2 && body[1] === 0x00) {
        if (slot.connectTimeoutId !== null) {
          window.clearTimeout(slot.connectTimeoutId);
          slot.connectTimeoutId = null;
        }
        slot.reconnectAttempts = 0;
        slot.state = 'connected';
        this.startKeepalive(slot);

        // Subscribe BEFORE notifying OnlineManager or flushing pending publishes
        for (const topic of this.wantedTopics) {
          this.sendSubscribe(slot, topic);
        }

        this.updateAggregateState(slot.url);

        if (this.pendingPublish.length > 0) {
          const queued = this.pendingPublish.splice(0, this.pendingPublish.length);
          for (const item of queued) {
            this.sendPublish(slot, item.topic, item.payload, item.retain);
          }
        }
      } else {
        this.scheduleSlotReconnect(slot);
      }
      return;
    }

    if (packetType === 0x30) {
      // PUBLISH
      if (body.length < 2) return;
      const topicLen = (body[0] << 8) | body[1];
      if (body.length < 2 + topicLen) return;
      const topic = decoder.decode(body.subarray(2, 2 + topicLen));
      const qos = (firstByte >> 1) & 0x03;
      const payloadOffset = 2 + topicLen + (qos > 0 ? 2 : 0);
      if (payloadOffset > body.length) return;
      const payload = decoder.decode(body.subarray(payloadOffset));
      this.onMessage(topic, payload);
    }
  }
}
