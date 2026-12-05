import React, { createContext, useContext, useState, useEffect } from 'react';
import { SocialSettings } from '../types';
import {
  StoreConfig,
  DEFAULT_STORE_CONFIG,
  getCachedStoreConfig,
  saveCachedStoreConfig,
  injectFacebookPixel,
} from '../src/services/storeConfigService';
import { api } from '../src/services/api';

const applyStoreConfigToSocialSettings = (
  prev: SocialSettings,
  config: StoreConfig
): SocialSettings => ({
  ...prev,
  announcementBanner: {
    enabled: config.announcementEnabled,
    text: config.announcementText,
  },
  merchantNumbers: {
    ...(prev.merchantNumbers || { bKash: '', Nagad: '', Rocket: '' }),
    bKash: config.merchantNumbers.bKash,
    Nagad: config.merchantNumbers.Nagad,
    Rocket: config.merchantNumbers.Rocket,
  },
  deliveryCharges: {
    insideDhaka: config.deliveryChargeInsideDhaka,
    outsideDhaka: config.deliveryChargeOutsideDhaka,
    freeDeliveryThreshold: config.freeDeliveryThreshold,
  },
  facebookPixelId: config.facebookPixelId,
  globalSeo: {
    description: config.seoDescription || DEFAULT_STORE_CONFIG.seoDescription,
    ogImageUrl: config.ogImageUrl || DEFAULT_STORE_CONFIG.ogImageUrl,
    keywords: config.seoKeywords || DEFAULT_STORE_CONFIG.seoKeywords,
  },
});

interface StoreSettingsContextType {
  socialSettings: SocialSettings;
  setSocialSettings: React.Dispatch<React.SetStateAction<SocialSettings>>;
  saveSettings: (settings: SocialSettings) => Promise<void>;
  storeConfig: StoreConfig;
  saveStoreConfig: (config: StoreConfig) => Promise<StoreConfig>;
  isLoading: boolean;
  isLiveEditMode: boolean;
  setIsLiveEditMode: React.Dispatch<React.SetStateAction<boolean>>;
  selectedLiveElement: 'banner' | 'heroTitle' | 'heroSubtitle' | 'heroImage' | 'aboutText' | null;
  setSelectedLiveElement: React.Dispatch<
    React.SetStateAction<'banner' | 'heroTitle' | 'heroSubtitle' | 'heroImage' | 'aboutText' | null>
  >;
}

const StoreSettingsContext = createContext<StoreSettingsContextType | undefined>(undefined);

export const StoreSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialConfig = getCachedStoreConfig() || DEFAULT_STORE_CONFIG;

  const [storeConfig, setStoreConfig] = useState<StoreConfig>(initialConfig);
  const [socialSettings, setSocialSettings] = useState<SocialSettings>({
    facebook: 'https://facebook.com/streetthreadx',
    instagram: 'https://instagram.com/streetthreadx',
    linkedin: 'https://linkedin.com/company/streetthreadx',
    x: 'https://x.com/streetthreadx',
    behance: 'https://behance.net/streetthreadx',
    visibility: {
      facebook: true,
      instagram: true,
      linkedin: true,
      x: true,
      behance: true,
    },
    announcementBanner: {
      enabled: initialConfig.announcementEnabled,
      text: initialConfig.announcementText,
    },
    merchantNumbers: {
      bKash: initialConfig.merchantNumbers.bKash,
      Nagad: initialConfig.merchantNumbers.Nagad,
      Rocket: initialConfig.merchantNumbers.Rocket,
      creditCard: '',
      debitCard: '',
    },
    deliveryCharges: {
      insideDhaka: initialConfig.deliveryChargeInsideDhaka,
      outsideDhaka: initialConfig.deliveryChargeOutsideDhaka,
      freeDeliveryThreshold: initialConfig.freeDeliveryThreshold,
    },
    facebookPixelId: initialConfig.facebookPixelId,
    globalSeo: {
      description: initialConfig.seoDescription || DEFAULT_STORE_CONFIG.seoDescription,
      ogImageUrl: initialConfig.ogImageUrl || DEFAULT_STORE_CONFIG.ogImageUrl,
      keywords: initialConfig.seoKeywords || DEFAULT_STORE_CONFIG.seoKeywords,
    },
    sale: {
      enabled: false,
      endTime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      title: 'FLASH SALE',
    },
    appearance: {
      headerColor: '#000000',
      footerColor: '#000000',
      middleColor: '#000000',
      siteLogoUrl: '/logo.jpg',
      siteLogoHeight: 56,
      siteLogoWidth: 224,
      siteLogoFileSize: 1024,
    },
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isLiveEditMode, setIsLiveEditMode] = useState(false);
  const [selectedLiveElement, setSelectedLiveElement] = useState<
    'banner' | 'heroTitle' | 'heroSubtitle' | 'heroImage' | 'aboutText' | null
  >(null);

  useEffect(() => {
    if (storeConfig.facebookPixelId) {
      injectFacebookPixel(storeConfig.facebookPixelId);
    }
  }, [storeConfig.facebookPixelId]);

  // Load storefront settings from Cloudflare Pages Edge API (`/api/settings`)
  useEffect(() => {
    let active = true;
    api
      .getSettings()
      .then((loadedConfig) => {
        if (!active) return;
        setStoreConfig(loadedConfig);
        saveCachedStoreConfig(loadedConfig);
        setSocialSettings((prev) => applyStoreConfigToSocialSettings(prev, loadedConfig));
      })
      .catch(() => {
        // Gracefully keep cached / default settings when offline
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const saveStoreConfig = async (updatedConfig: StoreConfig): Promise<StoreConfig> => {
    const saved = await api.updateAdminSettings(updatedConfig);
    setStoreConfig(saved);
    saveCachedStoreConfig(saved);
    setSocialSettings((prev) => applyStoreConfigToSocialSettings(prev, saved));
    return saved;
  };

  const saveSettings = async (updatedSettings: SocialSettings) => {
    setSocialSettings(updatedSettings);
    const derivedConfig: StoreConfig = {
      announcementEnabled:
        updatedSettings.announcementBanner?.enabled ?? storeConfig.announcementEnabled,
      announcementText:
        updatedSettings.announcementBanner?.text || storeConfig.announcementText,
      deliveryChargeInsideDhaka:
        updatedSettings.deliveryCharges?.insideDhaka ?? storeConfig.deliveryChargeInsideDhaka,
      deliveryChargeOutsideDhaka:
        updatedSettings.deliveryCharges?.outsideDhaka ?? storeConfig.deliveryChargeOutsideDhaka,
      freeDeliveryThreshold:
        updatedSettings.deliveryCharges?.freeDeliveryThreshold ??
        storeConfig.freeDeliveryThreshold,
      merchantNumbers: {
        bKash: updatedSettings.merchantNumbers?.bKash || storeConfig.merchantNumbers.bKash,
        Nagad: updatedSettings.merchantNumbers?.Nagad || storeConfig.merchantNumbers.Nagad,
        Rocket: updatedSettings.merchantNumbers?.Rocket || storeConfig.merchantNumbers.Rocket,
      },
      facebookPixelId: updatedSettings.facebookPixelId ?? storeConfig.facebookPixelId,
      seoDescription:
        updatedSettings.globalSeo?.description ?? storeConfig.seoDescription,
      ogImageUrl: updatedSettings.globalSeo?.ogImageUrl ?? storeConfig.ogImageUrl,
      seoKeywords: updatedSettings.globalSeo?.keywords ?? storeConfig.seoKeywords,
      whatsappTemplates: storeConfig.whatsappTemplates,
    };
    await saveStoreConfig(derivedConfig);
  };

  return (
    <StoreSettingsContext.Provider
      value={{
        socialSettings,
        setSocialSettings,
        saveSettings,
        storeConfig,
        saveStoreConfig,
        isLoading,
        isLiveEditMode,
        setIsLiveEditMode,
        selectedLiveElement,
        setSelectedLiveElement,
      }}
    >
      {children}
    </StoreSettingsContext.Provider>
  );
};

export const useStoreSettings = () => {
  const context = useContext(StoreSettingsContext);
  if (!context) {
    throw new Error('useStoreSettings must be used within a StoreSettingsProvider');
  }
  return context;
};
