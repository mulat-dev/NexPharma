interface BrandLogoProps {
  variant?: 'mark' | 'full';
  size?: number;
  className?: string;
}

export function BrandLogo({ variant = 'mark', size = 36, className = '' }: BrandLogoProps) {
  if (variant === 'full') {
    return (
      <img
        src="/assets/nexpharma-logo.png"
        alt="NexPharma — Biotech & Pharmaceuticals"
        className={`w-auto object-contain select-none ${className}`}
        style={{ height: size }}
        draggable={false}
      />
    );
  }

  return (
    <img
      src="/assets/nexpharma-mark.png"
      alt="NexPharma"
      width={size}
      height={size}
      className={`object-contain shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}
