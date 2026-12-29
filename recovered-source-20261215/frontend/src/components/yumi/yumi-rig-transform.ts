// computeEyeLook supplies normalized [-1, 1] coordinates.
export function rigTransform(x = 0, y = 0): string {
  return `translate3d(${(x * 3.5).toFixed(2)}px, ${(y * 2.2).toFixed(2)}px, 0) rotate(${(x * 5.5).toFixed(2)}deg)`;
}

export const CENTER_RIG_STYLE = { transform: rigTransform() };
