import React, { useState } from 'react';
import {
  MessageCircle,
  Plus,
  Edit3,
  Trash2,
  RotateCcw,
  Copy,
  Check,
  Save,
  X,
  Loader2,
} from 'lucide-react';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  WhatsAppTemplate,
  WhatsAppTemplateCategory,
  renderWhatsAppTemplate,
} from '../../services/storeConfigService';

interface WhatsAppTemplatesManagerProps {
  templates: WhatsAppTemplate[];
  onSaveTemplates: (nextTemplates: WhatsAppTemplate[]) => Promise<void>;
  showToast: (msg: string) => void;
}

const CATEGORY_OPTIONS: Array<{ value: WhatsAppTemplateCategory; label: string }> = [
  { value: 'ORDER', label: 'Order' },
  { value: 'PAYMENT', label: 'Payment' },
  { value: 'SHIPPING', label: 'Shipping' },
  { value: 'RECOVERY', label: 'Cart Recovery' },
  { value: 'SUPPORT', label: 'Support' },
];

const PLACEHOLDER_TOKENS: Array<{ token: string; label: string }> = [
  { token: '{{customer_name}}', label: 'Customer Name' },
  { token: '{{order_id}}', label: 'Order ID' },
  { token: '{{items}}', label: 'Items' },
  { token: '{{total}}', label: 'Total (৳)' },
  { token: '{{due_cod}}', label: 'Due COD (৳)' },
];

const CATEGORY_COLOR: Record<WhatsAppTemplateCategory, string> = {
  ORDER: 'text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900',
  PAYMENT: 'text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40',
  SHIPPING: 'text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/40',
  RECOVERY: 'text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40',
  SUPPORT: 'text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40',
};

const SAMPLE_PREVIEW_VARS = {
  customerName: 'Tanvir Ahmed',
  orderId: 'STX-1042',
  items: 'Heavyweight Hoodie (L) ×1',
  total: 2570,
  dueCod: 1285,
};

export const WhatsAppTemplatesManager: React.FC<WhatsAppTemplatesManagerProps> = ({
  templates,
  onSaveTemplates,
  showToast,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<WhatsAppTemplateCategory>('ORDER');
  const [messageInput, setMessageInput] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const openCreateForm = () => {
    setEditingId(null);
    setTitleInput('');
    setCategoryInput('ORDER');
    setMessageInput('Assalamu Alaikum {{customer_name}}, ');
    setFormError('');
    setIsAdding(true);
  };

  const openEditForm = (tpl: WhatsAppTemplate) => {
    setIsAdding(false);
    setEditingId(tpl.id);
    setTitleInput(tpl.title);
    setCategoryInput(tpl.category);
    setMessageInput(tpl.message);
    setFormError('');
  };

  const closeEditor = () => {
    setIsAdding(false);
    setEditingId(null);
    setFormError('');
  };

  const insertToken = (token: string) => {
    setMessageInput((prev) => {
      const sep = prev.length > 0 && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
      return `${prev}${sep}${token}`;
    });
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanTitle = titleInput.trim();
    const cleanMessage = messageInput.trim();

    if (cleanTitle.length < 2) {
      setFormError('Enter a short template title (at least 2 characters).');
      return;
    }
    if (cleanMessage.length < 10) {
      setFormError('Enter a message body of at least 10 characters.');
      return;
    }

    let nextList: WhatsAppTemplate[];
    if (editingId) {
      nextList = templates.map((t) =>
        t.id === editingId
          ? { ...t, title: cleanTitle.slice(0, 60), category: categoryInput, message: cleanMessage.slice(0, 800) }
          : t
      );
    } else {
      if (templates.length >= 25) {
        setFormError('You can save up to 25 quick-reply templates.');
        return;
      }
      const created: WhatsAppTemplate = {
        id: `tpl-${Date.now().toString(36)}`,
        title: cleanTitle.slice(0, 60),
        category: categoryInput,
        message: cleanMessage.slice(0, 800),
      };
      nextList = [created, ...templates];
    }

    setIsSaving(true);
    try {
      await onSaveTemplates(nextList);
      showToast(editingId ? `Updated "${cleanTitle}" template` : `Saved "${cleanTitle}" template`);
      closeEditor();
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save WhatsApp template.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (tpl: WhatsAppTemplate) => {
    if (templates.length <= 1) {
      showToast('Keep at least one quick-reply template.');
      return;
    }
    setIsSaving(true);
    try {
      await onSaveTemplates(templates.filter((t) => t.id !== tpl.id));
      showToast(`Deleted "${tpl.title}"`);
      if (editingId === tpl.id) closeEditor();
    } catch (err: any) {
      showToast(err?.message || 'Could not delete template.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setIsSaving(true);
    try {
      await onSaveTemplates(DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({ ...t })));
      closeEditor();
      showToast('Restored default WhatsApp Quick-Reply templates');
    } catch (err: any) {
      showToast(err?.message || 'Could not restore defaults.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyPreview = async (tpl: WhatsAppTemplate) => {
    const sample = renderWhatsAppTemplate(tpl.message, SAMPLE_PREVIEW_VARS);
    try {
      await navigator.clipboard.writeText(sample);
      setCopiedId(tpl.id);
      showToast('Template copied to clipboard');
      setTimeout(() => setCopiedId((prev) => (prev === tpl.id ? null : prev)), 1800);
    } catch {
      showToast('Could not copy template.');
    }
  };

  const isEditorOpen = isAdding || editingId !== null;

  return (
    <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              WhatsApp Quick-Reply Templates
            </h2>
            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              ({templates.length})
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Save reusable messages with auto-filled customer &amp; order details. Available on every Order and Abandoned Lead.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleResetDefaults}
            className="min-h-[38px] px-3 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[38px] px-3.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Template
          </button>
        </div>
      </div>

      {/* Add / Edit Form */}
      {isEditorOpen && (
        <form
          onSubmit={handleSaveEditor}
          className="p-4 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
              {editingId ? 'Edit Quick-Reply Template' : 'Create Quick-Reply Template'}
            </h3>
            <button
              type="button"
              onClick={closeEditor}
              aria-label="Close template editor"
              className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Template Name
              </label>
              <input
                type="text"
                maxLength={60}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="e.g. Pathao Dispatch Confirmation"
                className="w-full min-h-[40px] px-3 py-2 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Category
              </label>
              <select
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value as WhatsAppTemplateCategory)}
                className="w-full min-h-[40px] px-3 py-2 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white cursor-pointer"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Message Text
              </label>
              <span className="text-[11px] font-mono text-zinc-400">
                {messageInput.length}/800
              </span>
            </div>

            {/* Dynamic Variable Insertion Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mr-1">Insert:</span>
              {PLACEHOLDER_TOKENS.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => insertToken(item.token)}
                  className="px-2 py-1 text-[11px] font-mono border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 hover:border-zinc-900 dark:hover:border-white transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <textarea
              rows={4}
              maxLength={800}
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              placeholder="Assalamu Alaikum {{customer_name}}, your order {{order_id}} is ready..."
              className="w-full p-3 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
            />
          </div>

          {/* Live Rendered Preview */}
          {messageInput.trim() && (
            <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/70 space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Live Preview (Sample Order)
              </span>
              <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                {renderWhatsAppTemplate(messageInput, SAMPLE_PREVIEW_VARS)}
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeEditor}
              className="min-h-[38px] px-4 border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[38px] px-4 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {editingId ? 'Update Template' : 'Save Template'}
            </button>
          </div>
        </form>
      )}

      {/* Saved Templates List */}
      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800">
        {templates.map((tpl) => {
          const catLabel = CATEGORY_OPTIONS.find((c) => c.value === tpl.category)?.label || tpl.category;
          return (
            <div
              key={tpl.id}
              className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/30 transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                    {tpl.title}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${CATEGORY_COLOR[tpl.category]}`}
                  >
                    {catLabel}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap break-words">
                  {tpl.message}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyPreview(tpl)}
                  title="Copy sample message"
                  className="min-h-[34px] px-2.5 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === tpl.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => openEditForm(tpl)}
                  className="min-h-[34px] px-2.5 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={isSaving || templates.length <= 1}
                  onClick={() => handleDelete(tpl)}
                  aria-label={`Delete ${tpl.title}`}
                  className="min-h-[34px] w-9 flex items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
