import { EventEmitter } from 'events';
import type { Response } from 'express';
import type { RealtimeTelemetryEvent } from '../../types/index.js';

/**
 * Distributed Real-Time Telemetry Event Bus
 *
 * Facilitates asynchronous broadcasting of worker state transitions (scheduled,
 * processing, completed, rate-limited, retried, failed) directly to connected
 * web browser clients over lightweight Server-Sent Events (SSE).
 *
 * Benefits over WebSockets for Job Telemetry:
 * 1. Unidirectional Efficiency: Job progress only flows server -> client.
 * 2. Transparent Proxies & HTTP/2: Seamless traversal through corporate firewalls and edge CDNs.
 * 3. Native Reconnection: Built-in EventSource browser protocol handles reconnects.
 */
class OutreachTelemetryEventBus extends EventEmitter {
  /** Map of active SSE client connections indexed by User ID for tenant privacy */
  private activeClientStreams: Map<string, Set<Response>> = new Map();

  constructor() {
    super();
    // Allow up to 500 concurrent internal listeners without Node memory leak warnings
    this.setMaxListeners(500);
  }

  /**
   * Registers a client's HTTP response stream for real-time SSE updates.
   *
   * @param userId Authenticated user account identifier
   * @param clientResponse Express response object held open for SSE
   * @returns Unsubscribe closure to clean up on client disconnect
   */
  public registerClientStream(userId: string, clientResponse: Response): () => void {
    if (!this.activeClientStreams.has(userId)) {
      this.activeClientStreams.set(userId, new Set());
    }
    this.activeClientStreams.get(userId)!.add(clientResponse);

    return () => {
      const userConnections = this.activeClientStreams.get(userId);
      if (userConnections) {
        userConnections.delete(clientResponse);
        if (userConnections.size === 0) {
          this.activeClientStreams.delete(userId);
        }
      }
    };
  }

  /**
   * Broadcasts a telemetry event to connected clients and local event handlers.
   *
   * @param event Structured real-time event descriptor
   */
  public broadcastTelemetry(event: RealtimeTelemetryEvent): void {
    // 1. Emit internal event for server-side observers
    this.emit('telemetry', event);

    const formattedSsePayload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

    // 2. User-isolated transmission (Tenant Privacy)
    if (event.userId && this.activeClientStreams.has(event.userId)) {
      const targetConnections = this.activeClientStreams.get(event.userId)!;
      for (const connection of targetConnections) {
        try {
          connection.write(formattedSsePayload);
        } catch (streamWriteError) {
          console.error('[ERROR] [TelemetryBus] Error writing to client stream:', streamWriteError);
        }
      }
      return;
    }

    // 3. Fallback broadcast if no specific user ID was targeted
    for (const [, connections] of this.activeClientStreams) {
      for (const connection of connections) {
        try {
          connection.write(formattedSsePayload);
        } catch {
          // Socket might have closed
        }
      }
    }
  }

  /**
   * Emits a periodic keep-alive comment to prevent intermediate NAT/Proxies from timing out idle sockets.
   */
  public dispatchHeartbeatPing(): void {
    const pingComment = `: ping ${new Date().toISOString()}\n\n`;
    for (const [, connections] of this.activeClientStreams) {
      for (const connection of connections) {
        try {
          connection.write(pingComment);
        } catch {
          // Silently discard broken pipes; cleanup handled on close event
        }
      }
    }
  }

  /**
   * Returns current active SSE socket count for system diagnostics.
   */
  public getActiveClientCount(): number {
    let totalConnections = 0;
    for (const [, connections] of this.activeClientStreams) {
      totalConnections += connections.size;
    }
    return totalConnections;
  }
}

export const telemetryEventBus = new OutreachTelemetryEventBus();

// Heartbeat ticker: sends comment every 20 seconds
setInterval(() => {
  telemetryEventBus.dispatchHeartbeatPing();
}, 20000);

export default telemetryEventBus;
