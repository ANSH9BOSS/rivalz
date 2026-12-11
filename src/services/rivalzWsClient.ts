import type { RivalzWsEvent } from '../types/rivalzCore';
import {
  RIVALZ_CORE_CONFIG,
  isDevFixturesAllowed,
} from './rivalzContractConfig';
import { rivalzApiClient } from './rivalzApiClient';

export type WsConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'fixture_simulated';

type WsEventListener = (event: RivalzWsEvent) => void;
type WsStateListener = (state: WsConnectionState, revision: number) => void;

class RivalzWebSocketClient {
  private ws: WebSocket | null = null;
  private state: WsConnectionState = 'disconnected';
  private revision = 0;
  private readonly channelRevisions = new Map<string, number>();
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
      this.connect();
    }
  }

  private release(): void {
    this.subscriberCount = Math.max(0, this.subscriberCount - 1);
    if (this.subscriberCount === 0) {
      this.disconnect();
    }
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
          const parsed = JSON.parse(String(msg.data)) as Record<string, unknown>;
          if (!parsed || typeof parsed.type !== 'string') return;

          if (parsed.type === 'WELCOME') {
            const revs =
              parsed.revisions && typeof parsed.revisions === 'object'
                ? (parsed.revisions as Record<string, unknown>)
                : {};
            let maxRev = this.revision;
            for (const [channel, val] of Object.entries(revs)) {
              if (typeof val === 'number' && Number.isFinite(val)) {
                this.channelRevisions.set(channel, val);
                if (val > maxRev) maxRev = val;
              }
            }
            this.revision = maxRev;
            this.setState('connected');
            this.emit(parsed as unknown as RivalzWsEvent);
            return;
          }

          if (typeof parsed.revision === 'number' && Number.isFinite(parsed.revision)) {
            if (this.revision > 0 && parsed.revision > this.revision + 1) {
              const expected = this.revision + 1;
              this.revision = parsed.revision;
              rivalzApiClient.invalidateCache();
              this.emit({
                type: 'revision_gap',
                revision: parsed.revision,
                expectedRevision: expected,
              });
            } else if (parsed.revision <= this.revision && parsed.type !== 'hello') {
              return;
            } else {
              this.revision = parsed.revision;
            }
          }

          this.emit(parsed as unknown as RivalzWsEvent);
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
    this.reconnectAttempts += 1;
    this.setState('reconnecting');
    const delayMs = Math.min(
      30_000,
      1000 * Math.pow(2, Math.min(5, this.reconnectAttempts - 1)),
    );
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
