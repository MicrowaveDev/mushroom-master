const gap = 14;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// Coordinates are viewport-relative until the final conversion to shop space.
// The guide is out of flow, so moving it never moves a drop target.
export function positionWorkshopCue(group, goal, step, selected) {
  const shop = group.closest('.workshop');
  const column = group.closest('.prep-shop-column');
  const origin = column.getBoundingClientRect();
  const box = selector => shop.querySelector(selector)?.getBoundingClientRect();
  const grid = box('.artifact-inventory-grid');
  const actions = box('.workshop-actions');
  const desktop = matchMedia('(min-width: 861px)').matches;
  const auto = goal.matches('[data-testid=workshop-auto]');
  const rect = goal.getBoundingClientRect();
  const space = auto && desktop ? box('.recipe-trigger').left - rect.right - gap * 2 : 0;
  // Measure the compact bubble before choosing its side. A narrow desktop
  // has spare height below the bonuses, a wide one has room in the footer.
  const stats = box('.artifact-inventory-footer');
  group.removeAttribute('data-beside');
  group.toggleAttribute('data-above', auto && desktop);
  const above = auto && desktop && rect.top - stats.bottom >= group.offsetHeight + gap + 4;
  const beside = auto && desktop && !above && !shop.querySelector('.prep-opponent-status');
  group.toggleAttribute('data-above', above);
  group.toggleAttribute('data-beside', beside);
  if (beside) group.style.setProperty('--guide-room', Math.max(space, 270) + 'px');
  const width = group.offsetWidth;
  const height = group.offsetHeight;
  const card = goal.matches('.shop-item');
  const header = box('.artifact-shop-header');
  const bar = box('.prep-topbar');
  const hud = goal.hasAttribute('data-guide-hud');
  const expanded = shop.classList.contains('show-offers');
  if (expanded && !desktop && (card || step === 'refresh_shop')) {
    // Limit document travel so the close button remains above the list.
    const room = innerHeight - bar.bottom - actions.height - height - header.height - 48;
    column.style.setProperty('--guide-list-height', Math.max(100, room) + 'px');
  }
  const preview = !auto && selected && box('.artifact-inventory-grid .artifact-grid-cell--preview-valid');
  const aim = preview || rect;
  const x = aim.left + aim.width / 2;
  const y = rect.top + rect.height / 2;
  let left = clamp(x - width / 2, origin.left, origin.right - width);
  let top;
  let side;
  let direction = '';

  if (card && (desktop || expanded)) {
    const list = box(expanded ? '.artifact-shop-items' : '.artifact-shop');
    if (rect.top < Math.max(list.top, header.bottom) - 1) direction = 'up';
    else if (rect.bottom > Math.min(list.bottom, actions.top) + 1) direction = 'down';
  } else if (document.documentElement.scrollHeight > innerHeight && (card || selected)) {
    const destination = selected ? grid : rect;
    if (destination.bottom > actions.top) direction = 'down';
    else if (destination.top < bar.bottom) direction = 'up';
  }

  // Auto is the cue target. Scrolling still reveals cells for manual placement.
  if (beside) {
    side = 'left';
    left = rect.right + gap;
    top = rect.bottom - height;
  } else if (auto) {
    side = 'down';
    top = rect.top - gap - height;
    if (above) {
      left = Math.max(grid.left, x - width / 2 - 32);
    } else if (desktop) {
      left = grid.right + gap;
      top = Math.min(top, actions.top - height - 4);
      for (const item of shop.querySelectorAll('.container-item')) {
        const slot = item.getBoundingClientRect();
        if (slot.bottom > top && slot.top < top + height) left = Math.max(left, slot.right + gap);
      }
    } else {
      top = Math.max(top, stats.bottom + 4);
    }
  } else if (selected) {
    // All cells must stay available, including positions outside the base bag.
    if (desktop) {
      side = 'left';
      left = grid.right + gap;
      top = clamp(y - height / 2, grid.top, actions.top - height - 8);
      for (const item of shop.querySelectorAll('.container-item')) {
        const slot = item.getBoundingClientRect();
        if (slot.bottom <= top || slot.top >= top + height) continue;
        // A short overlap with the stock rail can be cleared vertically.
        if (slot.bottom + gap < grid.bottom && slot.bottom + gap + height < actions.top) {
          top = slot.bottom + gap;
        } else {
          left = Math.max(left, slot.right + gap);
        }
      }
    } else {
      side = 'up';
      top = Math.max(grid.bottom + gap, box('.artifact-inventory-footer').bottom + 11);
    }
  } else if (step === 'automatic_artifacts') {
    // Point back at the placed equipment, leaving the next purchase accessible.
    side = 'up';
    left = desktop ? grid.left + (grid.width - width) / 2 : left;
    if (rect.bottom + gap + height > grid.bottom && rect.top - gap - height >= grid.top) {
      side = 'down';
      top = rect.top - gap - height;
    } else {
      top = clamp(rect.bottom + gap, grid.top, grid.bottom - height);
    }
  } else if (desktop) {
    side = 'right';
    const minTop = hud || step === 'refresh_shop' ? header.bottom + 5 : card ? grid.top - 4 : origin.top;
    top = clamp(y - height / 2, minTop, actions.top - height - 8);
    left = Math.min(rect.left - gap, origin.right) - width;
    // A sold slot is transparent to layout. A live offer or stock item is not.
    for (const el of shop.querySelectorAll('.shop-item,.artifact-shop-header,.container-item')) {
      const r = el.getBoundingClientRect();
      if (r.bottom > top && r.top < top + height && r.left < rect.left && r.right > left) {
        left = Math.min(left, r.left - width - gap);
      }
    }
    left = Math.max(grid.left - 10, left);
  } else if (card || step === 'refresh_shop') {
    side = 'down';
    // The title row contains the view switch and Refresh. Keep both tappable.
    top = origin.top - gap - height;
  } else {
    side = 'up';
    top = Math.max(bar.bottom + gap, Math.min(rect.bottom + gap, origin.top - height - 8));
  }

  // A header or a neighbouring offer may separate the speaker and the
  // target. In that case put the pointer at the target, not on the obstacle.
  const detached = (auto && !beside) || (side === 'down' && (card || step === 'refresh_shop'))
    || (side === 'right' && rect.left - left - width > gap + 1);
  const horizontal = side === 'left' || side === 'right';
  const right = !above && (horizontal ? side === 'right' : x > left + width / 2);
  group.dataset.side = side;
  group.toggleAttribute('data-hide-tail', hud || (!auto && !!direction));
  group.toggleAttribute('data-detached', detached);
  group.toggleAttribute('data-auto', auto);
  const pointerX = (side === 'down' ? x : rect.left - (card ? 0 : gap)) - left;
  const pointerY = (side === 'down' ? rect.top : y) - top;
  group.style.setProperty('--pointer-x', pointerX + 'px');
  group.style.setProperty('--pointer-y', pointerY + 'px');
  group.classList.toggle('hero-right', right);
  group.style.setProperty('--tip', (horizontal ? clamp(y - top, 18, height - 18)
    : clamp(x - left, 16, width - 16)) + 'px');
  group.style.left = (left - origin.left - column.clientLeft) + 'px';
  group.style.top = (top - origin.top - column.clientTop) + 'px';
  return { direction, left, top, detached, pointerX, pointerY };
}
