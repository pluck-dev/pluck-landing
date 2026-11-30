import QRCode from "qrcode";

/**
 * Synchronous SVG QR (qrcode's matrix → one <path>), so it renders the same in a
 * Server Component, the admin preview and the PDF without a data-URL round trip.
 */
export function QrSvg({ value, size = 84, label }: { value: string; size?: number; label: string }) {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 2;
  const dim = n + quiet * 2;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.modules.data[y * n + x]) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  return (
    <svg
      className="doc-qr-svg"
      width={size}
      height={size}
      viewBox={`0 0 ${dim} ${dim}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
    >
      <rect width={dim} height={dim} fill="#fff" />
      <path d={d} fill="#111" />
    </svg>
  );
}
