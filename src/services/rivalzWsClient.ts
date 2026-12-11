import type { RivalzWsEvent } from '../types/rivalzCore';
import {
  RIVALZ_CORE_CONFIG,
  isDevFixturesAllowed,
} from './rivalzContractConfig';
import { rivalzApiClient } from './rivalzApiClient';
import { validateWsEvent } from './rivalzValidators';

export type WsConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'fixture_simulated';

type WsEventListener = (event: RivalzWsEvent) => void;
type WsStateListener = (state: WsConnectionState, revision: number) => void;

const MAX_RECONNECT_ATTEMPTS = 12;
const MAX_SEEN_EVENT_KEYS = 500;

function isSafeWsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'wss:') return true;
    const isLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    return isLocal && parsed.protocol === 'ws:';
  } catch {
    return false;
  }
}

class RivalzWebSocketClient {
  private ws: WebSocket | null = null;
  private state: WsConnectionState = 'disconnected';
  private revision = 0;
  private readonly channelRevisions = new Map<string, number>();
  private readonly seenEventKeys = new Set<string>();
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private subscriberCount = 0;
  private readonly eventListeners = new Set<WsEventListener>();
  private readonly stateListeners = new Set<WsStateListener>();

  public getState(): { state: WsConnectionState; revision: number } {
    return { state: this.state, revision: this.revision };
  }

  public subscribeEvents(listener: WsEventListener): () => void {
    this.eventListeners.add(listener);
    this.retain();
    return () => {
      this.eventListeners.delete(listener);
      this.release();
    };
  }

  public subscribeState(listener: WsStateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state, this.revision);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private setState(next: WsConnectionState): void {
    this.state = next;
    this.stateListeners.forEach((l) => l(next, this.revision));
  }

  private retain(): void {
    this.subscriberCount += 1;
    if (this.subscriberCount === 1) {
      this.reconnectAttempts = 0;
      this.connect();
    }
  }

  private release(): void {
    this.subscriberCount = Math.max(0, this.subscriberCount - 1);
    if (this.subscriberCount === 0) {
      this.disconnect();
    }
  }

  private markAndCheckDuplicate(event: RivalzWsEvent): boolean {
    if (event.type === 'WELCOME' || event.type === 'hello') return false;
    const rev = typeof event.revision === 'number' ? event.revision : 0;
    let entityPart = '';
    if ('payload' in event && event.payload && typeof event.payload === 'object') {
      const p = event.payload as Record<string, unknown>;
      entityPart = String(p.uuid ?? p.teamId ?? p.id ?? p.serverId ?? '');
    }
    const key = `${event.type}:${rev}:${entityPart}`;
    if (this.seenEventKeys.has(key)) {
      return true;
    }
    this.seenEventKeys.add(key);
    if (this.seenEventKeys.size > MAX_SEEN_EVENT_KEYS) {
      const oldest = this.seenEventKeys.values().next().value;
      if (oldest !== undefined) {
        this.seenEventKeys.delete(oldest);
      }
    }
    return false;
  }

  public connect(): void {
    if (isDevFixturesAllowed()) {
      this.revision = Math.max(this.revision, rivalzApiClient.getLastRevision(), 100);
      this.setState('fixture_simulated');
      return;
    }

    if (
      typeof window === 'undefined' ||
      typeof WebSocket === 'undefined' ||
      !isSafeWsUrl(RIVALZ_CORE_CONFIG.wsUrl) ||
      this.ws?.readyState === WebSocket.OPEN ||
      this.ws?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }

    this.clearReconnectTimer();
    this.setState(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    try {
      const socket = new WebSocket(RIVALZ_CORE_CONFIG.wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.setState('connected');
      };

      socket.onmessage = (msg) => {
        try {
          if (typeof msg.data !== 'string' || msg.data.length > 65_536) return;
          const parsed: unknown = JSON.parse(msg.data);
          const validated = validateWsEvent(parsed);
          if (!validated) return;

          if (validated.type === 'WELCOME') {
            let maxRev = this.revision;
            for (const [channel, val] of Object.entries(validated.revisions ?? {})) {
              if (typeof val === 'number' && Number.isFinite(val)) {
                this.channelRevisions.set(channel, val);
                if (val > maxRev) maxRev = val;
              }
            }
            this.revision = maxRev;
            this.setState('connected');
            this.emit(validated);
            return;
          }

          if (typeof validated.revision === 'number' && Number.isFinite(validated.revision)) {
            if (this.revision > 0 && validated.revision > this.revision + 1) {
              const expected = this.revision + 1;
              this.revision = validated.revision;
              rivalzApiClient.invalidateCache();
              this.emit({
                type: 'revision_gap',
                revision: validated.revision,
                expectedRevision: expected,
              });
            } else if (validated.revision <= this.revision && validated.type !== 'hello') {
              return;
            } else {
              this.revision = validated.revision;
            }
          }

          if (this.markAndCheckDuplicate(validated)) return;
          this.emit(validated);
        } catch {
          // Ignore malformed WS payloads
        }
      };

      socket.onclose = () => {
        this.ws = null;
        if (this.subscriberCount > 0) {
          this.scheduleReconnect();
        } else {
          this.setState('disconnected');
        }
      };

      socket.onerror = () => {
        // Error handler triggers onclose backoff
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.subscriberCount === 0 || isDevFixturesAllowed()) return;
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.setState('disconnected');
      return;
    }
    this.reconnectAttempts += 1;
    this.setState('reconnecting');
    const baseDelay = 1000 * Math.pow(2, Math.min(5, this.reconnectAttempts - 1));
    const jitter = Math.floor(Math.random() * 450);
    const delayMs = Math.min(30_000, baseDelay + jitter);
    this.clearReconnectTimer();
    this.reconnectTimer = window.setTimeout(() => {
      if (this.subscriberCount > 0) {
        this.connect();
      }
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  public disconnect(): void {
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.setState('disconnected');
  }

  private emit(event: RivalzWsEvent): void {
    this.eventListeners.forEach((l) => l(event));
  }

  public emitDevFixtureEvent(event: RivalzWsEvent): void {
    if (!isDevFixturesAllowed()) return;
    const rev = typeof event.revision === 'number' ? event.revision : 0;
    this.revision = Math.max(this.revision + 1, rev);
    this.emit({ ...event, revision: this.revision } as RivalzWsEvent);
  }
}

export const rivalzWsClient = new RivalzWebSocketClient();
