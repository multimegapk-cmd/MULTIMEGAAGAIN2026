import React, { useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { formatPKR } from '../../lib/pricing.ts';
import type { CustomerRecord, Order, OrderStatus } from '../../types/store.ts';
import { adminFetch } from './adminTypes.ts';

const STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

interface OrdersPanelProps {
  token: string;
  orders: Order[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const AdminOrdersPanel: React.FC<OrdersPanelProps> = ({
  token,
  orders,
  onRefresh,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !o.orderNumber.toLowerCase().includes(q) &&
          !o.customerName.toLowerCase().includes(q) &&
          !o.customerPhone.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const updateStatus = async (orderId: number, status: OrderStatus) => {
    try {
      await adminFetch(`/api/admin/orders/${orderId}/status`, token, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      notify(`Order updated to ${status}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const deleteOrder = async (orderId: number) => {
    try {
      await adminFetch(`/api/admin/orders/${orderId}`, token, { method: 'DELETE' });
      await onRefresh();
      notify('Order deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete order.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Orders</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Website-submitted orders appear here in real time. No synthetic orders are generated.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 bg-white p-3.5 rounded-xl border border-[#E5E7EB]">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, customer name, or phone..."
            className="w-full h-9 pl-9 pr-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="h-9 px-3 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white"
        >
          <option value="all">All Statuses</option>
          {STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-sm text-[#6B7280]">
          No website orders found yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const expanded = expandedId === o.id;
            return (
              <div
                key={o.id}
                className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-mono-num text-sm font-bold text-[#111827]">
                        {o.orderNumber}
                      </span>
                      <span className="text-xs text-[#6B7280]">
                        {new Date(o.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[#111827]">
                      {o.customerName} · <span className="font-mono-num">{o.customerPhone}</span>
                    </div>
                    <div className="text-xs text-[#6B7280]">
                      {o.deliveryAddress}
                      {o.city ? `, ${o.city}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="font-display text-base font-bold text-[#111827] tabular-nums mr-2">
                      {formatPKR(o.totalAmount)}
                    </div>

                    <select
                      value={o.status}
                      onChange={(e) => updateStatus(o.id, e.target.value as OrderStatus)}
                      className="h-9 px-3 text-xs font-semibold rounded-lg border border-[#E5E7EB] bg-[#F5F6F8]"
                    >
                      {STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : o.id)}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold hover:bg-[#F5F6F8] cursor-pointer"
                    >
                      {expanded ? 'Hide Items' : `Items (${o.items.length})`}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteOrder(o.id)}
                      aria-label={`Delete order ${o.orderNumber}`}
                      className="p-2 rounded-lg text-[#6B7280] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-[#E5E7EB] pt-3 space-y-2">
                    {o.notes && (
                      <div className="text-xs text-[#6B7280] bg-[#F5F6F8] p-2.5 rounded-lg">
                        Note: {o.notes}
                      </div>
                    )}
                    <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg">
                      {o.items.map((item) => (
                        <div
                          key={item.id}
                          className="px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[#111827]">
                              {item.productName}
                            </span>
                            {item.variantLabel && (
                              <span className="text-[#6B7280]"> ({item.variantLabel})</span>
                            )}
                            <span className="text-[#6B7280]"> × {item.quantity}</span>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {formatPKR(item.lineTotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface CustomersPanelProps {
  customers: CustomerRecord[];
  orders: Order[];
}

export const AdminCustomersPanel: React.FC<CustomersPanelProps> = ({ customers, orders }) => {
  const [search, setSearch] = useState('');
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q),
    );
  }, [customers, search]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-[#111827]">Customers</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Customer records and order history stored securely in PostgreSQL. Never exposed publicly.
        </p>
      </div>

      <div className="bg-white p-3.5 rounded-xl border border-[#E5E7EB]">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by name, phone, or city..."
            className="w-full h-9 pl-9 pr-3 text-sm rounded-lg border border-[#E5E7EB]"
          />
        </div>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F6F8] border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Phone &amp; Email</th>
                <th className="py-3 px-4">City &amp; Address</th>
                <th className="py-3 px-4 text-right">Orders</th>
                <th className="py-3 px-4 text-right">Total Spent</th>
                <th className="py-3 px-4 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#6B7280]">
                    No customer records yet.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const isOpen = selectedPhone === c.phone;
                  const customerOrders = orders.filter((o) => o.customerPhone === c.phone);
                  return (
                    <React.Fragment key={c.id}>
                      <tr className="hover:bg-[#F5F6F8]/60">
                        <td className="py-3 px-4 font-semibold text-[#111827]">{c.name}</td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-mono-num">{c.phone}</div>
                          {c.email && <div className="text-[#6B7280]">{c.email}</div>}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#6B7280]">
                          {c.city ? `${c.city} — ` : ''}
                          {c.address}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{c.orderCount}</td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">
                          {formatPKR(c.totalSpent)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedPhone(isOpen ? null : c.phone)}
                            className="px-2.5 py-1 rounded border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-xs font-semibold text-[#111827] cursor-pointer"
                          >
                            {isOpen ? 'Hide' : 'View'}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-[#F5F6F8]/70">
                          <td colSpan={6} className="px-4 py-3">
                            {customerOrders.length === 0 ? (
                              <div className="text-xs text-[#6B7280]">No orders found.</div>
                            ) : (
                              <div className="space-y-2">
                                <div className="text-xs font-semibold text-[#111827]">
                                  Order History ({customerOrders.length})
                                </div>
                                <div className="divide-y divide-[#E5E7EB] bg-white border border-[#E5E7EB] rounded-lg">
                                  {customerOrders.map((ord) => (
                                    <div
                                      key={ord.id}
                                      className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                                    >
                                      <div>
                                        <span className="font-mono-num font-bold text-[#111827]">
                                          {ord.orderNumber}
                                        </span>
                                        <span className="text-[#6B7280] ml-2">
                                          {new Date(ord.createdAt).toLocaleDateString()} ·{' '}
                                          {ord.items.length} item(s)
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <span className="px-2 py-0.5 rounded bg-[#F5F6F8] border border-[#E5E7EB] font-medium">
                                          {ord.status}
                                        </span>
                                        <span className="font-semibold tabular-nums">
                                          {formatPKR(ord.totalAmount)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
