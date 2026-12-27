import { nearestSlot, slotOf } from "$lib/reorder";

// Drag to reorder the tiles of a grid, from pointer events: Tauri takes over the
// browser's own drag and drop for files dropped on the window (MediaDrop). A drag
// starts past a few pixels, so a click and a double click still work. The tile
// follows the pointer and the others slide aside to open its place.
const DRAG_THRESHOLD = 6;
const SCROLL_EDGE = 40;
const SCROLL_STEP = 12;

interface Drag {
  pointerId: number;
  card: HTMLElement;
  startX: number;
  startY: number;
  active: boolean;
  cards: HTMLElement[];
  // Measured once, when the drag starts, so tiles sliding aside don't move them.
  centers: { x: number; y: number }[];
  from: number;
  to: number;
  startScroll: number;
  /** How far the tile can travel without leaving the list's content. */
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** Put on a grid whose direct children are the tiles. */
export function sortable(
  grid: HTMLElement,
  onmove: (from: number, to: number) => void,
) {
  let move = onmove;
  let drag: Drag | null = null;
  // The click that ends a drag must not also select the tile under it.
  let swallowClick = false;

  function down(event: PointerEvent) {
    if (event.button !== 0) return;
    const target = event.target as Element;
    if (target.closest("[data-nodrag]")) return;
    const cards = Array.from(grid.children) as HTMLElement[];
    const from = cards.findIndex((card) => card.contains(target));
    if (from < 0) return;
    drag = {
      pointerId: event.pointerId,
      card: cards[from],
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      cards,
      centers: [],
      from,
      to: from,
      startScroll: 0,
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    };
  }

  function lift(current: Drag) {
    const boxes = current.cards.map((card) => card.getBoundingClientRect());
    const own = boxes[current.from];
    current.bounds = {
      minX: Math.min(...boxes.map((box) => box.left)) - own.left,
      maxX: Math.max(...boxes.map((box) => box.right)) - own.right,
      minY: boxes[0].top - own.top,
      maxY: boxes[boxes.length - 1].bottom - own.bottom,
    };
    current.centers = boxes.map((box) => {
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    });
    current.startScroll = grid.scrollTop;
    current.active = true;
    for (const card of current.cards) {
      card.style.transition =
        card === current.card ? "none" : "transform 0.18s ease";
    }
    Object.assign(current.card.style, {
      position: "relative",
      zIndex: "2",
      opacity: "0.9",
    });
    grid.style.cursor = "grabbing";
    grid.style.userSelect = "none";
  }

  function pointerMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      lift(drag);
    }
    // Near the top or bottom edge, the grid scrolls to reach the other tiles.
    const box = grid.getBoundingClientRect();
    if (event.clientY < box.top + SCROLL_EDGE) grid.scrollTop -= SCROLL_STEP;
    else if (event.clientY > box.bottom - SCROLL_EDGE) {
      grid.scrollTop += SCROLL_STEP;
    }
    const scrolled = grid.scrollTop - drag.startScroll;
    const { from, centers, cards, bounds } = drag;
    const x = clamp(dx, bounds.minX, bounds.maxX);
    const y = clamp(dy + scrolled, bounds.minY, bounds.maxY);
    drag.to = nearestSlot(centers, centers[from].x + x, centers[from].y + y);
    cards.forEach((card, index) => {
      if (index === from) {
        card.style.transform = `translate(${x}px, ${y}px)`;
        return;
      }
      const slot = slotOf(index, from, drag!.to);
      card.style.transform = `translate(${centers[slot].x - centers[index].x}px, ${centers[slot].y - centers[index].y}px)`;
    });
  }

  /** Puts every tile back where the list says it is. */
  function end(commit: boolean) {
    const current = drag;
    drag = null;
    if (!current?.active) return;
    for (const card of current.cards) {
      for (const property of [
        "transform",
        "transition",
        "position",
        "z-index",
        "opacity",
      ]) {
        card.style.removeProperty(property);
      }
    }
    grid.style.removeProperty("cursor");
    grid.style.removeProperty("user-select");
    swallowClick = true;
    setTimeout(() => (swallowClick = false));
    if (commit && current.to !== current.from) move(current.from, current.to);
  }

  const up = (event: PointerEvent) => {
    if (drag && event.pointerId === drag.pointerId) end(true);
  };
  const cancel = () => end(false);
  const keydown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && drag?.active) end(false);
  };
  const click = (event: MouseEvent) => {
    if (!swallowClick) return;
    event.stopPropagation();
    event.preventDefault();
  };
  // The thumbnail's own image drag would cancel the pointer events.
  const dragStart = (event: DragEvent) => event.preventDefault();

  grid.addEventListener("pointerdown", down);
  grid.addEventListener("click", click, true);
  grid.addEventListener("dragstart", dragStart);
  window.addEventListener("pointermove", pointerMove);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("keydown", keydown);

  return {
    update(next: (from: number, to: number) => void) {
      move = next;
    },
    destroy() {
      end(false);
      grid.removeEventListener("pointerdown", down);
      grid.removeEventListener("click", click, true);
      grid.removeEventListener("dragstart", dragStart);
      window.removeEventListener("pointermove", pointerMove);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", keydown);
    },
  };
}
