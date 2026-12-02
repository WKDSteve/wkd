// The menu of a connection card (Connections.astro). Without script it is a plain <details> under its ⋯ button;
// this adds the right click: a right click (or the context-menu key) on a card opens the card's menu at the
// pointer instead of the browser's own menu. Escape, a click elsewhere or a scroll closes it, and only one is
// open at a time. A right click on a link inside the open menu keeps the browser's menu (open in a new tab, copy).

const CARD = '[data-conn]';
const MENU = '.m-conn-menu';

function closeAll(except?: Element): void {
  for (const d of document.querySelectorAll<HTMLDetailsElement>(`${MENU}[open]`)) {
    if (d !== except) d.open = false;
  }
}

function openAt(menu: HTMLDetailsElement, x: number, y: number): void {
  closeAll(menu);
  menu.dataset.at = 'pointer';
  menu.open = true;
  const list = menu.querySelector<HTMLElement>('ul');
  if (!list) return;
  // Kept inside the window: shifted left or up where the pointer is too close to an edge.
  list.style.left = '0px';
  list.style.top = '0px';
  const { width, height } = list.getBoundingClientRect();
  const left = Math.max(4, Math.min(x, innerWidth - width - 4));
  const top = Math.max(4, Math.min(y, innerHeight - height - 4));
  list.style.left = `${left}px`;
  list.style.top = `${top}px`;
  // No scroll for the focus: a scroll closes a menu at the pointer (onScroll).
  list.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
}

function onContextMenu(e: MouseEvent): void {
  const target = e.target instanceof Element ? e.target : null;
  const card = target?.closest<HTMLElement>(CARD);
  if (!card || target?.closest('.m-conn-menu-list')) return;
  const menu = card.querySelector<HTMLDetailsElement>(MENU);
  if (!menu) return;
  e.preventDefault();
  // The context-menu key (or Shift+F10) has no pointer: the menu opens at the card's name.
  if (e.button !== 2 || (e.clientX === 0 && e.clientY === 0)) {
    const r =
      card.querySelector('.m-conn-link')?.getBoundingClientRect() ?? card.getBoundingClientRect();
    openAt(menu, r.left, r.bottom);
  } else {
    openAt(menu, e.clientX, e.clientY);
  }
}

function onToggle(e: Event): void {
  const menu = e.target;
  if (!(menu instanceof HTMLDetailsElement) || !menu.matches(MENU)) return;
  if (menu.open) {
    closeAll(menu);
    return;
  }
  // Closed: the next opening by its ⋯ button drops below the button again.
  delete menu.dataset.at;
  const list = menu.querySelector<HTMLElement>('ul');
  list?.style.removeProperty('left');
  list?.style.removeProperty('top');
}

function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return;
  const open = document.querySelector<HTMLDetailsElement>(`${MENU}[open]`);
  if (!open) return;
  open.open = false;
  open.closest(CARD)?.querySelector<HTMLElement>('.m-conn-link')?.focus();
}

function onPointerDown(e: PointerEvent): void {
  const target = e.target instanceof Element ? e.target : null;
  closeAll(target?.closest(MENU) ?? undefined);
}

function onScroll(): void {
  for (const d of document.querySelectorAll<HTMLDetailsElement>(`${MENU}[open][data-at="pointer"]`))
    d.open = false;
}

if (document.querySelector(CARD)) {
  document.addEventListener('contextmenu', onContextMenu);
  // toggle does not bubble: listen in the capture phase.
  document.addEventListener('toggle', onToggle, true);
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onPointerDown);
  addEventListener('scroll', onScroll, { passive: true });
}
