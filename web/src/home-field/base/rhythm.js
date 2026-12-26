// One quiet interval for the entire yard. Discard excess time after a stall.
export function yardRhythm(random = Math.random) {
  const last = new Map();
  let time = 0;
  let active;
  let due;
  function reset() {
    active = null;
    due = undefined;
  }
  return {
    reset,
    update(delta, visible) {
      time += delta;
      if (!visible.length || delta > 500) {
        reset();
        return;
      }
      if (active) {
        const elapsed = time - active.start;
        if (elapsed < active.duration && visible.includes(active.id)) {
          return { id: active.id, progress: elapsed / active.duration };
        }
        reset();
      }
      due ??= time + 8000 + random() * 7000;
      if (time < due) return;
      const ready = visible.filter(id => !last.has(id) || time - last.get(id) >= 30000);
      if (!ready.length) return;
      const id = ready[Math.floor(random() * ready.length)];
      last.set(id, time);
      active = { id, start: time, duration: 1000 + random() * 1000 };
      return { id, progress: 0 };
    }
  };
}
