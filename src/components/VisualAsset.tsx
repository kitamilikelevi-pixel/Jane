import { useState } from 'react';
import { Cpu, HardDrive, Package, ShieldCheck, Usb, Wifi } from 'lucide-react';
import { safeImageUrl } from '../lib/format.ts';

interface VisualAssetProps {
  src?: string;
  visualKey?: string;
  alt: string;
  className?: string;
}

const FALLBACK_LABELS: Record<string, { label: string; sub: string; icon: typeof Package }> = {
  storage: { label: '256GB microSD', sub: 'U3 · A2 High Speed', icon: HardDrive },
  protector: { label: '9H Tempered Glass', sub: 'Anti-Spy Matte', icon: ShieldCheck },
  electronics: { label: 'Wi-Fi 6 AX3000', sub: 'Dual-Band Gigabit', icon: Wifi },
  accessory: { label: '7-in-1 USB-C Hub', sub: '4K HDMI · 100W PD', icon: Usb },
  other: { label: 'Smart Studio Light', sub: '15W Wireless Pad', icon: Cpu },
};

export function VisualAsset({ src, visualKey, alt, className = '' }: VisualAssetProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = safeImageUrl(src);

  if (validSrc && !failed) {
    return (
      <img
        src={validSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  const preset = FALLBACK_LABELS[visualKey || ''] || {
    label: alt.split(' ').slice(0, 3).join(' '),
    sub: 'Kisakye Catalog',
    icon: Package,
  };
  const Icon = preset.icon;

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-orange-50/70 to-slate-100 p-6 text-center ${className}`}
      role="img"
      aria-label={alt}
    >
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-white text-orange-600 ring-1 ring-orange-100">
        <Icon className="h-7 w-7" strokeWidth={1.6} />
      </div>
      <p className="text-sm font-semibold tracking-tight text-neutral-900">{preset.label}</p>
      <p className="mt-1 text-xs text-slate-500">{preset.sub}</p>
    </div>
  );
}
