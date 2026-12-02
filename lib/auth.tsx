"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, tokens } from "./api";
import type { SessionUser } from "./types";

interface AuthResponse {
  access: string;
  refresh: string;
  user: SessionUser;
}

export interface RegisterInput {
  organization_name: string;
  industry: string;
  full_name: string;
  email: string;
  password: string;
}

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  registerOrganization: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  reload: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!tokens.access) {
      setUser(null);
      return;
    }
    try {
      setUser(await api.get<SessionUser>("/auth/me/"));
    } catch {
      tokens.clear();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    Promise.resolve()
      .then(reload)
      .finally(() => setLoading(false));
  }, [reload]);

  const finish = (res: AuthResponse) => {
    tokens.set(res.access, res.refresh);
    setUser(res.user);
  };

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      reload,
      login: async (email, password) =>
        finish(await api.post<AuthResponse>("/auth/login/", { email, password })),
      registerOrganization: async (input) =>
        finish(await api.post<AuthResponse>("/auth/register-organization/", input)),
      logout: () => {
        tokens.clear();
        setUser(null);
      },
    }),
    [user, loading, reload],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
