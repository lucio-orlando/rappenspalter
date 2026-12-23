/** Up and down go to what is above and below on the screen, left and right to the one before and after. */
export function neighbour(options: HTMLElement[], from: HTMLElement, key: string): HTMLElement | undefined {
  const at = options.indexOf(from)
  if (key === 'ArrowLeft') return options[at - 1]
  if (key === 'ArrowRight') return options[at + 1]
  const start = from.getBoundingClientRect()
  const down = key === 'ArrowDown'
  const away = (o: HTMLElement) => {
    const { top, bottom } = o.getBoundingClientRect()
    return down ? top - start.bottom : start.top - bottom
  }
  const beyond = options.filter((o) => o !== from && away(o) >= -1)
  const nearest = Math.min(...beyond.map(away))
  const line = beyond.filter((o) => away(o) < nearest + 4)
  const aside = (o: HTMLElement) => Math.abs(o.getBoundingClientRect().left - start.left)
  return line.sort((a, b) => aside(a) - aside(b))[0]
}

export const isFirstColumn = (options: HTMLElement[], option: HTMLElement) =>
  option.getBoundingClientRect().left <= Math.min(...options.map((o) => o.getBoundingClientRect().left)) + 1
