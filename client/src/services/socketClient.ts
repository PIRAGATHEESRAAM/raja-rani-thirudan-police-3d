import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@raja-rani/shared';

export type GameSocketClient = Socket<ServerToClientEvents, ClientToServerEvents>;

const SERVER_URL_STORAGE_KEY = 'raja_rani_server_url';

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Default raw LAN IPs / localhost to http:// and public hostnames to https://
  if (/^(\d{1,3}\.){3}\d{1,3}(:\d+)?$|^localhost(:\d+)?$/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

export function getDefaultServerUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  return configured ? normalizeServerUrl(configured) : '';
}

export function getActiveServerUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(SERVER_URL_STORAGE_KEY);
      if (saved && saved.trim().length > 0) {
        return normalizeServerUrl(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return getDefaultServerUrl();
}

export function saveServerUrl(rawUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = normalizeServerUrl(rawUrl);
    if (normalized) {
      window.localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

function resolveServerUrl(): string | undefined {
  const active = getActiveServerUrl();
  // Returning undefined connects through the Vite /socket.io proxy in browser dev mode.
  return active.length > 0 ? active : undefined;
}

let socketInstance: GameSocketClient | null = null;

export function getSocket(): GameSocketClient {
  if (!socketInstance) {
    socketInstance = io(resolveServerUrl(), {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 4000,
      // Generous timeout handles cloud free-tier cold start and mobile data latency
      timeout: 25000,
    });
  }
  return socketInstance;
}
