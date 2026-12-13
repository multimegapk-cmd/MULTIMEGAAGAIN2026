import React, { useState } from 'react';
import { Edit2, Plus, Trash2, Upload } from 'lucide-react';
import type { Category, Product, Sale } from '../../types/store.ts';
import { isSaleCurrentlyActive } from '../../lib/pricing.ts';
import { AVAILABLE_CATEGORY_ICONS, CategoryIcon } from '../../components/common/CategoryIcon.tsx';
import { SafeImage } from '../../components/common/SafeImage.tsx';
import { adminFetch, uploadAdminImage } from './adminTypes.ts';

interface CategoriesPanelProps {
  token: string;
  categories: Category[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminCategoriesPanel: React.FC<CategoriesPanelProps> = ({
  token,
  categories,
  onRefresh,
  notify,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('Package');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setIcon('Package');
    setImageUrl('');
    setSortOrder(String(categories.length + 1));
    setIsActive(true);
  };

  const startEdit = (c: Category) => {
    setEditingId(c.id);
    setName(c.name);
    setDescription(c.description);
    setIcon(c.icon || 'Package');
    setImageUrl(c.imageUrl || '');
    setSortOrder(String(c.sortOrder));
    setIsActive(c.isActive);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadAdminImage(file, token);
      setImageUrl(url);
      notify('Category image uploaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description,
        icon,
        imageUrl,
        sortOrder: Number(sortOrder) || 0,
        isActive,
      };
      if (editingId) {
        await adminFetch(`/api/admin/categories/${editingId}`, token, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Category updated.');
      } else {
        await adminFetch('/api/admin/categories', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Category created.');
      }
      await onRefresh();
      resetForm();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save category.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Category) => {
    try {
      await adminFetch(`/api/admin/categories/${c.id}`, token, { method: 'DELETE' });
      await onRefresh();
      notify(`Deleted category "${c.name}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete category.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Categories</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Manage store departments, display icons, images, and navigation ordering.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#111827]">
              {editingId ? 'Edit Category' : 'New Category'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-[#FF5A36] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Category Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Smart Gadgets"
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Icon</label>
              <select
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-full h-10 px-2.5 text-sm rounded-lg border border-[#E5E7EB] bg-white"
              >
                {AVAILABLE_CATEGORY_ICONS.map((ic) => (
                  <option key={ic} value={ic}>
                    {ic}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Sort Order</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold">Category Image (Optional)</label>
            {imageUrl && (
              <div className="w-20 h-20 rounded-lg overflow-hidden border border-[#E5E7EB]">
                <SafeImage src={imageUrl} alt={name} />
              </div>
            )}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] text-xs font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Image
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#FF5A36]"
            />
            Active (visible on storefront)
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-10 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
          >
            {saving ? 'Saving...' : editingId ? 'Update Category' : 'Add Category'}
          </button>
        </form>

        {/* List */}
        <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="divide-y divide-[#E5E7EB]">
            {categories.map((cat) => (
              <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#F5F6F8] border border-[#E5E7EB] flex items-center justify-center shrink-0 overflow-hidden">
                    {cat.imageUrl ? (
                      <SafeImage src={cat.imageUrl} alt={cat.name} />
                    ) : (
                      <CategoryIcon name={cat.icon} className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#111827] flex items-center gap-2">
                      <span className="truncate">{cat.name}</span>
                      {!cat.isActive && (
                        <span className="text-[11px] text-[#6B7280]">(Hidden)</span>
                      )}
                    </div>
                    <div className="text-xs text-[#6B7280] truncate">
                      /{cat.slug} · Order {cat.sortOrder} · {cat.productCount ?? 0} products
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(cat)}
                    className="p-2 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(cat)}
                    className="p-2 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface SalesPanelProps {
  token: string;
  sales: Sale[];
  categories: Category[];
  products: Product[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminSalesPanel: React.FC<SalesPanelProps> = ({
  token,
  sales,
  categories,
  products,
  onRefresh,
  notify,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [badgeText, setBadgeText] = useState('SALE');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('20');
  const [scope, setScope] = useState<'all' | 'categories' | 'products'>('categories');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [showBanner, setShowBanner] = useState(true);
  const [bannerHeading, setBannerHeading] = useState('');
  const [bannerDescription, setBannerDescription] = useState('');
  const [showCountdown, setShowCountdown] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setBadgeText('SALE');
    setDiscountType('percentage');
    setDiscountValue('20');
    setScope('categories');
    setSelectedCategoryIds([]);
    setSelectedProductIds([]);
    setStartDate('');
    setEndDate('');
    setIsActive(true);
    setShowBanner(true);
    setBannerHeading('');
    setBannerDescription('');
    setShowCountdown(false);
  };

  const loadSale = (s: Sale) => {
    setEditingId(s.id);
    setName(s.name);
    setBadgeText(s.badgeText);
    setDiscountType(s.discountType);
    setDiscountValue(String(s.discountValue));
    setScope(s.scope);
    setSelectedCategoryIds(s.categoryIds);
    setSelectedProductIds(s.productIds);
    setStartDate(s.startDate ? s.startDate.slice(0, 16) : '');
    setEndDate(s.endDate ? s.endDate.slice(0, 16) : '');
    setIsActive(s.isActive);
    setShowBanner(s.showBanner);
    setBannerHeading(s.bannerHeading);
    setBannerDescription(s.bannerDescription);
    setShowCountdown(s.showCountdown);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        badgeText: badgeText.trim() || 'SALE',
        discountType,
        discountValue: Number(discountValue) || 0,
        scope,
        categoryIds: selectedCategoryIds,
        productIds: selectedProductIds,
        startDate: startDate ? new Date(startDate).toISOString() : null,
        endDate: endDate ? new Date(endDate).toISOString() : null,
        isActive,
        showBanner,
        bannerHeading: bannerHeading.trim(),
        bannerDescription: bannerDescription.trim(),
        showCountdown,
      };
      if (editingId) {
        await adminFetch(`/api/admin/sales/${editingId}`, token, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Sale campaign updated.');
      } else {
        await adminFetch('/api/admin/sales', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Sale campaign created.');
      }
      await onRefresh();
      resetForm();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save sale.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleSaleActive = async (s: Sale) => {
    try {
      await adminFetch(`/api/admin/sales/${s.id}`, token, {
        method: 'PUT',
        body: JSON.stringify({ ...s, isActive: !s.isActive }),
      });
      await onRefresh();
      notify(s.isActive ? 'Sale deactivated; normal prices restored.' : 'Sale activated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to toggle sale.', 'error');
    }
  };

  const deleteSale = async (id: number) => {
    try {
      await adminFetch(`/api/admin/sales/${id}`, token, { method: 'DELETE' });
      await onRefresh();
      notify('Sale deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete sale.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">
          Sales &amp; Discount Campaigns
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Create percentage or fixed-PKR discounts without stacking. Normal prices automatically
          restore when a campaign ends or is deactivated.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#111827]">
              {editingId ? 'Edit Campaign' : 'Create Sale Campaign'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-[#FF5A36] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Sale Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mega Winter Sale"
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Sale Badge Text</label>
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="WINTER SALE"
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Discount Type</label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] bg-white"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (PKR)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {discountType === 'percentage' ? 'Discount (%)' : 'Discount (Rs.)'}
              </label>
              <input
                type="number"
                min={0}
                max={discountType === 'percentage' ? 95 : undefined}
                required
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Applies To</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] bg-white"
            >
              <option value="all">All Published Products</option>
              <option value="categories">Selected Categories</option>
              <option value="products">Specific Products</option>
            </select>
          </div>

          {scope === 'categories' && (
            <div className="max-h-40 overflow-y-auto border border-[#E5E7EB] rounded-lg p-3 space-y-1.5">
              {categories.map((cat) => (
                <label key={cat.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCategoryIds.includes(cat.id)}
                    onChange={(e) =>
                      setSelectedCategoryIds((prev) =>
                        e.target.checked
                          ? [...prev, cat.id]
                          : prev.filter((id) => id !== cat.id),
                      )
                    }
                    className="accent-[#FF5A36]"
                  />
                  <span>{cat.name}</span>
                </label>
              ))}
            </div>
          )}

          {scope === 'products' && (
            <div className="max-h-44 overflow-y-auto border border-[#E5E7EB] rounded-lg p-3 space-y-1.5">
              {products.map((prod) => (
                <label key={prod.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedProductIds.includes(prod.id)}
                    onChange={(e) =>
                      setSelectedProductIds((prev) =>
                        e.target.checked
                          ? [...prev, prod.id]
                          : prev.filter((id) => id !== prod.id),
                      )
                    }
                    className="accent-[#FF5A36]"
                  />
                  <span className="truncate">{prod.name}</span>
                </label>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Start Date (Optional)</label>
              <input
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-[#E5E7EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">End Date (Optional)</label>
              <input
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-[#E5E7EB]"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#FF5A36]"
              />
              Campaign Active
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={showBanner}
                onChange={(e) => setShowBanner(e.target.checked)}
                className="accent-[#FF5A36]"
              />
              Show Homepage Promotional Banner
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={showCountdown}
                onChange={(e) => setShowCountdown(e.target.checked)}
                className="accent-[#FF5A36]"
              />
              Show Countdown Timer (requires End Date)
            </label>
          </div>

          {showBanner && (
            <div className="space-y-2.5">
              <input
                type="text"
                value={bannerHeading}
                onChange={(e) => setBannerHeading(e.target.value)}
                placeholder="Banner Heading (e.g., Mega Winter Sale — 30% Off)"
                className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
              />
              <input
                type="text"
                value={bannerDescription}
                onChange={(e) => setBannerDescription(e.target.value)}
                placeholder="Banner short description"
                className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full h-10 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : editingId ? 'Update Campaign' : 'Create Sale'}
          </button>
        </form>

        {/* Active & Scheduled Sales List */}
        <div className="lg:col-span-7 space-y-3">
          {sales.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-sm text-[#6B7280]">
              No promotional sales created yet. Use the form on the left to launch a campaign.
            </div>
          ) : (
            sales.map((s) => {
              const live = isSaleCurrentlyActive(s);
              return (
                <div
                  key={s.id}
                  className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display text-sm font-bold text-[#111827]">
                        {s.name}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FF5A36] text-white">
                        {s.badgeText}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                          live
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#F5F6F8] text-[#6B7280]'
                        }`}
                      >
                        {live ? 'Live Now' : s.isActive ? 'Scheduled / Ended' : 'Inactive'}
                      </span>
                    </div>
                    <div className="text-xs text-[#6B7280]">
                      Discount:{' '}
                      <strong className="text-[#111827]">
                        {s.discountType === 'percentage'
                          ? `${s.discountValue}%`
                          : `Rs. ${s.discountValue}`}
                      </strong>{' '}
                      · Scope: {s.scope}
                      {s.endDate ? ` · Ends ${new Date(s.endDate).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleSaleActive(s)}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold hover:bg-[#F5F6F8] cursor-pointer"
                    >
                      {s.isActive ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => loadSale(s)}
                      className="p-2 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSale(s.id)}
                      className="p-2 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
