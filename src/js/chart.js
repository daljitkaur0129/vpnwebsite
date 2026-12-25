// Simple bar chart with a tooltip. items: [{ n, label, tip }]
export function bars(box, items, step, title) {
  const top = Math.max(step, Math.ceil(Math.max(...items.map((i) => i.n)) / step) * step)
  const H = 170, W = 520, left = 40, slot = (W - left) / items.length, w = Math.min(24, slot * 0.6), y = (n) => 10 + H - (n / top) * H
  const best = items.findIndex((i) => i.n === Math.max(...items.map((x) => x.n))), every = items.length > 8 ? 2 : 1
  box.innerHTML = `<svg viewBox="0 0 ${W + 14} 215" class="w-full" role="group" aria-label="${title}">
    ${[0, top / 2, top].map((n) => `<line x1="${left}" x2="${W}" y1="${y(n)}" y2="${y(n)}" stroke="var(--line)"/><text x="32" y="${y(n) + 4}" text-anchor="end" font-size="13" fill="var(--body)">${n}</text>`).join('')}
    ${items.map((d, i) => { const x = left + i * slot + (slot - w) / 2, r = Math.min(4, y(0) - y(d.n)), mid = x + w / 2
      return `<rect class="bar-hit" data-tip="${d.tip}" data-x="${mid / (W + 14) * 100}" data-y="${y(d.n) / 215 * 100}" x="${left + i * slot}" y="0" width="${slot}" height="${y(0)}" fill="transparent" tabindex="0" role="img" aria-label="${d.tip}"/>
      <path class="bar" pointer-events="none" d="M${x} ${y(0)}V${y(d.n) + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z"/>
      ${(items.length - 1 - i) % every ? '' : `<text x="${mid}" y="205" text-anchor="middle" font-size="13" fill="var(--body)">${d.label}</text>`}${i === best && d.n ? `<text x="${mid}" y="${Math.max(12, y(d.n) - 6)}" text-anchor="middle" font-size="13" fill="var(--head)">${d.n}</text>` : ''}` }).join('')}
  </svg><span class="tip absolute -translate-x-1/2 -translate-y-full bg-head text-page text-sm rounded-lg px-3 py-1.5 whitespace-nowrap pointer-events-none" hidden></span>`
  const tip = box.querySelector('.tip')
  box.querySelectorAll('.bar-hit').forEach((b) => {
    b.onmouseenter = b.onfocus = () => { tip.textContent = b.dataset.tip; tip.style.left = Math.min(86, Math.max(14, b.dataset.x)) + '%'; tip.style.top = Math.max(18, b.dataset.y) + '%'; tip.hidden = false }
    b.onmouseleave = b.onblur = () => { tip.hidden = true }
  })
}
