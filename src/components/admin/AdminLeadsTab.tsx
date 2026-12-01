import React, { useState } from 'react';
import { MessageCircle, Phone, Trash2, Loader2, Clock, ShoppingCart } from 'lucide-react';
import { api, IncompleteLead } from '../../services/api';
import { normalizeBdPhone } from '../../../utils/guestOrderStorage';
import { WhatsAppReplyTarget } from './WhatsAppQuickReplyModal';

interface AdminLeadsTabProps {
  leads: IncompleteLead[];
  setLeads: React.Dispatch<React.SetStateAction<IncompleteLead[]>>;
  isLoading: boolean;
  showToast: (msg: string) => void;
  onOpenWhatsAppReply?: (target: WhatsAppReplyTarget) => void;
}

function formatWhatsAppDigits(rawPhone: string): string | null {
  const normalized = normalizeBdPhone(rawPhone);
  if (/^01[3-9]\d{8}$/.test(normalized)) {
    return `88${normalized}`;
  }
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.startsWith('880') ? digits : digits.startsWith('0') ? `88${digits}` : digits;
  }
  return null;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export const AdminLeadsTab: React.FC<AdminLeadsTabProps> = ({
  leads,
  setLeads,
  isLoading,
  showToast,
  onOpenWhatsAppReply,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleDelete = async (lead: IncompleteLead) => {
    setBusyId(lead.id);
    try {
      await api.deleteAdminIncompleteLead(lead.id);
      setLeads((prev) => prev.filter((item) => item.id !== lead.id));
      showToast(`Removed lead for ${lead.customer_name || lead.phone}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove lead.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Abandoned Checkout Recovery ({leads.length})
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Shoppers who typed a valid BD phone number at checkout but did not finish confirming their order.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
          Potential Value: ৳{leads.reduce((sum, l) => sum + Number(l.total_amount || 0), 0).toLocaleString()}
        </span>
      </div>

      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
        {isLoading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-20 bg-zinc-100 dark:bg-zinc-900" />
            ))}
          </div>
        ) : leads.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              No abandoned checkout leads
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Incomplete checkouts will automatically appear here as shoppers type their phone number.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {leads.map((lead) => {
              const waDigits = formatWhatsAppDigits(lead.phone);
              const itemSummary = lead.cart_items
                .map((it) => `${it.name}${it.size ? ` (${it.size})` : ''} ×${it.quantity}`)
                .join(', ');
              const waMessage = encodeURIComponent(
                `Assalamu Alaikum ${lead.customer_name || 'there'}! We noticed you left ${
                  itemSummary || 'items'
                } (৳${Number(lead.total_amount || 0).toLocaleString()}) in your Street ThreadX cart. Need help with sizing, bKash/Nagad payment, or completing your order? Reply here and we can confirm it right away!`
              );
              const isBusy = busyId === lead.id;

              return (
                <article
                  key={lead.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-sm font-bold text-zinc-900 dark:text-white">
                        {lead.customer_name || 'Guest Shopper'}
                      </span>
                      <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                        {lead.phone}
                      </span>
                      <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 font-mono">
                        <Clock className="w-3 h-3" />
                        {formatRelativeTime(lead.updated_at)}
                      </span>
                    </div>

                    {lead.address && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        Address: {lead.address}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-700 dark:text-zinc-300 pt-1">
                      <span className="inline-flex items-center gap-1 font-medium text-zinc-500 dark:text-zinc-400">
                        <ShoppingCart className="w-3.5 h-3.5" />
                        Cart:
                      </span>
                      {lead.cart_items.length > 0 ? (
                        lead.cart_items.map((item, idx) => (
                          <span key={`${lead.id}-item-${idx}`} className="font-medium">
                            {item.name} ({item.size || 'Std'} ×{item.quantity})
                            {idx < lead.cart_items.length - 1 ? ',' : ''}
                          </span>
                        ))
                      ) : (
                        <span className="text-zinc-500">Draft cart</span>
                      )}
                      <span className="font-mono font-bold tabular-nums text-zinc-900 dark:text-white">
                        · ৳{Number(lead.total_amount || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={`tel:${lead.phone.replace(/[^+\d]/g, '')}`}
                      className="min-h-[38px] px-3 py-1.5 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>

                    {waDigits &&
                      (onOpenWhatsAppReply ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWhatsAppReply({
                              customerName: lead.customer_name || 'Customer',
                              phone: lead.phone,
                              waPhone: waDigits,
                              itemsSummary: itemSummary || 'your Street ThreadX items',
                              total: Number(lead.total_amount || 0),
                              dueCod: Number(lead.total_amount || 0),
                              preferredCategory: 'RECOVERY',
                            })
                          }
                          className="min-h-[38px] px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Follow up on WhatsApp
                        </button>
                      ) : (
                        <a
                          href={`https://wa.me/${waDigits}?text=${waMessage}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Follow up on WhatsApp
                        </a>
                      ))}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(lead)}
                      title="Mark resolved & remove lead"
                      aria-label={`Remove lead ${lead.phone}`}
                      className="min-w-[38px] min-h-[38px] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
