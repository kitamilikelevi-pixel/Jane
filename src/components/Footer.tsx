import { useApp } from '../context/AppContext.tsx';
import { buildWhatsAppUrl } from '../lib/format.ts';

export function Footer() {
  const { navigate, settings } = useApp();

  return (
    <footer className="border-t-4 border-orange-500 bg-gradient-to-br from-blue-800 to-blue-700 text-blue-50">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-white">
              Kisakye Digital Marketplace
            </p>
            <p className="mt-2 text-sm text-orange-300 font-medium">{settings.slogan}</p>
            <p className="mt-4 text-sm leading-relaxed text-blue-100">
              {settings.kampalaAddress}
            </p>
            <p className="mt-2 text-sm text-blue-100">
              {settings.supportPhone} · {settings.supportEmail}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Marketplace</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                ['Shop Retail', '/shop'],
                ['Wholesale & B2B', '/wholesale'],
                ['Verified Suppliers', '/suppliers'],
                ['Request for Quotation', '/rfq'],
                ['Categories', '/categories'],
                ['Subscription Plans', '/plans'],
              ].map(([label, path]) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => navigate(path)}
                    className="text-blue-100 transition-colors hover:text-white"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Accounts & Selling</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                ['Customer Account', '/account'],
                ['Messages & Alerts', '/messages'],
                ['Track Your Order', '/track'],
                ['Become a Seller', '/become-seller'],
                ['Seller Dashboard', '/seller'],
                ['Admin Console', '/admin'],
              ].map(([label, path]) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => navigate(path)}
                    className="text-blue-100 transition-colors hover:text-white"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Support & Policies</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                ['Help Centre & Disputes', '/help'],
                ['About Us', '/about'],
                ['Contact Support', '/contact'],
                ['Privacy Policy', '/privacy'],
                ['Terms & Conditions', '/terms'],
              ].map(([label, path]) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => navigate(path)}
                    className="text-blue-100 transition-colors hover:text-white"
                  >
                    {label}
                  </button>
                </li>
              ))}
              <li>
                <a
                  href={buildWhatsAppUrl(
                    settings.whatsappNumber,
                    'Hello Kisakye Digital Marketplace, I need customer support.',
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-orange-300 transition-colors hover:text-white"
                >
                  WhatsApp Support
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-blue-600 pt-6 text-xs text-blue-100 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {settings.siteName}. Uganda.</p>
          <p>Currency: UGX · MTN Mobile Money & Airtel Money powered by Ssentezo.</p>
        </div>
      </div>
    </footer>
  );
}
