// Some WebViews deny even the localStorage getter. Keep failed writes
// available for this visit so bootstrap can still verify the session.
const temporary = new Map();

export const authStorage = {
  getItem(key) {
    if (temporary.has(key)) return temporary.get(key);
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
      temporary.delete(key);
    } catch { temporary.set(key, value); }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
      temporary.delete(key);
    } catch { temporary.set(key, null); }
  }
};
