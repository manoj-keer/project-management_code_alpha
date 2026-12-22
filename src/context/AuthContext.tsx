import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import { signInWithGoogleForIdToken } from '../lib/firebase';
import type { AuthCapabilities, AuthUser, WorkspaceSummary } from '../types';

interface SignupPayload {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}

interface SignupResponse {
  user: AuthUser;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  verification: {
    emailSent: boolean;
    emailProviderConfigured: boolean;
    message?: string;
  };
}

interface AuthMeResponse {
  authenticated: boolean;
  user: AuthUser | null;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  capabilities: AuthCapabilities;
}

interface AuthContextValue {
  user: AuthUser | null;
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary | null;
  capabilities: AuthCapabilities;
  loading: boolean;
  refreshSession: () => Promise<void>;
  signup: (payload: SignupPayload) => Promise<SignupResponse>;
  login: (payload: { email: string; password: string; rememberMe: boolean }) => Promise<AuthUser>;
  loginWithGoogle: () => Promise<AuthUser>;
  logout: () => Promise<void>;
  createWorkspace: (payload: { name: string; description?: string | null }) => Promise<WorkspaceSummary>;
  switchWorkspace: (workspaceId: string) => Promise<WorkspaceSummary>;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  setActiveWorkspace: React.Dispatch<React.SetStateAction<WorkspaceSummary | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEFAULT_CAPABILITIES: AuthCapabilities = {
  emailDeliveryConfigured: false,
  avatarUploadConfigured: false,
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceSummary | null>(null);
  const [capabilities, setCapabilities] = useState<AuthCapabilities>(DEFAULT_CAPABILITIES);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiFetch<AuthMeResponse>('/api/auth/me');
      setUser(data.user);
      setWorkspaces(data.workspaces);
      setActiveWorkspace(data.activeWorkspace);
      setCapabilities(data.capabilities ?? DEFAULT_CAPABILITIES);
    } catch {
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspace(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const signup = useCallback(async (payload: SignupPayload) => {
    const res = await apiFetch<SignupResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setUser(res.user);
    setWorkspaces(res.workspaces);
    setActiveWorkspace(res.activeWorkspace);
    return res;
  }, []);

  const login = useCallback(
    async (payload: { email: string; password: string; rememberMe: boolean }) => {
      const res = await apiFetch<{
        user: AuthUser;
        workspaces: WorkspaceSummary[];
        activeWorkspace: WorkspaceSummary | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setUser(res.user);
      setWorkspaces(res.workspaces);
      setActiveWorkspace(res.activeWorkspace);
      return res.user;
    },
    [],
  );

  const loginWithGoogle = useCallback(async () => {
    const idToken = await signInWithGoogleForIdToken();
    const res = await apiFetch<{
      user: AuthUser;
      workspaces: WorkspaceSummary[];
      activeWorkspace: WorkspaceSummary | null;
    }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken, rememberMe: true }),
    });
    setUser(res.user);
    setWorkspaces(res.workspaces);
    setActiveWorkspace(res.activeWorkspace);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspace(null);
  }, []);

  const createWorkspace = useCallback(
    async (payload: { name: string; description?: string | null }) => {
      const res = await apiFetch<{ workspace: WorkspaceSummary }>('/api/workspaces', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setWorkspaces((prev) => [res.workspace, ...prev]);
      setActiveWorkspace(res.workspace);
      setUser((prev) => (prev ? { ...prev, activeWorkspaceId: res.workspace.id } : prev));
      return res.workspace;
    },
    [],
  );

  const switchWorkspace = useCallback(async (workspaceId: string) => {
    const res = await apiFetch<{ activeWorkspace: WorkspaceSummary }>(
      `/api/workspaces/${workspaceId}/switch`,
      { method: 'POST' },
    );
    setActiveWorkspace(res.activeWorkspace);
    setUser((prev) => (prev ? { ...prev, activeWorkspaceId: res.activeWorkspace.id } : prev));
    return res.activeWorkspace;
  }, []);

  const value = useMemo(
    () => ({
      user,
      workspaces,
      activeWorkspace,
      capabilities,
      loading,
      refreshSession,
      signup,
      login,
      loginWithGoogle,
      logout,
      createWorkspace,
      switchWorkspace,
      setUser,
      setActiveWorkspace,
    }),
    [
      user,
      workspaces,
      activeWorkspace,
      capabilities,
      loading,
      refreshSession,
      signup,
      login,
      loginWithGoogle,
      logout,
      createWorkspace,
      switchWorkspace,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
