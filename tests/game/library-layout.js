// Native selects can truncate the selected label while reporting no scroll overflow.
// Reserve space for the dropdown arrow or search cancel control in addition to padding.
export function libraryLayout(dialog) {
  const issues = [];
  const bounds = dialog.getBoundingClientRect();
  if (bounds.left < 14 || bounds.top < 34 || innerHeight - bounds.bottom < 20 || innerWidth - bounds.right < 14) issues.push('insets');
  const controls = [];
  const context = document.createElement('canvas').getContext('2d');
  for (const node of dialog.querySelectorAll('button, input, select, .book-list, .book-paper, .book-index')) {
    if (!node.getClientRects().length) continue;
    const box = node.getBoundingClientRect();
    const name = node.dataset.testid || node.className || node.tagName;
    if (node.scrollWidth > node.clientWidth + 1) issues.push(name + ' width');
    if (node.matches('.book-list, .book-paper, .book-index')) continue;
    if (node.scrollHeight > node.clientHeight + 1 || Math.min(box.width, box.height) < 44) issues.push(name + ' size');
    const clip = node.closest('.book-list,.book-paper')?.getBoundingClientRect() || bounds;
    if (box.top >= clip.top && box.bottom <= clip.bottom &&
        !node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))) issues.push(name + ' blocked');
    if (!node.matches('select,input')) continue;
    const css = getComputedStyle(node);
    context.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
    const room = node.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - 24;
    const labels = node.options ? Array.from(node.options, option => option.text) : [node.placeholder];
    for (const text of labels) {
      const width = Math.ceil(context.measureText(text).width);
      controls.push({ text, width, room });
      if (width > room) issues.push(text + ' clipped');
    }
  }
  return { issues, controls };
}
