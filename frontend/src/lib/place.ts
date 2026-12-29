/** Put a popover next to an element, and inside the window. A hidden popover has no size, so give it. */
export function place(box: HTMLElement, near: DOMRect, width = box.offsetWidth, height = box.offsetHeight) {
  const below = near.bottom + 6
  const top = below + height > innerHeight - 8 ? near.top - height - 6 : below
  box.style.top = `${Math.max(8, top)}px`
  box.style.left = `${Math.max(8, Math.min(near.left, innerWidth - width - 8))}px`
}
