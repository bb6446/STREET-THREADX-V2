import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  Check,
  Clock,
  CreditCard,
  Paperclip,
  Phone,
  RotateCcw,
  Ruler,
  Smile,
  Sparkles,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { ChatActiveProductContext, ChatMessage, ChatSession, QuickReplyOption } from '../types';
import { formatChatMessageTime } from '../services/chatService';
import { useStoreSettings } from '../hooks/useStoreSettings';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

export type ActiveChatProductContext = ChatActiveProductContext;

export interface ChatWidgetProps {
  isOpen: boolean;
  onToggle: () => void;
  onSendMessage: (text: string, image?: string) => Promise<boolean | void> | void;
  onRetryMessage?: (clientMsgId: string) => Promise<boolean | void> | void;
  onRetryAllFailed?: () => Promise<void> | void;
  onMarkAsRead?: () => void;
  unreadCount?: number;
  failedCount?: number;
  session?: ChatSession | null;
  messages?: ChatMessage[];
  customerName: string;
  isTyping?: boolean;
  onSubmitRating?: (rating: number, comment?: string) => void;
  hideFloatingTrigger?: boolean;
  activeProduct?: ActiveChatProductContext | null;
  productTitle?: string;
  productSlug?: string;
}

const MAX_IMAGE_DATA_URL_LENGTH = 880_000;

export const ChatWidget: React.FC<ChatWidgetProps> = ({
  isOpen,
  onToggle,
  onSendMessage,
  onRetryMessage,
  onRetryAllFailed,
  onMarkAsRead,
  unreadCount = 0,
  failedCount = 0,
  session,
  messages: propMessages,
  customerName,
  isTyping = false,
  onSubmitRating,
  hideFloatingTrigger = false,
  activeProduct,
  productTitle,
  productSlug,
}) => {
  const { isDark } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [inputValue, setInputValue] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [showQuickRepliesDrawer, setShowQuickRepliesDrawer] = useState(false);
  const [sendingChipId, setSendingChipId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chipLockRef = useRef<number>(0);

  const [showRatingBox, setShowRatingBox] = useState(false);
  const [ratingVal, setRatingVal] = useState<number>(5);
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [csatComment, setCsatComment] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const { socialSettings } = useStoreSettings();

  useOverlayAccessibility({
    isOpen,
    onClose: onToggle,
    lockScroll: false,
    closeOnEscape: true,
    restoreFocus: true,
  });

  const messages = propMessages ?? session?.messages ?? [];
  const hasMessages = messages.length > 0;
  const shouldShowQuickReplies = !hasMessages || showQuickRepliesDrawer;

  const resolvedProductName = useMemo(() => {
    const rawName = (activeProduct?.name || activeProduct?.title || productTitle || '').trim();
    if (rawName) return rawName;
    const rawSlug = (activeProduct?.slug || productSlug || '').trim();
    if (!rawSlug) return '';
    return rawSlug.replace(/[-_]+/g, ' ').trim();
  }, [activeProduct?.name, activeProduct?.title, activeProduct?.slug, productTitle, productSlug]);

  const quickReplies: QuickReplyOption[] = useMemo(() => {
    const defaults: QuickReplyOption[] = [
      { id: 'track-order', label: 'Track my order', prompt: 'Track my order', kind: 'default' },
      { id: 'dhaka-delivery', label: 'Dhaka delivery time', prompt: 'Dhaka delivery time', kind: 'default' },
      { id: 'size-guide', label: 'Size guide', prompt: 'Size guide', kind: 'default' },
      { id: 'mfs-help', label: 'bKash / Nagad help', prompt: 'bKash / Nagad help', kind: 'default' },
    ];

    if (resolvedProductName) {
      const compactLabel =
        resolvedProductName.length > 24
          ? `${resolvedProductName.slice(0, 22).trim()}…`
          : resolvedProductName;
      return [
        {
          id: 'ask-product',
          label: `Ask about ${compactLabel}`,
          prompt: `Ask about ${resolvedProductName}`,
          kind: 'product',
        },
        ...defaults,
      ];
    }

    return defaults;
  }, [resolvedProductName]);

  const whatsappPhone = '8801340276600';
  const callHref = `tel:+${whatsappPhone}`;
  const whatsappHref = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    `Hi STREET THREADX, I'm ${customerName || 'a customer'} and I'd like to chat or call for support.`
  )}`;

  const messengerHandle = (() => {
    const fb = (socialSettings?.facebook || 'https://facebook.com/streetthreadx').trim();
    try {
      const parsed = new URL(fb.startsWith('http') ? fb : `https://${fb}`);
      const slug = parsed.pathname.split('/').filter(Boolean)[0];
      return slug || 'streetthreadx';
    } catch {
      return 'streetthreadx';
    }
  })();
  const messengerHref = `https://m.me/${messengerHandle}`;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, isOpen, isTyping, attachedImage]);

  useEffect(() => {
    if (isOpen && onMarkAsRead) {
      onMarkAsRead();
    }
  }, [isOpen, messages.length, onMarkAsRead]);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = setTimeout(() => {
      if (typeof window !== 'undefined' && window.innerWidth >= 640) {
        inputRef.current?.focus();
      }
    }, 140);
    return () => clearTimeout(focusTimer);
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed && !attachedImage) {
      setComposerError('Type a message or attach an image to send.');
      inputRef.current?.focus();
      return;
    }
    if (attachedImage && attachedImage.length > MAX_IMAGE_DATA_URL_LENGTH) {
      setComposerError('Image is too large for chat. Please choose an image under 650 KB.');
      return;
    }

    setComposerError(null);
    const outgoingText = trimmed;
    const outgoingImage = attachedImage || undefined;

    setInputValue('');
    setAttachedImage(null);
    setShowQuickRepliesDrawer(false);

    Promise.resolve(onSendMessage(outgoingText, outgoingImage)).catch(() => {
      if (outgoingText) {
        setInputValue((prev) => prev || outgoingText);
      }
      if (outgoingImage) {
        setAttachedImage((prev) => prev || outgoingImage);
      }
    });
  };

  const handleQuickReply = async (chip: QuickReplyOption) => {
    const now = Date.now();
    if (sendingChipId || now - chipLockRef.current < 700) return;

    chipLockRef.current = now;
    setSendingChipId(chip.id);
    setComposerError(null);
    setShowQuickRepliesDrawer(false);

    try {
      await Promise.resolve(onSendMessage(chip.prompt));
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTo({
            top: scrollRef.current.scrollHeight,
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          });
        }
      });
    } finally {
      setTimeout(() => setSendingChipId(null), 350);
    }
  };

  const readImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.length > MAX_IMAGE_DATA_URL_LENGTH) {
        setComposerError('Image exceeds chat limit (~650 KB). Try a smaller screenshot.');
      } else if (result) {
        setComposerError(null);
        setAttachedImage(result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readImageFile(file);
    if (e.target) e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          readImageFile(file);
          break;
        }
      }
    }
  };

  const renderChipIcon = (chip: QuickReplyOption) => {
    if (chip.kind === 'product') return <Sparkles className="w-3.5 h-3.5 text-[#0055ff] shrink-0" />;
    switch (chip.id) {
      case 'track-order':
        return <Truck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
      case 'dhaka-delivery':
        return <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
      case 'size-guide':
        return <Ruler className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
      case 'mfs-help':
        return <CreditCard className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
      default:
        return <Zap className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
    }
  };

  const badgeLabel = unreadCount > 9 ? '9+' : String(unreadCount);

  if (!isOpen && hideFloatingTrigger) {
    return null;
  }

  return (
    <div className={`fixed bottom-20 right-3 sm:right-4 md:bottom-6 md:right-6 font-sans pb-safe ${isOpen ? 'z-[200]' : 'z-[70]'}`}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.18, ease: 'easeOut' }}
            onFocus={() => onMarkAsRead?.()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="chat-widget-title"
            className={`absolute bottom-16 right-0 w-[calc(100vw-1.5rem)] sm:w-[380px] md:w-[400px] h-[min(590px,calc(100dvh-7.5rem))] md:h-[min(620px,calc(100dvh-6rem))] border shadow-[0_16px_48px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden rounded-2xl ${
              isDark
                ? 'bg-[#161618] border-zinc-800 text-white'
                : 'bg-white border-zinc-200 text-zinc-900'
            }`}
          >
            {/* Header */}
            <div
              className={`p-3 sm:p-4 border-b backdrop-blur-md flex items-center justify-between gap-2 relative group shadow-sm z-10 shrink-0 ${
                isDark
                  ? 'border-zinc-800/90 bg-zinc-950/95'
                  : 'border-zinc-200 bg-white/95'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-full bg-[#0084ff] flex items-center justify-center text-white font-bold text-lg overflow-hidden group-hover:scale-105 transition-transform motion-reduce:transform-none">
                    <span className="text-white drop-shadow-md font-black tracking-tighter">ST</span>
                  </div>
                  <div
                    className={`absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full border-2 shadow-sm ${
                      isDark ? 'border-[#161618]' : 'border-white'
                    }`}
                  />
                </div>
                <div className="flex flex-col min-w-0">
                  <h3
                    id="chat-widget-title"
                    className={`text-xs font-black uppercase tracking-[0.14em] sm:tracking-[0.18em] truncate ${
                      isDark ? 'text-white' : 'text-zinc-900'
                    }`}
                  >
                    STREET THREADX Support
                  </h3>
                  <p className={`text-[10px] font-medium flex items-center gap-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full bg-emerald-500 ${prefersReducedMotion ? '' : 'animate-pulse'}`} />
                    <span>Ready To Help</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onSubmitRating && (
                  <button
                    type="button"
                    onClick={() => setShowRatingBox((prev) => !prev)}
                    aria-label="Rate support"
                    title="Rate support"
                    className={`w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0084ff] cursor-pointer ${
                      isDark
                        ? 'text-zinc-300 hover:bg-zinc-800 hover:text-amber-400'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-amber-600'
                    }`}
                  >
                    <Star className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggle}
                  aria-label="Close"
                  className={`w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0084ff] cursor-pointer ${
                    isDark
                      ? 'text-zinc-200 hover:bg-zinc-800 hover:text-white'
                      : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Messages Thread */}
            <div
              ref={scrollRef}
              className={`flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 px-4 sm:px-5 space-y-3.5 no-scrollbar relative ${
                isDark ? 'bg-[#161618]' : 'bg-zinc-50'
              }`}
              style={
                isDark
                  ? {
                      backgroundImage: 'radial-gradient(#ffffff07 1px, transparent 1px)',
                      backgroundSize: '20px 20px',
                    }
                  : undefined
              }
            >
              {/* Welcome Message */}
              <div className="flex flex-col items-start">
                <div
                  className={`max-w-[85%] px-4 py-2.5 text-[13px] leading-snug rounded-[20px] rounded-tl-sm shadow-sm border ${
                    isDark
                      ? 'bg-[#2c2d30] text-[#e4e6eb] border-zinc-800/70'
                      : 'bg-white text-zinc-900 border-zinc-200'
                  }`}
                >
                  <p>
                    Welcome to StreetThreadX Customer Service. Ask about sizing, Dhaka courier delivery, bKash/Nagad checkout, or your active order.
                  </p>
                </div>
                <div className={`mt-1 ml-1 text-[10px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Support Agent
                </div>
              </div>

              {messages.map((msg) => {
                const isFailed = !msg.isAdmin && msg.status === 'failed';
                const isSending = !msg.isAdmin && msg.status === 'sending';
                const retryKey = msg.clientMsgId || msg.id;
                const formattedTime = formatChatMessageTime(msg.timestamp, msg.createdAt);

                return (
                  <div
                    key={msg.clientMsgId || msg.id}
                    className={`flex flex-col ${msg.isAdmin ? 'items-start' : 'items-end'}`}
                  >
                    <div
                      className={`mt-1 mb-1 text-[10px] font-bold uppercase tracking-wider ${
                        isDark ? 'text-zinc-400' : 'text-zinc-600'
                      } ${msg.isAdmin ? 'ml-1' : 'mr-1 text-right'}`}
                    >
                      {msg.isAdmin ? 'Support Agent' : 'You'}
                    </div>

                    <div
                      className={`max-w-[85%] px-4 py-2.5 text-[13px] leading-snug shadow-sm transition-opacity ${
                        msg.isAdmin
                          ? isDark
                            ? 'bg-[#2c2d30] text-[#e4e6eb] rounded-[20px] rounded-tl-sm border border-zinc-800/70'
                            : 'bg-white text-zinc-900 rounded-[20px] rounded-tl-sm border border-zinc-200'
                          : isFailed
                          ? 'bg-rose-600/90 text-white rounded-[20px] rounded-tr-sm border border-rose-500 font-medium'
                          : isSending
                          ? 'bg-[#0084ff]/80 text-white/95 rounded-[20px] rounded-tr-sm font-medium'
                          : 'bg-[#0084ff] text-white rounded-[20px] rounded-tr-sm font-medium'
                      }`}
                    >
                      {msg.image && (
                        <div className="mb-2">
                          <img
                            loading="lazy"
                            src={msg.image}
                            className="w-full h-auto rounded-lg border border-zinc-700/50"
                            alt="Chat attachment"
                          />
                        </div>
                      )}
                      {msg.text && (
                        <div className={`markdown-body prose prose-xs max-w-none break-words ${isDark || !msg.isAdmin ? 'prose-invert' : ''}`}>
                          <Markdown
                            components={{
                              img: ({ ...props }) => (
                                <img
                                  {...props}
                                  loading="lazy"
                                  className="w-full h-auto mt-2 rounded-lg border border-zinc-700 shadow-sm"
                                  referrerPolicy="no-referrer"
                                />
                              ),
                              a: ({ ...props }) => (
                                <a
                                  {...props}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline underline-offset-2 text-blue-400 hover:opacity-80"
                                />
                              ),
                              p: ({ children }) => <span className="block">{children}</span>,
                            }}
                          >
                            {msg.text}
                          </Markdown>
                        </div>
                      )}
                    </div>

                    <div
                      className={`mt-1 px-1 flex items-center gap-1.5 text-[10px] font-medium ${
                        msg.isAdmin ? 'text-left' : 'justify-end text-right'
                      }`}
                    >
                      {isFailed && onRetryMessage ? (
                        <button
                          type="button"
                          onClick={() => onRetryMessage(retryKey)}
                          className="inline-flex items-center gap-1 text-rose-500 hover:text-rose-400 font-semibold py-1 px-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer transition-colors"
                        >
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>Failed to send · Tap to retry</span>
                          <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                        </button>
                      ) : isSending ? (
                        <span className={`inline-flex items-center gap-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full bg-[#0084ff] ${prefersReducedMotion ? '' : 'animate-pulse'}`} />
                          <span>Sending...</span>
                        </span>
                      ) : (
                        <>
                          <span className={isDark ? 'text-zinc-400' : 'text-zinc-600'}>{formattedTime}</span>
                          {!msg.isAdmin && msg.status === 'sent' && (
                            <Check className="w-3 h-3 text-emerald-500" aria-label="Sent" />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {isTyping && (
                <div className="flex flex-col items-start">
                  <div
                    className={`px-4 py-3 rounded-[20px] rounded-tl-sm flex gap-1 items-center border ${
                      isDark ? 'bg-[#2c2d30] border-zinc-800/70' : 'bg-white border-zinc-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 bg-zinc-400 rounded-full ${prefersReducedMotion ? '' : 'animate-bounce [animation-delay:-0.3s]'}`} />
                    <span className={`w-1.5 h-1.5 bg-zinc-400 rounded-full ${prefersReducedMotion ? '' : 'animate-bounce [animation-delay:-0.15s]'}`} />
                    <span className={`w-1.5 h-1.5 bg-zinc-400 rounded-full ${prefersReducedMotion ? '' : 'animate-bounce'}`} />
                  </div>
                </div>
              )}
            </div>

            {/* Footer Composer + Quick Replies */}
            <div
              className={`p-3.5 sm:p-4 border-t space-y-2.5 shrink-0 ${
                isDark
                  ? 'bg-[#18181b] border-zinc-800/90'
                  : 'bg-white border-zinc-200'
              }`}
            >
              {attachedImage && (
                <div className={`relative inline-block p-1 rounded-lg border ${isDark ? 'bg-zinc-900 border-zinc-700' : 'bg-zinc-100 border-zinc-300'}`}>
                  <img loading="lazy" src={attachedImage} className="w-16 h-16 object-cover rounded-md" alt="Attachment preview" />
                  <button
                    type="button"
                    aria-label="Remove attachment"
                    onClick={() => setAttachedImage(null)}
                    className="absolute -top-2 -right-2 w-7 h-7 bg-rose-600 rounded-full flex items-center justify-center text-white shadow-lg z-10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {showRatingBox && (
                <div
                  className={`p-3.5 rounded-xl border shadow-lg relative ${
                    isDark
                      ? 'bg-zinc-900 border-zinc-800 text-white'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setShowRatingBox(false)}
                    className={`absolute top-1.5 right-1.5 w-9 h-9 flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                      isDark ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>

                  {ratingSubmitted ? (
                    <div className="text-center py-2">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto mb-2">
                        <Smile className="w-6 h-6" />
                      </div>
                      <h4 className={`text-xs font-black uppercase tracking-widest mb-1 ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                        Feedback Logged!
                      </h4>
                      <p className={`text-[10px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Thanks for rating STREET THREADX support.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowRatingBox(false);
                          setRatingSubmitted(false);
                        }}
                        className={`mt-3 min-h-[36px] px-3 text-[10px] font-black uppercase underline tracking-wider cursor-pointer ${
                          isDark ? 'text-zinc-300 hover:text-white' : 'text-zinc-700 hover:text-zinc-900'
                        }`}
                      >
                        Close
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <Smile className="w-4 h-4 text-[#0084ff]" />
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-[#0084ff]">
                          Stylist Support Quality CSAT
                        </h4>
                      </div>
                      <div className="flex justify-center gap-1 mb-3">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const isLit = hoveredStar !== null ? star <= hoveredStar : star <= ratingVal;
                          return (
                            <button
                              key={star}
                              type="button"
                              aria-label={`Rate ${star} stars`}
                              onClick={() => setRatingVal(star)}
                              onMouseEnter={() => setHoveredStar(star)}
                              onMouseLeave={() => setHoveredStar(null)}
                              className="w-10 h-10 flex items-center justify-center focus:outline-none transform active:scale-90 transition-all cursor-pointer"
                            >
                              <Star
                                className={`w-6 h-6 ${
                                  isLit
                                    ? 'text-amber-500 fill-amber-500'
                                    : isDark
                                    ? 'text-zinc-600 hover:text-amber-500/50'
                                    : 'text-zinc-300 hover:text-amber-500/70'
                                } transition-colors duration-150`}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <label htmlFor="chat-csat-comment" className="sr-only">
                        Support feedback comment
                      </label>
                      <textarea
                        id="chat-csat-comment"
                        value={csatComment}
                        onChange={(e) => setCsatComment(e.target.value)}
                        placeholder="Tell our support team more (optional)..."
                        className={`w-full border text-base sm:text-xs font-medium px-3 py-2 outline-none rounded-lg focus:border-[#0084ff] min-h-[48px] resize-none mb-3 transition-colors ${
                          isDark
                            ? 'bg-zinc-950 border-zinc-800 text-white placeholder:text-zinc-500'
                            : 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-500'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (onSubmitRating) {
                            onSubmitRating(ratingVal, csatComment);
                          }
                          setRatingSubmitted(true);
                          setCsatComment('');
                        }}
                        className="w-full min-h-[44px] bg-[#0084ff] text-white text-[11px] font-black uppercase tracking-widest py-2.5 rounded-lg hover:bg-[#0070da] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0084ff] cursor-pointer"
                      >
                        Submit Satisfaction Rating
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Direct External Support Row */}
              <div className="flex items-center gap-2">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Text or Call on WhatsApp"
                  className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[11px] font-bold transition-all active:scale-[0.98] ${
                    isDark
                      ? 'bg-[#25D366]/15 border-[#25D366]/40 text-[#4ade80] hover:bg-[#25D366] hover:text-black'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-600 hover:text-white'
                  }`}
                >
                  <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.04c-.24.68-1.41 1.3-1.95 1.38-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.02-1.3-4.99-4.35-5.14-4.55-.15-.2-1.23-1.64-1.23-3.12 0-1.48.78-2.21 1.05-2.51.28-.3.61-.38.81-.38.2 0 .4 0 .58.01.19.01.44-.07.69.53.25.61.86 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.42 1.5.3.15.48.13.66-.08.18-.2.76-.89.96-1.19.2-.3.41-.25.69-.15.28.1 1.78.84 2.09.99.31.15.51.23.59.35.08.13.08.73-.16 1.41z" />
                  </svg>
                  <span>WhatsApp</span>
                </a>

                <a
                  href={messengerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Text or Call on Messenger"
                  className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[11px] font-bold transition-all active:scale-[0.98] ${
                    isDark
                      ? 'bg-[#0084ff]/15 border-[#0084ff]/40 text-[#60a5fa] hover:bg-[#0084ff] hover:text-white'
                      : 'bg-blue-50 border-blue-300 text-blue-800 hover:bg-[#0084ff] hover:text-white'
                  }`}
                >
                  <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 2C6.36 2 2 6.13 2 11.7c0 2.91 1.19 5.44 3.14 7.17.16.14.26.35.27.57l.05 1.78c.02.57.61.94 1.13.71l1.98-.87c.17-.08.36-.1.55-.05.91.25 1.87.39 2.88.39 5.64 0 10-4.13 10-9.7S17.64 2 12 2zm1.07 13.04l-2.55-2.72-4.97 2.72 5.47-5.8 2.61 2.72 4.91-2.72-5.47 5.8z" />
                  </svg>
                  <span>Messenger</span>
                </a>

                <a
                  href={callHref}
                  title={`Call +${whatsappPhone}`}
                  className={`min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[11px] font-bold transition-all active:scale-[0.98] shrink-0 ${
                    isDark
                      ? 'bg-zinc-900 border-zinc-700/80 text-zinc-100 hover:bg-white hover:text-black'
                      : 'bg-zinc-100 border-zinc-300 text-zinc-900 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call</span>
                </a>
              </div>

              {/* Contextual Quick-Reply Chips */}
              {shouldShowQuickReplies && (
                <div
                  aria-label="Quick help prompts"
                  className="flex flex-wrap sm:flex-nowrap gap-2 overflow-x-auto no-scrollbar py-0.5"
                >
                  {quickReplies.map((chip) => {
                    const isSendingThis = sendingChipId === chip.id;
                    const isProductChip = chip.kind === 'product';
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        disabled={Boolean(sendingChipId)}
                        onClick={() => handleQuickReply(chip)}
                        className={`flex-shrink-0 min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold rounded-full border transition-all whitespace-nowrap active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0084ff] cursor-pointer disabled:opacity-60 ${
                          isProductChip
                            ? isDark
                              ? 'bg-[#0084ff]/15 border-[#0084ff]/50 text-white hover:bg-[#0084ff]/25 hover:border-[#0084ff]'
                              : 'bg-blue-50 border-blue-300 text-blue-900 hover:bg-blue-100'
                            : isDark
                            ? 'bg-zinc-900 border-zinc-700/80 text-zinc-100 hover:bg-zinc-800 hover:border-zinc-500'
                            : 'bg-zinc-100 border-zinc-300 text-zinc-800 hover:bg-zinc-200'
                        } ${isSendingThis ? 'opacity-70' : ''}`}
                      >
                        {renderChipIcon(chip)}
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {failedCount > 1 && onRetryAllFailed && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-500 text-[11px] font-medium">
                  <span>{failedCount} messages failed to send</span>
                  <button
                    type="button"
                    onClick={() => void onRetryAllFailed()}
                    className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry all</span>
                  </button>
                </div>
              )}

              {composerError && (
                <div
                  id="chat-composer-error"
                  role="alert"
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-500 text-[11px] font-medium"
                >
                  <span>{composerError}</span>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setComposerError(null)}
                    className="w-7 h-7 flex items-center justify-center hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Input Form */}
              <form onSubmit={handleSubmit} noValidate className="flex items-center gap-2">
                <div
                  className={`flex-1 min-w-0 relative flex items-center border focus-within:border-[#0084ff] rounded-full px-1.5 transition-colors ${
                    composerError
                      ? 'border-rose-500'
                      : isDark
                      ? 'bg-zinc-900 border-zinc-700/80'
                      : 'bg-zinc-100 border-zinc-300'
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Attach image"
                    className={`min-w-[44px] min-h-[44px] flex items-center justify-center hover:text-[#0084ff] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0084ff] transition-colors cursor-pointer shrink-0 ${
                      isDark ? 'text-zinc-300' : 'text-zinc-600'
                    }`}
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  {hasMessages && (
                    <button
                      type="button"
                      onClick={() => setShowQuickRepliesDrawer((prev) => !prev)}
                      aria-expanded={showQuickRepliesDrawer}
                      aria-label="Toggle quick help prompts"
                      title="Quick help prompts"
                      className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0084ff] transition-colors cursor-pointer shrink-0 ${
                        showQuickRepliesDrawer
                          ? 'text-[#0084ff] bg-[#0084ff]/15'
                          : isDark
                          ? 'text-zinc-300 hover:text-white'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <Zap className="w-4 h-4" />
                    </button>
                  )}

                  <label htmlFor="chat-composer-input" className="sr-only">
                    Message input
                  </label>
                  <input
                    id="chat-composer-input"
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => {
                      setInputValue(e.target.value);
                      if (composerError) setComposerError(null);
                    }}
                    onPaste={handlePaste}
                    placeholder="Ask anything..."
                    aria-invalid={Boolean(composerError)}
                    aria-describedby={composerError ? 'chat-composer-error' : undefined}
                    className={`w-full min-w-0 bg-transparent border-none px-2 py-2.5 text-base sm:text-sm outline-none font-medium ${
                      isDark
                        ? 'text-white placeholder:text-zinc-500'
                        : 'text-zinc-900 placeholder:text-zinc-500'
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  aria-label="Send message"
                  className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0084ff] cursor-pointer shrink-0 ${
                    inputValue.trim() || attachedImage
                      ? 'text-[#0084ff] hover:bg-[#0084ff]/10 hover:scale-105 active:scale-95'
                      : isDark
                      ? 'text-zinc-500 hover:text-zinc-300'
                      : 'text-zinc-400 hover:text-zinc-700'
                  }`}
                >
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M1.101 21.757L23.8 12.028 1.101 2.3l.011 7.912 13.623 1.816-13.623 1.817-.011 7.912z" />
                  </svg>
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Chat Trigger Button (with unread badge when closed) */}
      <motion.button
        type="button"
        aria-label={
          isOpen
            ? 'Close support chat'
            : unreadCount > 0
            ? `Open support chat (${unreadCount} unread messages)`
            : 'Open support chat'
        }
        aria-expanded={isOpen}
        whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
        onClick={onToggle}
        className={`relative w-[52px] h-[52px] md:w-14 md:h-14 rounded-full flex items-center justify-center transition-all shadow-[0_8px_28px_rgba(0,132,255,0.38)] ring-1 ring-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 cursor-pointer ${
          isOpen ? 'bg-[#3a3b3c] text-white shadow-lg' : 'bg-[#0084ff] text-white hover:bg-[#0074e0]'
        }`}
      >
        {!isOpen && unreadCount > 0 && !prefersReducedMotion && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-[#0084ff]/45 animate-ping pointer-events-none"
          />
        )}

        {isOpen ? (
          <svg className="w-6 h-6 relative z-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
          </svg>
        ) : (
          <svg className="w-7 h-7 fill-current relative z-10" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2.04c-5.5 0-10 4.07-10 9.07 0 2.85 1.48 5.39 3.82 7.02l-.24 2.82c-.05.58.5 1.03 1 .83l3.23-1.42c.73.2 1.49.32 2.29.32 5.5 0 10-4.07 10-9.07S17.5 2.04 12 2.04z" />
          </svg>
        )}

        {!isOpen && unreadCount > 0 && (
          <motion.span
            initial={prefersReducedMotion ? undefined : { scale: 0.6, opacity: 0 }}
            animate={prefersReducedMotion ? undefined : { scale: 1, opacity: 1 }}
            aria-hidden="true"
            className="absolute -top-1 -right-1 z-20 min-w-[22px] h-[22px] px-1 rounded-full bg-rose-600 text-white text-[11px] font-black leading-none flex items-center justify-center border-2 border-[#111111] shadow-md tabular-nums"
          >
            {badgeLabel}
          </motion.span>
        )}
      </motion.button>
    </div>
  );
};
