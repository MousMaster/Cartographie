// ─── EventBus ─────────────────────────────────────────────────────────────────
// Thin wrapper around mitt.
// Provides typed on/off/emit + returns unsubscribe functions from on().
// No module should hold a direct reference to this class; access via CoreAPI.events.

import mitt, { type Emitter, type EventType } from 'mitt';
import type { EventHandler } from './types/Events';

type AnyEvents = Record<EventType, unknown>;

export class EventBus {
  private readonly emitter: Emitter<AnyEvents> = mitt<AnyEvents>();

  emit(event: string, payload?: unknown): void {
    this.emitter.emit(event, payload);
  }

  /** Subscribes to an event. Returns an unsubscribe function. */
  on<T = unknown>(event: string, handler: EventHandler<T>): () => void {
    const h = handler as EventHandler<unknown>;
    this.emitter.on(event, h);
    return () => this.emitter.off(event, h);
  }

  off<T = unknown>(event: string, handler: EventHandler<T>): void {
    this.emitter.off(event, handler as EventHandler<unknown>);
  }

  /** Remove all listeners (called on CoreEngine.destroy) */
  clear(): void {
    this.emitter.all.clear();
  }
}
