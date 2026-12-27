import { get, writable } from "svelte/store";
import { invoke } from "@tauri-apps/api/core";
import type { MonitorInfo } from "$lib/types";

const STORAGE_KEY = "liteshow.selectedMonitorId";

export const monitors = writable<MonitorInfo[]>([]);
export const selectedMonitorId = writable<string | null>(null);

export async function loadMonitors(): Promise<MonitorInfo[]> {
  const found = await invoke<MonitorInfo[]>("list_monitors");
  monitors.set(found);
  return found;
}

export async function selectMonitor(id: string): Promise<void> {
  await invoke("open_projection_window", { monitorId: id });
  selectedMonitorId.set(id);
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // localStorage can throw in a locked-down webview profile — losing the
    // remembered monitor across restarts is an acceptable degradation.
  }
}

/**
 * The screen to project on: an external one first (the one in use, then the
 * remembered one, then any), else the primary only if it was chosen before.
 */
export function pickMonitor(
  found: MonitorInfo[],
  current: string | null,
  remembered: string | null,
): MonitorInfo | null {
  const known = [current, remembered]
    .map((id) => found.find((monitor) => monitor.id === id))
    .filter((monitor) => monitor !== undefined);
  return (
    known.find((monitor) => !monitor.isPrimary) ??
    found.find((monitor) => !monitor.isPrimary) ??
    known[0] ??
    null
  );
}

/**
 * Reads the screens again and puts the projection back on one, for a cable
 * plugged (or pulled) while the app runs. With nowhere to project, the window is
 * hidden: Windows would otherwise leave it over the operator's screen.
 */
export async function syncMonitors(): Promise<void> {
  const target = pickMonitor(
    await loadMonitors(),
    get(selectedMonitorId),
    getRememberedMonitorId(),
  );
  if (target) {
    await selectMonitor(target.id);
    return;
  }
  selectedMonitorId.set(null);
  await invoke("hide_projection_window");
}

export function getRememberedMonitorId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
