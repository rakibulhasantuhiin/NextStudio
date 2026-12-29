import React, { useMemo } from 'react';
import { generateQrSvgPath } from '../../utils/qrCodeGenerator';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  className?: string;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 220,
  fgColor = '#0F172A',
  bgColor = '#FFFFFF',
  className = '',
}) => {
  const qr = useMemo(() => {
    try {
      return generateQrSvgPath(value || 'https://localhost', 3);
    } catch {
      return generateQrSvgPath(value.slice(0, 120) || 'https://localhost', 3);
    }
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${qr.viewBox} ${qr.viewBox}`}
      width={size}
      height={size}
      role="img"
      aria-label={`QR Code for ${value}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={qr.viewBox} height={qr.viewBox} fill={bgColor} />
      <path d={qr.path} fill={fgColor} />
    </svg>
  );
};
