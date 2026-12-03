import express from "express";
import path from "path";
import Stripe from 'stripe';
import multer from 'multer';
import * as gemini from './server/gemini_service';
import { SUPPORTED_CARRIERS, generateLiveCarrierTracking } from './server/carrierTracking';
import { getOrAdvanceMockGpsTelemetry } from './server/mockGpsTracking';
import { v4 as uuidv4 } from 'uuid';
import cors from 'cors';
import { mountLocalEdgeApiRoutes } from './server/edgeLocalApi';

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (!stripeClient) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error('STRIPE_SECRET_KEY environment variable is required.');
    }
    stripeClient = new Stripe(key);
  }
  return stripeClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Removed file upload route as it's fully client-side now


  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 100 * 1024 * 1024, // 100MB limit for high-quality MP4/Assets
    },
  });

  app.post("/api/upload", upload.single("file"), async (req, res) => {
    console.log("Upload request received");
    try {
      if (!req.file) {
        console.error("No file in request");
        throw new Error("No file uploaded");
      }
      console.log("File received:", req.file.originalname, req.file.mimetype, req.file.size);
      const adminModule = await import('./firebase-admin');
      const adminStorage = adminModule.adminStorage;
      console.log("adminStorage imported:", !!adminStorage);
      
      if (!adminStorage) {
         console.error("adminStorage not initialized");
         throw new Error("Admin SDK or storage not initialized");
      }

      const fileBuffer = req.file.buffer;
      const originalName = req.file.originalname;
      const blobName = `uploads/${Date.now()}_${originalName.replace(/[^a-zA-Z0-9.]/g, '_')}`;
      
      console.log("Attempting to upload to bucket with blobName:", blobName);
      const bucket = adminStorage.bucket();
      const file = bucket.file(blobName);
      
      await file.save(fileBuffer, {
        metadata: { contentType: req.file.mimetype },
        public: true,
      });

      console.log("Upload successful");
      const url = `https://storage.googleapis.com/${bucket.name}/${blobName}`;
      res.json({ url });
    } catch (error: any) {
      console.error("Upload error:", error);
      const errMsg = error.message || String(error);
      if (errMsg.includes('bucket does not exist')) {
        console.warn("Storage upload skipped: Bucket does not exist.");
      }
      res.status(500).json({ error: "Storage upload failed: " + errMsg });
    }
  });

  // AI Image Routes
  app.post("/api/ai/generate-seo", async (req, res) => {
    try {
      const { productName, description, category, tags } = req.body;
      const result = await gemini.generateSEOContent(productName, description, category, tags);
      res.json(result);
    } catch (error: any) {
      console.error("SEO Gen Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-tags", async (req, res) => {
    try {
      const { productName, description, category } = req.body;
      const tags = await gemini.generateTags(productName, description, category);
      res.json({ tags });
    } catch (error: any) {
      console.error("Tags Gen Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-og-image", async (req, res) => {
    try {
      const { productName, category, description } = req.body;
      const imageUrl = await gemini.generateOgImage(productName, category, description);
      res.json({ imageUrl });
    } catch (error: any) {
      console.error("OG Image Gen Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-size-chart", async (req, res) => {
    try {
      const { productName, category, extraPrompt } = req.body;
      const imageUrl = await gemini.generateSizeChartImage(productName, category, extraPrompt);
      res.json({ imageUrl });
    } catch (error: any) {
      console.error("Size Chart Gen Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-description", async (req, res) => {
    try {
      const { productName, category, currentDescription } = req.body;
      const result = await gemini.generateProductDescription(productName, category, currentDescription);
      res.json({ description: result });
    } catch (error: any) {
      console.error("Desc Gen Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-model-images", async (req, res) => {
    try {
      const { image, imageUrl, productName, category, count } = req.body;
      let base64Image = '';

      if (image) {
        base64Image = image.split(';base64,').pop() || '';
      } else if (imageUrl) {
        // Fetch the image bits from the URL server-side to bypass CORS
        const response = await fetch(imageUrl);
        if (!response.ok) throw new Error(`Failed to fetch image from URL: ${imageUrl}`);
        const buffer = await response.arrayBuffer();
        base64Image = Buffer.from(buffer).toString('base64');
      }

      if (!base64Image) throw new Error("No image data provided");
      
      const images = await gemini.generateModelSwapImages(base64Image, productName, category, count || 4);
      res.json({ images });
    } catch (error: any) {
      console.error("AI Model Generation error:", error);
      if (error.message?.includes('RESOURCE_EXHAUSTED')) {
         return res.status(429).json({ error: "RESOURCE_EXHAUSTED", originalError: error.message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-promo-image", async (req, res) => {
    try {
      const { prompt } = req.body;
      const image = await gemini.generatePromotionalImage(prompt);
      if (!image) throw new Error("Model returned no image");
      res.json({ image });
    } catch (error: any) {
      console.error("Promo Gen Error:", error);
      if (error.message?.includes('RESOURCE_EXHAUSTED')) {
         return res.status(429).json({ error: "RESOURCE_EXHAUSTED", originalError: error.message });
      }
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-support-reply", async (req, res) => {
    try {
      const { inquiry, customerContext } = req.body;
      const result = await gemini.generateSupportReply(inquiry, customerContext);
      res.json({ reply: result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/generate-chat-response", async (req, res) => {
    try {
      const { message, products, customerInfo, cartItems, imageBase64DataUrl, context } = req.body;
      const result = await gemini.generateChatAgentResponse(message, products, customerInfo, cartItems, imageBase64DataUrl, context);
      res.json({ response: result });
    } catch (error: any) {
      console.warn("AI chat response server handler caught error, using fallback:", error?.message);
      const fallback = gemini.getFallbackChatResponse(
        req.body?.message || '',
        req.body?.products || [],
        req.body?.customerInfo,
        req.body?.cartItems || [],
        req.body?.context
      );
      res.json({ response: fallback });
    }
  });

  app.post("/api/ai/generate-suggestions", async (req, res) => {
    try {
      const { messages } = req.body;
      const result = await gemini.generateResponseSuggestions(messages);
      res.json({ suggestions: result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/gen-assistant-reply", async (req, res) => {
    try {
      const { query, coreStats } = req.body;
      const result = await gemini.generateAgentMonitorReply(query, coreStats);
      res.json({ reply: result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/gen-stats-report", async (req, res) => {
    try {
      const { stats } = req.body;
      const result = await gemini.generateAnalyticsReport(stats);
      res.json({ report: result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });



  app.post('/api/notify-order-status', async (req, res) => {
    try {
      const { orderId, customerEmail, newStatus } = req.body;
      const { sendEmailNotification } = await import('./server/emailService');
      const origin = req.headers.origin || req.headers.referer || (req.protocol + '://' + req.get('host'));
      const trackingUrl = `${origin}/#track=${orderId}`;
      
      const subject = `Update on your Order #${orderId}`;
      const text = `Your order status has been updated to: ${newStatus}. Track your order here: ${trackingUrl}`;
      const html = `<div style="font-family: sans-serif; padding: 20px;">
        <h2 style="color: #0055ff;">Street Threadx</h2>
        <p>Your order <strong>#${orderId}</strong> status has been updated.</p>
        <p>New Status: <strong style="color: #10B981;">${newStatus}</strong></p>
        <p><a href="${trackingUrl}" style="display: inline-block; padding: 10px 20px; background-color: #0055ff; color: #ffffff; text-decoration: none; border-radius: 4px; border: none; font-weight: bold; margin-top: 10px;">Track Order</a></p>
        <p>Thank you for shopping with us!</p>
      </div>`;
      
      await sendEmailNotification(customerEmail, subject, text, html);
      
      res.json({ success: true, message: 'Email notification sent.' });
    } catch (error) {
      console.error('Error sending notification:', error);
      res.status(500).json({ error: 'Failed to send notification' });
    }
  });

  app.post('/api/send-order-confirmation', async (req, res) => {
    try {
      const { order } = req.body;
      const { sendEmailNotification } = await import('./server/emailService');
      const origin = req.headers.origin || req.headers.referer || (req.protocol + '://' + req.get('host'));
      const trackingUrl = `${origin}/#track=${order.id}`;
      
      const subject = `Order Confirmation #${order.id} - Street Threadx`;
      const text = `We received your order! Total: BDT ${order.total}. Track your order here: ${trackingUrl}`;
      const html = `<div style="font-family: sans-serif; padding: 20px;">
        <h2 style="color: #0055ff;">Street Threadx</h2>
        <p>Hi ${order.customerName},</p>
        <p>We're thrilled to confirm your order <strong>#${order.id}</strong>!</p>
        <h3>Order Summary:</h3>
        <ul>
          ${order.orderItems.map((item: any) => `<li>${item.quantity}x ${item.name} (${item.variant?.size || 'Default'}) - BDT ${item.price * item.quantity}</li>`).join('')}
        </ul>
        <p><strong>Subtotal:</strong> BDT ${order.subtotal}</p>
        <p><strong>Total Paid:</strong> BDT ${order.total}</p>
        <p><a href="${trackingUrl}" style="display: inline-block; padding: 10px 20px; background-color: #0055ff; color: #ffffff; text-decoration: none; border-radius: 4px; border: none; font-weight: bold; margin-top: 10px;">Track Order</a></p>
        <p>We will notify you once your products are shipped.</p>
      </div>`;
      
      const result = await sendEmailNotification(order.customerEmail, subject, text, html);
      
      res.json({ success: true, previewUrl: result?.previewUrl || '' });
    } catch (error) {
      console.error('Error sending confirmation email:', error);
      res.status(500).json({ error: 'Failed to send confirmation email' });
    }
  });

  app.post('/api/notify-price-drop', async (req, res) => {
    try {
      const { email, productId, productName, productImage, oldPrice, newPrice, targetPrice } = req.body;
      if (!email || !productId || typeof newPrice !== 'number') {
        return res.status(400).json({ error: 'Missing required price alert fields' });
      }

      const { sendEmailNotification } = await import('./server/emailService');
      const origin = req.headers.origin || req.headers.referer || (req.protocol + '://' + req.get('host'));
      const productUrl = `${origin}/#product=${productId}`;
      const savings = oldPrice && oldPrice > newPrice ? oldPrice - newPrice : 0;

      const subject = `Price Drop Alert: ${productName || 'Product'} is now ৳${newPrice.toLocaleString()}!`;
      const text = `Good news! ${productName || 'Your watched item'} has dropped to BDT ${newPrice.toLocaleString()} (below your target threshold of BDT ${Number(targetPrice).toLocaleString()}). Shop now: ${productUrl}`;
      const html = `<div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0a0a0a; color: #f4f4f5; border: 1px solid #27272a;">
        <h2 style="color: #0055ff; margin-top: 0;">STREET THREADX.</h2>
        <p style="font-size: 15px; color: #e4e4e7;">Price drop detected for an item on your watchlist:</p>
        ${productImage ? `<img src="${productImage}" alt="${productName}" style="width: 100%; max-height: 280px; object-fit: cover; border: 1px solid #27272a; margin-bottom: 16px;" />` : ''}
        <h3 style="margin: 0 0 8px 0; color: #ffffff;">${productName || 'Featured Garment'}</h3>
        <p style="margin: 4px 0; font-size: 16px;">
          <strong style="color: #10b981; font-size: 22px;">৳${newPrice.toLocaleString()}</strong>
          ${oldPrice && oldPrice > newPrice ? `<span style="text-decoration: line-through; color: #71717a; margin-left: 10px;">৳${Number(oldPrice).toLocaleString()}</span>` : ''}
        </p>
        <p style="font-size: 13px; color: #a1a1aa;">Your target threshold: ৳${Number(targetPrice).toLocaleString()}${savings > 0 ? ` · You save ৳${savings.toLocaleString()}` : ''}</p>
        <p style="margin-top: 20px;">
          <a href="${productUrl}" style="display: inline-block; padding: 12px 24px; background-color: #0055ff; color: #ffffff; text-decoration: none; font-weight: bold;">View Product</a>
        </p>
      </div>`;

      const result = await sendEmailNotification(email, subject, text, html);
      res.json({ success: true, previewUrl: result?.previewUrl || '' });
    } catch (error) {
      console.error('Error sending price drop email:', error);
      res.status(500).json({ error: 'Failed to send price drop notification' });
    }
  });

  app.post('/api/notify-restock', async (req, res) => {
    try {
      const { email, productId, productName, productImage, size, color, price, restockedQty } = req.body;
      if (!email || !productId || !size) {
        return res.status(400).json({ error: 'Missing required restock alert fields' });
      }

      const { sendEmailNotification } = await import('./server/emailService');
      const origin = req.headers.origin || req.headers.referer || (req.protocol + '://' + req.get('host'));
      const productUrl = `${origin}/#product=${productId}`;
      const sizeLabel = color ? `Size ${size} (${color})` : `Size ${size}`;
      const formattedPrice = typeof price === 'number' && !isNaN(price) ? `৳${price.toLocaleString()}` : '';

      const subject = `Back in Stock: ${productName || 'Product'} (${sizeLabel})`;
      const text = `Good news! ${productName || 'Your watched item'} is back in stock in ${sizeLabel}${formattedPrice ? ` for ${formattedPrice}` : ''}. Grab yours before it sells out again: ${productUrl}`;
      const html = `<div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0a0a0a; color: #f4f4f5; border: 1px solid #27272a;">
        <h2 style="color: #0055ff; margin-top: 0;">STREET THREADX.</h2>
        <p style="font-size: 15px; color: #e4e4e7;">The size you requested is officially back in stock:</p>
        ${productImage ? `<img src="${productImage}" alt="${productName || 'Product'}" style="width: 100%; max-height: 280px; object-fit: cover; border: 1px solid #27272a; margin-bottom: 16px;" />` : ''}
        <h3 style="margin: 0 0 8px 0; color: #ffffff;">${productName || 'Featured Garment'}</h3>
        <p style="margin: 6px 0; font-size: 15px; color: #10b981; font-weight: bold;">
          Restocked Option: ${sizeLabel}${typeof restockedQty === 'number' && restockedQty > 0 ? ` (${restockedQty} unit${restockedQty > 1 ? 's' : ''} available)` : ''}
        </p>
        ${formattedPrice ? `<p style="margin: 4px 0; font-size: 18px; font-weight: bold; color: #ffffff;">${formattedPrice}</p>` : ''}
        <p style="margin-top: 20px;">
          <a href="${productUrl}" style="display: inline-block; padding: 12px 24px; background-color: #0055ff; color: #ffffff; text-decoration: none; font-weight: bold;">Shop ${sizeLabel} Now</a>
        </p>
      </div>`;

      const result = await sendEmailNotification(email, subject, text, html);
      res.json({ success: true, previewUrl: result?.previewUrl || '' });
    } catch (error) {
      console.error('Error sending restock alert email:', error);
      res.status(500).json({ error: 'Failed to send restock notification' });
    }
  });

  app.post('/api/create-checkout-session', async (req, res) => {
    try {
      const { items, customerEmail, shippingCost } = req.body;
      let stripeApiKey = process.env.STRIPE_SECRET_KEY;
      
      const origin = req.headers.origin || req.headers.referer || (req.protocol + '://' + req.get('host'));
      
      // If no valid stripe key is provided, we simulate a checkout session for demo purposes
      const isValidStripeKey = stripeApiKey && stripeApiKey.startsWith('sk_') && stripeApiKey !== 'sk_test_12345';
      
      if (!isValidStripeKey) {
        console.log("No valid Stripe API key found. Using mock checkout flow.");
        // Simulate network delay
        await new Promise(resolve => setTimeout(resolve, 800));
        return res.json({ url: `${origin}?checkout=success` });
      }

      const stripe = getStripe();

      const lineItems = items.map((item: any) => {
        return {
          price_data: {
            currency: 'bdt',
            product_data: {
              name: item.name,
              images: [item.images[0]],
              metadata: {
                size: item.selectedSize,
                color: item.selectedColor,
              }
            },
            unit_amount: Math.ceil((item.price * 100) / 2), // 50% of item price
          },
          quantity: item.quantity,
        };
      });

      if (shippingCost > 0) {
        lineItems.push({
          price_data: {
            currency: 'bdt',
            product_data: {
              name: 'Shipping (50% Advance)',
            },
            unit_amount: Math.ceil((shippingCost * 100) / 2), // 50% of shipping
          },
          quantity: 1,
        });
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: lineItems,
        mode: 'payment',
        success_url: `${origin}?checkout=success`,
        cancel_url: `${origin}?checkout=canceled`,
        customer_email: customerEmail,
      });

      res.json({ url: session.url });
    } catch (error: any) {
      console.error("Stripe error:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Real-Time Carrier Tracking API
  app.get("/api/carrier/providers", (req, res) => {
    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      providers: SUPPORTED_CARRIERS
    });
  });

  app.get("/api/carrier/track/:trackingNumber", (req, res) => {
    try {
      const trackingNumber = req.params.trackingNumber;
      const {
        orderId = 'ORD-ONLINE',
        carrierProvider,
        shippingAddress = 'Dhaka, Bangladesh',
        orderDate,
        orderTime,
        status = 'PENDING',
        forceNextStage
      } = req.query as Record<string, string>;

      const trackingData = generateLiveCarrierTracking({
        orderId,
        trackingNumber,
        carrierProvider,
        shippingAddress,
        orderDate,
        orderTime,
        currentOrderStatus: status,
        forceNextStage: forceNextStage === 'true'
      });

      res.json({
        success: true,
        source: 'LIVE_CARRIER_GATEWAY',
        timestamp: new Date().toISOString(),
        tracking: trackingData
      });
    } catch (err: any) {
      console.error("Carrier tracking endpoint error:", err);
      res.status(500).json({ error: "Failed to query real-time carrier API: " + err.message });
    }
  });

  app.post("/api/carrier/sync-order", (req, res) => {
    try {
      const {
        orderId,
        trackingNumber,
        carrierProvider,
        shippingAddress,
        orderDate,
        orderTime,
        currentOrderStatus,
        forceNextStage
      } = req.body;

      if (!orderId) {
        return res.status(400).json({ error: "orderId is required" });
      }

      const trackingData = generateLiveCarrierTracking({
        orderId,
        trackingNumber,
        carrierProvider,
        shippingAddress,
        orderDate,
        orderTime,
        currentOrderStatus,
        forceNextStage: !!forceNextStage
      });

      res.json({
        success: true,
        orderId,
        source: 'CARRIER_LIVE_TELEMETRY',
        timestamp: new Date().toISOString(),
        tracking: trackingData,
        recommendedOrderStatus: trackingData.orderStatus
      });
    } catch (err: any) {
      console.error("Carrier sync order error:", err);
      res.status(500).json({ error: "Carrier sync failed: " + err.message });
    }
  });

  app.post("/api/carrier/batch-sync", (req, res) => {
    try {
      const { orders = [] } = req.body;
      const syncedOrders = orders.map((o: any) => {
        const trackingData = generateLiveCarrierTracking({
          orderId: o.id,
          trackingNumber: o.trackingNumber,
          carrierProvider: o.trackingProvider,
          shippingAddress: o.shippingAddress,
          orderDate: o.date,
          orderTime: o.time,
          currentOrderStatus: o.status
        });
        return {
          orderId: o.id,
          tracking: trackingData,
          newStatus: trackingData.orderStatus,
          statusChanged: trackingData.orderStatus !== o.status
        };
      });

      res.json({
        success: true,
        source: 'BATCH_CARRIER_SYNC',
        timestamp: new Date().toISOString(),
        count: syncedOrders.length,
        syncedOrders
      });
    } catch (err: any) {
      console.error("Batch carrier sync error:", err);
      res.status(500).json({ error: "Batch carrier sync failed: " + err.message });
    }
  });

  // Real-Time Mock GPS Location Tracking API for Active Shipments
  app.get("/api/tracking/gps/:orderId", (req, res) => {
    try {
      const orderId = req.params.orderId;
      const {
        status = 'SHIPPED',
        shippingAddress = 'Dhaka, Bangladesh',
        trackingNumber,
        carrierProvider,
        advance,
        reset
      } = req.query as Record<string, string>;

      const telemetry = getOrAdvanceMockGpsTelemetry({
        orderId,
        status,
        shippingAddress,
        trackingNumber,
        carrierProvider,
        advanceStep: advance === 'true',
        reset: reset === 'true'
      });

      res.json({
        success: true,
        timestamp: new Date().toISOString(),
        telemetry
      });
    } catch (err: any) {
      console.error("Mock GPS tracking GET error:", err);
      res.status(500).json({ error: "Failed to fetch live GPS telemetry: " + err.message });
    }
  });

  app.post("/api/tracking/gps/:orderId/ping", (req, res) => {
    try {
      const orderId = req.params.orderId;
      const {
        status = 'SHIPPED',
        shippingAddress = 'Dhaka, Bangladesh',
        trackingNumber,
        carrierProvider,
        reset = false
      } = req.body || {};

      const telemetry = getOrAdvanceMockGpsTelemetry({
        orderId,
        status,
        shippingAddress,
        trackingNumber,
        carrierProvider,
        advanceStep: true,
        reset: Boolean(reset)
      });

      res.json({
        success: true,
        timestamp: new Date().toISOString(),
        telemetry
      });
    } catch (err: any) {
      console.error("Mock GPS tracking PING error:", err);
      res.status(500).json({ error: "Failed to ping live GPS telemetry: " + err.message });
    }
  });

  // Cloudflare Pages Functions (/api/products, /api/orders, /api/settings, /api/admin/*) local preview mirror
  mountLocalEdgeApiRoutes(app);

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Global Error Handler
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("GLOBAL_ERROR_HANDLER:", err);
    res.status(500).json({ 
      error: "INTERNAL_SERVER_ERROR", 
      message: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
