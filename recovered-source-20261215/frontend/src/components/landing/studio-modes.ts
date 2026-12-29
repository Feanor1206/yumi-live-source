export const prints = [
  ['ascii-gradient', 'ASCII Gradient'], ['one-bit', '1-Bit Dither'], ['particle-glow', 'Particle Glow'],
  ['sand-grain', 'Sand Grain'], ['duotone', 'Duotone Dither'], ['led', 'LED Screen'],
  ['ascii-cutouts', 'ASCII Cutouts'], ['greyscale', 'Greyscale Dither'], ['dot-matrix', 'Dot Matrix'],
  ['starlight', 'Starlight Stipple'],
] as const;

export const gestures = [
  ['liquid-distortion', 'Liquid Distortion'], ['spiral-gallery', 'Spiral Gallery'],
  ['particle-portrait', 'Particle Portrait'], ['ascii-animation', 'ASCII Animation'],
  ['parallax', '3D Parallax'], ['streaks', 'Dot Streaks'],
] as const;

export type Mode = (typeof prints | typeof gestures)[number][0];
