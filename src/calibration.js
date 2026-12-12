export const SCROLL = { width: 2040, height: 1536 };
export const TOWER = { x: 1054, base: 783, height: 400, width: 158, rotationY: -.38, rotationX: .052 };

export function scrollToWorld(x, y) {
  return { x: x - SCROLL.width / 2, y: SCROLL.height / 2 - y };
}
