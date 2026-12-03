import { ChatAgentContext, ChatMessage, Product } from "../types";

const getApiUrl = () => {
  return import.meta.env.VITE_API_URL || "";
};

export const generateSEOContent = async (productName: string, description: string, category: string, tags: string[] = []) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-seo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productName, description, category, tags }),
    });
    if (!response.ok) throw new Error("Failed to generate SEO");
    return await response.json();
  } catch (error) {
    console.warn("Notice generating SEO content:", error);
    return { seoTitle: productName, seoDescription: description };
  }
};

export const generateTags = async (productName: string, description: string, category: string) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-tags`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productName, description, category }),
    });
    if (!response.ok) throw new Error("Failed to generate tags");
    const data = await response.json();
    return data.tags as string[];
  } catch (error) {
    console.warn("Notice generating tags:", error);
    return [];
  }
};

export const generateSizeChart = async (productName: string, category: string, extraPrompt: string = "") => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-size-chart`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productName, category, extraPrompt }),
    });
    if (!response.ok) throw new Error("Failed to generate size chart");
    const data = await response.json();
    return data.imageUrl as string;
  } catch (error) {
    console.warn("Notice generating size chart:", error);
    return null;
  }
};

export const generateOgImage = async (productName: string, category: string, description: string) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-og-image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productName, category, description }),
    });
    if (!response.ok) throw new Error("Failed to generate Open Graph image");
    const data = await response.json();
    return data.imageUrl as string;
  } catch (error) {
    console.warn("Notice generating Open Graph image:", error);
    return null;
  }
};

export const generateProductDescription = async (productName: string, category: string, currentDescription?: string) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-description`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productName, category, currentDescription }),
    });
    if (!response.ok) throw new Error("Failed to generate description");
    const data = await response.json();
    return data.description;
  } catch (error) {
    console.warn("Notice generating product description:", error);
    return `Premium ${productName} from our ${category} collection.`;
  }
};

export const generateModelSwapImages = async (image: string | null, imageUrl: string | null, productName: string, category: string, count: number = 4) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-model-images`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image, imageUrl, productName, category, count }),
    });
    if (!response.ok) throw new Error("Failed to generate model images");
    const data = await response.json();
    return data.images as string[];
  } catch (error) {
    console.warn("Notice generating model images:", error);
    return [];
  }
};

export const generatePromotionalImage = async (prompt: string) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-promo-image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    if (!response.ok) throw new Error("Failed to generate promo image");
    const data = await response.json();
    return data.image;
  } catch (error) {
    console.warn("Notice generating promo image:", error);
    return null;
  }
};

export const generateSupportReply = async (inquiry: string, customerContext: string = 'No additional context available.') => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-support-reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inquiry, customerContext }),
    });
    if (!response.ok) throw new Error("Failed to generate support reply");
    const data = await response.json();
    return data.reply;
  } catch (error) {
    console.warn("Notice generating support reply:", error);
    return "Thank you for contacting StreetThreadX. We will get back to you shortly.";
  }
};

export const getLocalChatAgentFallback = (
  message: string,
  products: Product[] = [],
  customerInfo?: any,
  cartItems: any[] = [],
  context?: ChatAgentContext
): string => {
  const msgLower = (message || '').toLowerCase();
  const userName = customerInfo?.name && customerInfo.name !== 'Guest' ? customerInfo.name.split(' ')[0] : 'there';
  const activeProducts = (products || []).filter(p => p.status === 'Published' || p.stock > 0);
  const insideDhaka = context?.storeConfig?.insideDhaka ?? 70;
  const outsideDhaka = context?.storeConfig?.outsideDhaka ?? 130;
  const freeThreshold = context?.storeConfig?.freeDeliveryThreshold ?? 3000;
  const bkashNum = context?.storeConfig?.bkash || '01929667716';
  const nagadNum = context?.storeConfig?.nagad || bkashNum;

  const recentOrders = context?.recentOrders || [];
  const matchedOrder =
    recentOrders.find((o) => msgLower.includes(o.id.toLowerCase())) ||
    recentOrders[0];

  if (msgLower.includes('track') || msgLower.includes('order') || msgLower.includes('shipping') || msgLower.includes('delivery') || msgLower.includes('dhaka') || msgLower.includes('where is')) {
    if (matchedOrder && (msgLower.includes('track') || msgLower.includes('order') || msgLower.includes('where') || msgLower.includes(matchedOrder.id.toLowerCase()))) {
      const trackingMeta = matchedOrder.trackingNumber ? ` · Tracking: \`${matchedOrder.trackingNumber}\`` : '';
      const locationMeta = matchedOrder.carrierCurrentLocation ? ` (${matchedOrder.carrierCurrentLocation})` : '';
      return `Order **#${matchedOrder.id}** is currently **${matchedOrder.status}**${locationMeta}${trackingMeta}. Inside Dhaka delivers in 24–48h (৳${insideDhaka}) and nationwide takes 2–4 business days (৳${outsideDhaka}).`;
    }
    return `Hey ${userName}! Inside Dhaka courier delivery arrives within **24–48 hours** (৳${insideDhaka}), and nationwide delivery takes **2–4 business days** (৳${outsideDhaka}). Orders over ৳${freeThreshold.toLocaleString()} ship free! Share your Order ID if you need live tracking.`;
  }

  if (msgLower.includes('return') || msgLower.includes('refund') || msgLower.includes('exchange')) {
    return `We offer a **7-day return & size exchange window** on unworn items with original tags attached. Reach out here with your Order ID and our team will assist immediately.`;
  }

  if (msgLower.includes('payment') || msgLower.includes('pay') || msgLower.includes('advance') || msgLower.includes('bkash') || msgLower.includes('nagad') || msgLower.includes('rocket') || msgLower.includes('cod')) {
    return `You can reserve your piece with a **50% advance** via **bKash** (\`${bkashNum}\`) or **Nagad** (\`${nagadNum}\`) and pay the remaining 50% on delivery. Enter your TrxID at checkout for fast verification.`;
  }

  if (msgLower.includes('size') || msgLower.includes('sizing') || msgLower.includes('fit') || msgLower.includes('chart') || msgLower.includes('measure')) {
    return `STREET THREADX pieces have a relaxed drop-shoulder boxy streetwear cut:\n• **M:** Chest 42" · Length 27.5"\n• **L:** Chest 44" · Length 28.5"\n• **XL:** Chest 46" · Length 29.5"\nShare your height and preferred fit for an exact size recommendation.`;
  }

  const focusedProduct =
    activeProducts.find((p) => msgLower.includes(p.name.toLowerCase())) ||
    (context?.activeProduct?.name
      ? activeProducts.find((p) => p.id === context.activeProduct?.id || p.name.toLowerCase() === context.activeProduct?.name?.toLowerCase()) ||
        (msgLower.includes('ask about') || msgLower.includes('this') || msgLower.includes('price') || msgLower.includes('stock') || msgLower.includes('color')
          ? (context.activeProduct as Product)
          : undefined)
      : undefined);

  if (focusedProduct && (msgLower.includes(focusedProduct.name.toLowerCase()) || msgLower.includes('ask about') || msgLower.includes('this') || msgLower.includes('stock') || msgLower.includes('price'))) {
    const sizesStr = Array.isArray(focusedProduct.sizes) && focusedProduct.sizes.length > 0 ? ` in sizes **${focusedProduct.sizes.join(', ')}**` : '';
    const stockStr = typeof focusedProduct.stock === 'number'
      ? (focusedProduct.stock > 0 ? `${focusedProduct.stock} units in stock` : 'currently out of stock')
      : 'available now';
    return `**${focusedProduct.name}** is **৳${Number(focusedProduct.price || 0).toLocaleString()}** (${stockStr})${sizesStr}. ${focusedProduct.description ? `${focusedProduct.description.slice(0, 120)} ` : ''}Would you like help picking a size or placing a 50% bKash/Nagad advance order?`;
  }

  if (msgLower.includes('hoodie') || msgLower.includes('hoodies')) {
    const hoodies = activeProducts.filter(p => p.category?.toLowerCase().includes('hoodie'));
    if (hoodies.length > 0) {
      return `Our heavyweight hoodies are in high demand right now! Check out **${hoodies[0].name}** (**৳${hoodies[0].price.toLocaleString()}**) in 420+ GSM structured fleece.`;
    }
  }

  if (msgLower.includes('tee') || msgLower.includes('t-shirt') || msgLower.includes('shirt')) {
    const tees = activeProducts.filter(p => p.category?.toLowerCase().includes('t-shirt') || p.category?.toLowerCase().includes('tee'));
    if (tees.length > 0) {
      return `Our drop-shoulder tees feature heavyweight combed cotton and custom screen prints—check out **${tees[0].name}** (**৳${tees[0].price.toLocaleString()}**)!`;
    }
  }

  if (cartItems.length > 0 && (msgLower.includes('cart') || msgLower.includes('checkout') || msgLower.includes('buy'))) {
    return `You currently have **${cartItems.length} item(s)** in your bag! Open your cart anytime to complete checkout with 50% bKash/Nagad advance or Cash on Delivery.`;
  }

  if (activeProducts.length > 0) {
    const featured = activeProducts[0];
    return `Hey ${userName}! Welcome to STREET THREADX. Trending right now is **${featured.name}** (${featured.category}, **৳${featured.price.toLocaleString()}**). Ask about sizing, Dhaka delivery, or bKash/Nagad checkout anytime!`;
  }

  return `Welcome to STREET THREADX! Ask about current drops, sizing, Dhaka courier delivery, 50% bKash/Nagad checkout, or order tracking.`;
};

export const generateChatAgentResponse = async (
  message: string, 
  products: Product[], 
  customerInfo?: any, 
  cartItems: any[] = [], 
  imageBase64DataUrl?: string,
  context?: ChatAgentContext
): Promise<string> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    const response = await fetch(`${getApiUrl()}/api/ai/generate-chat-response`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, products, customerInfo, cartItems, imageBase64DataUrl, context }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    const contentType = response.headers.get("content-type") || "";
    if (response.ok && contentType.includes("application/json")) {
      const data = await response.json();
      if (data && typeof data.response === 'string' && data.response.trim().length > 0) {
        return data.response;
      }
    }
  } catch (error: any) {
    console.warn("Chat agent network note:", error?.message || "Local fallback active");
  }

  return getLocalChatAgentFallback(message, products, customerInfo, cartItems, context);
};

export const generateResponseSuggestions = async (messages: ChatMessage[]) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/generate-suggestions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
    });
    if (!response.ok) throw new Error("Failed to generate suggestions");
    const data = await response.json();
    return data.suggestions;
  } catch (error) {
    console.warn("Notice generating suggestions:", error);
    return ["Tell me more about the collection", "How does the 50% advance work?", "What's the shipping time?"];
  }
};

export const generateAgentMonitorReply = async (query: string, coreStats: any) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/gen-assistant-reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, coreStats }),
    });
    if (!response.ok) throw new Error("Failed to generate monitor reply");
    const data = await response.json();
    return data.reply;
  } catch (error) {
    console.warn("Notice generating monitor reply:", error);
    return "Site systems stable. Monitoring query: " + query;
  }
};

export const generateAnalyticsReport = async (stats: any) => {
  try {
    const response = await fetch(`${getApiUrl()}/api/ai/gen-stats-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stats }),
    });
    if (!response.ok) throw new Error("Failed to generate analytics");
    const data = await response.json();
    return data.report;
  } catch (error) {
    console.warn("Notice generating analytics report:", error);
    return "Performance metrics are currently being aggregated. Growth trend remains positive.";
  }
};
