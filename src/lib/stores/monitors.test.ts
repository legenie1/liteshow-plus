import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

import { pickMonitor } from "./monitors";
import type { MonitorInfo } from "$lib/types";

const screen = (id: string, isPrimary = false): MonitorInfo => ({
  id,
  name: id,
  width: 1920,
  height: 1080,
  x: 0,
  y: 0,
  isPrimary,
});

describe("pickMonitor", () => {
  const laptop = screen("a", true);

  it("takes a newly plugged external screen", () => {
    expect(pickMonitor([laptop, screen("b")], "a", "a")?.id).toBe("b");
  });

  it("keeps the external screen in use over another", () => {
    const found = [laptop, screen("b"), screen("c")];
    expect(pickMonitor(found, "c", "b")?.id).toBe("c");
  });

  it("finds nothing once the chosen external screen is gone", () => {
    expect(pickMonitor([laptop], "b", "b")).toBeNull();
  });

  it("keeps the primary screen when it was chosen", () => {
    expect(pickMonitor([laptop], null, "a")?.id).toBe("a");
  });
});
