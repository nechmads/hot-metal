const LETTERS = 'HOTMETAL'

/**
 * Type sorts burst from `anchor` and fall away: the "it's live" moment.
 * Nothing happens when the writer prefers reduced motion.
 */
export function confetti(anchor: Element | null, layer: HTMLElement | null) {
  if (!anchor || !layer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = anchor.getBoundingClientRect()
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  for (let k = 0; k < 26; k++) {
    const e = document.createElement('span')
    e.className = `sort${k % 3 === 0 ? ' a' : k % 3 === 2 ? ' l' : ''}`
    e.textContent = LETTERS[k % LETTERS.length]
    e.setAttribute('aria-hidden', 'true')
    e.style.left = `${cx}px`
    e.style.top = `${cy}px`
    layer.appendChild(e)
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3
    const speed = 120 + Math.random() * 170
    const dx = Math.cos(angle) * speed
    const dy = Math.sin(angle) * speed
    const spin = (Math.random() - 0.5) * 540
    e.animate(
      [
        { transform: 'translate(-50%, -50%) scale(.4)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin / 2}deg) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.25}px), calc(-50% + ${dy + 260}px)) rotate(${spin}deg) scale(.9)`, opacity: 0 },
      ],
      { duration: 1300 + Math.random() * 500, easing: 'cubic-bezier(.2, .6, .4, 1)' },
    ).onfinish = () => e.remove()
  }
}
