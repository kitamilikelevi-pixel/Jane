import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ShopPage } from './pages/ShopPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { CategoriesPage } from './pages/CategoriesPage.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { BecomeSellerPage } from './pages/BecomeSellerPage.tsx';
import { PlansPage } from './pages/PlansPage.tsx';
import { OrderTrackingPage } from './pages/OrderTrackingPage.tsx';
import { CustomerDashboard } from './pages/CustomerDashboard.tsx';
import { SellerDashboard } from './pages/SellerDashboard.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { WholesalePage } from './pages/WholesalePage.tsx';
import { SupplierDirectoryPage } from './pages/SupplierDirectoryPage.tsx';
import { SellerShopPage } from './pages/SellerShopPage.tsx';
import { RfqPage } from './pages/RfqPage.tsx';
import { MessagesPage } from './pages/MessagesPage.tsx';
import { HelpPage } from './pages/HelpPage.tsx';
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/StaticPages.tsx';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-white p-6 text-center">
          <h1 className="text-2xl font-bold text-neutral-900">Something went wrong</h1>
          <p className="mt-2 max-w-md text-sm text-slate-500">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 h-10 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white"
          >
            Reload Marketplace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function RouterView() {
  const { route, loading, toast } = useApp();

  let page: React.ReactNode;
  if (route === '/') page = <HomePage />;
  else if (route === '/shop') page = <ShopPage />;
  else if (route.startsWith('/shop/')) {
    page = <SellerShopPage sellerId={decodeURIComponent(route.slice('/shop/'.length))} />;
  } else if (route === '/wholesale') page = <WholesalePage />;
  else if (route === '/suppliers') page = <SupplierDirectoryPage />;
  else if (route === '/rfq') page = <RfqPage />;
  else if (route === '/messages') page = <MessagesPage />;
  else if (route === '/help') page = <HelpPage />;
  else if (route.startsWith('/product/')) {
    page = <ProductDetailPage productId={decodeURIComponent(route.slice('/product/'.length))} />;
  } else if (route === '/categories') page = <CategoriesPage />;
  else if (route === '/cart') page = <CartPage />;
  else if (route === '/checkout') page = <CheckoutPage />;
  else if (route === '/auth') page = <AuthPage />;
  else if (route === '/become-seller') page = <BecomeSellerPage />;
  else if (route === '/plans') page = <PlansPage />;
  else if (route === '/track') page = <OrderTrackingPage />;
  else if (route === '/account') page = <CustomerDashboard />;
  else if (route === '/orders') page = <CustomerDashboard initialTab="orders" />;
  else if (route === '/wishlist') page = <CustomerDashboard initialTab="wishlist" />;
  else if (route === '/seller') page = <SellerDashboard />;
  else if (route === '/admin') page = <AdminDashboard />;
  else if (route === '/about') page = <AboutPage />;
  else if (route === '/contact') page = <ContactPage />;
  else if (route === '/privacy') page = <PrivacyPage />;
  else if (route === '/terms') page = <TermsPage />;
  else page = <HomePage />;

  return (
    <div className="flex min-h-screen flex-col bg-white text-neutral-900">
      <Navbar />
      <main className="flex-1">
        {loading ? (
          <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-24 text-sm text-slate-500">
            Loading Kisakye Digital Marketplace...
          </div>
        ) : (
          page
        )}
      </main>
      {route !== '/admin' ? <Footer /> : null}
      <CartDrawer />

      {toast ? (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${
            toast.type === 'error'
              ? 'bg-rose-700 text-white'
              : toast.type === 'success'
                ? 'bg-emerald-700 text-white'
                : 'bg-blue-700 text-white'
          }`}
        >
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <RouterView />
      </AppProvider>
    </ErrorBoundary>
  );
}
