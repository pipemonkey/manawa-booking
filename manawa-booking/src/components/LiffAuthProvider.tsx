"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export interface AdminSession {
  lineUserId: string;
  displayName: string;
  role: string;
  isDevBypass: boolean;
}

type AuthStatus = "loading" | "ready" | "unauthorized" | "error";

interface LiffAuthContextValue {
  status: AuthStatus;
  admin: AdminSession | null;
  bankAccountInfo: string;
  idToken: string | null;
  unauthorizedLineUserId: string | null;
  errorMessage: string | null;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  retryAuth: () => void;
}

const LiffAuthContext = createContext<LiffAuthContextValue | null>(null);

export function LiffAuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [bankAccountInfo, setBankAccountInfo] = useState<string>("");
  const [idToken, setIdToken] = useState<string | null>(null);
  const [unauthorizedLineUserId, setUnauthorizedLineUserId] = useState<
    string | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const verifyWithBackend = useCallback(async (token: string | null) => {
    const headers = new Headers();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const res = await fetch("/api/auth/me", { headers });
    const data = (await res.json()) as {
      admin?: AdminSession;
      bankAccountInfo?: string;
      error?: string;
      lineUserId?: string;
    };

    if (res.ok && data.admin) {
      setAdmin(data.admin);
      setBankAccountInfo(data.bankAccountInfo ?? "");
      setStatus("ready");
      setErrorMessage(null);
      setUnauthorizedLineUserId(null);
      return;
    }

    if (res.status === 403) {
      setUnauthorizedLineUserId(data.lineUserId ?? null);
      setErrorMessage(data.error ?? "บัญชีนี้ยังไม่มีสิทธิ์ผู้ดูแลระบบ");
      setStatus("unauthorized");
      return;
    }

    setErrorMessage(data.error ?? "ไม่สามารถยืนยันตัวตนได้");
    setStatus("error");
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setStatus("loading");
      setErrorMessage(null);

      const liffId = process.env.NEXT_PUBLIC_LIFF_ID?.trim();
      if (!liffId) {
        try {
          if (!cancelled) {
            setIdToken(null);
            await verifyWithBackend(null);
          }
        } catch (err) {
          if (!cancelled) {
            setErrorMessage(
              err instanceof Error ? err.message : "Failed to verify session",
            );
            setStatus("error");
          }
        }
        return;
      }

      try {
        const liffModule = await import("@line/liff");
        const liff = liffModule.default;
        await liff.init({ liffId });

        if (!liff.isLoggedIn()) {
          liff.login({ redirectUri: window.location.href });
          return;
        }

        const token = liff.getIDToken();
        if (!cancelled) {
          setIdToken(token);
          await verifyWithBackend(token);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "ไม่สามารถเชื่อมต่อ LINE LIFF ได้",
          );
          setStatus("error");
        }
      }
    }

    void init();

    return () => {
      cancelled = true;
    };
  }, [attempt, verifyWithBackend]);

  const apiFetch = useCallback(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (idToken) {
        headers.set("Authorization", `Bearer ${idToken}`);
      }
      if (init?.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      return fetch(input, { ...init, headers });
    },
    [idToken],
  );

  const retryAuth = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<LiffAuthContextValue>(
    () => ({
      status,
      admin,
      bankAccountInfo,
      idToken,
      unauthorizedLineUserId,
      errorMessage,
      apiFetch,
      retryAuth,
    }),
    [
      status,
      admin,
      bankAccountInfo,
      idToken,
      unauthorizedLineUserId,
      errorMessage,
      apiFetch,
      retryAuth,
    ],
  );

  return (
    <LiffAuthContext.Provider value={value}>
      {children}
    </LiffAuthContext.Provider>
  );
}

export function useLiffAuth(): LiffAuthContextValue {
  const ctx = useContext(LiffAuthContext);
  if (!ctx) {
    throw new Error("useLiffAuth must be used inside LiffAuthProvider");
  }
  return ctx;
}
