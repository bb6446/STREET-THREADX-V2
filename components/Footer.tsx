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
  const { isDark } = useTheme();

  const customFooterColor = socialSettings.appearance?.footerColor;
  const useCustomFooterBg =
    isDark &&
    customFooterColor &&
    customFooterColor.toLowerCase() !== '#000000';

  const socialSquareClass = isDark
    ? 'w-11 h-11 min-w-[44px] min-h-[44px] bg-zinc-900 border border-zinc-800 text-zinc-200 flex items-center justify-center hover:bg-[#0055ff] hover:border-[#0055ff] hover:text-white transition-colors'
    : 'w-11 h-11 min-w-[44px] min-h-[44px] bg-white border border-zinc-300 text-zinc-800 flex items-center justify-center hover:bg-zinc-900 hover:border-zinc-900 hover:text-white transition-colors';

  const linkClass = isDark
    ? 'min-h-[44px] px-2 text-zinc-300 hover:text-white transition-colors cursor-pointer'
    : 'min-h-[44px] px-2 text-zinc-700 hover:text-zinc-950 transition-colors cursor-pointer';

  return (
    <footer id="app-footer" className="mt-10 sm:mt-16 flex flex-col">
      {/* Upper Blush / Editorial Surface */}
      <div
        className={`border-t py-10 sm:py-16 px-4 sm:px-6 transition-colors duration-200 ${
          isDark ? 'border-zinc-800' : 'border-zinc-200'
        } ${
          !useCustomFooterBg
            ? isDark
              ? 'bg-zinc-950'
              : 'bg-[#FAEDEB]'
            : ''
        }`}
        style={useCustomFooterBg ? { backgroundColor: customFooterColor } : undefined}
      >
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center space-y-8 sm:space-y-10">
          {/* Newsletter CTA */}
          <NewsletterSubscription />

          {/* Clean Footer Links */}
          <div id="footer-links-grid" className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-7 gap-y-2 text-xs sm:text-sm">
            {['Shipping', 'Returns', 'Sizing', 'Contact'].map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => onSupportNavigate(topic)}
                className={linkClass}
                aria-label={`Navigate to ${topic} support page`}
              >
                {topic}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onSupportNavigate('Track Order')}
              className={linkClass}
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={onAdminNavigate}
              className={linkClass}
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
            className={`relative max-w-lg text-xs leading-relaxed transition-all ${
              isDark ? 'text-zinc-400' : 'text-zinc-700'
            } ${
              isLiveEditMode
                ? `cursor-pointer ring-2 ${
                    selectedLiveElement === 'aboutText'
                      ? isDark
                        ? 'ring-[#0055ff] bg-zinc-900/80'
                        : 'ring-[#0055ff] bg-white/80'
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
                className={socialSquareClass}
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
                className={socialSquareClass}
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
                className={socialSquareClass}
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
                className={socialSquareClass}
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
                className={socialSquareClass}
              >
                <BehanceIcon size={16} />
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                try {
                  navigator.clipboard?.writeText(window.location.href).catch(() => {});
                } catch {
                  // Ignore clipboard restrictions
                }
                showToast('Store link copied to clipboard!');
              }}
              className={`${socialSquareClass} cursor-pointer`}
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
