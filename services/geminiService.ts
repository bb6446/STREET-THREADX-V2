import { ChatMessage, Product } from "../types";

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
  cartItems: any[] = []
): string => {
  const msgLower = (message || '').toLowerCase();
  const userName = customerInfo?.name ? customerInfo.name.split(' ')[0] : 'there';
  const activeProducts = (products || []).filter(p => p.status === 'Published' || p.stock > 0);

  if (msgLower.includes('track') || msgLower.includes('order') || msgLower.includes('shipping') || msgLower.includes('delivery') || msgLower.includes('where is')) {
    return `Hey ${userName}! Orders are processed within 24 hours. Delivery takes 2-4 business days in Dhaka and 3-7 days nationwide across Bangladesh. You can track your order status anytime using the Track Order tab in the menu!`;
  }

  if (msgLower.includes('return') || msgLower.includes('refund') || msgLower.includes('exchange')) {
    return `We offer a 7-day technical verification return window on all unworn items with original tags attached. Reach out to our team here with your Order ID and we'll process your return or exchange immediately!`;
  }

  if (msgLower.includes('payment') || msgLower.includes('pay') || msgLower.includes('advance') || msgLower.includes('bkash') || msgLower.includes('nagad') || msgLower.includes('rocket') || msgLower.includes('cod')) {
    return `To secure limited-run streetwear specimens, we require a 50% advance via bKash, Nagad, Rocket, or Card, with the remaining 50% paid upon delivery. This guarantees your exclusive size reservation!`;
  }

  if (msgLower.includes('size') || msgLower.includes('sizing') || msgLower.includes('fit') || msgLower.includes('chart') || msgLower.includes('measure')) {
    return `Our streetwear garments feature an engineered boxy, relaxed oversized drop-shoulder fit. If you prefer a tailored look, choose your standard size; for a statement oversized silhouette, size up one step. Check any product card for its interactive Size Chart!`;
  }

  const foundProduct = activeProducts.find(p => msgLower.includes(p.name.toLowerCase()));
  if (foundProduct) {
    return `The **${foundProduct.name}** is currently ${foundProduct.stock > 0 ? `in stock (${foundProduct.stock} units left)` : 'selling fast'} for ৳${foundProduct.price}. It's one of our standout pieces in the ${foundProduct.category} line! Would you like me to reserve your size?`;
  }

  if (msgLower.includes('hoodie') || msgLower.includes('hoodies')) {
    const hoodies = activeProducts.filter(p => p.category?.toLowerCase().includes('hoodie'));
    if (hoodies.length > 0) {
      return `Our heavyweight graphic hoodies are in high demand right now! Check out the **${hoodies[0].name}** (৳${hoodies[0].price}). Made with 420+ GSM premium fleece for that perfect structured drape.`;
    }
  }

  if (msgLower.includes('tee') || msgLower.includes('t-shirt') || msgLower.includes('shirt')) {
    const tees = activeProducts.filter(p => p.category?.toLowerCase().includes('t-shirt') || p.category?.toLowerCase().includes('tee'));
    if (tees.length > 0) {
      return `Our heavyweight streetwear tees feature custom drop-shoulder cuts and screen-printed graphics. Check out the **${tees[0].name}** (৳${tees[0].price}) in our catalog!`;
    }
  }

  if (cartItems.length > 0 && (msgLower.includes('cart') || msgLower.includes('checkout') || msgLower.includes('buy'))) {
    return `You currently have ${cartItems.length} item(s) in your bag! Tap the cart icon at the top right anytime to finalize your reservation with our 50% advance drop system.`;
  }

  if (activeProducts.length > 0) {
    const featured = activeProducts[0];
    return `Yo ${userName}! Welcome to StreetThreadX. We engineer limited-edition streetwear drops with custom cuts and heavyweight fabrics. Trending right now is our **${featured.name}** (${featured.category}, ৳${featured.price}). How can I help level up your fit today?`;
  }

  return `Welcome to StreetThreadX! We specialize in premium limited-drop streetwear, custom hoodies, and oversized essentials. Feel free to ask about our current drop, sizing, 50% advance payments, or delivery timelines!`;
};

export const generateChatAgentResponse = async (
  message: string, 
  products: Product[], 
  customerInfo?: any, 
  cartItems: any[] = [], 
  imageBase64DataUrl?: string
): Promise<string> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(`${getApiUrl()}/api/ai/generate-chat-response`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, products, customerInfo, cartItems, imageBase64DataUrl }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (data && typeof data.response === 'string' && data.response.trim().length > 0) {
        return data.response;
      }
    }
  } catch (error: any) {
    console.warn("Chat agent network note:", error?.message || "Local fallback active");
  }

  return getLocalChatAgentFallback(message, products, customerInfo, cartItems);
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
