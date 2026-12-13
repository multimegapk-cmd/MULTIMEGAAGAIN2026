import React, { useState } from 'react';
import { Edit2, Plus, Trash2, Upload } from 'lucide-react';
import type {
  HeroSlide,
  HomepageSection,
  Product,
  PromotionalBanner,
  StoreSettings,
  WebsitePage,
} from '../../types/store.ts';
import { SafeImage } from '../../components/common/SafeImage.tsx';
import { adminFetch, uploadAdminImage } from './adminTypes.ts';

interface HomepageEditorProps {
  token: string;
  slides: HeroSlide[];
  sections: HomepageSection[];
  products: Product[];
  settings: StoreSettings;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminHomepageEditorPanel: React.FC<HomepageEditorProps> = ({
  token,
  slides,
  sections,
  products,
  settings,
  onRefresh,
  notify,
}) => {
  const [editingSlideId, setEditingSlideId] = useState<number | null>(null);
  const [headline, setHeadline] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [buttonText, setButtonText] = useState('Shop Now');
  const [buttonLink, setButtonLink] = useState('/shop');
  const [sortOrder, setSortOrder] = useState('1');
  const [isEnabled, setIsEnabled] = useState(true);
  const [autoRotate, setAutoRotate] = useState(settings.heroAutoRotate);
  const [rotateSeconds, setRotateSeconds] = useState(String(settings.heroRotateSeconds));

  const resetSlideForm = () => {
    setEditingSlideId(null);
    setHeadline('');
    setDescription('');
    setImageUrl('');
    setButtonText('Shop Now');
    setButtonLink('/shop');
    setSortOrder(String(slides.length + 1));
    setIsEnabled(true);
  };

  const editSlide = (s: HeroSlide) => {
    setEditingSlideId(s.id);
    setHeadline(s.headline);
    setDescription(s.description);
    setImageUrl(s.imageUrl);
    setButtonText(s.buttonText);
    setButtonLink(s.buttonLink);
    setSortOrder(String(s.sortOrder));
    setIsEnabled(s.isEnabled);
  };

  const handleSlideUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadAdminImage(file, token);
      setImageUrl(url);
      notify('Hero slide image uploaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
    e.target.value = '';
  };

  const saveSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        headline: headline.trim(),
        description,
        imageUrl,
        buttonText,
        buttonLink,
        sortOrder: Number(sortOrder) || 0,
        isEnabled,
      };
      if (editingSlideId) {
        await adminFetch(`/api/admin/hero-slides/${editingSlideId}`, token, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Hero slide updated.');
      } else {
        await adminFetch('/api/admin/hero-slides', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Hero slide added.');
      }
      await onRefresh();
      resetSlideForm();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save slide.', 'error');
    }
  };

  const deleteSlide = async (id: number) => {
    try {
      await adminFetch(`/api/admin/hero-slides/${id}`, token, { method: 'DELETE' });
      await onRefresh();
      notify('Hero slide deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete slide.', 'error');
    }
  };

  const saveAutoRotate = async () => {
    try {
      await adminFetch('/api/admin/settings', token, {
        method: 'PUT',
        body: JSON.stringify({
          heroAutoRotate: autoRotate,
          heroRotateSeconds: Math.max(2, Number(rotateSeconds) || 6),
        }),
      });
      await onRefresh();
      notify('Carousel rotation settings saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save rotation.', 'error');
    }
  };

  const updateSection = async (sec: HomepageSection) => {
    try {
      await adminFetch(`/api/admin/sections/${sec.id}`, token, {
        method: 'PUT',
        body: JSON.stringify(sec),
      });
      await onRefresh();
      notify(`Updated "${sec.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update section.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Homepage Editor</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Control hero carousel slides, auto-rotation, section titles, order, and product selection.
        </p>
      </div>

      {/* Auto-Rotate Config */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={autoRotate}
              onChange={(e) => setAutoRotate(e.target.checked)}
              className="accent-[#FF5A36]"
            />
            Automatic Hero Rotation
          </label>
          <div className="flex items-center gap-2 text-xs">
            <span>Interval (seconds):</span>
            <input
              type="number"
              min={2}
              max={30}
              value={rotateSeconds}
              onChange={(e) => setRotateSeconds(e.target.value)}
              className="w-16 h-8 px-2 rounded border border-[#E5E7EB] tabular-nums"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={saveAutoRotate}
          className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#111827] hover:bg-black cursor-pointer"
        >
          Save Carousel Timing
        </button>
      </div>

      {/* Hero Slides Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={saveSlide}
          className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">
              {editingSlideId ? 'Edit Hero Slide' : 'Add Hero Slide'}
            </h3>
            {editingSlideId && (
              <button
                type="button"
                onClick={resetSlideForm}
                className="text-xs font-medium text-[#FF5A36] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Headline *</label>
            <input
              type="text"
              required
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="EVERYDAY ESSENTIALS, UPGRADED"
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
              <label className="block text-xs font-semibold mb-1">Button Text</label>
              <input
                type="text"
                value={buttonText}
                onChange={(e) => setButtonText(e.target.value)}
                className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Destination Link</label>
              <input
                type="text"
                value={buttonLink}
                onChange={(e) => setButtonLink(e.target.value)}
                placeholder="/shop"
                className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-semibold mb-1">Slide Order</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB] tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="accent-[#FF5A36]"
              />
              Slide Enabled
            </label>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold">Banner Image</label>
            {imageUrl && (
              <div className="aspect-video rounded-lg overflow-hidden border border-[#E5E7EB]">
                <SafeImage src={imageUrl} alt={headline || 'Slide preview'} />
              </div>
            )}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] text-xs font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Slide Image
              <input type="file" accept="image/*" onChange={handleSlideUpload} className="hidden" />
            </label>
            <input
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Or paste image URL"
              className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
            />
          </div>

          <button
            type="submit"
            className="w-full h-10 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
          >
            {editingSlideId ? 'Update Slide' : 'Add Slide'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {slides.map((s) => (
            <div
              key={s.id}
              className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-20 h-12 rounded-lg overflow-hidden border border-[#E5E7EB] bg-[#F5F6F8] shrink-0">
                  <SafeImage src={s.imageUrl} alt={s.headline} />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[#111827] truncate">
                    {s.headline}{' '}
                    {!s.isEnabled && <span className="text-xs text-[#6B7280]">(Disabled)</span>}
                  </div>
                  <div className="text-xs text-[#6B7280] truncate">
                    Order {s.sortOrder} · {s.buttonText} → {s.buttonLink}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => editSlide(s)}
                  className="p-2 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteSlide(s.id)}
                  className="p-2 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Homepage Section Controls */}
      <div className="space-y-4">
        <h3 className="font-display text-base font-bold text-[#111827]">
          Homepage Sections (Order, Visibility &amp; Curated Products)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sections.map((sec) => (
            <SectionEditorCard
              key={sec.id}
              section={sec}
              products={products}
              onSave={updateSection}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

const SectionEditorCard: React.FC<{
  section: HomepageSection;
  products: Product[];
  onSave: (sec: HomepageSection) => Promise<void>;
}> = ({ section, products, onSave }) => {
  const [draft, setDraft] = useState<HomepageSection>(section);
  const [saving, setSaving] = useState(false);

  const isProductSection = ['flash_deals', 'featured', 'best_sellers', 'new_arrivals'].includes(
    section.sectionKey,
  );

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-mono-num uppercase text-[#6B7280]">
          {section.sectionKey}
        </span>
        <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={draft.isEnabled}
            onChange={(e) => setDraft({ ...draft, isEnabled: e.target.checked })}
            className="accent-[#FF5A36]"
          />
          Enabled
        </label>
      </div>

      <input
        type="text"
        value={draft.title}
        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        placeholder="Section title"
        className="w-full h-9 px-3 text-sm font-semibold rounded-lg border border-[#E5E7EB]"
      />

      <input
        type="text"
        value={draft.subtitle}
        onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
        placeholder="Section subtitle"
        className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
      />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Order</label>
          <input
            type="number"
            value={draft.sortOrder}
            onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })}
            className="w-full h-8 px-2.5 text-xs rounded-lg border border-[#E5E7EB] tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">Max Items</label>
          <input
            type="number"
            min={1}
            max={24}
            value={draft.maxItems}
            onChange={(e) => setDraft({ ...draft, maxItems: Number(e.target.value) || 4 })}
            className="w-full h-8 px-2.5 text-xs rounded-lg border border-[#E5E7EB] tabular-nums"
          />
        </div>
      </div>

      {isProductSection && products.length > 0 && (
        <div>
          <div className="text-[11px] font-semibold text-[#6B7280] mb-1">
            Pin Specific Products (optional — leave empty for automatic)
          </div>
          <div className="max-h-28 overflow-y-auto border border-[#E5E7EB] rounded-lg p-2 space-y-1">
            {products.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.selectedProductIds.includes(p.id)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      selectedProductIds: e.target.checked
                        ? [...draft.selectedProductIds, p.id]
                        : draft.selectedProductIds.filter((id) => id !== p.id),
                    })
                  }
                  className="accent-[#FF5A36]"
                />
                <span className="truncate">{p.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          await onSave(draft);
          setSaving(false);
        }}
        className="w-full h-9 rounded-lg text-xs font-semibold text-white bg-[#111827] hover:bg-black cursor-pointer"
      >
        {saving ? 'Saving...' : 'Save Section'}
      </button>
    </div>
  );
};

interface BannersPanelProps {
  token: string;
  settings: StoreSettings;
  banners: PromotionalBanner[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminBannersPanel: React.FC<BannersPanelProps> = ({
  token,
  settings,
  banners,
  onRefresh,
  notify,
}) => {
  const [annEnabled, setAnnEnabled] = useState(settings.announcementEnabled);
  const [annText, setAnnText] = useState(settings.announcementText);
  const [annBg, setAnnBg] = useState(settings.announcementBgColor);
  const [annColor, setAnnColor] = useState(settings.announcementTextColor);
  const [annLink, setAnnLink] = useState(settings.announcementLink);

  const [editingBannerId, setEditingBannerId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [buttonText, setButtonText] = useState('Explore Offers');
  const [buttonLink, setButtonLink] = useState('/deals');
  const [bgColor, setBgColor] = useState('#F5F6F8');
  const [textColor, setTextColor] = useState('#111827');
  const [isActive, setIsActive] = useState(true);

  const saveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/admin/settings', token, {
        method: 'PUT',
        body: JSON.stringify({
          announcementEnabled: annEnabled,
          announcementText: annText,
          announcementBgColor: annBg,
          announcementTextColor: annColor,
          announcementLink: annLink,
        }),
      });
      await onRefresh();
      notify('Announcement bar saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save announcement bar.', 'error');
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadAdminImage(file, token);
      setImageUrl(url);
      notify('Banner image uploaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
    e.target.value = '';
  };

  const saveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        title: title.trim(),
        description,
        imageUrl,
        buttonText,
        buttonLink,
        backgroundColor: bgColor,
        textColor,
        isActive,
        sortOrder: 1,
      };
      if (editingBannerId) {
        await adminFetch(`/api/admin/banners/${editingBannerId}`, token, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Promotional banner updated.');
      } else {
        await adminFetch('/api/admin/banners', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Promotional banner created.');
      }
      await onRefresh();
      setEditingBannerId(null);
      setTitle('');
      setDescription('');
      setImageUrl('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save banner.', 'error');
    }
  };

  const deleteBanner = async (id: number) => {
    try {
      await adminFetch(`/api/admin/banners/${id}`, token, { method: 'DELETE' });
      await onRefresh();
      notify('Banner deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete banner.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Banner Management</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Customize the top announcement bar and mid-page promotional banners.
        </p>
      </div>

      {/* Announcement Bar */}
      <form
        onSubmit={saveAnnouncement}
        className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#111827]">Top Announcement Bar</h3>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={annEnabled}
              onChange={(e) => setAnnEnabled(e.target.checked)}
              className="accent-[#FF5A36]"
            />
            Enabled
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Announcement Text</label>
            <input
              type="text"
              value={annText}
              onChange={(e) => setAnnText(e.target.value)}
              placeholder="MEGA WINTER SALE — UP TO 30% OFF!"
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Link Path or URL</label>
            <input
              type="text"
              value={annLink}
              onChange={(e) => setAnnLink(e.target.value)}
              placeholder="/deals"
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-xs font-semibold">
            Background
            <input
              type="color"
              value={annBg}
              onChange={(e) => setAnnBg(e.target.value)}
              className="w-9 h-9 rounded border border-[#E5E7EB] cursor-pointer"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold">
            Text Colour
            <input
              type="color"
              value={annColor}
              onChange={(e) => setAnnColor(e.target.value)}
              className="w-9 h-9 rounded border border-[#E5E7EB] cursor-pointer"
            />
          </label>
          <button
            type="submit"
            className="ml-auto px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
          >
            Save Announcement Bar
          </button>
        </div>
      </form>

      {/* Promotional Banners */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={saveBanner}
          className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3.5"
        >
          <h3 className="font-display text-sm font-bold">
            {editingBannerId ? 'Edit Promotional Banner' : 'Add Promotional Banner'}
          </h3>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Banner Heading"
            className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short promotional copy"
            className="w-full p-2.5 text-sm rounded-lg border border-[#E5E7EB]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={buttonText}
              onChange={(e) => setButtonText(e.target.value)}
              placeholder="Button label"
              className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
            />
            <input
              type="text"
              value={buttonLink}
              onChange={(e) => setButtonLink(e.target.value)}
              placeholder="/deals"
              className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5E7EB]"
            />
          </div>
          <div className="flex items-center gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              Bg:
              <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5">
              Text:
              <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5 ml-auto cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#FF5A36]"
              />
              Active
            </label>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload Banner Image
            <input type="file" accept="image/*" onChange={handleBannerUpload} className="hidden" />
          </label>
          <button
            type="submit"
            className="w-full h-10 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
          >
            {editingBannerId ? 'Update Banner' : 'Add Promotional Banner'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {banners.map((b) => (
            <div
              key={b.id}
              className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="font-semibold text-sm text-[#111827]">{b.title}</div>
                <div className="text-xs text-[#6B7280] truncate">{b.description}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingBannerId(b.id);
                    setTitle(b.title);
                    setDescription(b.description);
                    setImageUrl(b.imageUrl);
                    setButtonText(b.buttonText);
                    setButtonLink(b.buttonLink);
                    setBgColor(b.backgroundColor);
                    setTextColor(b.textColor);
                    setIsActive(b.isActive);
                  }}
                  className="p-2 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteBanner(b.id)}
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
  );
};

interface PagesPanelProps {
  token: string;
  pages: WebsitePage[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminPagesPanel: React.FC<PagesPanelProps> = ({
  token,
  pages,
  onRefresh,
  notify,
}) => {
  const [selectedId, setSelectedId] = useState<number | null>(pages[0]?.id || null);
  const [title, setTitle] = useState(pages[0]?.title || '');
  const [content, setContent] = useState(pages[0]?.content || '');
  const [isPublished, setIsPublished] = useState(pages[0]?.isPublished ?? true);
  const [showInFooter, setShowInFooter] = useState(pages[0]?.showInFooter ?? true);
  const [saving, setSaving] = useState(false);

  const selectPage = (pg: WebsitePage) => {
    setSelectedId(pg.id);
    setTitle(pg.title);
    setContent(pg.content);
    setIsPublished(pg.isPublished);
    setShowInFooter(pg.showInFooter);
  };

  const startNewPage = () => {
    setSelectedId(null);
    setTitle('');
    setContent('');
    setIsPublished(true);
    setShowInFooter(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { title: title.trim(), content, isPublished, showInFooter };
      if (selectedId) {
        await adminFetch(`/api/admin/pages/${selectedId}`, token, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Page updated.');
      } else {
        await adminFetch('/api/admin/pages', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('New page created.');
      }
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save page.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Policies &amp; Pages</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Edit About Us, Contact Us, Privacy Policy, Terms, Return Policy, and Shipping pages.
          </p>
        </div>
        <button
          type="button"
          onClick={startNewPage}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF5A36] cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Page
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
          {pages.map((pg) => (
            <button
              key={pg.id}
              type="button"
              onClick={() => selectPage(pg)}
              className={`w-full px-4 py-3 text-left flex items-center justify-between hover:bg-[#F5F6F8] cursor-pointer ${
                selectedId === pg.id ? 'bg-[#F5F6F8] font-semibold' : ''
              }`}
            >
              <div>
                <div className="text-sm text-[#111827]">{pg.title}</div>
                <div className="text-xs text-[#6B7280]">/page/{pg.slug}</div>
              </div>
              <span className="text-[11px] text-[#6B7280]">
                {pg.isPublished ? 'Published' : 'Hidden'}
              </span>
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSave}
          className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Page Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Page Content</label>
            <textarea
              rows={10}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full p-3 text-sm rounded-lg border border-[#E5E7EB] leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="accent-[#FF5A36]"
              />
              Published
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={showInFooter}
                onChange={(e) => setShowInFooter(e.target.checked)}
                className="accent-[#FF5A36]"
              />
              Show Link in Footer
            </label>
            <button
              type="submit"
              disabled={saving}
              className="ml-auto px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Page'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
