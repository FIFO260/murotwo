/**
 * How much of the layout viewport the on-screen keyboard covers, in px (plan F7 §7). iOS Safari doesn't shrink
 * the layout viewport for the keyboard, so a bottom-fixed sheet stays under it; the visual viewport does shrink.
 * The gap below the visual viewport is the keyboard (plus any accessory bar). Never negative, rounded to px.
 */
export function keyboardInset(innerHeight: number, visualHeight: number, visualOffsetTop: number): number {
  return Math.max(0, Math.round(innerHeight - visualHeight - visualOffsetTop));
}
