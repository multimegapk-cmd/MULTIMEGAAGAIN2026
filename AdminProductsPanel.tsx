import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Eye, EyeOff, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { formatPKR } from '../../lib/pricing.ts';
import type { Category, Product, ProductVariant } from '../../types/store.ts';
import { SafeImage } from '../../components/common/SafeImage.tsx';
import { adminFetch, uploadAdminImage } from './adminTypes.ts';

interface AdminProductsPanelProps {
  mode: 'list' | 'editor';
  token: string;
  products: Product[];
  categories: Category[];
  editingProduct: Product | null;
  onEditProduct: (product: Product | null) => void;
  onSwitchToAdd: () => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminProductsPanel: React.FC<AdminProductsPanelProps> = ({
  mode,
  token,
  products,
  categories,
  editingProduct,
  onEditProduct,
  onSwitchToAdd,
  onRefresh,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');

  // Editor form states
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockQuantity, setStockQuantity] = useState('10');
  const [mainImage, setMainImage] = useState('');
  const [additionalImages, setAdditionalImages] = useState<string[]>([]);
  const [sizesText, setSizesText] = useState('');
  const [colorsText, setColorsText] = useState('');
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (editingProduct) {
      setName(editingProduct.name);
      setSlug(editingProduct.slug);
      setDescription(editingProduct.description);
      setSellingPrice(String(editingProduct.sellingPrice));
      setOriginalPrice(
        editingProduct.originalPrice !== null ? String(editingProduct.originalPrice) : '',
      );
      setCategoryId(editingProduct.categoryId ? String(editingProduct.categoryId) : '');
      setStockQuantity(String(editingProduct.stockQuantity));
      setMainImage(editingProduct.mainImage);
      setAdditionalImages(editingProduct.images.map((i) => i.imageUrl));
      setSizesText(editingProduct.sizes.join(', '));
      setColorsText(editingProduct.colors.join(', '));
      setVariants(editingProduct.variants || []);
      setIsFeatured(editingProduct.isFeatured);
      setIsBestSeller(editingProduct.isBestSeller);
      setIsPublished(editingProduct.isPublished);
    } else {
      setName('');
      setSlug('');
      setDescription('');
      setSellingPrice('');
      setOriginalPrice('');
      setCategoryId(categories[0] ? String(categories[0].id) : '');
      setStockQuantity('10');
      setMainImage('');
      setAdditionalImages([]);
      setSizesText('');
      setColorsText('');
      setVariants([]);
      setIsFeatured(false);
      setIsBestSeller(false);
      setIsPublished(true);
    }
  }, [editingProduct, categories]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (catFilter !== 'all' && String(p.categoryId || '') !== catFilter) return false;
      if (statusFilter === 'published' && !p.isPublished) return false;
      if (statusFilter === 'draft' && p.isPublished) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !p.name.toLowerCase().includes(q) &&
          !(p.categoryName || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [products, catFilter, statusFilter, search]);

  const handleUploadMain = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadAdminImage(file, token);
      setMainImage(url);
      notify('Main product image uploaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleUploadExtra = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadAdminImage(file, token);
        urls.push(url);
      }
      setAdditionalImages((prev) => [...prev, ...urls]);
      notify(`${urls.length} gallery image(s) uploaded.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent, publishState?: boolean) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        description,
        sellingPrice: Number(sellingPrice) || 0,
        originalPrice: originalPrice.trim() ? Number(originalPrice) : null,
        categoryId: categoryId ? Number(categoryId) : null,
        stockQuantity: Math.max(0, Math.floor(Number(stockQuantity) || 0)),
        mainImage: mainImage.trim(),
        additionalImages,
        sizes: sizesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        colors: colorsText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        variants,
        isFeatured,
        isBestSeller,
        isPublished: publishState !== undefined ? publishState : isPublished,
      };

      if (editingProduct) {
        await adminFetch(`/api/admin/products/${editingProduct.id}`, token, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Product updated.');
      } else {
        await adminFetch('/api/admin/products', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Product created.');
      }
      await onRefresh();
      onEditProduct(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePublishQuick = async (p: Product) => {
    try {
      await adminFetch(`/api/admin/products/${p.id}`, token, {
        method: 'PUT',
        body: JSON.stringify({
          name: p.name,
          slug: p.slug,
          description: p.description,
          sellingPrice: p.sellingPrice,
          originalPrice: p.originalPrice,
          categoryId: p.categoryId,
          stockQuantity: p.stockQuantity,
          mainImage: p.mainImage,
          additionalImages: p.images.map((i) => i.imageUrl),
          sizes: p.sizes,
          colors: p.colors,
          variants: p.variants,
          isFeatured: p.isFeatured,
          isBestSeller: p.isBestSeller,
          isPublished: !p.isPublished,
        }),
      });
      await onRefresh();
      notify(p.isPublished ? 'Product moved to Draft.' : 'Product published to storefront.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const deleteProduct = async (p: Product) => {
    try {
      await adminFetch(`/api/admin/products/${p.id}`, token, { method: 'DELETE' });
      await onRefresh();
      notify(`Deleted "${p.name}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete product.', 'error');
    }
  };

  const clearDemoProducts = async () => {
    try {
      const res = await adminFetch<{ deletedCount: number }>(
        '/api/admin/products/demo/clear',
        token,
        { method: 'DELETE' },
      );
      await onRefresh();
      notify(`Removed ${res.deletedCount} sample product(s).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to clear sample products.', 'error');
    }
  };

  if (mode === 'editor') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#111827]">
              {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Add New Product'}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Changes appear immediately on the public storefront once published.
            </p>
          </div>
          {editingProduct && (
            <button
              type="button"
              onClick={() => onEditProduct(null)}
              className="px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
            >
              Cancel Editing
            </button>
          )}
        </div>

        <form onSubmit={(e) => handleSaveProduct(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Main Fields */}
          <div className="lg:col-span-8 space-y-5 bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Wireless Noise-Canceling Headphones"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  SEO Slug (auto-generated if empty)
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="wireless-headphones"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1">
                Product Description
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe features, materials, dimensions, and package contents..."
                className="w-full p-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Selling Price (PKR) *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="2499"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] tabular-nums focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Original Price (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="3200"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] tabular-nums focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Stock Quantity *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] tabular-nums focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Sizes (comma-separated)
                </label>
                <input
                  type="text"
                  value={sizesText}
                  onChange={(e) => setSizesText(e.target.value)}
                  placeholder="S, M, L, XL"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Colours (comma-separated)
                </label>
                <input
                  type="text"
                  value={colorsText}
                  onChange={(e) => setColorsText(e.target.value)}
                  placeholder="Black, White, Olive"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
            </div>

            {/* Variants Builder */}
            <div className="pt-2 border-t border-[#E5E7EB] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111827]">
                  Custom Variants (Optional)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setVariants((prev) => [
                      ...prev,
                      { label: '', size: '', color: '', stockQuantity: 5, sku: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A36] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Variant
                </button>
              </div>
              {variants.map((v, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={v.label}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                      )
                    }
                    placeholder="Variant label (e.g. 64GB Black)"
                    className="col-span-5 h-9 px-2.5 text-xs rounded-lg border border-[#E5E7EB]"
                  />
                  <input
                    type="number"
                    value={v.priceOverride ?? ''}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                priceOverride: e.target.value ? Number(e.target.value) : null,
                              }
                            : item,
                        ),
                      )
                    }
                    placeholder="Price override"
                    className="col-span-3 h-9 px-2.5 text-xs rounded-lg border border-[#E5E7EB]"
                  />
                  <input
                    type="number"
                    value={v.stockQuantity}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, stockQuantity: Number(e.target.value) || 0 } : item,
                        ),
                      )
                    }
                    placeholder="Stock"
                    className="col-span-3 h-9 px-2.5 text-xs rounded-lg border border-[#E5E7EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 p-2 text-[#6B7280] hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Right Media & Publishing Sidebar */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#111827] mb-1">
                  Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#FF5A36]"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
                <label className="flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="accent-[#FF5A36]"
                  />
                  Published (visible on store)
                </label>
                <label className="flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="accent-[#FF5A36]"
                  />
                  Featured Product
                </label>
                <label className="flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBestSeller}
                    onChange={(e) => setIsBestSeller(e.target.checked)}
                    className="accent-[#FF5A36]"
                  />
                  Best Seller
                </label>
              </div>
            </div>

            {/* Images */}
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
              <div className="text-xs font-semibold text-[#111827]">Main Product Image</div>
              <div className="aspect-square rounded-lg overflow-hidden bg-[#F5F6F8] border border-[#E5E7EB] relative">
                <SafeImage src={mainImage} alt={name || 'Product preview'} />
                {mainImage && (
                  <button
                    type="button"
                    onClick={() => setMainImage('')}
                    aria-label="Remove main image"
                    className="absolute top-2 right-2 p-1.5 rounded-md bg-white border border-[#E5E7EB] text-red-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <label className="w-full h-10 px-3 rounded-lg border border-dashed border-[#9CA3AF] hover:border-[#FF5A36] bg-[#F5F6F8] flex items-center justify-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Uploading...' : 'Upload Main Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={handleUploadMain}
                  className="hidden"
                />
              </label>

              <input
                type="text"
                value={mainImage}
                onChange={(e) => setMainImage(e.target.value)}
                placeholder="Or paste image URL / path"
                className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
              />

              <div className="pt-3 border-t border-[#E5E7EB] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111827]">Additional Gallery</span>
                  <label className="text-xs font-semibold text-[#FF5A36] hover:underline cursor-pointer">
                    + Upload
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploading}
                      onChange={handleUploadExtra}
                      className="hidden"
                    />
                  </label>
                </div>
                {additionalImages.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {additionalImages.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative aspect-square rounded-md overflow-hidden border border-[#E5E7EB]"
                      >
                        <SafeImage src={url} alt={`Extra ${idx + 1}`} />
                        <button
                          type="button"
                          onClick={() =>
                            setAdditionalImages((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 p-0.5 rounded bg-white text-red-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Save Actions */}
            <div className="space-y-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer disabled:opacity-60"
              >
                {saving
                  ? 'Saving...'
                  : editingProduct
                    ? 'Save Product Changes'
                    : isPublished
                      ? 'Publish Product'
                      : 'Save Product Draft'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={(e) => handleSaveProduct(e, false)}
                className="w-full h-10 rounded-lg text-xs font-semibold border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-[#111827] cursor-pointer"
              >
                Save as Draft (Unpublished)
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  const demoCount = products.filter((p) => p.isDemo).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Products</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Manage catalogue items, pricing, stock, and visibility.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {demoCount > 0 && (
            <button
              type="button"
              onClick={clearDemoProducts}
              className="px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-red-50 hover:text-red-700 text-xs font-semibold text-[#111827] cursor-pointer"
            >
              Remove {demoCount} Sample Items
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-3.5 rounded-xl border border-[#E5E7EB]">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products..."
            className="w-full h-9 pl-9 pr-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="h-9 px-3 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="h-9 px-3 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Drafts</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F6F8] border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-sm">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#6B7280]">
                    No products match your filters.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F5F6F8]/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E5E7EB] bg-[#F5F6F8] shrink-0">
                          <SafeImage src={p.mainImage} alt={p.name} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#111827] truncate max-w-[220px]">
                            {p.name}
                          </div>
                          <div className="text-xs text-[#6B7280]">
                            {p.isDemo ? 'Sample Item' : p.slug}
                            {p.isFeatured ? ' · Featured' : ''}
                            {p.isBestSeller ? ' · Best Seller' : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B7280]">{p.categoryName}</td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <div className="font-semibold text-[#111827]">
                        {formatPKR(p.effectivePrice)}
                      </div>
                      {p.activeSaleBadge && (
                        <div className="text-[11px] text-[#FF5A36]">
                          {p.activeSaleBadge} (-{p.discountPercent}%)
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium">
                      <span className={p.stockQuantity <= 5 ? 'text-amber-700' : 'text-[#111827]'}>
                        {p.stockQuantity}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <button
                        type="button"
                        onClick={() => togglePublishQuick(p)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                          p.isPublished
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#F5F6F8] text-[#6B7280]'
                        }`}
                      >
                        {p.isPublished ? (
                          <>
                            <Eye className="w-3 h-3" /> Published
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" /> Draft
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditProduct(p)}
                          aria-label={`Edit ${p.name}`}
                          className="p-2 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteProduct(p)}
                          aria-label={`Delete ${p.name}`}
                          className="p-2 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
