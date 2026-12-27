/** `items` with the one at `from` moved to position `to` (0 = first). */
export function moveIndex<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(Math.min(Math.max(to, 0), next.length), 0, item);
  return next;
}

/** The place the card at `index` takes while the one at `from` hovers over `to`. */
export function slotOf(index: number, from: number, to: number): number {
  if (index === from) return to;
  if (from < to && index > from && index <= to) return index - 1;
  if (to < from && index >= to && index < from) return index + 1;
  return index;
}

/** The slot whose center is closest to the point. */
export function nearestSlot(
  centers: { x: number; y: number }[],
  x: number,
  y: number,
): number {
  let best = 0;
  let bestDistance = Infinity;
  centers.forEach((center, index) => {
    const distance = Math.hypot(center.x - x, center.y - y);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}
