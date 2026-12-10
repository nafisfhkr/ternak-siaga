"use client";

import type { StaffUser } from "./types";

const STAFF_TOKEN_KEY = "ts_staff_token";
const STAFF_USER_KEY = "ts_staff_user";
const PETERNAK_TOKEN_KEY = "ts_peternak_token";
const PETERNAK_GROUP_KEY = "ts_peternak_group";

export interface PeternakGroupMeta {
  id: number;
  group_code: string;
  name: string;
}

export function getStaffToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(STAFF_TOKEN_KEY);
}

export function getStaffUser(): StaffUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(STAFF_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StaffUser;
  } catch {
    return null;
  }
}

export function saveStaffSession(token: string, user: StaffUser): void {
  if (typeof window === "undefined") return;
  clearPeternakSession();
  window.sessionStorage.setItem(STAFF_TOKEN_KEY, token);
  window.sessionStorage.setItem(STAFF_USER_KEY, JSON.stringify(user));
}

export function clearStaffSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(STAFF_TOKEN_KEY);
  window.sessionStorage.removeItem(STAFF_USER_KEY);
}

export function getPeternakToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(PETERNAK_TOKEN_KEY);
}

export function getPeternakGroupMeta(): PeternakGroupMeta | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(PETERNAK_GROUP_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PeternakGroupMeta;
  } catch {
    return null;
  }
}

export function savePeternakSession(
  token: string,
  group: PeternakGroupMeta
): void {
  if (typeof window === "undefined") return;
  clearStaffSession();
  window.sessionStorage.setItem(PETERNAK_TOKEN_KEY, token);
  window.sessionStorage.setItem(PETERNAK_GROUP_KEY, JSON.stringify(group));
}

export function clearPeternakSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(PETERNAK_TOKEN_KEY);
  window.sessionStorage.removeItem(PETERNAK_GROUP_KEY);
}
