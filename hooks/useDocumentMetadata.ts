import { useEffect } from 'react';
import { Product, ViewState, SocialSettings } from '../types';
import {
  generateProductSeoMetadata,
  generateCategorySeoMetadata
} from '../services/seoService';
import {
  DEFAULT_GLOBAL_OG_IMAGE_URL,
  DEFAULT_GLOBAL_SEO_DESCRIPTION,
  DEFAULT_GLOBAL_SEO_KEYWORDS,
} from '../src/services/storeConfigService';

/**
 * Custom hook to dynamically update document title, meta tags, OpenGraph/Twitter cards,
 * and Schema.org JSON-LD based on global store SEO settings, active product,
 * active category filter, or current view.
 */
export function useDocumentMetadata(
  selectedProduct: Product | null,
  activeCategory: string,
  currentView: ViewState,
  socialSettings?: SocialSettings,
  catalogProducts: Product[] = []
) {
  useEffect(() => {
    const configuredDescription = socialSettings?.globalSeo?.description?.trim();
    const configuredOgImage = socialSettings?.globalSeo?.ogImageUrl?.trim();
    const configuredKeywords = socialSettings?.globalSeo?.keywords?.trim();

    // --- Default storefront metadata values (overridden by Admin Global SEO settings) ---
    let title = 'STREET THREADX. | Premium Minimalist Streetwear';
    let description = configuredDescription || DEFAULT_GLOBAL_SEO_DESCRIPTION;
    let image = configuredOgImage || DEFAULT_GLOBAL_OG_IMAGE_URL;
    let type = 'website';
    let robots = 'index, follow';
    let keywords = configuredKeywords || DEFAULT_GLOBAL_SEO_KEYWORDS;

    const baseUrl = window.location.origin;
    let currentUrl = `${baseUrl}${window.location.pathname === '/' ? '' : window.location.pathname}`;

    let ogTitleOverride: string | null = null;
    let ogDescriptionOverride: string | null = null;
    let resolvedKeywordsList: string[] = [];

    if (selectedProduct) {
      // 1. Active product detail / quick view: automated category + keyword SEO with Admin override support
      const productSeo = generateProductSeoMetadata(selectedProduct, baseUrl);
      title = productSeo.title;
      description = productSeo.description;
      keywords = productSeo.keywords;
      resolvedKeywordsList = productSeo.keywordList;
      robots = productSeo.robots;
      image =
        selectedProduct.ogImage?.trim() ||
        (selectedProduct.images && selectedProduct.images.length > 0
          ? productSeo.ogImage
          : image);
      currentUrl = productSeo.canonicalUrl;
      type = productSeo.ogType;
      ogTitleOverride = productSeo.ogTitle;
      ogDescriptionOverride = productSeo.ogDescription;
    } else if (currentView === ViewState.STORE) {
      // 2. Browsing storefront with category filter
      if (activeCategory && activeCategory !== 'ALL') {
        const categorySeo = generateCategorySeoMetadata(
          activeCategory,
          catalogProducts,
          socialSettings,
          baseUrl
        );
        title = categorySeo.title;
        description = categorySeo.description;
        keywords = categorySeo.keywords;
        image = categorySeo.image;
        currentUrl = categorySeo.canonicalUrl;
      }
    } else if (currentView === ViewState.WISHLIST) {
      title = 'My Wishlist – Curated Streetwear | STREET THREADX.';
      description =
        'View and track your saved streetwear pieces, favorite limited drops, and size availability at STREET THREADX.';
      currentUrl = `${baseUrl}#wishlist`;
      robots = 'noindex, nofollow';
    } else if (currentView === ViewState.TRACK_ORDER) {
      title = 'Live Order Tracking | STREET THREADX.';
      description =
        'Enter your Order ID to monitor real-time carrier checkpoints, transit routes, and delivery status at STREET THREADX.';
      currentUrl = `${baseUrl}#track-order`;
      robots = 'noindex, nofollow';
    } else if (currentView === ViewState.CUSTOMER_PROFILE) {
      title = 'Member Profile & Spending Analytics | STREET THREADX.';
      description =
        'Access your STREET THREADX customer profile, price drop alerts, order receipts, and spending insights.';
      currentUrl = `${baseUrl}#profile`;
      robots = 'noindex, nofollow';
    } else if (currentView === ViewState.SUPPORT) {
      title = 'Support & Sizing Assistance | STREET THREADX.';
      description =
        'Contact STREET THREADX support for advance payments, nationwide courier deliveries, sizing guides, or exchanges.';
      currentUrl = `${baseUrl}#support`;
      robots = 'noindex, nofollow';
    } else if (
      currentView === ViewState.ADMIN_LOGIN ||
      currentView === ViewState.ADMIN_DASHBOARD
    ) {
      title = 'Control Panel | STREET THREADX.';
      description = 'Restricted secure access terminal. Administrator authorization required.';
      currentUrl = `${baseUrl}#admin`;
      robots = 'noindex, nofollow';
    }

    const resolvedSocialImage =
      image.startsWith('/') && !image.startsWith('//') ? `${baseUrl}${image}` : image;

    // --- Update DOM Title ---
    document.title = title;

    // --- Helper to update or create `<meta>` tags ---
    const updateMetaTag = (
      attrName: 'name' | 'property',
      attrValue: string,
      content: string
    ) => {
      try {
        let metaElement = document.querySelector(`meta[${attrName}="${attrValue}"]`);
        if (!metaElement) {
          metaElement = document.createElement('meta');
          metaElement.setAttribute(attrName, attrValue);
          document.head.appendChild(metaElement);
        }
        metaElement.setAttribute('content', content);
      } catch (error) {
        console.error(`Meta tag update failed for ${attrValue}:`, error);
      }
    };

    // --- Update Canonical URL ---
    try {
      let canonicalElement = document.querySelector('link[rel="canonical"]');
      if (!canonicalElement) {
        canonicalElement = document.createElement('link');
        canonicalElement.setAttribute('rel', 'canonical');
        document.head.appendChild(canonicalElement);
      }
      canonicalElement.setAttribute('href', currentUrl);
    } catch (e) {
      console.error('Canonical head update failed', e);
    }

    // --- Apply Updates to Head SEO Elements ---
    updateMetaTag('name', 'description', description);
    updateMetaTag('name', 'keywords', keywords);
    updateMetaTag('name', 'robots', robots);

    // OpenGraph Protocol
    const finalOgTitle = ogTitleOverride || title;
    const finalOgDescription = ogDescriptionOverride || description;

    updateMetaTag('property', 'og:title', finalOgTitle);
    updateMetaTag('property', 'og:description', finalOgDescription);
    updateMetaTag('property', 'og:image', resolvedSocialImage);
    updateMetaTag('property', 'og:url', currentUrl);
    updateMetaTag('property', 'og:type', type);
    updateMetaTag('property', 'og:site_name', 'STREET THREADX.');

    // Twitter / X Card Standards (uses `name` attribute per spec)
    updateMetaTag('name', 'twitter:card', 'summary_large_image');
    updateMetaTag('name', 'twitter:title', finalOgTitle);
    updateMetaTag('name', 'twitter:description', finalOgDescription);
    updateMetaTag('name', 'twitter:image', resolvedSocialImage);

    // --- Inject Search Engine JSON-LD Rich Schema Markup ---
    try {
      let jsonLdScript = document.getElementById('seo-structured-data');
      if (jsonLdScript) {
        jsonLdScript.remove();
      }

      jsonLdScript = document.createElement('script');
      jsonLdScript.setAttribute('id', 'seo-structured-data');
      jsonLdScript.setAttribute('type', 'application/ld+json');

      const schemaData: Record<string, any> = {
        '@context': 'https://schema.org'
      };

      if (selectedProduct) {
        schemaData['@type'] = 'Product';
        schemaData['name'] = selectedProduct.name;
        schemaData['image'] =
          selectedProduct.images && selectedProduct.images.length > 0
            ? selectedProduct.images
            : [resolvedSocialImage];
        schemaData['description'] = description;
        schemaData['sku'] = selectedProduct.sku || selectedProduct.id;
        schemaData['category'] = selectedProduct.category;
        schemaData['keywords'] =
          resolvedKeywordsList.length > 0 ? resolvedKeywordsList.join(', ') : keywords;
        if (selectedProduct.materialComposition || selectedProduct.materials) {
          schemaData['material'] =
            selectedProduct.materialComposition || selectedProduct.materials;
        }
        schemaData['brand'] = {
          '@type': 'Brand',
          name: selectedProduct.brand || 'STREET THREADX.'
        };
        schemaData['offers'] = {
          '@type': 'Offer',
          priceCurrency: 'BDT',
          price: selectedProduct.price,
          itemCondition: 'https://schema.org/NewCondition',
          availability:
            selectedProduct.stock > 0
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          url: currentUrl
        };
      } else {
        schemaData['@type'] = 'WebSite';
        schemaData['name'] = 'STREET THREADX.';
        schemaData['url'] = baseUrl;
        schemaData['description'] = description;
        schemaData['keywords'] = keywords;
        schemaData['potentialAction'] = {
          '@type': 'SearchAction',
          target: `${baseUrl}?q={search_term_string}`,
          'query-input': 'required name=search_term_string'
        };
      }

      jsonLdScript.textContent = JSON.stringify(schemaData);
      document.head.appendChild(jsonLdScript);
    } catch (e) {
      console.error('JSON-LD injection failed', e);
    }
  }, [selectedProduct, activeCategory, currentView, socialSettings, catalogProducts]);
}

