import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { Facebook, Instagram, Twitter, HelpCircle, Package, Truck, Paperclip, X, Zap, Star, Smile, Phone } from 'lucide-react';
import { ChatMessage, ChatSession } from '../types';
import { useStoreSettings } from '../hooks/useStoreSettings';

interface ChatWidgetProps {
  isOpen: boolean;
  onToggle: () => void;
  onSendMessage: (text: string, image?: string) => void;
  session?: ChatSession;
  customerName: string;
  isTyping?: boolean;
  onSubmitRating?: (rating: number, comment?: string) => void;
  hideFloatingTrigger?: boolean;
}

export const ChatWidget: React.FC<ChatWidgetProps> = ({ isOpen, onToggle, onSendMessage, session, customerName, isTyping, onSubmitRating, hideFloatingTrigger = false }) => {
  const [inputValue, setInputValue] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showRatingBox, setShowRatingBox] = useState(false);
  const [ratingVal, setRatingVal] = useState<number>(5);
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [csatComment, setCsatComment] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const { socialSettings } = useStoreSettings();

  const rawPhoneDigits = (socialSettings?.merchantNumbers?.bKash || '01929667716').replace(/\D/g, '');
  const whatsappPhone =
    rawPhoneDigits.startsWith('0') && rawPhoneDigits.length === 11
      ? `88${rawPhoneDigits}`
      : rawPhoneDigits || '8801929667716';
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

  const quickReplies = [
    { id: 'track', text: 'Track Order', icon: <Truck className="w-4 h-4" /> },
    { id: 'stock', text: 'Check Availability', icon: <Package className="w-4 h-4" /> },
    { id: 'return', text: 'Quick Returns', icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'promo', text: 'Active Offers', icon: <Zap className="w-4 h-4" /> },
  ];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [session?.messages, isOpen, isTyping, attachedImage]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() && !attachedImage) return;
    onSendMessage(inputValue, attachedImage || undefined);
    setInputValue('');
    setAttachedImage(null);
  };

  const handleQuickReply = (text: string) => {
    onSendMessage(text);
    // Smoothly scroll to bottom after an interaction
    setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth'
        });
      }
    }, 100);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setAttachedImage(reader.result as string);
        if (e.target) e.target.value = '';
      };
      reader.readAsDataURL(file);
    }
  };

  if (!isOpen && hideFloatingTrigger) {
    return null;
  }

  return (
    <div className={`fixed bottom-20 right-4 md:bottom-6 md:right-6 font-sans ${isOpen ? 'z-[200]' : 'z-[70]'}`}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="absolute bottom-16 right-0 w-[calc(100vw-2rem)] sm:w-[380px] md:w-[400px] h-[min(580px,calc(100dvh-7.5rem))] md:h-[min(600px,calc(100dvh-6rem))] bg-[#1c1c1c] border border-zinc-800 shadow-[0_12px_40px_rgba(0,0,0,0.5)] flex flex-col overflow-hidden rounded-2xl"
          >
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-zinc-800/80 bg-zinc-900/90 backdrop-blur-md flex items-center justify-between relative group shadow-sm z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-full bg-[#0084ff] flex items-center justify-center text-white font-bold text-lg overflow-hidden group-hover:scale-105 transition-transform">
                    <span className="text-white drop-shadow-md font-black tracking-tighter">ST</span>
                  </div>
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full border-2 border-[#1c1c1c] shadow-sm"></div>
                </div>
                <div className="flex flex-col min-w-0">
                  <h3 className="text-xs font-black text-white uppercase tracking-[0.16em] sm:tracking-[0.2em] truncate">STREET THREADX Support</h3>
                  <p className="text-[10px] text-emerald-500 font-medium opacity-90 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Ready To Help
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={onToggle}
                aria-label="Close chat"
                className="w-11 h-11 flex items-center justify-center text-zinc-400 hover:bg-zinc-800 hover:text-white rounded-full transition-all active:scale-90 shrink-0 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Messages */}
            <div 
              ref={scrollRef}
              className="flex-1 overflow-y-auto p-4 px-5 space-y-4 no-scrollbar bg-[#1c1c1c] relative group/messages"
              style={{
                backgroundImage: `radial-gradient(#ffffff08 1px, transparent 1px)`,
                backgroundSize: '20px 20px'
              }}
            >
              <div className="absolute inset-0 bg-gradient-to-b from-[#1c1c1c]/90 via-transparent to-[#111111]/90 pointer-events-none"></div>
              
              {/* Scanline Effect */}
              <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] z-10 bg-[length:100%_2px,3px_100%]"></div>
              {/* Welcome Message */}
              <div className="flex flex-col items-start fade-in animate-in">
                <div className="max-w-[85%] px-4 py-2.5 text-[13px] leading-snug bg-[#3a3b3c] text-[#e4e6eb] rounded-[20px] rounded-tl-sm shadow-sm">
                  <p>Welcome to StreetThreadX Customer Service. I'm here to ensure you have the best experience with our elite streetwear collection. How can I assist you today?</p>
                </div>
                <div className="mt-1 ml-1 text-[10px] text-zinc-500 font-medium">Support Agent</div>
              </div>
              
              {session?.messages.map((msg, idx) => (
                <div 
                  key={msg.id}
                  className={`flex flex-col ${msg.isAdmin ? 'items-start' : 'items-end'}`}
                >
                  <div className={`mt-2 mb-1 text-[10px] text-zinc-500 font-bold uppercase tracking-wider ${msg.isAdmin ? 'ml-1' : 'mr-1 text-right'}`}>
                    {msg.isAdmin ? 'Support Agent' : 'You'}
                  </div>
                  <div className={`max-w-[85%] px-4 py-2.5 text-[13px] leading-snug shadow-sm ${
                    msg.isAdmin 
                      ? 'bg-[#3a3b3c] text-[#e4e6eb] rounded-[20px] rounded-tl-sm' 
                      : 'bg-[#0084ff] text-white rounded-[20px] rounded-tr-sm font-medium'
                  }`}>
                    {msg.image && (
                      <div className="mb-2">
                        <img loading="lazy" src={msg.image} className="w-full h-auto rounded-lg border border-zinc-700/50" alt="Attached attachment" />
                      </div>
                    )}
                    {msg.text && (
                      <div className="markdown-body prose prose-invert prose-xs max-w-none">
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
                            p: ({ children }) => <span className="block">{children}</span>
                          }}
                        >
                          {msg.text}
                        </Markdown>
                      </div>
                    )}
                  </div>
                  <div className={`mt-1 px-1 text-[9px] text-zinc-600 font-medium ${msg.isAdmin ? 'text-left' : 'text-right'}`}>
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              ))}
              
              {isTyping && (
                <div className="flex flex-col items-start translate-x-0">
                  <div className="bg-[#3a3b3c] px-4 py-3 rounded-[20px] rounded-tl-sm flex gap-1 items-center">
                    <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce"></span>
                  </div>
                </div>
              )}
            </div>

            {/* Input area */}
            <div className="p-4 bg-[#1c1c1c]">
              {/* Image Preview */}
              {attachedImage && (
                <div className="mb-3 relative inline-block p-1 bg-zinc-800 rounded-lg border border-zinc-700">
                  <img loading="lazy" src={attachedImage} className="w-16 h-16 object-cover rounded-md" alt="Attachment" />
                  <button 
                    onClick={() => setAttachedImage(null)}
                    className="absolute -top-2 -right-2 bg-rose-500 rounded-full p-0.5 text-white shadow-lg z-10"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* CSAT Satisfaction Rating Box */}
              {showRatingBox && (
                <div className="mb-4 p-4 rounded-xl bg-zinc-900 border border-zinc-800 shadow-[0_4px_15px_rgba(0,0,0,0.4)] relative">
                  <button 
                    type="button"
                    onClick={() => setShowRatingBox(false)}
                    className="absolute top-2.5 right-2.5 text-zinc-500 hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  
                  {ratingSubmitted ? (
                    <div className="text-center py-2">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-2">
                        <Smile className="w-6 h-6" />
                      </div>
                      <h4 className="text-xs font-black uppercase text-white tracking-widest mb-1">Feedback Logged!</h4>
                      <p className="text-[10px] text-zinc-400 font-medium">Under 0.2s CSAT agent feedback processed successfully.</p>
                      <button 
                        type="button" 
                        onClick={() => { setShowRatingBox(false); setRatingSubmitted(false); }}
                        className="mt-3 text-[9px] font-black uppercase text-zinc-400 hover:text-white underline tracking-wider"
                      >
                        Close
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <Smile className="w-4 h-4 text-[#0084ff]" />
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-[#0084ff]">Stylist Support Quality CSAT</h4>
                      </div>
                      <p className="text-[10px] text-zinc-400 font-medium leading-normal mb-3">
                        How satisfied were you with your stylist's elite 0.2s speed and service assistance today?
                      </p>
                      
                      {/* Star Picker */}
                      <div className="flex justify-center gap-2 mb-3">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const isLit = (hoveredStar !== null ? star <= hoveredStar : star <= ratingVal);
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setRatingVal(star)}
                              onMouseEnter={() => setHoveredStar(star)}
                              onMouseLeave={() => setHoveredStar(null)}
                              className="focus:outline-none transform active:scale-90 transition-all"
                            >
                              <Star 
                                className={`w-6 h-6 ${
                                  isLit 
                                    ? 'text-amber-500 fill-amber-500 drop-shadow-[0_0_8px_rgba(245,158,11,0.5)]' 
                                    : 'text-zinc-600 hover:text-amber-500/50'
                                } transition-colors duration-150`} 
                              />
                            </button>
                          );
                        })}
                      </div>

                      {/* Comment */}
                      <textarea
                        value={csatComment}
                        onChange={(e) => setCsatComment(e.target.value)}
                        placeholder="Tell our luxury support team more (optional)..."
                        className="w-full bg-zinc-950 border border-zinc-800 text-[11px] font-bold text-white placeholder:text-zinc-600 px-3 py-2 outline-none rounded-lg focus:border-[#0084ff] min-h-[45px] resize-none mb-3 transition-colors"
                      />

                      {/* Submit */}
                      <button
                        type="button"
                        onClick={() => {
                          if (onSubmitRating) {
                            onSubmitRating(ratingVal, csatComment);
                          }
                          setRatingSubmitted(true);
                          setCsatComment('');
                        }}
                        className="w-full bg-[#0084ff] text-white text-[10px] font-black uppercase tracking-widest py-2.5 rounded-lg hover:bg-[#0070da] transition-colors focus:outline-none"
                      >
                        Submit Satisfaction Rating
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Quick Replies & Direct Messaging / Call */}
              <div className="flex flex-col gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Text or Call on WhatsApp"
                    className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#25D366]/15 border border-[#25D366]/40 text-[#4ade80] hover:bg-[#25D366] hover:text-black text-[11px] font-bold transition-all active:scale-[0.98]"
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
                    className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0084ff]/15 border border-[#0084ff]/40 text-[#60a5fa] hover:bg-[#0084ff] hover:text-white text-[11px] font-bold transition-all active:scale-[0.98]"
                  >
                    <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 2C6.36 2 2 6.13 2 11.7c0 2.91 1.19 5.44 3.14 7.17.16.14.26.35.27.57l.05 1.78c.02.57.61.94 1.13.71l1.98-.87c.17-.08.36-.1.55-.05.91.25 1.87.39 2.88.39 5.64 0 10-4.13 10-9.7S17.64 2 12 2zm1.07 13.04l-2.55-2.72-4.97 2.72 5.47-5.8 2.61 2.72 4.91-2.72-5.47 5.8z" />
                    </svg>
                    <span>Messenger</span>
                  </a>

                  <a
                    href={callHref}
                    title={`Call +${whatsappPhone}`}
                    className="min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2c2c2c] border border-zinc-700/70 text-zinc-200 hover:bg-white hover:text-black hover:border-white text-[11px] font-bold transition-all active:scale-[0.98] shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </a>
                </div>

                <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
                  {quickReplies.map((reply, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleQuickReply(reply.text)}
                      className="flex-shrink-0 min-h-[36px] flex items-center gap-1.5 px-3.5 py-1.5 bg-[#2c2c2c] border border-zinc-700/50 text-zinc-200 text-[11px] font-semibold rounded-full hover:bg-[#3a3b3c] hover:text-white hover:border-zinc-500 transition-all whitespace-nowrap active:scale-[0.97] shadow-sm cursor-pointer"
                    >
                      {reply.icon && <span className="opacity-80">{reply.icon}</span>}
                      {reply.text}
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Form */}
              <form 
                onSubmit={handleSubmit}
                className="flex items-center gap-2"
              >
                <div className="flex-1 relative flex items-center bg-[#3a3b3c] rounded-full px-2">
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
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-[#0084ff] transition-colors cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <input 
                    type="text" 
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Aa"
                    className="w-full bg-transparent border-none px-2 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-500 outline-none transition-all font-medium"
                  />
                </div>
                <button 
                  type="submit"
                  aria-label="Send message"
                  disabled={!inputValue.trim() && !attachedImage}
                  className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-all cursor-pointer ${
                    inputValue.trim() || attachedImage ? 'text-[#0084ff] hover:scale-110 active:scale-90' : 'text-zinc-600'
                  }`}
                >
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M1.101 21.757L23.8 12.028 1.101 2.3l.011 7.912 13.623 1.816-13.623 1.817-.011 7.912z" />
                  </svg>
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        aria-label={isOpen ? 'Close support chat' : 'Open support chat'}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={onToggle}
        className={`w-13 h-13 md:w-14 md:h-14 rounded-full flex items-center justify-center transition-all shadow-lg cursor-pointer ${
          isOpen 
            ? 'bg-[#3a3b3c] text-white' 
            : 'bg-[#0084ff] text-white'
        }`}
      >
        {isOpen ? (
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
          </svg>
        ) : (
          <svg className="w-7 h-7 fill-current" viewBox="0 0 24 24">
            <path d="M12 2.04c-5.5 0-10 4.07-10 9.07 0 2.85 1.48 5.39 3.82 7.02l-.24 2.82c-.05.58.5 1.03 1 .83l3.23-1.42c.73.2 1.49.32 2.29.32 5.5 0 10-4.07 10-9.07S17.5 2.04 12 2.04z" />
          </svg>
        )}
      </motion.button>
    </div>
  );
};
