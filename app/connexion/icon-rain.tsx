const COUNT = 14;

// Pseudo-aléatoire déterministe (rendu serveur = rendu client).
const r = (i: number, s: number) => {
  const x = Math.sin(i * 9301 + s * 49297) * 233280;
  return x - Math.floor(x);
};

export function IconRain({ icon }: { icon: string }) {
  return (
    <div className="icon-rain pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: COUNT }, (_, i) => (
        <span
          key={i}
          style={{
            left: `${r(i, 1) * 95}%`,
            fontSize: `${16 + r(i, 2) * 18}px`,
            opacity: 0.25 + r(i, 3) * 0.3,
            animationDuration: `${7 + r(i, 4) * 7}s`,
            animationDelay: `${-r(i, 5) * 14}s`,
          }}
        >
          {icon}
        </span>
      ))}
      <style>{`
        .icon-rain span { position: absolute; top: -10%; animation: iconFall linear infinite; }
        @keyframes iconFall {
          from { transform: translateY(0) rotate(0deg); }
          to   { transform: translateY(130vh) rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) { .icon-rain { display: none; } }
      `}</style>
    </div>
  );
}
