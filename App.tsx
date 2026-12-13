import React, { Suspense, lazy } from 'react';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { BagDrawer } from './components/storefront/BagDrawer.tsx';
import { Footer } from './components/storefront/Footer.tsx';
import { Header } from './components/storefront/Header.tsx';
import { HomePage } from './pages/HomePage.tsx';

const ShopPage = lazy(() =>
  import('./pages/ShopPage.tsx').then((m) => ({ default: m.ShopPage })),
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage.tsx').then((m) => ({ default: m.ProductDetailPage })),
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage.tsx').then((m) => ({ default: m.TrackOrderPage })),
);
const InfoPage = lazy(() =>
  import('./pages/InfoPage.tsx').then((m) => ({ default: m.InfoPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage.tsx').then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const BrandKitPage = lazy(() =>
  import('./pages/BrandKitPage.tsx').then((m) => ({ default: m.BrandKitPage })),
);

const PageLoader: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
    <div className="h-8 w-48 bg-[#F5F6F8] rounded animate-pulse mb-6" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {[1, 2, 3, 4].map((n) => (
        <div
          key={n}
          className="aspect-[3/4] rounded-xl bg-[#F5F6F8] border border-[#E5E7EB] animate-pulse"
        />
      ))}
    </div>
  </div>
);

const ToastStack: React.FC = () => {
  const { toasts } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-3 rounded-lg shadow-lg text-xs font-semibold border pointer-events-auto ${
            t.type === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : 'bg-[#111827] text-white border-[#111827]'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
};

const AppShell: React.FC = () => {
  const { currentPath } = useStore();
  const path = currentPath.replace(/\/+$/, '') || '/';

  // Private Administrator Route (never linked on public storefront)
  if (path === '/admin' || path.startsWith('/admin/')) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F5F6F8] flex items-center justify-center text-sm text-[#6B7280]">
              Loading Administrator Console...
            </div>
          }
        >
          <AdminDashboardPage />
        </Suspense>
        <ToastStack />
      </>
    );
  }

  let pageView: React.ReactNode;
  if (path === '/') {
    pageView = <HomePage />;
  } else if (path === '/shop') {
    pageView = <ShopPage />;
  } else if (path === '/deals') {
    pageView = <ShopPage dealsOnly />;
  } else if (path.startsWith('/category/')) {
    const slug = decodeURIComponent(path.slice('/category/'.length));
    pageView = <ShopPage categorySlug={slug} />;
  } else if (path.startsWith('/product/')) {
    const slug = decodeURIComponent(path.slice('/product/'.length));
    pageView = <ProductDetailPage slug={slug} />;
  } else if (path === '/track-order') {
    pageView = <TrackOrderPage />;
  } else if (path === '/contact') {
    pageView = <InfoPage slug="contact-us" />;
  } else if (path === '/brand-kit') {
    pageView = <BrandKitPage />;
  } else if (path.startsWith('/page/')) {
    const slug = decodeURIComponent(path.slice('/page/'.length));
    pageView = <InfoPage slug={slug} />;
  } else {
    pageView = <HomePage />;
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--mm-bg-primary, #FFFFFF)',
        color: 'var(--mm-text-primary, #111827)',
      }}
    >
      <Header />
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>{pageView}</Suspense>
      </main>
      <Footer />
      <BagDrawer />
      <ToastStack />
    </div>
  );
};

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
