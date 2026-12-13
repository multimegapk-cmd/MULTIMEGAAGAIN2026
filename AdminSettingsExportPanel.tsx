import React, { useState } from 'react';
import { Download, FileArchive, Trash2, Upload } from 'lucide-react';
import type { NewsletterSubscriber, StoreSettings } from '../../types/store.ts';
import { BrandLogo } from '../../components/common/BrandLogo.tsx';
import { adminFetch, uploadAdminImage } from './adminTypes.ts';

interface AppearancePanelProps {
  token: string;
  settings: StoreSettings;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminAppearancePanel: React.FC<AppearancePanelProps> = ({
  token,
  settings,
  onRefresh,
  notify,
}) => {
  const [draft, setDraft] = useState<StoreSettings>(settings);
  const [saving, setSaving] = useState(false);

  const handleUpload = async (field: 'logoUrl' | 'faviconUrl', file?: File) => {
    if (!file) return;
    try {
      const url = await uploadAdminImage(file, token);
      setDraft((prev) => ({ ...prev, [field]: url }));
      notify(field === 'logoUrl' ? 'Logo uploaded. Click Save Changes to apply.' : 'Favicon uploaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminFetch('/api/admin/settings', token, {
        method: 'PUT',
        body: JSON.stringify({
          storeName: draft.storeName,
          tagline: draft.tagline,
          storeDescription: draft.storeDescription,
          logoUrl: draft.logoUrl,
          faviconUrl: draft.faviconUrl,
          primaryAccentColor: draft.primaryAccentColor,
          accentHoverColor: draft.accentHoverColor,
          backgroundColor: draft.backgroundColor,
          secondaryBackgroundColor: draft.secondaryBackgroundColor,
          textColor: draft.textColor,
          secondaryTextColor: draft.secondaryTextColor,
          buttonColor: draft.buttonColor,
        }),
      });
      await onRefresh();
      notify('Website appearance saved and published.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save appearance.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const resetColors = () => {
    setDraft((prev) => ({
      ...prev,
      primaryAccentColor: '#FF5A36',
      accentHoverColor: '#E04826',
      backgroundColor: '#FFFFFF',
      secondaryBackgroundColor: '#F5F6F8',
      textColor: '#111827',
      secondaryTextColor: '#6B7280',
      buttonColor: '#FF5A36',
    }));
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Website Appearance</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Upload your official MULTI MEGA logo (preserved without distortion) and customize store
          identity and colours.
        </p>
      </div>

      {/* Logo & Favicon */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-5">
        <h3 className="font-display text-sm font-bold text-[#111827]">Official Brand Logo &amp; Favicon</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-[#F5F6F8] border border-[#E5E7EB] flex items-center justify-center min-h-[84px]">
              <BrandLogo logoUrl={draft.logoUrl} storeName={draft.storeName} size="lg" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {draft.logoUrl ? 'Replace Logo' : 'Upload Logo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUpload('logoUrl', e.target.files?.[0])}
                  className="hidden"
                />
              </label>
              {draft.logoUrl && (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, logoUrl: '' }))}
                  className="px-3 py-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  Remove Logo
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#111827]">Favicon</div>
            <div className="flex items-center gap-3">
              {draft.faviconUrl && (
                <img
                  src={draft.faviconUrl}
                  alt="Favicon preview"
                  className="w-9 h-9 rounded border border-[#E5E7EB] object-contain bg-white p-1"
                />
              )}
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Favicon
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUpload('faviconUrl', e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Designed Brand Assets Preview & Download */}
        <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
          <div className="text-xs font-semibold text-[#111827]">
            Designed MULTI MEGA Brand Assets (Download &amp; Upload Manually)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/brand/multimega-primary-logo.jpg"
                  alt="Designed MULTI MEGA Primary Logo"
                  referrerPolicy="no-referrer"
                  className="h-12 w-20 rounded border border-[#E5E7EB] bg-white object-contain p-1 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#111827] truncate">
                    Primary Horizontal Logo
                  </div>
                  <div className="text-[11px] text-[#6B7280]">Header &amp; Footer</div>
                </div>
              </div>
              <a
                href="/brand/multimega-primary-logo.jpg"
                download="multimega-primary-logo.jpg"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] hover:bg-[#E5E7EB]/40 text-xs font-semibold text-[#111827] shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Save
              </a>
            </div>

            <div className="p-3 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/brand/multimega-icon-favicon.jpg"
                  alt="Designed MULTI MEGA Square Icon"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded border border-[#E5E7EB] bg-white object-contain p-1 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#111827] truncate">
                    Square Icon / Favicon
                  </div>
                  <div className="text-[11px] text-[#6B7280]">Browser Tab Icon</div>
                </div>
              </div>
              <a
                href="/brand/multimega-icon-favicon.jpg"
                download="multimega-icon-favicon.jpg"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] hover:bg-[#E5E7EB]/40 text-xs font-semibold text-[#111827] shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> Save
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Store Identity */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-sm font-bold text-[#111827]">Website Identity</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Store Name</label>
            <input
              type="text"
              value={draft.storeName}
              onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Tagline</label>
            <input
              type="text"
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Store Description</label>
          <textarea
            rows={2}
            value={draft.storeDescription}
            onChange={(e) => setDraft({ ...draft, storeDescription: e.target.value })}
            className="w-full p-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>
      </div>

      {/* Color Theme Controls */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#111827]">Colour System</h3>
          <button
            type="button"
            onClick={resetColors}
            className="text-xs font-semibold text-[#FF5A36] hover:underline cursor-pointer"
          >
            Reset to Default Palette
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {(
            [
              ['primaryAccentColor', 'Primary Accent'],
              ['accentHoverColor', 'Accent Hover'],
              ['buttonColor', 'Button Colour'],
              ['backgroundColor', 'Background'],
              ['secondaryBackgroundColor', 'Secondary Bg'],
              ['textColor', 'Primary Text'],
              ['secondaryTextColor', 'Secondary Text'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] text-xs font-medium"
            >
              <div>
                <div>{label}</div>
                <div className="font-mono-num text-[11px] text-[#6B7280]">{draft[key]}</div>
              </div>
              <input
                type="color"
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                className="w-8 h-8 rounded border border-[#E5E7EB] cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
      >
        {saving ? 'Saving...' : 'Save Appearance Changes'}
      </button>
    </form>
  );
};

export const AdminSocialContactPanel: React.FC<AppearancePanelProps> = ({
  token,
  settings,
  onRefresh,
  notify,
}) => {
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber);
  const [instagramUrl, setInstagramUrl] = useState(settings.instagramUrl);
  const [facebookUrl, setFacebookUrl] = useState(settings.facebookUrl);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail);
  const [businessPhone, setBusinessPhone] = useState(settings.businessPhone);
  const [businessAddress, setBusinessAddress] = useState(settings.businessAddress);
  const [businessHours, setBusinessHours] = useState(settings.businessHours);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminFetch('/api/admin/settings', token, {
        method: 'PUT',
        body: JSON.stringify({
          whatsappNumber: whatsappNumber.trim(),
          instagramUrl: instagramUrl.trim(),
          facebookUrl: facebookUrl.trim(),
          contactEmail: contactEmail.trim(),
          businessPhone: businessPhone.trim(),
          businessAddress: businessAddress.trim(),
          businessHours: businessHours.trim(),
        }),
      });
      await onRefresh();
      notify('WhatsApp, social media, and contact settings saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save contact settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">
          Social Media &amp; Contact Settings
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Every Order Now button and footer link updates immediately when you save these settings.
        </p>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-4 max-w-2xl">
        <div className="p-4 rounded-xl bg-[#F5F6F8] border border-[#E5E7EB] space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-[#111827]">
            Store WhatsApp Number *
          </label>
          <input
            type="text"
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="923001234567 (international format without +)"
            className="w-full h-10 px-3 text-sm font-mono-num rounded-lg border border-[#E5E7EB] bg-white"
          />
          <p className="text-xs text-[#6B7280]">
            Enter digits with country code (for Pakistan: <code>923XXXXXXXXX</code>). Every
            Order Now and Bag WhatsApp button automatically uses this saved number.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Instagram Profile URL (leave blank to hide icon)
          </label>
          <input
            type="url"
            value={instagramUrl}
            onChange={(e) => setInstagramUrl(e.target.value)}
            placeholder="https://instagram.com/multimegapk"
            className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Facebook Page URL (leave blank to hide icon)
          </label>
          <input
            type="url"
            value={facebookUrl}
            onChange={(e) => setFacebookUrl(e.target.value)}
            placeholder="https://facebook.com/multimegapk"
            className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Contact Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Business Phone</label>
            <input
              type="text"
              value={businessPhone}
              onChange={(e) => setBusinessPhone(e.target.value)}
              placeholder="+92 300 0000000"
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Business Address</label>
            <input
              type="text"
              value={businessAddress}
              onChange={(e) => setBusinessAddress(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Support Hours</label>
            <input
              type="text"
              value={businessHours}
              onChange={(e) => setBusinessHours(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
};

export const AdminStoreSettingsPanel: React.FC<AppearancePanelProps> = ({
  token,
  settings,
  onRefresh,
  notify,
}) => {
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [orderPrefix, setOrderPrefix] = useState(settings.orderPrefix);
  const [shippingNote, setShippingNote] = useState(settings.shippingNote);
  const [footerCopyright, setFooterCopyright] = useState(settings.footerCopyright);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/admin/settings', token, {
        method: 'PUT',
        body: JSON.stringify({
          currencySymbol,
          orderPrefix,
          shippingNote,
          footerCopyright,
        }),
      });
      await onRefresh();
      notify('Store settings updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update settings.', 'error');
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminFetch<{ message: string }>('/api/admin/auth/change-password', token, {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify(res.message || 'Password updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Password change failed.', 'error');
    }
  };

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Store Settings</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Configure currency display, order numbering, checkout notes, and administrator security.
        </p>
      </div>

      <form
        onSubmit={saveGeneral}
        className="bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Currency Display</label>
            <input
              type="text"
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Order Number Prefix</label>
            <input
              type="text"
              value={orderPrefix}
              onChange={(e) => setOrderPrefix(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Checkout Shipping Notice</label>
          <textarea
            rows={2}
            value={shippingNote}
            onChange={(e) => setShippingNote(e.target.value)}
            className="w-full p-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Footer Copyright</label>
          <input
            type="text"
            value={footerCopyright}
            onChange={(e) => setFooterCopyright(e.target.value)}
            className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#FF5A36] hover:bg-[#E04826] cursor-pointer"
        >
          Save Store Settings
        </button>
      </form>

      <form
        onSubmit={changePassword}
        className="bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-4"
      >
        <h3 className="font-display text-sm font-bold text-[#111827]">
          Update Administrator Password
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 chars)"
            className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#111827] hover:bg-black cursor-pointer"
        >
          Change Password
        </button>
      </form>
    </div>
  );
};

export const AdminNewsletterPanel: React.FC<{
  token: string;
  subscribers: NewsletterSubscriber[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}> = ({ token, subscribers, onRefresh, notify }) => {
  const exportCsv = () => {
    const csv = ['Email,Subscribed At', ...subscribers.map((s) => `${s.email},${s.createdAt}`)].join(
      '\n',
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'multimega-newsletter-subscribers.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const remove = async (id: number) => {
    try {
      await adminFetch(`/api/admin/newsletter/${id}`, token, { method: 'DELETE' });
      await onRefresh();
      notify('Subscriber removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111827]">Newsletter Subscribers</h2>
          <p className="text-xs text-[#6B7280] mt-0.5 tabular-nums">
            {subscribers.length} subscriber(s)
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={subscribers.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
        {subscribers.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6B7280]">No subscribers yet.</div>
        ) : (
          subscribers.map((s) => (
            <div key={s.id} className="px-4 py-3 flex items-center justify-between text-sm">
              <div>
                <div className="font-medium text-[#111827]">{s.email}</div>
                <div className="text-xs text-[#6B7280]">
                  Joined {new Date(s.createdAt).toLocaleDateString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => remove(s.id)}
                className="p-2 rounded-lg text-[#6B7280] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const AdminBackupExportPanel: React.FC<{
  token: string;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}> = ({ token, onRefresh, notify }) => {
  const [downloadingData, setDownloadingData] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');

  const downloadAuthenticatedFile = async (url: string, filename: string) => {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error('Export request failed.');
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  };

  const handleDataBackup = async (includeOrders: boolean) => {
    setDownloadingData(true);
    try {
      await downloadAuthenticatedFile(
        `/api/admin/export/data?includeOrders=${includeOrders ? '1' : '0'}`,
        `multimega-store-backup-${new Date().toISOString().slice(0, 10)}.json`,
      );
      notify('Store backup JSON downloaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backup download failed.', 'error');
    } finally {
      setDownloadingData(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoring(true);
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      const data = await adminFetch<{
        ok: boolean;
        categoriesImported: number;
        productsImported: number;
        salesImported: number;
        ordersImported: number;
      }>('/api/admin/import/data', token, {
        method: 'POST',
        body: JSON.stringify({ mode: restoreMode, backup }),
      });
      await onRefresh();
      notify(
        `Restore complete: ${data.productsImported} products, ${data.categoriesImported} categories, ${data.ordersImported} orders imported.`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to restore backup file.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Backup &amp; Restore</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          All products, categories, orders, settings, and uploaded images persist in PostgreSQL and
          your configured cloud storage adapter. Export or restore portable JSON backups anytime.
        </p>
      </div>

      {/* Store Data JSON Backup */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-lg bg-[#FF5A36]/10 text-[#FF5A36] flex items-center justify-center shrink-0">
            <FileArchive className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-[#111827]">
              Store Catalogue &amp; Data Backup (JSON)
            </h3>
            <p className="text-sm text-[#6B7280]">
              Export products, categories, sales campaigns, theme settings, pages, and optional
              order and customer records from PostgreSQL as a portable JSON file.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={downloadingData}
            onClick={() => handleDataBackup(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-xs font-semibold text-[#111827] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Catalogue &amp; Settings Only
          </button>
          <button
            type="button"
            disabled={downloadingData}
            onClick={() => handleDataBackup(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] hover:bg-[#E5E7EB]/60 text-xs font-semibold text-[#111827] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Full Store Backup (with Orders)
          </button>
        </div>
      </div>

      {/* Store Data JSON Restore */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-[#111827]">
            Restore or Migrate Store Backup (JSON)
          </h3>
          <p className="text-sm text-[#6B7280]">
            Import a previously exported MULTI MEGA backup JSON when migrating between hosting
            providers or databases. Safe Merge preserves existing records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="restoreMode"
              checked={restoreMode === 'merge'}
              onChange={() => setRestoreMode('merge')}
            />
            <span className="font-semibold text-[#111827]">
              Safe Merge (preserve existing data)
            </span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="restoreMode"
              checked={restoreMode === 'replace'}
              onChange={() => setRestoreMode('replace')}
            />
            <span className="font-semibold text-red-700">
              Full Replace (clean migration import)
            </span>
          </label>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111827] hover:bg-black text-xs font-semibold text-white cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>{restoring ? 'Restoring backup...' : 'Select Backup JSON File'}</span>
          <input
            type="file"
            accept="application/json,.json"
            disabled={restoring}
            onChange={handleRestoreFile}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
};
