import React, { useEffect, useState } from 'react';
import { PackageSearch } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatPKR } from '../lib/pricing.ts';

interface TrackedOrder {
  orderNumber: string;
  status: string;
  city: string;
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
  items: {
    productName: string;
    variantLabel: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
}

export const TrackOrderPage: React.FC = () => {
  const { settings } = useStore();
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  useEffect(() => {
    document.title = `Track Order – ${settings.storeName}`;
  }, [settings.storeName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOrder(null);

    try {
      const res = await fetch('/api/public/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order not found.');
      setOrder(data.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="w-10 h-10 rounded-lg bg-[#F5F6F8] flex items-center justify-center text-[#FF5A36] mb-3">
            <PackageSearch className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Track Your Order
          </h1>
          <p className="text-sm text-[#6B7280]">
            Enter the Order Number and Phone Number used when submitting your website order.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Order Number
              </label>
              <input
                type="text"
                required
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g., MM-1001-4821"
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., 0300 1234567"
                className="w-full h-10 px-3 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#FF5A36]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
          >
            {loading ? 'Checking...' : 'Check Order Status'}
          </button>
        </form>

        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {order && (
          <div className="border-t border-[#E5E7EB] pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-[#6B7280]">Order Reference</div>
                <div className="font-mono-num text-base font-bold text-[#111827]">
                  {order.orderNumber}
                </div>
              </div>
              <span className="px-3 py-1 rounded-md text-xs font-semibold bg-[#F5F6F8] border border-[#E5E7EB] text-[#111827]">
                Status: {order.status}
              </span>
            </div>

            <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg">
              {order.items.map((item, idx) => (
                <div key={idx} className="p-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-medium text-[#111827]">{item.productName}</div>
                    <div className="text-xs text-[#6B7280]">
                      {item.variantLabel ? `${item.variantLabel} · ` : ''}Qty {item.quantity}
                    </div>
                  </div>
                  <div className="font-semibold tabular-nums">
                    {formatPKR(item.lineTotal, settings.currencySymbol)}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-sm font-bold pt-1">
              <span>Total</span>
              <span className="tabular-nums">
                {formatPKR(order.totalAmount, settings.currencySymbol)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
