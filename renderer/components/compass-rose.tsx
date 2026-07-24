// Decorative nautical compass rose painted onto the map (not UI chrome). Semi-transparent,
// non-interactive; color + opacity are controlled by the caller via className (uses currentColor).

function polar(angle: number, radius: number): [number, number] {
  // angle in radians, 0 = due north (up).
  return [50 + Math.sin(angle) * radius, 50 - Math.cos(angle) * radius];
}

interface CompassRoseProps {
  className?: string;
}

export function CompassRose({ className }: CompassRoseProps) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const major = i % 2 === 0;
    const ang = (i * Math.PI) / 4;
    const tip = polar(ang, major ? 45 : 26);
    const base = 7;
    const left = polar(ang - Math.PI / 8, base);
    const right = polar(ang + Math.PI / 8, base);
    return {
      major,
      points: `${tip[0].toFixed(2)},${tip[1].toFixed(2)} ${left[0].toFixed(2)},${left[1].toFixed(2)} ${right[0].toFixed(2)},${right[1].toFixed(2)}`,
    };
  });

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeWidth="0.8" />
      <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="0.5" />
      {/* Tick marks around the outer ring. */}
      {Array.from({ length: 32 }, (_, i) => {
        const ang = (i * Math.PI * 2) / 32;
        const inner = i % 4 === 0 ? 40 : 43;
        const a = polar(ang, inner);
        const b = polar(ang, 47);
        return (
          <line
            key={i}
            x1={a[0].toFixed(2)}
            y1={a[1].toFixed(2)}
            x2={b[0].toFixed(2)}
            y2={b[1].toFixed(2)}
            stroke="currentColor"
            strokeWidth={i % 8 === 0 ? 0.9 : 0.4}
          />
        );
      })}
      {rays.map((ray, i) => (
        <polygon
          key={i}
          points={ray.points}
          fill={ray.major ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="0.6"
          fillOpacity={ray.major ? 0.5 : 0}
        />
      ))}
      <circle cx="50" cy="50" r="4" fill="currentColor" />
      <text x="50" y="12" textAnchor="middle" fontFamily="Georgia, serif" fontSize="8" fill="currentColor" fontWeight="bold">N</text>
      <text x="90" y="53" textAnchor="middle" fontFamily="Georgia, serif" fontSize="7" fill="currentColor">E</text>
      <text x="50" y="95" textAnchor="middle" fontFamily="Georgia, serif" fontSize="7" fill="currentColor">S</text>
      <text x="10" y="53" textAnchor="middle" fontFamily="Georgia, serif" fontSize="7" fill="currentColor">W</text>
    </svg>
  );
}
