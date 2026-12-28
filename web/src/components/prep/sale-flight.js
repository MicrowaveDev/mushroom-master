// The core clears the drag on pointerup. Read the outgoing target before
// Vue flushes that change, then measure the updated balance after the refund.
export function prepareSaleFlight() {
  const button = document.querySelector('.workshop .backpack-sale-action');
  if (!button) return;
  const balance = button.closest('.workshop').querySelector('.run-hud-coins');
  const start = button.getBoundingClientRect();
  return () => {
    if (!balance?.isConnected || !balance.animate || document.documentElement.classList.contains('reduced-motion')
        || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const end = balance.getBoundingClientRect();
    const coin = document.createElement('span');
    coin.className = 'workshop-sale-coin';
    coin.setAttribute('aria-hidden', 'true');
    const x = start.left + start.width / 2;
    const y = start.top + start.height / 2;
    coin.style.left = x + 'px';
    coin.style.top = y + 'px';
    document.body.append(coin);
    const flight = coin.animate([
      { transform: 'translate(-50%, -50%) scale(1.4)' },
      { transform: `translate(${end.left - x}px, ${end.top + end.height / 2 - y - 7}px)` }
    ], { duration: 440, easing: 'ease-in-out' });
    flight.onfinish = flight.oncancel = () => coin.remove();
  };
}
