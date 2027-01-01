import { useState } from 'react';
import {
  ArrowRight,
  BatteryCharging,
  Cable,
  Cpu,
  HardDrive,
  Headphones,
  Home,
  Laptop,
  Package,
  Search,
  ShieldCheck,
  Smartphone,
  Watch,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUgx } from '../lib/format.ts';

const ICON_MAP: Record<string, typeof Package> = {
  Smartphone,
  Laptop,
  Cable,
  Headphones,
  HardDrive,
  BatteryCharging,
  ShieldCheck,
  Cpu,
  Home,
  Watch,
  Package,
};

export function CategoriesPage() {
  const { categories, products, navigate } = useApp();
  const [filterText, setFilterText] = useState('');

  const filtered = categories.filter((c) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
  });

  return (
    <div className="kdm-fade-in min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900 sm:text-3xl">
              Product Departments
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Explore all {categories.length} departments across Kisakye Official Store and verified partner merchants.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter departments..."
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-orange-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((cat) => {
            const Icon = ICON_MAP[cat.icon] || Package;
            const catProducts = products.filter((p) => p.categoryId === cat.id);
            const minPrice =
              catProducts.length > 0 ? Math.min(...catProducts.map((p) => p.priceUgx)) : null;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.id)}`)}
                className="group flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left transition-all hover:border-orange-300 hover:shadow-md hover:shadow-neutral-900/5"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 transition-colors group-hover:bg-orange-600 group-hover:text-white">
                    <Icon className="h-6 w-6" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-neutral-900 group-hover:text-orange-600">
                      {cat.name}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 line-clamp-2">
                      {cat.description}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="font-mono text-slate-600 tabular-nums">
                    {catProducts.length} {catProducts.length === 1 ? 'listing' : 'listings'}
                    {minPrice !== null ? ` · From ${formatUgx(minPrice)}` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-orange-600">
                    Browse <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
