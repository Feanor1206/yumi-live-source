// Draw all three contours on the server as continuous Bézier paths.
function plate(count: number, stroke: (index: number) => string) {
  return Array.from({ length: count }, (_, i) => stroke(i)).join(' ');
}

const voice = plate(42, (i) =>
  `M${335 - i} 468 C${72 + 3 * i} ${301 + 2 * i} ${177 - i} ${-67 + 8 * i} ${440 + 4 * i} ${89 + 3 * i}` +
  ` S${748 + 3 * i} ${433 - 6 * i} 1060 ${101 + 4 * i}`,
);

const answer = plate(38, (i) =>
  `M354 318 C${-40 + 6 * i} ${347 + 6 * i} ${170 + 4 * i} ${948 - 5 * i} 605 ${661 - 2 * i}` +
  ` S${848 - i} ${162 + 8 * i} 1080 ${467 + 5 * i}`,
);

const echo = plate(24, (i) =>
  `M389 404 C${573 + 2 * i} ${320 - 5 * i} ${900 - 4 * i} ${-83 + i} ${883 - 4 * i} ${303 + 6 * i}` +
  ` C${850 - 2 * i} ${805 - i} ${542 + 6 * i} ${859 - 6 * i} 415 523`,
);

export function HeroEngraving() {
  return (
    <svg className="hero-engraving" width="1000" height="800" viewBox="0 0 1000 800"
      preserveAspectRatio="none" fill="none" aria-hidden="true" focusable="false">
      <path d={echo} stroke="var(--etch-gold)" strokeWidth="1.15" />
      <path d={answer} stroke="var(--etch-green)" strokeWidth="1.05" />
      <path d={voice} stroke="var(--etch-red)" strokeWidth="1.2" />
    </svg>
  );
}
