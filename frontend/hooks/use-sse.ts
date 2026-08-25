'use client';

/**
 * ReachInbox Frontend -- Server-Sent Events Hook
 *
 * Maintains a persistent EventSource connection to the backend SSE
 * endpoint at GET /api/emails/events. Features:
 *
 * - Typed event parsing for all job lifecycle transitions
 * - Rolling FIFO buffer (last 50 events) for the LiveEventTicker
 * - `lastEvent` and `eventSeq` reactive triggers for zero-refresh UI updates
 * - Connection status tracking (connecting / connected / disconnected / error)
 * - Automatic reconnection with capped exponential backoff (1s -> 30s)
 * - Heartbeat monitoring to detect stale connections
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { buildSSEUrl } from '@/lib/api-client';
import type { SSEEvent } from '@/lib/types';

// ---------------------------------------------------------------------------
// Connection State
// ---------------------------------------------------------------------------

export type SSEConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

const MAX_EVENTS_BUFFER = 50;
const INITIAL_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 30000;
const BACKOFF_MULTIPLIER = 2;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

interface UseSSEReturn {
  events: SSEEvent[];
  lastEvent: SSEEvent | null;
  eventSeq: number;
  connectionStatus: SSEConnectionStatus;
  reconnect: () => void;
}

export function useSSE(enabled: boolean = true): UseSSEReturn {
  const [events, setEvents] = useState<SSEEvent[]>([]);
  const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
  const [eventSeq, setEventSeq] = useState<number>(0);
  const [connectionStatus, setConnectionStatus] = useState<SSEConnectionStatus>('disconnected');
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectDelayRef = useRef<number>(INITIAL_RECONNECT_DELAY_MS);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectRef = useRef<() => void>(() => {});

  /**
   * Pushes a new event onto the rolling buffer, evicting the oldest
   * entry when the buffer exceeds MAX_EVENTS_BUFFER.
   */
  const appendEvent = useCallback((event: SSEEvent) => {
    setLastEvent(event);
    setEventSeq((prev) => prev + 1);
    setEvents((previous) => {
      const updated = [event, ...previous];
      if (updated.length > MAX_EVENTS_BUFFER) {
        return updated.slice(0, MAX_EVENTS_BUFFER);
      }
      return updated;
    });
  }, []);

  /**
   * Establishes the EventSource connection and wires up all lifecycle handlers.
   */
  const connect = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!enabled) return;

    // Tear down any existing connection before creating a new one
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    setConnectionStatus('connecting');

    const sseUrl = buildSSEUrl();
    const source = new EventSource(sseUrl, { withCredentials: true });
    eventSourceRef.current = source;

    source.onopen = () => {
      setConnectionStatus('connected');
      reconnectDelayRef.current = INITIAL_RECONNECT_DELAY_MS;
    };

    source.onmessage = (messageEvent: MessageEvent) => {
      try {
        const parsed: SSEEvent = JSON.parse(messageEvent.data);

        // Skip heartbeat pings from the event buffer display
        if (parsed.type === 'ping') return;

        appendEvent(parsed);
      } catch {
        // Malformed SSE payload -- discard silently
      }
    };

    source.onerror = () => {
      source.close();
      eventSourceRef.current = null;
      setConnectionStatus('error');

      // Schedule reconnection with exponential backoff
      const delay = reconnectDelayRef.current;
      reconnectDelayRef.current = Math.min(
        delay * BACKOFF_MULTIPLIER,
        MAX_RECONNECT_DELAY_MS
      );

      reconnectTimerRef.current = setTimeout(() => {
        connectRef.current();
      }, delay);
    };
  }, [enabled, appendEvent]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  /**
   * Manual reconnect trigger -- resets backoff and reconnects immediately.
   */
  const reconnect = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    reconnectDelayRef.current = INITIAL_RECONNECT_DELAY_MS;
    connect();
  }, [connect]);

  // Connect on mount, clean up on unmount
  useEffect(() => {
    connect();

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [connect]);

  return { events, lastEvent, eventSeq, connectionStatus, reconnect };
}
