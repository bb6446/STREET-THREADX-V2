import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Product, ViewState } from '../../types';
import { useTheme } from '../../hooks/useTheme';

interface SupportViewProps {
  openSupportAccordion: string | null;
  setOpenSupportAccordion: (topic: string | null) => void;
  products: Product[];
  customizerProduct: string;
  setCustomizerProduct: (id: string) => void;
  customizerColor: string;
  setCustomizerColor: (c: string) => void;
  customizerGraphic: string;
  setCustomizerGraphic: (g: string) => void;
  customizerText: string;
  setCustomizerText: (t: string) => void;
  customizerTextColor: string;
  setCustomizerTextColor: (c: string) => void;
  customizerPrintPosition: 'Chest' | 'Back';
  setCustomizerPrintPosition: (p: 'Chest' | 'Back') => void;
  customizerActiveScale: number;
  setCustomizerActiveScale: (s: number) => void;
  showToast: (msg: any) => void;
  customerInfo: any;
  setCurrentView: (view: ViewState) => void;
  setIsChatOpen: (open: boolean) => void;
  onQuickTrackOrder?: (orderId: string) => void;
}

export const SupportView: React.FC<SupportViewProps> = ({
  openSupportAccordion,
  setOpenSupportAccordion,
  products,
  customizerProduct,
  setCustomizerProduct,
  customizerColor,
  setCustomizerColor,
  customizerGraphic,
  setCustomizerGraphic,
  customizerText,
  setCustomizerText,
  customizerTextColor,
  customizerTextColor: _unusedTextColor,
  customizerPrintPosition,
  setCustomizerPrintPosition,
  customizerActiveScale,
  setCustomizerActiveScale,
  showToast,
  customerInfo,
  setCurrentView,
  setIsChatOpen,
  onQuickTrackOrder,
}) => {
  const { isDark } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [supportOrderIdInput, setSupportOrderIdInput] = useState('');
  const [supportTrackError, setSupportTrackError] = useState('');

  const handleSupportTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = supportOrderIdInput.trim();
    if (!trimmed) {
      if (customerInfo?.email) {
        setCurrentView(ViewState.CUSTOMER_PROFILE);
        window.scrollTo(0, 0);
        return;
      }
      setSupportTrackError('Enter an Order ID (e.g. ORD-8421) to track your shipment.');
      return;
    }
    setSupportTrackError('');
    if (onQuickTrackOrder) {
      onQuickTrackOrder(trimmed);
    } else {
      setCurrentView(ViewState.TRACK_ORDER);
      window.scrollTo(0, 0);
    }
  };

  const surfaceCardClass = isDark
    ? 'border-zinc-800 bg-zinc-900/50 text-zinc-200'
    : 'border-zinc-200 bg-zinc-50 text-zinc-700';

  const headingAccentClass = isDark ? 'text-[#4da6ff]' : 'text-zinc-900';

  const renderSupportContent = (topic: string) => {
    switch (topic) {
      case 'Shipping':
        return (
          <div className="space-y-8 animate-in fade-in duration-300">
            <section className="space-y-4">
              <h4 className={`text-base font-bold uppercase tracking-wider ${headingAccentClass}`}>
                Delivery Zones &amp; Timelines
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`p-6 border ${surfaceCardClass}`}>
                  <p className={`text-[11px] font-semibold uppercase mb-1.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Zone 01 · Dhaka Metro
                  </p>
                  <p className={`text-lg font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>1 – 2 Business Days</p>
                  <p className={`text-xs mt-3 leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Express courier delivery across Dhaka metropolitan areas. Flat ৳80 shipping fee.
                  </p>
                </div>
                <div className={`p-6 border ${surfaceCardClass}`}>
                  <p className={`text-[11px] font-semibold uppercase mb-1.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Zone 02 · Nationwide
                  </p>
                  <p className={`text-lg font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>3 – 5 Business Days</p>
                  <p className={`text-xs mt-3 leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Tracked courier dispatch to all major districts across Bangladesh. Flat ৳150 shipping fee.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h4 className={`text-base font-bold uppercase tracking-wider ${headingAccentClass}`}>Shipping Policy</h4>
              <div className={`p-6 border text-sm space-y-3 leading-relaxed ${surfaceCardClass}`}>
                <p>
                  • Orders are processed within{' '}
                  <strong className={isDark ? 'text-white' : 'text-zinc-900'}>24 hours</strong> on business days.
                </p>
                <p>
                  • <strong className={isDark ? 'text-white' : 'text-zinc-900'}>Complimentary Shipping</strong> applies
                  automatically on order subtotals of ৳5,000 or more.
                </p>
                <p>• Every parcel includes an interactive tracking ID and live status timeline.</p>
              </div>
            </section>
          </div>
        );
      case 'Returns':
        return (
          <div className="space-y-6 animate-in fade-in duration-300">
            <section className="space-y-3">
              <h4 className={`text-base font-bold uppercase tracking-wider ${headingAccentClass}`}>
                Return &amp; Exchange Window
              </h4>
              <p className={`text-4xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>7 Days</p>
              <p className={`text-sm leading-relaxed max-w-xl ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
                Unworn garments with original tags and packaging intact may be returned or exchanged for another size within 7 calendar days of delivery.
              </p>
            </section>
          </div>
        );
      case 'Sizing':
        return (
          <div className="space-y-6 animate-in fade-in duration-300">
            <section className="space-y-4">
              <h4 className={`text-base font-bold uppercase tracking-wider ${headingAccentClass}`}>Size Specifications</h4>
              <div className={`overflow-x-auto border ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                <table className="w-full text-left text-xs font-semibold uppercase border-collapse">
                  <thead>
                    <tr
                      className={`border-b ${
                        isDark
                          ? 'bg-zinc-900 text-zinc-300 border-zinc-800'
                          : 'bg-[#FAEDEB] text-zinc-800 border-zinc-200'
                      }`}
                    >
                      <th className="py-3.5 px-4 sm:px-6">Size</th>
                      <th className="py-3.5 px-4 sm:px-6">Chest (cm)</th>
                      <th className="py-3.5 px-4 sm:px-6">Length (cm)</th>
                    </tr>
                  </thead>
                  <tbody
                    className={`divide-y ${
                      isDark ? 'divide-zinc-800 text-zinc-200' : 'divide-zinc-200 text-zinc-800'
                    }`}
                  >
                    <tr><td className="py-3.5 px-4 sm:px-6 font-bold">Small (S)</td><td className="py-3.5 px-4 sm:px-6">57</td><td className="py-3.5 px-4 sm:px-6">68</td></tr>
                    <tr><td className="py-3.5 px-4 sm:px-6 font-bold">Medium (M)</td><td className="py-3.5 px-4 sm:px-6">61</td><td className="py-3.5 px-4 sm:px-6">72</td></tr>
                    <tr><td className="py-3.5 px-4 sm:px-6 font-bold">Large (L)</td><td className="py-3.5 px-4 sm:px-6">65</td><td className="py-3.5 px-4 sm:px-6">75</td></tr>
                    <tr><td className="py-3.5 px-4 sm:px-6 font-bold">XL</td><td className="py-3.5 px-4 sm:px-6">68</td><td className="py-3.5 px-4 sm:px-6">78</td></tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        );
      case 'Contact':
        return (
          <div className="space-y-8 animate-in fade-in duration-300">
            <section className="space-y-6">
              <div className="space-y-1.5">
                <h4 className={`text-xs font-semibold uppercase tracking-[0.2em] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Customer Care Email
                </h4>
                <p className={`text-xl md:text-2xl font-bold break-all ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                  reach@streetthreadx.com.bd
                </p>
              </div>
              <div className="space-y-3">
                <h4 className={`text-xs font-semibold uppercase tracking-[0.2em] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Live Concierge
                </h4>
                <button
                  type="button"
                  onClick={() => setIsChatOpen(true)}
                  className={`min-h-[46px] px-7 py-3.5 text-white font-semibold text-xs uppercase tracking-wider transition-all inline-flex items-center gap-2.5 cursor-pointer ${
                    isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-[#111111] hover:bg-zinc-800'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                  </svg>
                  <span>Start Live Support Chat</span>
                </button>
              </div>
            </section>
          </div>
        );
      case 'Track Order':
        return (
          <div className="space-y-6 animate-in fade-in duration-300">
            <form onSubmit={handleSupportTrackSubmit} noValidate className="space-y-3">
              <h4 className={`text-base font-bold uppercase tracking-wider ${headingAccentClass}`}>Order Tracker</h4>
              <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Enter your Order ID to open the full status history timeline and live shipment map.
              </p>
              <div>
                <label htmlFor="support-order-id-input" className="sr-only">
                  Order ID
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="support-order-id-input"
                    type="text"
                    value={supportOrderIdInput}
                    onChange={(e) => {
                      setSupportOrderIdInput(e.target.value);
                      if (supportTrackError) setSupportTrackError('');
                    }}
                    aria-invalid={Boolean(supportTrackError)}
                    aria-describedby={supportTrackError ? 'support-track-error' : undefined}
                    placeholder="e.g. ORD-8421"
                    className={`min-h-[46px] px-4 py-3 border text-base sm:text-sm outline-none flex-1 transition-colors ${
                      supportTrackError
                        ? 'border-rose-500 focus:border-rose-500'
                        : isDark
                        ? 'bg-zinc-950 border-zinc-800 text-white placeholder:text-zinc-500 focus:border-[#0055ff]'
                        : 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900'
                    }`}
                  />
                  <button
                    type="submit"
                    className={`min-h-[46px] px-8 py-3 text-white font-semibold uppercase text-xs tracking-wider transition-colors cursor-pointer shrink-0 ${
                      isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-[#111111] hover:bg-zinc-800'
                    }`}
                  >
                    Track Shipment
                  </button>
                </div>
                {supportTrackError && (
                  <p id="support-track-error" role="alert" className="text-xs font-medium text-rose-500 mt-1.5">
                    {supportTrackError}
                  </p>
                )}
              </div>
            </form>
          </div>
        );
      case 'Preview': {
        const selectedCustomProductObj = products.find(p => p.id === customizerProduct) || products[0];
        const isHoodiePreset = selectedCustomProductObj
          ? (selectedCustomProductObj.name?.toLowerCase().includes('hoodie') || selectedCustomProductObj.category === 'Hoodies')
          : true;
        return (
          <div className="space-y-8 animate-in fade-in duration-300">
            <section className="space-y-2">
              <h4 className={`text-base font-bold uppercase tracking-wider ${headingAccentClass}`}>Custom Studio Lab</h4>
              <p className={`text-sm max-w-2xl leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Preview custom apparel silhouettes, dye tones, vector prints, and custom typography specs.
              </p>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Visual Mockup Simulator */}
              <div
                className={`lg:col-span-5 border p-6 sm:p-8 flex flex-col items-center justify-center relative min-h-[380px] sm:min-h-[420px] overflow-hidden group ${
                  isDark ? 'bg-[#030712] border-zinc-800' : 'bg-[#FAEDEB]/70 border-zinc-200'
                }`}
              >
                <div
                  className={`absolute top-4 left-4 text-[10px] uppercase font-semibold px-2.5 py-1 border ${
                    isDark ? 'text-zinc-300 bg-zinc-900 border-zinc-800' : 'text-zinc-700 bg-white border-zinc-200'
                  }`}
                >
                  {isHoodiePreset ? 'Oversized Hoodie' : 'Essential Boxy Tee'}
                </div>
                <div
                  className={`absolute top-4 right-4 text-[10px] uppercase font-semibold px-2.5 py-1 border ${
                    isDark ? 'text-zinc-300 bg-zinc-900 border-zinc-800' : 'text-zinc-700 bg-white border-zinc-200'
                  }`}
                >
                  {customizerPrintPosition} View
                </div>

                <div className="relative w-64 h-64 sm:w-68 sm:h-68 flex items-center justify-center transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none">
                  <div
                    className="absolute inset-0 transition-all duration-500 flex items-center justify-center"
                    style={{ color: customizerColor }}
                  >
                    {isHoodiePreset ? (
                      <svg viewBox="0 0 120 120" className="w-full h-full fill-current text-current stroke-zinc-900/20 stroke-1 drop-shadow-lg">
                        <path d="M42,12 C42,12 60,3 78,12 C88,16 88,25 88,25 L75,26 C75,26 60,19 45,26 Z" />
                        <path d="M25,27 L38,24 L45,30 L75,30 L82,24 L95,27 L112,53 L100,61 L92,48 L92,97 L28,97 L28,48 L20,61 L8,53 Z" />
                        {customizerPrintPosition === 'Chest' && (
                          <path d="M42,72 L78,72 L82,90 L38,90 Z" fill="#000000" fillOpacity="0.22" />
                        )}
                      </svg>
                    ) : (
                      <svg viewBox="0 0 100 100" className="w-full h-full fill-current text-current stroke-zinc-900/20 stroke-1 drop-shadow-lg">
                        <path d="M20,15 L35,15 C37,18 42,18 45,15 L60,15 L78,25 L68,34 L60,30 L60,88 L20,88 L20,30 L12,34 L4,25 Z" />
                      </svg>
                    )}
                  </div>

                  <div
                    className="absolute z-10 flex flex-col items-center justify-center text-center pointer-events-none transition-transform duration-300"
                    style={{
                      transform: `scale(${customizerActiveScale}) translateY(${isHoodiePreset ? '-5px' : '5px'})`,
                      maxWidth: '120px'
                    }}
                  >
                    {customizerGraphic === 'ThreatX Shield' && (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-14 h-14 text-white">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                    )}
                    {customizerGraphic === 'Cyber Skull' && (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-14 h-14 text-white">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 2a5 5 0 00-5 5v3a3 3 0 000 6h1a1 1 0 011 1v2a2 2 0 002 2h2a2 2 0 002-2v-2a1 1 0 011-1h1a3 3 0 000-6V7a5 5 0 00-5-5z" />
                        <circle cx="9.5" cy="8.5" r="1.5" fill="currentColor" />
                        <circle cx="14.5" cy="8.5" r="1.5" fill="currentColor" />
                      </svg>
                    )}
                    {customizerGraphic === 'Matrix Cipher' && (
                      <div className="font-mono text-[8px] leading-tight text-emerald-400 font-bold text-center tracking-widest my-1 uppercase">
                        <div>1010110</div>
                        <div>0011010</div>
                        <div>1110001</div>
                      </div>
                    )}
                    {customizerGraphic === 'Street Tribal' && (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-14 h-14 text-white">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16L12 20Zm4 4h8L12 14Z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2 12h20M12 2v20" />
                      </svg>
                    )}

                    {customizerText && (
                      <div
                        className="text-[10px] font-bold tracking-[0.2em] uppercase mt-2.5 break-all max-w-[110px]"
                        style={{ color: customizerTextColor }}
                      >
                        {customizerText}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={`w-full mt-4 pt-4 border-t flex justify-between items-center text-xs ${
                    isDark ? 'border-zinc-800 text-zinc-400' : 'border-zinc-200 text-zinc-600'
                  }`}
                >
                  <span>Scale: {Math.round(customizerActiveScale * 100)}%</span>
                  <span>Colorway: {customizerColor}</span>
                </div>
              </div>

              {/* Right Column: Controls */}
              <div className="lg:col-span-7 space-y-5">
                <div className={`border p-5 space-y-3 ${surfaceCardClass}`}>
                  <span className={`text-[11px] font-semibold uppercase tracking-wider block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    01 · Choose Silhouette
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => { setCustomizerProduct(''); setCustomizerColor('#121214'); }}
                      aria-pressed={customizerProduct === ''}
                      className={`min-h-[44px] py-2.5 px-4 border text-xs font-semibold transition-all cursor-pointer ${
                        customizerProduct === ''
                          ? isDark
                            ? 'bg-[#0055ff] text-white border-[#0055ff]'
                            : 'bg-[#111111] text-white border-[#111111]'
                          : isDark
                          ? 'bg-zinc-950 border-zinc-800 text-zinc-300'
                          : 'bg-white border-zinc-300 text-zinc-800'
                      }`}
                    >
                      Oversized Hoodie
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tShirtObj = products.find(p => p.name.toLowerCase().includes('shirt') || p.category === 'T-Shirts');
                        setCustomizerProduct(tShirtObj ? tShirtObj.id : 'default-tee');
                      }}
                      aria-pressed={customizerProduct !== ''}
                      className={`min-h-[44px] py-2.5 px-4 border text-xs font-semibold transition-all cursor-pointer ${
                        customizerProduct !== ''
                          ? isDark
                            ? 'bg-[#0055ff] text-white border-[#0055ff]'
                            : 'bg-[#111111] text-white border-[#111111]'
                          : isDark
                          ? 'bg-zinc-950 border-zinc-800 text-zinc-300'
                          : 'bg-white border-zinc-300 text-zinc-800'
                      }`}
                    >
                      Essential Tee
                    </button>
                  </div>
                </div>

                <div className={`border p-5 space-y-3 ${surfaceCardClass}`}>
                  <span className={`text-[11px] font-semibold uppercase tracking-wider block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    02 · Garment Dye
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {[
                      { name: 'Obsidian', hex: '#121214' },
                      { name: 'Asphalt', hex: '#374151' },
                      { name: 'Slate', hex: '#64748b' },
                      { name: 'Crimson', hex: '#991b1b' },
                      { name: 'Forest', hex: '#064e3b' }
                    ].map((c) => (
                      <button
                        type="button"
                        key={c.name}
                        onClick={() => setCustomizerColor(c.hex)}
                        aria-label={`Select ${c.name} dye`}
                        aria-pressed={customizerColor === c.hex}
                        className={`w-11 h-11 rounded-full border-2 transition-all cursor-pointer ${
                          customizerColor === c.hex
                            ? isDark
                              ? 'border-[#0055ff] scale-110'
                              : 'border-zinc-900 scale-110'
                            : 'border-transparent hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>

                <div className={`border p-5 space-y-5 ${surfaceCardClass}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="studio-graphic-select" className={`text-[11px] font-semibold uppercase tracking-wider block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        03 · Graphic Emblem
                      </label>
                      <select
                        id="studio-graphic-select"
                        value={customizerGraphic}
                        onChange={(e) => setCustomizerGraphic(e.target.value)}
                        className={`w-full min-h-[44px] border p-3 text-base sm:text-xs font-medium outline-none ${
                          isDark
                            ? 'bg-zinc-950 border-zinc-800 text-white'
                            : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      >
                        <option value="ThreatX Shield">ThreatX Shield</option>
                        <option value="Cyber Skull">Cyber Skull</option>
                        <option value="Matrix Cipher">Matrix Cipher</option>
                        <option value="Street Tribal">Street Tribal</option>
                        <option value="None">No Graphic</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <span className={`text-[11px] font-semibold uppercase tracking-wider block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        04 · Print Side
                      </span>
                      <div className={`flex border ${isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-300 bg-white'}`}>
                        <button
                          type="button"
                          onClick={() => setCustomizerPrintPosition('Chest')}
                          aria-pressed={customizerPrintPosition === 'Chest'}
                          className={`flex-1 min-h-[44px] py-3 text-xs font-semibold transition-all cursor-pointer ${
                            customizerPrintPosition === 'Chest'
                              ? isDark
                                ? 'bg-[#0055ff] text-white'
                                : 'bg-[#111111] text-white'
                              : isDark
                              ? 'text-zinc-300'
                              : 'text-zinc-700'
                          }`}
                        >
                          Chest
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomizerPrintPosition('Back')}
                          aria-pressed={customizerPrintPosition === 'Back'}
                          className={`flex-1 min-h-[44px] py-3 text-xs font-semibold transition-all cursor-pointer ${
                            customizerPrintPosition === 'Back'
                              ? isDark
                                ? 'bg-[#0055ff] text-white'
                                : 'bg-[#111111] text-white'
                              : isDark
                              ? 'text-zinc-300'
                              : 'text-zinc-700'
                          }`}
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="studio-custom-text" className={`text-[11px] font-semibold uppercase tracking-wider block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      05 · Custom Text
                    </label>
                    <input
                      id="studio-custom-text"
                      type="text"
                      maxLength={12}
                      value={customizerText}
                      onChange={(e) => setCustomizerText(e.target.value)}
                      placeholder="Custom monogram"
                      className={`w-full min-h-[44px] border p-3 text-base sm:text-xs font-semibold uppercase tracking-widest outline-none ${
                        isDark
                          ? 'bg-zinc-950 border-zinc-800 text-white placeholder:text-zinc-500'
                          : 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-500'
                      }`}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className={`flex justify-between items-center text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      <label htmlFor="studio-print-scale">Print Scale</label>
                      <span className={`font-mono ${isDark ? 'text-zinc-200' : 'text-zinc-900'}`}>
                        {Math.round(customizerActiveScale * 100)}%
                      </span>
                    </div>
                    <input
                      id="studio-print-scale"
                      type="range"
                      min="0.6"
                      max="1.5"
                      step="0.05"
                      value={customizerActiveScale}
                      onChange={(e) => setCustomizerActiveScale(parseFloat(e.target.value))}
                      className={`w-full min-h-[44px] cursor-ew-resize ${isDark ? 'accent-[#0055ff]' : 'accent-zinc-900'}`}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    showToast(`Bespoke design saved: ${isHoodiePreset ? 'Hoodie' : 'Tee'} · "${customizerText || 'Plain'}"`);
                  }}
                  className={`w-full min-h-[46px] py-3.5 text-white font-semibold uppercase tracking-wider text-xs transition-colors cursor-pointer ${
                    isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-[#111111] hover:bg-zinc-800'
                  }`}
                >
                  Save Custom Spec
                </button>
              </div>
            </div>
          </div>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div className="pt-32 md:pt-36 max-w-4xl mx-auto px-4 sm:px-6 pb-24 min-h-[82vh]">
      <div className="space-y-3 text-center max-w-2xl mx-auto mb-12">
        <p className={`text-[11px] uppercase tracking-[0.2em] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
          Customer Care &amp; Policies
        </p>
        <h2 className={`text-3xl md:text-5xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
          Support Center
        </h2>
        <div className={`h-0.5 w-16 mx-auto ${isDark ? 'bg-[#0055ff]' : 'bg-zinc-900'}`} />
      </div>

      <div className="space-y-3">
        {['Shipping', 'Returns', 'Sizing', 'Track Order', 'Contact', 'Preview'].map((topic, idx) => {
          const isOpen = openSupportAccordion === topic;
          const serial = String(idx + 1).padStart(2, '0');
          return (
            <div
              key={topic}
              className={`border transition-all duration-200 overflow-hidden ${
                isOpen
                  ? isDark
                    ? 'border-[#0055ff] bg-zinc-900/40 shadow-sm'
                    : 'border-zinc-900 bg-white shadow-sm'
                  : isDark
                  ? 'border-zinc-800 bg-zinc-950/30 hover:border-zinc-700'
                  : 'border-zinc-200 bg-white hover:border-zinc-300'
              }`}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenSupportAccordion(isOpen ? null : topic)}
                className="w-full min-h-[60px] flex items-center justify-between p-4 sm:p-5 md:p-6 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-4 md:gap-6">
                  <span className={`text-xs font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    {serial}
                  </span>
                  <span className={`text-sm md:text-base font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                    {topic === 'Preview' ? 'Custom Studio Preview Lab' : topic}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className={`hidden md:inline text-[11px] uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    {isOpen ? 'Close' : 'View'}
                  </span>
                  <div
                    className={`w-9 h-9 flex items-center justify-center rounded-full border transition-colors ${
                      isOpen
                        ? isDark
                          ? 'bg-[#0055ff] border-[#0055ff] text-white'
                          : 'bg-zinc-900 border-zinc-900 text-white'
                        : isDark
                        ? 'border-zinc-800 text-zinc-400'
                        : 'border-zinc-200 text-zinc-600'
                    }`}
                  >
                    <motion.svg
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: 'easeOut' }}
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </motion.svg>
                  </div>
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    transition={{ duration: prefersReducedMotion ? 0.01 : 0.25, ease: 'easeInOut' }}
                    className={`overflow-hidden border-t ${
                      isDark ? 'border-zinc-800 bg-black/30' : 'border-zinc-200 bg-white'
                    }`}
                  >
                    <div className="p-5 sm:p-6 md:p-8">
                      {renderSupportContent(topic)}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
};
