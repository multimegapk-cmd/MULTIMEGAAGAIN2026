import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import { buildWhatsAppBagUrl, formatPKR } from '../../lib/pricing.ts';
import { SafeImage } from '../common/SafeImage.tsx';

export const BagDrawer: React.FC = () => {
  const {
    bagOpen,
    setBagOpen,
    bagItems,
    bagTotal,
    updateBagQty,
    removeFromBag,
    clearBag,
    settings,
    navigate,
    showToast,
  } = useStore();

  const [checkoutMode, setCheckoutMode] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [city, setCity] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<{
    orderNumber: string;
    totalAmount: number;
  } | null>(null);

  if (!bagOpen) return null;

  const whatsappUrl = buildWhatsAppBagUrl({
    whatsappNumber: settings.whatsappNumber,
    storeName: settings.storeName,
    items: bagItems,
    originUrl: window.location.origin,
    currencySymbol: settings.currencySymbol,
  });

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          city,
          deliveryAddress,
          notes,
          items: bagItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            variantLabel: item.variantLabel || '',
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit order.');

      setSubmittedOrder({
        orderNumber: data.order.orderNumber,
        totalAmount: data.order.totalAmount,
      });
      clearBag();
      setCheckoutMode(false);
      showToast(`Order ${data.order.orderNumber} submitted.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSubmittedOrder(null);
    setCheckoutMode(false);
    setBagOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <div
        className="fixed inset-0 bg-black/40 transition-opacity"
        onClick={resetAndClose}
      />

      <div className="relative w-full max-w-md bg-white h-full flex flex-col border-l border-[#E5E7EB] shadow-2xl z-10">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#111827]" />
            <h2 className="font-display text-base font-bold text-[#111827]">
              Shopping Bag
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close shopping bag"
            className="p-2 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {submittedOrder ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#111827]">
                Order Submitted — Pending Review
              </h3>
              <p className="text-sm text-[#6B7280]">
                Your order reference is{' '}
                <span className="font-mono-num font-semibold text-[#111827]">
                  {submittedOrder.orderNumber}
                </span>
                . Total amount:{' '}
                <span className="font-semibold text-[#111827] tabular-nums">
                  {formatPKR(submittedOrder.totalAmount, settings.currencySymbol)}
                </span>
                .
              </p>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Our team will review and confirm your order via phone or WhatsApp. You can check
                status anytime on the Track Order page.
              </p>
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    navigate('/track-order');
                  }}
                  className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
                >
                  Track This Order
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="w-full py-2.5 px-4 rounded-lg text-sm font-medium border border-[#E5E7EB] text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          ) : bagItems.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#F5F6F8] flex items-center justify-center mx-auto text-[#6B7280]">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-[#111827]">
                  Your bag is empty
                </h3>
                <p className="text-sm text-[#6B7280]">
                  Add products from our catalogue to order via WhatsApp or submit an order online.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBagOpen(false);
                  navigate('/shop');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
              >
                Browse Products
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : checkoutMode ? (
            <form id="bag-checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
                <h3 className="font-display text-sm font-bold text-[#111827]">
                  Delivery Details (Website Order)
                </h3>
                <button
                  type="button"
                  onClick={() => setCheckoutMode(false)}
                  className="text-xs font-medium text-[#FF5A36] hover:underline cursor-pointer"
                >
                  Back to Bag
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Ayesha Khan"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Phone / WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="e.g., 0300 1234567"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Lahore"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Complete Delivery Address *
                </label>
                <textarea
                  required
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House, street, sector/area, landmark"
                  className="w-full p-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Order Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preferred call time or delivery note"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>

              <p className="text-xs text-[#6B7280] leading-relaxed bg-[#F5F6F8] p-3 rounded-lg">
                {settings.shippingNote}
              </p>
            </form>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {bagItems.map((item) => (
                <div key={item.key} className="py-4 flex gap-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBagOpen(false);
                      navigate(`/product/${item.slug}`);
                    }}
                    className="w-20 h-20 rounded-lg overflow-hidden bg-[#F5F6F8] border border-[#E5E7EB] shrink-0 cursor-pointer"
                  >
                    <SafeImage
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBagOpen(false);
                          navigate(`/product/${item.slug}`);
                        }}
                        className="text-sm font-semibold text-[#111827] text-left hover:text-[#FF5A36] line-clamp-2 cursor-pointer"
                      >
                        {item.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromBag(item.key)}
                        aria-label={`Remove ${item.name}`}
                        className="p-1 text-[#6B7280] hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {item.variantLabel && (
                      <div className="text-xs text-[#6B7280] mt-0.5">{item.variantLabel}</div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-[#E5E7EB] rounded-lg">
                        <button
                          type="button"
                          onClick={() => updateBagQty(item.key, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateBagQty(item.key, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#111827] hover:bg-[#F5F6F8] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-[#111827] tabular-nums">
                          {formatPKR(item.unitPrice * item.quantity, settings.currencySymbol)}
                        </div>
                        <div className="text-[11px] text-[#6B7280] tabular-nums">
                          {formatPKR(item.unitPrice, settings.currencySymbol)} each
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {bagItems.length > 0 && !submittedOrder && (
          <div className="border-t border-[#E5E7EB] p-5 bg-[#F5F6F8] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#6B7280]">Subtotal</span>
              <span className="font-display text-lg font-bold text-[#111827] tabular-nums">
                {formatPKR(bagTotal, settings.currencySymbol)}
              </span>
            </div>

            {checkoutMode ? (
              <button
                type="submit"
                form="bag-checkout-form"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
              >
                {submitting ? 'Submitting Order...' : 'Submit Order Request'}
              </button>
            ) : (
              <div className="space-y-2">
                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 rounded-lg text-sm font-semibold text-white bg-[#111827] hover:bg-black transition-colors flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    ORDER ALL VIA WHATSAPP
                  </a>
                ) : (
                  <div className="text-xs text-center text-[#6B7280] py-1">
                    WhatsApp ordering number is not configured yet.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setCheckoutMode(true)}
                  className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white transition-colors cursor-pointer"
                  style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
                >
                  Submit Order on Website
                </button>

                <button
                  type="button"
                  onClick={() => setBagOpen(false)}
                  className="w-full py-2 text-xs font-medium text-[#6B7280] hover:text-[#111827] cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
