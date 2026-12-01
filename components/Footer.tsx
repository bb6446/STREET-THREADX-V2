import React from 'react';
import { Facebook, Instagram, Linkedin, Twitter, Link } from 'lucide-react';
import { BehanceIcon } from './Icons';
import { NewsletterSubscription } from './NewsletterSubscription';
import { SocialSettings } from '../types';
import { useStoreSettings } from '../hooks/useStoreSettings';
import { useTheme } from '../hooks/useTheme';

export const Footer: React.FC<{
  onSupportNavigate: (topic: string) => void;
  onAdminNavigate: () => void;
  showToast: (message: string) => void;
  socialSettings?: SocialSettings;
  isLiveEditMode?: boolean;
  selectedLiveElement?: 'banner' | 'heroTitle' | 'heroSubtitle' | 'heroImage' | 'aboutText' | null;
  setSelectedLiveElement?: React.Dispatch<
    React.SetStateAction<'banner' | 'heroTitle' | 'heroSubtitle' | 'heroImage' | 'aboutText' | null>
  >;
}> = ({
  onSupportNavigate,
  onAdminNavigate,
  showToast,
  socialSettings: propSocialSettings,
  isLiveEditMode: propIsLiveEditMode,
  selectedLiveElement: propSelectedLiveElement,
  setSelectedLiveElement: propSetSelectedLiveElement
}) => {
  const hookSettings = useStoreSettings();
  const socialSettings = propSocialSettings || hookSettings.socialSettings;
  const isLiveEditMode =
    propIsLiveEditMode !== undefined ? propIsLiveEditMode : hookSettings.isLiveEditMode;
  const selectedLiveElement =
    propSelectedLiveElement !== undefined
      ? propSelectedLiveElement
      : hookSettings.selectedLiveElement;
  const setSelectedLiveElement = propSetSelectedLiveElement || hookSettings.setSelectedLiveElement;
  const { theme } = useTheme();

  const customFooterColor = socialSettings.appearance?.footerColor;
  const useCustomFooterBg =
    theme === 'dark' &&
    customFooterColor &&
    customFooterColor.toLowerCase() !== '#000000';

  return (
    <footer id="app-footer" className="mt-10 sm:mt-16 flex flex-col">
      {/* Upper Blush / Editorial Surface */}
      <div
        className={`border-t border-zinc-200 dark:border-zinc-800 py-10 sm:py-16 px-4 sm:px-6 transition-colors duration-200 ${
          !useCustomFooterBg ? 'bg-[#FAEDEB] dark:bg-zinc-950' : ''
        }`}
        style={useCustomFooterBg ? { backgroundColor: customFooterColor } : undefined}
      >
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center space-y-8 sm:space-y-10">
          {/* Newsletter CTA */}
          <NewsletterSubscription />

          {/* Clean Footer Links */}
          <div id="footer-links-grid" className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-7 gap-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            {['Shipping', 'Returns', 'Sizing', 'Contact'].map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => onSupportNavigate(topic)}
                className="min-h-[44px] px-2 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                aria-label={`Navigate to ${topic} support page`}
              >
                {topic}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onSupportNavigate('Track Order')}
              className="min-h-[44px] px-2 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={onAdminNavigate}
              className="min-h-[44px] px-2 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              aria-label="Navigate to system administration panel"
            >
              System Admin
            </button>
          </div>

          {/* Live-Editable About Copy */}
          <div
            onClick={() => {
              if (isLiveEditMode && setSelectedLiveElement) {
                setSelectedLiveElement('aboutText');
              }
            }}
            className={`relative max-w-lg text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed transition-all ${
              isLiveEditMode
                ? `cursor-pointer ring-2 ${
                    selectedLiveElement === 'aboutText'
                      ? 'ring-[#0055ff] bg-white/80 dark:bg-zinc-900/80'
                      : 'ring-transparent hover:ring-[#0055ff]/50'
                  } p-3`
                : ''
            }`}
          >
            {isLiveEditMode && (
              <span className="inline-block mb-1 text-[9px] uppercase tracking-wider bg-[#0055ff] text-white px-1.5 py-0.5 font-mono font-bold">
                Edit About Text
              </span>
            )}
            <p style={{ color: socialSettings.siteContent?.aboutTextColor || undefined }}>
              {socialSettings.siteContent?.aboutText ||
                'Premium minimalist apparel engineered for everyday comfort and bold silhouette.'}
            </p>
          </div>

          {/* Square Social Icons */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {socialSettings.visibility?.facebook && (
              <a
                href={socialSettings.facebook}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visit our Facebook page"
                className="w-11 h-11 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-900 hover:text-white dark:hover:bg-[#0055ff] dark:hover:border-[#0055ff] transition-colors"
              >
                <Facebook size={16} />
              </a>
            )}
            {socialSettings.visibility?.x && (
              <a
                href={socialSettings.x}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visit our X profile"
                className="w-11 h-11 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-900 hover:text-white dark:hover:bg-[#0055ff] dark:hover:border-[#0055ff] transition-colors"
              >
                <Twitter size={16} />
              </a>
            )}
            {socialSettings.visibility?.instagram && (
              <a
                href={socialSettings.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visit our Instagram profile"
                className="w-11 h-11 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-900 hover:text-white dark:hover:bg-[#0055ff] dark:hover:border-[#0055ff] transition-colors"
              >
                <Instagram size={16} />
              </a>
            )}
            {socialSettings.visibility?.linkedin && (
              <a
                href={socialSettings.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visit our LinkedIn profile"
                className="w-11 h-11 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-900 hover:text-white dark:hover:bg-[#0055ff] dark:hover:border-[#0055ff] transition-colors"
              >
                <Linkedin size={16} />
              </a>
            )}
            {socialSettings.visibility?.behance && socialSettings.behance && (
              <a
                href={socialSettings.behance}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visit our Behance portfolio"
                className="w-11 h-11 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-900 hover:text-white dark:hover:bg-[#0055ff] dark:hover:border-[#0055ff] transition-colors"
              >
                <BehanceIcon size={16} />
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                showToast('Store link copied to clipboard!');
              }}
              className="w-11 h-11 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center hover:bg-zinc-900 hover:text-white dark:hover:bg-[#0055ff] dark:hover:border-[#0055ff] transition-colors cursor-pointer"
              title="Copy Store Link"
              aria-label="Copy store link to clipboard"
            >
              <Link size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Solid Black Copyright Bar */}
      <div className="bg-black text-zinc-300 py-5 px-4 text-center text-xs tracking-wide border-t border-zinc-900">
        <p>
          Copyright &copy; {new Date().getFullYear()} STREET THREADX. | Minimalist Streetwear &amp; Apparel
        </p>
      </div>
    </footer>
  );
};
