/**
 * Session as an external store: one subscription for the whole app, so the
 * "role lookup ran twice per page load" bug from ForeverShared cannot recur.
 */
import type { Session } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { setObservedUser } from "@/lib/observability";
import { getSession, onSessionChange } from "./api";

type State = { status: "loading" } | { status: "ready"; session: Session | null };

let state: State = { status: "loading" };
const listeners = new Set<() => void>();
let started = false;

function set(next: State) {
  state = next;
  if (next.status === "ready") setObservedUser(next.session?.user.id ?? null);
  listeners.forEach((l) => l());
}

function start() {
  if (started) return;
  started = true;
  void getSession().then((session) => set({ status: "ready", session }));
  onSessionChange((session) => set({ status: "ready", session }));
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): State {
  return useSyncExternalStore(subscribe, () => state);
}
