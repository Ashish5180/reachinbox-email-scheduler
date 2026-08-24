'use client';

/**
 * Navbar -- Fixed top navigation bar.
 *
 * Left: "ReachInbox" wordmark
 * Right: SSE connection status dot, user name, avatar, logout button.
 */

import { useAuth } from '@/hooks/use-auth';
import { LogOut, Radio } from 'lucide-react';
import type { SSEConnectionStatus } from '@/hooks/use-sse';

interface NavbarProps {
  connectionStatus?: SSEConnectionStatus;
}

const CONNECTION_DOT_STYLES: Record<SSEConnectionStatus, string> = {
  connected: 'bg-emerald-500',
  connecting: 'bg-amber-400 animate-pulse',
  disconnected: 'bg-slate-300',
  error: 'bg-rose-500',
};

const CONNECTION_LABELS: Record<SSEConnectionStatus, string> = {
  connected: 'Live',
  connecting: 'Connecting',
  disconnected: 'Offline',
  error: 'Error',
};

export default function Navbar({ connectionStatus = 'disconnected' }: NavbarProps) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
        {/* Wordmark */}
        <div className="flex items-center gap-2">
          <span className="text-lg font-semibold text-slate-900 tracking-tight">
            ReachInbox
          </span>
          <span className="text-xs font-medium text-slate-400 hidden sm:inline">
            Scheduler
          </span>
        </div>

        {/* Right Section */}
        <div className="flex items-center gap-4">
          {/* SSE Connection Status */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Radio className="h-3.5 w-3.5" />
            <span
              className={`h-2 w-2 rounded-full ${CONNECTION_DOT_STYLES[connectionStatus]}`}
            />
            <span className="hidden sm:inline font-medium">
              {CONNECTION_LABELS[connectionStatus]}
            </span>
          </div>

          {/* User Info */}
          {user && (
            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name || 'User'}
                  className="h-7 w-7 rounded-full object-cover"
                />
              ) : (
                <div className="h-7 w-7 rounded-full bg-indigo-100 flex items-center justify-center text-xs font-semibold text-indigo-600">
                  {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <span className="text-sm font-medium text-slate-700 hidden sm:inline">
                {user.name || user.email}
              </span>
              <button
                onClick={logout}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Log out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
