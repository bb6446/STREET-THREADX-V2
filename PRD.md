# Product Requirements Document (PRD): STREET THREADX.

## 1. Executive Summary & Brand Vision

**STREET THREADX.** is a full-stack streetwear e-commerce platform, omnichannel retail POS, and AI-assisted commerce operations suite tailored for modern apparel retail in Bangladesh and international markets (priced natively in **BDT `৳`**).

The platform delivers:
- **B2C Minimalist Editorial Storefront:** A responsive, white-and-blush (`#FFFFFF` & `#FAEDEB`) editorial apparel storefront with a persistent **Light / Dark theme toggle** (`ThemeProvider`, defaulting to Light mode and switching smoothly to Dark obsidian `#000000` mode).
- **Self-Service Customer Portal:** Real-time order tracking with GPS telemetry and stage-by-stage history timelines, header quick-tracking with searchable recent-order suggestions, one-click stock-aware re-ordering, Recharts year-over-year spend analytics, and wishlist/alert management.
- **B2B Operations Suite & Retail POS:** Role-based Admin Dashboard (`SUPER_ADMIN`, `EDITOR`, `SUPPORT`) featuring real-time KPI analytics, product & variant inventory management, automated restock/price-drop email triggers, carrier API sync, accounting/expenses, custom form builder (`WPFormsManager`), programmatic SEO/OpenGraph management, live visual storefront editing, and an integrated brick-and-mortar Point-of-Sale (`PosSystem`).

---

## 2. Storefront & B2C Shopping Experience

### 2.1 Header Navigation & Quick Order Tracking
- **Three-Zone Responsive Navbar (`Navbar.tsx`):**
  - **Left Zone:** Shop category links (`Buy T-Shirts`, `Men`, `Women`, `Hoodies`, `Accessories`) mapped directly to live catalog filters; mobile menu drawer on viewports `< lg`.
  - **Center Zone:** `STREET THREADX.` editorial wordmark with a hidden 5-click trigger on the period (`.`) to open the Admin Portal login.
  - **Right Zone:**
    - **Compact Order ID Quick-Track Input (`lg+` inline bar + mobile slide-down bar):** Allows immediate Order ID lookup that switches to `ViewState.TRACK_ORDER` (`#track=<ORDER_ID>`).
    - **Searchable Recent Orders Dropdown:** When signed-in customers focus or type into the header tracking input, a dropdown surfaces matching and recent Firestore orders with order date, status badge, total, and direct click-to-track action.
    - **Light / Dark Theme Toggle (`useTheme`):** Persisted in `localStorage['street_threadx_theme']`, toggling `.dark` on `document.documentElement`.
    - **Action Icons:** Search drawer trigger, Wishlist counter, Cart total (`৳`) + item count badge, and Customer Account / Sign-In entry.

### 2.2 Editorial Storefront Sections (`StoreView.tsx`)
All storefront blocks map dynamically to live Firestore products, categories, discounts, stock counts, and approved customer reviews:
1. **Editorial Hero Banner:** Asymmetric warm blush (`#FAEDEB`) / dark surface showcase displaying featured seasonal copy, live category CTA, and studio editorial photography (`/src/assets/images/hero_blush_model_1795415099897.jpg`), customizable via the Live Visual Editor.
2. **Popular T-Shirts Collection Grid:** 4-column responsive product grid displaying top-selling / featured apparel (`EditorialProductCard`) mapped to live Firestore catalog data.
3. **The Base Collection & Lookbook Grid:** Two-column asymmetric split pairing base-layer showcase imagery with a lookbook video/editorial promo card linking to filtered catalog views.
4. **Full-Bleed Duo Editorial Banner:** High-contrast seasonal campaign section with direct collection filtering.
5. **Spring / Summer Lookbook Split:** Staggered two-column editorial drop highlight.
6. **On Sale Now Grid:** Automatically populates any live catalog products where `originalPrice > price` (or discounted drops), showing computed `-X%` badges alongside a full category fallback if no markdowns are active.
7. **Shop The Collection — Live Catalog Matrix (`#product-matrix`):**
   - Category tabs (`ALL`, `T-Shirts`, `Hoodies`, `Sweaters`, `Accessories`, plus audience filters `Men` / `Women`).
   - Interactive filters for **Size** (`S`, `M`, `L`, `XL`, etc.), **Color**, **Max Price Range** (`৳`), and **Sort Order** (`Newest`, `Price: Low to High`, `Price: High to Low`, `Best Selling`), persisted to `localStorage`.
   - Each card (`EditorialProductCard.tsx`) provides portrait `3:4` dual-image switching, wishlist toggle, compare queue toggle (`<= 3` items), Quick View trigger, color swatches, live size stock chips (`getSizeStock`), one-click **Add to Bag**, or **Notify on Restock** when a selected size is sold out.
8. **Customer Reviews Spotlight:** Summarizes approved customer ratings, star breakdowns, verified purchase quotes, and photo review thumbnails.
9. **Men & Women Category Split Cards:** Two responsive 4:3 category navigation tiles linking directly to filtered collection views.

### 2.3 Product Discovery, Quick View & Comparison
- **Search Drawer (`SearchDrawer.tsx`):** Instant search by name, category, or tags with persisted `recentSearches` in `localStorage` (up to 5 items), individual/bulk clear controls, and one-click Quick View or Wishlist actions.
- **Product Detail Modal (PDP) & Quick View (`QuickViewModal.tsx`):**
  - Interactive multi-angle gallery with hover zoom, stock countdowns, variant size/color selectors, and per-size stock validation.
  - **Size Guide Modal (`SizeGuideModal.tsx`):** Garment measurement chart configurable via Store Settings or AI generation.
  - **Frequently Bought Together (FBT):** Automated tag- and category-matched cross-sell bundles with per-item size selection and combined bag addition.
  - **Product Comparison (`ProductComparisonModal.tsx`):** Floating comparison bar allowing side-by-side comparison of 2–3 garments across price, materials, available sizes, colors, and ratings.
  - **Wishlist (`WishlistView.tsx`):** Saved garments view with direct bag addition, stock alerts, and removal controls.
  - **Social Share & Deep Links:** Direct `#product=<ID>`, `#track=<ORDER_ID>`, and `#summary=<ORDER_ID>` hash routing plus WhatsApp, Facebook, Pinterest, and X share intents.
  - **Recent Sales Feed (`RecentSalesFeed.tsx`):** Ambient store purchase toast feed highlighting live/recent catalog demand.

### 2.4 Customer Reviews, Moderation & Photo Sorting
- **Verified Review Submission:** Customers can submit 1–5 star ratings, written comments, and multiple photo attachments (via file upload or live device camera capture `getUserMedia`).
- **Admin Moderation Queue:** Newly submitted reviews enter `PENDING` status until approved or rejected by an admin.
- **Review Sorting Dropdown (`App.tsx`):** Shoppers can organize approved product reviews using:
  - `Most Recent` (newest date first, tie-breaking on highest rating)
  - `Highest Rated` (5-star to 1-star, tie-breaking on recency)
  - `With Photos` (prioritizes reviews containing customer photos, followed by photo count and recency)
- **Lightbox Inspection:** Clicking any attached customer review photo opens a full-screen lightbox viewer.

### 2.5 Customer Alerts & Marketing Subscriptions
- **Price Drop Alerts (`PriceDropAlertModal.tsx`, `priceAlertService.ts`):**
  - Signed-in customers set a target BDT price threshold (`< currentPrice`) stored in Firestore `PriceAlerts`.
  - Admin price updates trigger `checkAndTriggerPriceDropAlerts`, calling `POST /api/notify-price-drop` to email subscribers and mark alerts `TRIGGERED`.
- **Size-Specific Restock Alerts (`RestockAlertModal.tsx`, `restockAlertService.ts`):**
  - Signed-in or guest shoppers subscribe to back-in-stock notifications for a specific `(productId, size, color)` saved in Firestore `RestockAlerts`.
  - Inventory replenishment (`0 -> > 0`) triggers `checkAndTriggerRestockAlerts`, calling `POST /api/notify-restock` and marking alerts `NOTIFIED`.
- **Newsletter Subscription (`NewsletterSubscription.tsx`):** Captures email subscribers in Firestore `newsletters` with duplicate detection and validation.

---

## 3. Customer Account, Analytics & Self-Service Portal

### 3.1 Authentication (`CustomerPortal.tsx`, `firebase.ts`)
- **Google OAuth:** Firebase `signInWithPopup` Google authentication + built-in OAuth diagnostic utility (`#google-diag-modal`) checking iframe sandbox, authorized domains, and popup state.
- **Email & Phone Verification:** Email OTP gateway challenge and Firebase Phone Authentication (`RecaptchaVerifier` + SMS verification).
- **Customer Record Sync:** Automatically creates or updates `customers` documents in Firestore (`name`, `email`, `phone`, `address`, `city`, `zip`, `totalSpent`, `orders`, `profileImage`, verification flags).

### 3.2 Customer Profile Dashboard (`CustomerProfile.tsx`)
- **Editable Identity & Avatar:** Customers can update shipping address, city, ZIP, phone, and upload a profile photo to Firebase Storage (`uploadBytesResumable`).
- **Recent Orders History & One-Click Re-Order:**
  - Displays full Firestore order history with item thumbnails, selected size/color, totals, payment status, and cancellation support for eligible `PENDING` orders.
  - **One-Click Re-Order (`handleReorderOrder` / `handleReorderItem`):** Validates live product availability and variant stock (`getSizeStock`), re-adds available items into the shopping cart with stock warnings when partially depleted, and opens the Cart Drawer immediately.
- **Purchase Trends (`Recharts` YoY Comparison):**
  - Interactive monthly spending comparison (`AreaChart` / `BarChart` via Recharts) contrasting Current Year vs. Prior Year monthly BDT expenditure computed directly from the customer's Firestore order history, complete with total annual spend and YoY percentage delta metrics.
- **Smart Order Invoice & QR Preview (`SmartOrderPreview.tsx`):**
  - Renders a printable receipt and QR code invoice (`#summary=<ORDER_ID>`) with payment breakdown, line items, and admin-only internal notes editor.

---

## 4. Order Tracking & Live Logistics Telemetry

### 4.1 Order Tracking View (`OrderTracking.tsx`)
- Supports direct URL hash lookup (`#track=<ORDER_ID>`), header quick-track dispatch, and manual search by Order ID.
- Shows itemized summary, shipping destination, payment reconciliation status, Smart Invoice link, and live shipment telemetry.

### 4.2 Comprehensive Order Status History Timeline (`OrderStatusHistoryTimeline.tsx`, `OrderTimeline.tsx`)
- Visualizes every order lifecycle stage: **Pending → Processing → Dispatched (`SHIPPED`) → Delivered** (plus terminal **Cancelled** state if applicable).
- Extracts and formats timestamps for each milestone (`createdAt`, `date`/`time`, `statusHistory` stage timestamps, `processingAt`, `shippedAt`, `deliveredAt`) from existing Firestore order records, highlighting completed, active, and upcoming checkpoints.

### 4.3 Live Carrier Sync & Simulated GPS Telemetry (`LiveGpsTrackerCard.tsx`, `server/carrierTracking.ts`, `server/mockGpsTracking.ts`)
- **Carrier Gateway Simulation (`/api/carrier/*`):** Supports regional/global courier providers (`Pathao`, `Steadfast`, `RedX`, `DHL`, `FedEx`, `Sundarban`), generating structured hub scan events and recommended status synchronization.
- **Live GPS Telemetry (`/api/tracking/gps/:orderId` & `/ping`):** Interactive SVG route map plotting courier coordinates, hub waypoints, speed (`km/h`), heading, distance remaining, and live vehicle step progression for active shipments.

---

## 5. Shopping Bag, Checkout & Payment Channels

### 5.1 Shopping Bag (`CartDrawer.tsx`)
- Slide-over bag with quantity updates, item removal, live subtotal calculation, promo threshold visibility, and checkout launch.
- Atomic stock validation on add/update against variant stock (`product.variants`) or aggregate product stock (`product.stock`).

### 5.2 Pricing, Shipping & Discount Rules (`App.tsx`)
- **Shipping Calculation:**
  - Subtotal `>= ৳5,000`: **Free Shipping (`৳0`)**.
  - `Dhaka` city orders `< ৳5,000`: **৳80** flat rate.
  - Nationwide (outside Dhaka) `< ৳5,000`: **৳150** flat rate.
- **Tax:** **5%** computed on `(subtotal - discount)`.
- **Promo Codes:** Supports `PERCENTAGE` and `FIXED` discount codes managed in Firestore / Admin Dashboard with active expiry and usage tracking.

### 5.3 Multi-Channel Payment Flows
1. **Cash on Delivery (COD):** Collects **৳150** advance confirmation or full COD details depending on order terms.
2. **Mobile Financial Services (`bKash`, `Nagad`, `Rocket`):** 50% advance payment calculation (`advanceAmount`) with sender phone number, Transaction ID (`TrxID`), and proof-of-payment screenshot upload (`Firebase Storage` / preview) queued for Admin verification (`PENDING_VERIFICATION` -> `ADVANCE_PAID` / `FULLY_PAID`).
3. **Stripe Card Checkout (`POST /api/create-checkout-session`):** Server-side Stripe Checkout session creating 50% advance BDT line items (with automatic demo fallback when `STRIPE_SECRET_KEY` is unconfigured).
4. **Atomic Stock Deduction & Notifications:** Places order in `orders` collection via `saveOrderToFirestore`, deducts inventory via `deductStockFirebase`, dispatches confirmation email (`POST /api/send-order-confirmation`), and logs Google Analytics e-commerce `purchase` events.

---

## 6. Live Support Concierge & Gemini AI Capabilities

### 6.1 Real-Time Support Chat (`ChatWidget.tsx`, `chatService.ts`)
- Real-time Firestore `chatSessions/{sessionId}/messages` stream with customer presence indicators (`isPresenceActive`), image upload support, and post-session star rating & feedback.
- **AI + Human Hybrid Handling (`POST /api/ai/generate-chat-response`):** Automatically answers sizing, shipping, order tracking, and styling questions using live catalog, customer, and cart context (including multimodal image analysis), with graceful deterministic fallback when API quota or key is unavailable.

### 6.2 AI Studio Services (`server/gemini_service.ts`, `server.ts`)
All AI calls run server-side via `@google/genai`:
- `POST /api/ai/generate-description` — High-converting streetwear copywriting.
- `POST /api/ai/generate-seo` & `/api/ai/generate-tags` — SEO titles, meta descriptions, and search tags.
- `POST /api/ai/generate-og-image` — Custom OpenGraph social preview images.
- `POST /api/ai/generate-size-chart` — AI-generated garment size chart graphics.
- `POST /api/ai/generate-model-images` — Multi-pose model swap / studio photography generation from product flatlays.
- `POST /api/ai/generate-promo-image` — Editorial campaign banners.
- `POST /api/ai/generate-suggestions` & `/api/ai/generate-support-reply` — Agent reply drafting for live support.
- `POST /api/ai/gen-assistant-reply` & `/api/ai/gen-stats-report` — Executive analytics insights & admin monitor Q&A.

---

## 7. B2B Admin Operations Suite & Retail POS

### 7.1 Role-Based Access Control (RBAC)
- Protected by `AdminProtectedRoute.tsx` and Firestore `admins` collection:
  - `SUPER_ADMIN` — Full system, staff user management, financial ledger, and configuration access.
  - `EDITOR` — Product catalog, inventory, SEO, live visual editor, and marketing tools.
  - `SUPPORT` — Order tracking/status updates, live chat support (`canManageChat`), and customer assistance.
- Supports Google Workspace admin login (email allowlist + Firestore lookup) and username/password authentication.

### 7.2 Admin Modules (`AdminDashboard.tsx` & Sub-Components)
1. **Analytics & KPI Overview:** Revenue trends, order volume, AOV, conversion metrics, category breakdown charts (`Recharts`), AI executive report generation, and Social Referral attribution tracking.
2. **Product & Variant Manager (`admin/ProductFormModal.tsx`):** Multi-step product wizard (Identity, Pricing/Cost, Variant Size/Color Stock Matrix, Media Upload + AI Model Swap, SEO), CSV bulk import/export, and automatic price-drop alert evaluation on price reductions.
3. **Order Lifecycle & Payment Reconciliation (`admin/OrderManagement.tsx`):**
   - Manual order creation, stage updates (`PENDING` -> `PROCESSING` -> `SHIPPED` -> `DELIVERED` / `CANCELLED`) appending timestamped `statusHistory` entries, status email trigger (`POST /api/notify-order-status`), internal admin notes, soft archive/restore, and bKash/Nagad screenshot verification.
   - Single-order and batch courier synchronization (`/api/carrier/sync-order`, `/api/carrier/batch-sync`).
4. **Smart Inventory Console (`admin/InventoryManagement.tsx`):** Low-stock threshold monitoring (`minStockLevel`), rapid stock boosts, and automatic size-level restock email triggering (`restockAlertService.checkAndTriggerRestockAlerts`).
5. **Accounting & Expenses:** Operating expense ledger (`expenses` collection) with receipt uploads and net margin visibility.
6. **Discounts & Promo Codes:** Create, toggle, and audit percentage or fixed discount codes.
7. **Review Moderation:** Approve, reject, or delete customer reviews and inspect uploaded review photos.
8. **Customer CRM & Support Inbox:** Customer LTV & order history directory plus multi-session admin live chat console with AI suggested replies.
9. **WPForms Custom Form Builder (`WPFormsManager.tsx`):** Drag-style field editor (`text`, `email`, `number`, `textarea`, `select`, `checkbox`), live form preview/validation, Firestore `custom_forms` persistence, and `custom_form_submissions` inbox.
10. **SEO & OpenGraph Manager (`SeoManager.tsx`, `seoService.ts`, `useDocumentMetadata.ts`):** Per-product and per-category SEO overrides, Google Desktop/Mobile & Facebook/X social card previews, health scoring, AI metadata & OG image generation, and live `<head>` metadata injection.
11. **Live Visual Storefront Editor (`LiveEditorPanel.tsx`):** In-context click-to-edit panel on the storefront for announcement banners, hero copy, lookbook video URL, section visibility, typography/theme accents, and footer text saved to Firestore `config`.
12. **Global Audit Log:** Real-time chronological activity feed recording admin mutations (`LogEntry`).
13. **Retail Point-of-Sale (`PosSystem.tsx`):** Searchable + barcode-ready POS terminal with category tabs, multi-method checkout (`CASH`, `CARD`, `BKASH`), change calculation, atomic stock deduction (`deductStockFirebase`), and instant POS order creation (`POS-*` auto-marked `DELIVERED`).

---

## 8. Technical Architecture & Data Model

### 8.1 Stack
- **Frontend:** React 19 + TypeScript + Vite (`@vitejs/plugin-react`), React Hooks (`useTheme`, `useStoreSettings`, `useDocumentMetadata`).
- **Styling:** Tailwind CSS v4 (`@import "tailwindcss";` with class-based `.dark` variant `@custom-variant dark (&:where(.dark, .dark *));`), `Plus Jakarta Sans`, `DM Sans`, and `JetBrains Mono`.
- **Charts & Animation:** `recharts`, `motion/react` (Framer Motion), `lucide-react`, `sonner` toasts, `react-ga4`.
- **Backend (`server.ts`):** Express server running on port `3000` with `vite.middlewares` in development and static `dist` serving in production; Multer + Firebase Admin Storage uploads, Nodemailer email dispatch (`server/emailService.ts`), Stripe SDK, and `@google/genai`.
- **Database, Auth & Storage:** Firebase Firestore, Firebase Authentication (Google + Phone), and Firebase Storage.

### 8.2 Firestore Collections (`firebase-blueprint.json`)
| Collection | Purpose |
| :--- | :--- |
| `products/{productId}` | Apparel catalog items, variant stock matrix, images, and SEO overrides |
| `orders/{orderId}` | Customer & POS orders, payment proofs, `statusHistory`, carrier & shipping data |
| `customers/{customerId}` | Registered shoppers, shipping defaults, avatar URL, verification state |
| `reviews/{reviewId}` | Product star ratings, comments, moderation status (`PENDING`/`APPROVED`), photo URLs |
| `expenses/{expenseId}` | Store operating expenses and receipt attachments |
| `admins/{adminId}` | Staff/Admin accounts and RBAC roles (`SUPER_ADMIN`, `EDITOR`, `SUPPORT`) |
| `chatSessions/{sessionId}` | Live support threads, presence, and customer satisfaction ratings |
| `chatSessions/{sessionId}/messages/{messageId}` | Real-time customer, agent, and AI messages |
| `newsletters/{subscriptionId}` | Marketing newsletter email subscribers |
| `PriceAlerts/{alertId}` | Customer target-price drop subscriptions (`ACTIVE` / `TRIGGERED`) |
| `RestockAlerts/{alertId}` | Size-specific out-of-stock notification subscriptions (`ACTIVE` / `NOTIFIED`) |
| `custom_forms/{formId}` & `custom_form_submissions/{id}` | WPForms dynamic form definitions and customer submissions |
| `config/{configId}` | Global storefront visual settings, appearance, social links, SEO defaults |

### 8.3 Backend API Endpoints (`server.ts`)
- **Health & Uploads:** `GET /api/health`, `POST /api/upload`
- **AI Services:** `POST /api/ai/generate-seo`, `/api/ai/generate-tags`, `/api/ai/generate-og-image`, `/api/ai/generate-size-chart`, `/api/ai/generate-description`, `/api/ai/generate-model-images`, `/api/ai/generate-promo-image`, `/api/ai/generate-support-reply`, `/api/ai/generate-chat-response`, `/api/ai/generate-suggestions`, `/api/ai/gen-assistant-reply`, `/api/ai/gen-stats-report`
- **Transactional Emails:** `POST /api/send-order-confirmation`, `POST /api/notify-order-status`, `POST /api/notify-price-drop`, `POST /api/notify-restock`
- **Payments:** `POST /api/create-checkout-session` (Stripe 50% advance session)
- **Carrier & GPS Telemetry:** `GET /api/carrier/providers`, `GET /api/carrier/track/:trackingNumber`, `POST /api/carrier/sync-order`, `POST /api/carrier/batch-sync`, `GET /api/tracking/gps/:orderId`, `POST /api/tracking/gps/:orderId/ping`

---

## 9. Responsive Design & Visual Standards
- **Dual-Theme Palette:**
  - **Light Mode (Default):** `#FFFFFF` canvas, `#FAEDEB` warm blush editorial bands/cards, `#F7F7F7` secondary surfaces, `#111111` ink/buttons, `#E5E5E5` hairline borders.
  - **Dark Mode (Toggleable):** `#000000` canvas, `#0A0A0A`/`#111111` cards, `#0055FF` accent highlights, crisp `#FFFFFF` ink.
- **Responsive Breakpoints:** Mobile-first (`375px+` with fixed bottom navigation & slide-down Quick Track tray), Tablet (`768px+` 2-column grids), and Desktop (`1280px+` 3-zone navbar, 4-column editorial grids, and full telemetry panels).
- **Accessibility & Contrast:** Minimum `40px` desktop / `44px` mobile hit targets on primary controls, `referrerPolicy="no-referrer"` with local fallback handling on remote assets, and WCAG AA contrast across both themes.
