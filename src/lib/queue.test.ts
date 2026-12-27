import { describe, expect, it } from "vitest";
import {
  addItem,
  moveItem,
  moveItemTo,
  parseQueue,
  removeItem,
  snippet,
  updateItem,
  type QueueItem,
  swapItem,
} from "./queue";
import type { PrayerPoint } from "./types";

const point = (text: string, verse = "v"): PrayerPoint => ({
  number: "",
  text,
  reference: "",
  verse,
});

const items = (...ids: string[]): QueueItem[] =>
  ids.map((id) => ({ id, passage: point(id) }));

describe("addItem", () => {
  it("appends at the end", () => {
    const queue = addItem(items("a"), point("b"), "2");
    expect(queue.map((i) => i.id)).toEqual(["a", "2"]);
  });

  it("ignores a slide that is already queued", () => {
    const queue = items("a");
    expect(addItem(queue, point("a"), "2")).toBe(queue);
  });

  it("queues the same reference again once its highlights differ", () => {
    const queue = addItem([], point("a", "x y"), "1");
    expect(addItem(queue, point("a", "⟦x⟧ y"), "2")).toHaveLength(2);
  });
});

describe("addItem with a chosen id", () => {
  it("queues a song once, even if its first slide changed since", () => {
    const first = addItem([], point("Song", "v1"), "song-1");
    expect(addItem(first, point("Song", "edited"), "song-1")).toBe(first);
  });
});

describe("moveItemTo", () => {
  const ids = (queue: QueueItem[]) => queue.map((i) => i.id);

  it("puts an item at the position it is dropped at", () => {
    expect(ids(moveItemTo(items("a", "b", "c", "d"), "a", 2))).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
    expect(ids(moveItemTo(items("a", "b", "c", "d"), "d", 0))).toEqual([
      "d",
      "a",
      "b",
      "c",
    ]);
  });

  it("keeps the queue for an unknown id or a drop in place", () => {
    const queue = items("a", "b");
    expect(moveItemTo(queue, "x", 0)).toBe(queue);
    expect(moveItemTo(queue, "b", 1)).toBe(queue);
    expect(ids(moveItemTo(queue, "a", 9))).toEqual(["b", "a"]);
  });
});

describe("removeItem and moveItem", () => {
  it("removes one item", () => {
    expect(removeItem(items("a", "b"), "a").map((i) => i.id)).toEqual(["b"]);
  });

  it("moves an item up and down", () => {
    expect(moveItem(items("a", "b", "c"), "b", -1).map((i) => i.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(moveItem(items("a", "b", "c"), "b", 1).map((i) => i.id)).toEqual([
      "a",
      "c",
      "b",
    ]);
  });

  it("leaves the ends where they are", () => {
    const queue = items("a", "b");
    expect(moveItem(queue, "a", -1)).toBe(queue);
    expect(moveItem(queue, "b", 1)).toBe(queue);
    expect(moveItem(queue, "zzz", 1)).toBe(queue);
  });
});

describe("updateItem", () => {
  it("replaces the slide of one item and keeps the order", () => {
    const queue = updateItem(items("a", "b"), "b", point("b", "new"));
    expect(queue.map((i) => i.id)).toEqual(["a", "b"]);
    expect(queue[1].passage.verse).toBe("new");
    expect(queue[0].passage.verse).toBe("v");
  });
});

describe("snippet", () => {
  it("drops the highlight marks and collapses the spaces", () => {
    expect(snippet(point("t", "In ⟦the beginning⟧\n\nGod"))).toBe(
      "In the beginning God",
    );
  });

  it("joins the blocks of a split slide", () => {
    const split = {
      ...point("t"),
      passages: [
        { label: "x", verse: "one" },
        { label: "y", verse: "deux" },
      ],
    };
    expect(snippet(split)).toBe("one deux");
  });
});

describe("parseQueue", () => {
  it("gives an empty queue for nothing or garbage", () => {
    expect(parseQueue(null)).toEqual([]);
    expect(parseQueue("{oops")).toEqual([]);
    expect(parseQueue('{"a":1}')).toEqual([]);
  });

  it("keeps the usable items only", () => {
    const raw = JSON.stringify([
      { id: "1", passage: point("ok") },
      { id: 2, passage: point("bad id") },
      { id: "3" },
      null,
    ]);
    expect(parseQueue(raw).map((i) => i.id)).toEqual(["1"]);
  });
});

describe("swapItem", () => {
  const card = (text: string) => ({
    number: "",
    text,
    reference: "",
    verse: "",
    kind: "lyrics" as const,
  });
  const queue = ["a", "b", "c"].map((id) => ({ id, passage: card(id) }));
  const ids = (items: { id: string }[]) => items.map((item) => item.id);

  it("replaces an entry in place", () => {
    const next = swapItem(queue, "b", "copy", card("edited"));
    expect(ids(next)).toEqual(["a", "copy", "c"]);
    expect(next[1].passage.text).toBe("edited");
  });

  it("never doubles an entry, and ignores a song that is not queued", () => {
    expect(ids(swapItem(queue, "a", "c", card("c")))).toEqual(["c", "b"]);
    expect(swapItem(queue, "z", "y", card("y"))).toBe(queue);
  });
});
