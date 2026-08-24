'use client';

/**
 * Root Client Providers
 *
 * Wraps the client application tree with AuthProvider.
 */

import React from 'react';
import { AuthProvider } from '@/hooks/use-auth';

export default function Providers({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
