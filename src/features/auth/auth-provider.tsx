"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, tokens } from "@/lib/api";
import type { SessionUser } from "@/lib/types";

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

/** Returned by the first step of sign-in and sign-up: a code has been emailed, and this id identifies it. */
export interface Challenge {
  challenge_id: string;
  email: string;
  expires_in: number;
  resend_in: number;
}

export type ChallengeKind = "login" | "register";

const CHALLENGE_PATHS: Record<ChallengeKind, string> = {
  login: "/auth/login",
  register: "/auth/register-organization",
};

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  /** Step 1: check credentials; the one-time code is emailed. */
  login: (email: string, password: string) => Promise<Challenge>;
  /** Step 1: validate the sign-up; the one-time code is emailed and nothing is created yet. */
  registerOrganization: (input: RegisterInput) => Promise<Challenge>;
  /** Step 2: confirm the emailed code and start the session. */
  verifyCode: (kind: ChallengeKind, challengeId: string, otp: string) => Promise<void>;
  resendCode: (kind: ChallengeKind, challengeId: string) => Promise<Challenge>;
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
      login: (email, password) => api.post<Challenge>("/auth/login/", { email, password }),
      registerOrganization: (input) => api.post<Challenge>("/auth/register-organization/", input),
      verifyCode: async (kind, challengeId, otp) =>
        finish(await api.post<AuthResponse>(`${CHALLENGE_PATHS[kind]}/verify/`, { challenge_id: challengeId, otp })),
      resendCode: (kind, challengeId) =>
        api.post<Challenge>(`${CHALLENGE_PATHS[kind]}/resend/`, { challenge_id: challengeId }),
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
