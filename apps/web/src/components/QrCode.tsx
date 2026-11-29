import { useMemo } from 'react';
import { encode } from 'uqr';

/** An SVG QR code drawn from a string; crisp at any size, no canvas. */
export function QrCode({
  value,
  size = 184,
  label,
}: {
  value: string;
  size?: number;
  label: string;
}) {
  const { path, n } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 2 });
    let d = '';
    qr.data.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) d += `M${x} ${y}h1v1h-1z`;
      }),
    );
    return { path: d, n: qr.size };
  }, [value]);
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      shapeRendering="crispEdges"
      style={{ background: '#fff', borderRadius: 8 }}
    >
      <path d={path} fill="#0f1216" />
    </svg>
  );
}
