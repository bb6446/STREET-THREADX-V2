import React, { useState, useEffect, useMemo } from 'react';
import { MessageCircle, X, Copy, Check, ExternalLink, Settings } from 'lucide-react';
import {
  WhatsAppTemplate,
  WhatsAppTemplateCategory,
  renderWhatsAppTemplate,
} from '../../services/storeConfigService';

export interface WhatsAppReplyTarget {
  customerName: string;
  phone: string;
  waPhone: string;
  orderId?: string;
  itemsSummary?: string;
  total?: number;
  dueCod?: number;
  preferredCategory?: WhatsAppTemplateCategory;
}

interface WhatsAppQuickReplyModalProps {
  target: WhatsAppReplyTarget | null;
  templates: WhatsAppTemplate[];
  onClose: () => void;
  onManageTemplates?: () => void;
  showToast: (msg: string) => void;
}

export const WhatsAppQuickReplyModal: React.FC<WhatsAppQuickReplyModalProps> = ({
  target,
  templates,
  onClose,
  onManageTemplates,
  showToast,
}) => {
  const defaultTemplate = useMemo(() => {
    if (!target || templates.length === 0) return templates[0] || null;
    if (target.preferredCategory) {
      const match = templates.find((t) => t.category === target.preferredCategory);
      if (match) return match;
    }
    return templates[0];
  }, [target, templates]);

  const [selectedId, setSelectedId] = useState<string>('');
  const [draftMessage, setDraftMessage] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!target || !defaultTemplate) return;
    setSelectedId(defaultTemplate.id);
    setDraftMessage(
      renderWhatsAppTemplate(defaultTemplate.message, {
        customerName: target.customerName,
        orderId: target.orderId,
        items: target.itemsSummary,
        total: target.total,
        dueCod: target.dueCod,
      })
    );
    setCopied(false);
  }, [target, defaultTemplate]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const handleSelectTemplate = (tpl: WhatsAppTemplate) => {
    setSelectedId(tpl.id);
    setDraftMessage(
      renderWhatsAppTemplate(tpl.message, {
        customerName: target.customerName,
        orderId: target.orderId,
        items: target.itemsSummary,
        total: target.total,
        dueCod: target.dueCod,
      })
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftMessage);
      setCopied(true);
      showToast('WhatsApp message copied');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Could not copy message');
    }
  };

  const waHref = `https://wa.me/${target.waPhone}?text=${encodeURIComponent(draftMessage.trim())}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/65" onClick={onClose} />
      <div className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                WhatsApp Quick-Reply
              </h3>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              To <strong className="text-zinc-900 dark:text-zinc-200">{target.customerName}</strong> ({target.phone})
              {target.orderId ? ` · ${target.orderId}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close WhatsApp quick reply"
            className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Select Template
              </span>
              {onManageTemplates && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onManageTemplates();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <Settings className="w-3 h-3" />
                  Manage Templates
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {templates.map((tpl) => {
                const active = selectedId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`text-left p-2.5 border transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {tpl.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                      {tpl.message}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editable Pre-Filled Message */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Message to Send (editable)
            </label>
            <textarea
              rows={5}
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              className="w-full p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white leading-relaxed focus:outline-none focus:border-zinc-900 dark:focus:border-white"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[42px] px-4 border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Text'}
            </button>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="min-h-[42px] px-5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Open in WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
