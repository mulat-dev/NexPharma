export type Icon3DName =
  | 'dashboard'
  | 'pills'
  | 'inventory'
  | 'purchases'
  | 'rx'
  | 'patients'
  | 'returns'
  | 'ledger'
  | 'accounting'
  | 'settings'
  | 'sales'
  | 'profit'
  | 'warning'
  | 'pos'
  | 'store'
  | 'courier';

interface Icon3DProps {
  name: Icon3DName;
  size?: number;
  className?: string;
  alt?: string;
}

export function Icon3D({ name, size = 32, className = '', alt = '' }: Icon3DProps) {
  return (
    <img
      src={`/assets/icons/icon_${name}.png`}
      alt={alt}
      width={size}
      height={size}
      aria-hidden={alt === '' ? true : undefined}
      className={`object-contain shrink-0 select-none pointer-events-none drop-shadow-sm ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}
