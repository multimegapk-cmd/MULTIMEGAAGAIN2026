import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ExternalLink,
  FileText,
  FolderTree,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Package,
  Palette,
  Percent,
  PlusCircle,
  Settings,
  Share2,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { formatPKR } from '../../lib/pricing.ts';
import { useStore } from '../../context/StoreContext.tsx';
import type { Product } from '../../types/store.ts';
import { AdminAuthScreen } from './AdminAuthScreen.tsx';
import { AdminCategoriesPanel, AdminSalesPanel } from './AdminCategoriesSalesPanel.tsx';
import {
  AdminBannersPanel,
  AdminHomepageEditorPanel,
  AdminPagesPanel,
} from './AdminContentPanel.tsx';
import { AdminCustomersPanel, AdminOrdersPanel } from './AdminOrdersCustomersPanel.tsx';
import { AdminProductsPanel } from './AdminProductsPanel.tsx';
import {
  AdminAppearancePanel,
  AdminBackupExportPanel,
  AdminNewsletterPanel,
  AdminSocialContactPanel,
  AdminStoreSettingsPanel,
} from './AdminSettingsExportPanel.tsx';
import { adminFetch, type AdminOverviewData, type AdminTabKey } from './adminTypes.ts';

export const AdminDashboardPage: React.FC = () => {
  const { refreshBootstrap, showToast, navigate } = useStore();
  const [authChecking, setAuthChecking] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  // Session token stored strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<{ id: number; email: string; role: string } | null>(
    null,
  );

  const [activeTab, setActiveTab] = useState<AdminTabKey>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  useEffect(() => {
    document.title = 'MULTI MEGA – Administrator Dashboard';
    fetch('/api/admin/auth/status', { cache: 'no-store' })
      .then(async (res) => {
        const text = await res.text();
        let data: { setupRequired?: boolean; error?: string } = {};
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(
            'Backend API (/api/*) is unreachable. Deploy via Wrangler (`npx wrangler deploy`) rather than static-only file upload.',
          );
        }
        if (!res.ok) {
          throw new Error(
            data.error ||
              'Backend database is not connected yet. Configure DATABASE_URL in your hosting environment variables.',
          );
        }
        setSetupRequired(Boolean(data.setupRequired));
        setBackendError(null);
      })
      .catch((err) => {
        setSetupRequired(false);
        setBackendError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the backend API or PostgreSQL database.',
        );
      })
      .finally(() => setAuthChecking(false));
  }, []);

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const data = await adminFetch<AdminOverviewData>('/api/admin/overview', token);
      setOverview(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Session expired.';
      showToast(msg, 'error');
      if (msg.toLowerCase().includes('session') || msg.toLowerCase().includes('auth')) {
        setToken(null);
        setAdminUser(null);
      }
    } finally {
      setLoadingData(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    if (token) {
      loadOverview();
    }
  }, [token, loadOverview]);

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([loadOverview(), refreshBootstrap()]);
  }, [loadOverview, refreshBootstrap]);

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' = 'success') => {
      showToast(msg, type);
    },
    [showToast],
  );

  const handleLogout = () => {
    setToken(null);
    setAdminUser(null);
    setOverview(null);
    showToast('Signed out of Administrator Dashboard.', 'info');
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F5F6F8] flex items-center justify-center text-sm text-[#6B7280]">
        Verifying administrator access...
      </div>
    );
  }

  if (!token) {
    return (
      <AdminAuthScreen
        setupRequired={setupRequired}
        backendError={backendError}
        onAuthenticated={(newToken, admin) => {
          setToken(newToken);
          setAdminUser(admin);
          setSetupRequired(false);
          setBackendError(null);
        }}
      />
    );
  }

  const sidebarItems: { key: AdminTabKey; label: string; icon: React.FC<{ className?: string }> }[] =
    [
      { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { key: 'products', label: 'Products', icon: Package },
      { key: 'add-product', label: 'Add New Product', icon: PlusCircle },
      { key: 'categories', label: 'Categories', icon: FolderTree },
      { key: 'sales', label: 'Sales & Discounts', icon: Percent },
      { key: 'orders', label: 'Orders', icon: ShoppingCart },
      { key: 'customers', label: 'Customers', icon: Users },
      { key: 'homepage', label: 'Homepage Editor', icon: LayoutTemplate },
      { key: 'banners', label: 'Banner Management', icon: Megaphone },
      { key: 'appearance', label: 'Website Appearance', icon: Palette },
      { key: 'social', label: 'Social Media & Contact', icon: Share2 },
      { key: 'settings', label: 'Store Settings', icon: Settings },
      { key: 'pages', label: 'Policies & Pages', icon: FileText },
      { key: 'newsletter', label: 'Newsletter', icon: Mail },
      { key: 'backup', label: 'Backup & Export', icon: Archive },
    ];

  const selectTab = (key: AdminTabKey) => {
    if (key === 'add-product') {
      setEditingProduct(null);
    }
    setActiveTab(key);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col lg:flex-row">
      {/* Sidebar (Desktop + Mobile Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-[#E5E7EB] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#E5E7EB] flex items-center justify-between shrink-0">
          <div>
            <div className="font-display text-base font-extrabold text-[#111827]">
              MULTI MEGA
            </div>
            <div className="text-[11px] text-[#6B7280] truncate max-w-[165px]">
              {adminUser?.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F5F6F8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => selectTab(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF5A36] text-white'
                    : 'text-[#111827] hover:bg-[#F5F6F8]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </nav>
      </aside>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#111827] hover:bg-[#F5F6F8]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-[#111827]">
              {sidebarItems.find((i) => i.key === activeTab)?.label || 'Dashboard'}
            </div>
          </div>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#111827] hover:bg-[#F5F6F8] whitespace-nowrap"
          >
            <span>View Public Store</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {!overview && loadingData ? (
            <div className="py-16 text-center text-sm text-[#6B7280]">
              Loading dashboard data...
            </div>
          ) : !overview ? (
            <div className="py-16 text-center text-sm text-[#6B7280]">
              Unable to load dashboard data.
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-extrabold text-[#111827]">
                      Store Overview
                    </h1>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Real-time store summary for {overview.settings.storeName}.
                    </p>
                  </div>

                  {(!overview.settings.whatsappNumber ||
                    overview.settings.whatsappNumber === '923000000000') && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-amber-900">
                        <strong>Configure your Store WhatsApp Number:</strong> Replace the default
                        placeholder number so Order Now buttons route to your real business WhatsApp.
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('social')}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#111827] whitespace-nowrap cursor-pointer self-start"
                      >
                        Set WhatsApp Number
                      </button>
                    </div>
                  )}

                  {overview.stats.demoProducts > 0 && (
                    <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-[#111827]">
                        <strong>{overview.stats.demoProducts} sample demonstration product(s)</strong>{' '}
                        are currently in your catalogue. Edit them or remove them before accepting
                        live customer orders.
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('products')}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#111827] whitespace-nowrap cursor-pointer self-start"
                      >
                        Manage Products
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      {
                        label: 'Total Products',
                        sub: `${overview.stats.publishedProducts} published · ${overview.stats.lowStockProducts} low stock`,
                        value: String(overview.stats.totalProducts),
                        tab: 'products' as AdminTabKey,
                      },
                      {
                        label: 'Total Categories',
                        sub: `${overview.stats.activeSales} active sale(s)`,
                        value: String(overview.stats.totalCategories),
                        tab: 'categories' as AdminTabKey,
                      },
                      {
                        label: 'Total Orders',
                        sub: `${overview.stats.pendingOrders} pending review`,
                        value: String(overview.stats.totalOrders),
                        tab: 'orders' as AdminTabKey,
                      },
                      {
                        label: 'Total Customers',
                        sub: `${overview.stats.totalSubscribers} newsletter subscriber(s)`,
                        value: String(overview.stats.totalCustomers),
                        tab: 'customers' as AdminTabKey,
                      },
                    ].map((kpi) => (
                      <button
                        key={kpi.label}
                        type="button"
                        onClick={() => selectTab(kpi.tab)}
                        className="bg-white border border-[#E5E7EB] rounded-xl p-4 text-left hover:border-[#FF5A36] transition-colors cursor-pointer"
                      >
                        <div className="text-xs text-[#6B7280]">{kpi.label}</div>
                        <div className="font-display text-2xl font-extrabold text-[#111827] mt-1 tabular-nums">
                          {kpi.value}
                        </div>
                        <div className="text-[11px] text-[#6B7280] mt-1">{kpi.sub}</div>
                      </button>
                    ))}
                  </div>

                  {/* Quick Setup Shortcuts */}
                  <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
                    <h2 className="font-display text-sm font-bold text-[#111827]">
                      Quick Actions
                    </h2>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => selectTab('add-product')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF5A36] cursor-pointer"
                      >
                        + Add New Product
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTab('social')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#E5E7EB] hover:bg-[#F5F6F8] cursor-pointer"
                      >
                        Configure WhatsApp Number
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTab('appearance')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#E5E7EB] hover:bg-[#F5F6F8] cursor-pointer"
                      >
                        Upload Official Logo
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTab('sales')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#E5E7EB] hover:bg-[#F5F6F8] cursor-pointer"
                      >
                        Launch Promotional Sale
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTab('backup')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#E5E7EB] hover:bg-[#F5F6F8] cursor-pointer"
                      >
                        Export Store Backup
                      </button>
                    </div>
                  </div>

                  {/* Recent Orders */}
                  <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                      <h2 className="font-display text-sm font-bold text-[#111827]">
                        Recent Orders
                      </h2>
                      <button
                        type="button"
                        onClick={() => selectTab('orders')}
                        className="text-xs font-semibold text-[#FF5A36] hover:underline cursor-pointer"
                      >
                        View All Orders
                      </button>
                    </div>
                    {overview.orders.length === 0 ? (
                      <div className="p-8 text-center text-xs text-[#6B7280]">
                        No customer orders submitted yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[#F5F6F8] border-b border-[#E5E7EB] text-[#6B7280] font-semibold uppercase tracking-wider">
                              <th className="py-2.5 px-4">Order</th>
                              <th className="py-2.5 px-4">Customer</th>
                              <th className="py-2.5 px-4">Status</th>
                              <th className="py-2.5 px-4 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E7EB]">
                            {overview.orders.slice(0, 5).map((ord) => (
                              <tr key={ord.id} className="hover:bg-[#F5F6F8]/60">
                                <td className="py-2.5 px-4 font-mono-num font-bold text-[#111827]">
                                  {ord.orderNumber}
                                </td>
                                <td className="py-2.5 px-4">
                                  <div className="font-medium text-[#111827]">{ord.customerName}</div>
                                  <div className="text-[11px] text-[#6B7280]">{ord.city || ord.customerPhone}</div>
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="px-2 py-0.5 rounded border border-[#E5E7EB] bg-[#F5F6F8] font-semibold text-[#111827]">
                                    {ord.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                                  {formatPKR(ord.totalAmount, overview.settings.currencySymbol)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(activeTab === 'products' || activeTab === 'add-product') && (
                <AdminProductsPanel
                  mode={activeTab === 'add-product' ? 'editor' : 'list'}
                  token={token}
                  products={overview.products}
                  categories={overview.categories}
                  editingProduct={editingProduct}
                  onEditProduct={(prod) => {
                    setEditingProduct(prod);
                    setActiveTab(prod ? 'add-product' : 'products');
                  }}
                  onSwitchToAdd={() => {
                    setEditingProduct(null);
                    setActiveTab('add-product');
                  }}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'categories' && (
                <AdminCategoriesPanel
                  token={token}
                  categories={overview.categories}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'sales' && (
                <AdminSalesPanel
                  token={token}
                  sales={overview.sales}
                  categories={overview.categories}
                  products={overview.products}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'orders' && (
                <AdminOrdersPanel
                  token={token}
                  orders={overview.orders}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'customers' && (
                <AdminCustomersPanel customers={overview.customers} orders={overview.orders} />
              )}

              {activeTab === 'homepage' && (
                <AdminHomepageEditorPanel
                  token={token}
                  slides={overview.heroSlides}
                  sections={overview.sections}
                  products={overview.products}
                  settings={overview.settings}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'banners' && (
                <AdminBannersPanel
                  token={token}
                  settings={overview.settings}
                  banners={overview.banners}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'appearance' && (
                <AdminAppearancePanel
                  token={token}
                  settings={overview.settings}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'social' && (
                <AdminSocialContactPanel
                  token={token}
                  settings={overview.settings}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'settings' && (
                <AdminStoreSettingsPanel
                  token={token}
                  settings={overview.settings}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'pages' && (
                <AdminPagesPanel
                  token={token}
                  pages={overview.pages}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'newsletter' && (
                <AdminNewsletterPanel
                  token={token}
                  subscribers={overview.subscribers}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}

              {activeTab === 'backup' && (
                <AdminBackupExportPanel
                  token={token}
                  onRefresh={handleRefreshAll}
                  notify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
