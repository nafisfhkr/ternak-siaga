"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiClientError, getHealth, getStaffMe } from "./api";
import {
  clearStaffSession,
  getStaffToken,
  getStaffUser,
  saveStaffSession,
} from "./session";
import type { HealthResponse, StaffUser } from "./types";

export interface StaffAuthState {
  ready: boolean;
  token: string | null;
  user: StaffUser | null;
  health: HealthResponse | null;
  healthError: boolean;
  logout: () => void;
}

export function useStaffAuth(): StaffAuthState {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<StaffUser | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    let active = true;
    const savedToken = getStaffToken();
    const savedUser = getStaffUser();

    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(savedUser);
    }

    getHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealthError(true);
      });

    if (savedToken) {
      getStaffMe(savedToken)
        .then((me) => {
          if (!active) return;
          setUser(me);
          saveStaffSession(savedToken, me);
        })
        .catch((err) => {
          if (!active) return;
          if (
            err instanceof ApiClientError &&
            (err.status === 401 || err.status === 403)
          ) {
            clearStaffSession();
            setToken(null);
            setUser(null);
          } else {
            setHealthError(true);
          }
        })
        .finally(() => {
          if (active) setReady(true);
        });
    } else {
      setReady(true);
    }

    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(() => {
    clearStaffSession();
    setToken(null);
    setUser(null);
  }, []);

  return { ready, token, user, health, healthError, logout };
}
