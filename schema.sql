-- Street ThreadX — Cloudflare D1 (SQLite) Production Schema & Seed Data
-- Run locally:  npx wrangler d1 execute streetthreadx-db --local --file=./schema.sql
-- Run remotely: npx wrangler d1 execute streetthreadx-db --remote --file=./schema.sql

PRAGMA foreign_keys = ON;

-- ============================================================================
-- 1. PRODUCTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('Hoodies', 'T-Shirts', 'Accessories', 'Sweaters')),
  price INTEGER NOT NULL CHECK (price > 0),
  discount_price INTEGER DEFAULT NULL CHECK (discount_price IS NULL OR (discount_price > 0 AND discount_price < price)),
  sizes TEXT NOT NULL DEFAULT '["M","L","XL"]',         -- JSON array string, e.g. ["S","M","L","XL"]
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  images TEXT NOT NULL DEFAULT '[]',                    -- JSON array string of R2/CDN URLs
  description TEXT NOT NULL DEFAULT '',
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_products_active_category
  ON products (is_active, category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_featured
  ON products (is_active, is_featured, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_slug
  ON products (slug);

-- ============================================================================
-- 2. ORDERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,                      -- e.g., STX-1001
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,                                  -- Normalized BD format 01XXXXXXXXX
  address TEXT NOT NULL,
  delivery_zone TEXT NOT NULL DEFAULT 'DHAKA' CHECK (delivery_zone IN ('DHAKA', 'OUTSIDE_DHAKA')),
  items TEXT NOT NULL,                                  -- JSON array of ordered items
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  coupon_code TEXT NOT NULL DEFAULT '',
  delivery_charge INTEGER NOT NULL DEFAULT 0 CHECK (delivery_charge >= 0),
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  advance_paid INTEGER NOT NULL DEFAULT 0 CHECK (advance_paid >= 0),
  payment_method TEXT NOT NULL DEFAULT 'bKash' CHECK (payment_method IN ('bKash', 'Nagad', 'Rocket', 'COD')),
  transaction_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Payment Verified', 'Processing', 'Shipped', 'Delivered', 'Cancelled')
  ),
  status_history TEXT NOT NULL DEFAULT '[]',            -- JSON array of { status, timestamp, note }
  user_uid TEXT DEFAULT NULL,                           -- Optional Firebase Auth UID for signed-in shoppers
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_code_phone
  ON orders (order_code, phone);

CREATE INDEX IF NOT EXISTS idx_orders_status_created
  ON orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_user_uid
  ON orders (user_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_created_at
  ON orders (created_at DESC);

-- ============================================================================
-- 3. STORE SETTINGS TABLE (Singleton row id = 1)
-- ============================================================================
CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  announcement_enabled INTEGER NOT NULL DEFAULT 1 CHECK (announcement_enabled IN (0, 1)),
  announcement_text TEXT NOT NULL DEFAULT 'Free delivery across Bangladesh on orders over ৳2,000',
  inside_dhaka_charge INTEGER NOT NULL DEFAULT 80 CHECK (inside_dhaka_charge >= 0),
  outside_dhaka_charge INTEGER NOT NULL DEFAULT 150 CHECK (outside_dhaka_charge >= 0),
  free_delivery_threshold INTEGER NOT NULL DEFAULT 2000 CHECK (free_delivery_threshold >= 0),
  bkash_number TEXT NOT NULL DEFAULT '01929667716',
  nagad_number TEXT NOT NULL DEFAULT '01929667716',
  rocket_number TEXT NOT NULL DEFAULT '01929667716',
  whatsapp_number TEXT NOT NULL DEFAULT '01929667716',
  facebook_pixel_id TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  og_image_url TEXT NOT NULL DEFAULT '',
  seo_keywords TEXT NOT NULL DEFAULT '',
  whatsapp_templates TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- ============================================================================
-- 4. COUPONS / PROMO CODES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_order_amount INTEGER NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  usage_limit INTEGER DEFAULT NULL CHECK (usage_limit IS NULL OR usage_limit > 0),
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  expiry_date TEXT DEFAULT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_coupons_code_active
  ON coupons (code, is_active);

-- ============================================================================
-- 5. PRODUCT REVIEWS TABLE (Admin approval required before live: is_approved = 0)
-- ============================================================================
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  is_approved INTEGER NOT NULL DEFAULT 0 CHECK (is_approved IN (0, 1)),
  verified_purchase INTEGER NOT NULL DEFAULT 0 CHECK (verified_purchase IN (0, 1)),
  admin_reply TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_reviews_product_approved
  ON reviews (product_id, is_approved, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_approved_created
  ON reviews (is_approved, created_at DESC);

-- ============================================================================
-- 6. INCOMPLETE ORDERS / ABANDONED CHECKOUT LEADS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS incomplete_orders (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL UNIQUE,                           -- Normalized BD format 01XXXXXXXXX
  address TEXT NOT NULL DEFAULT '',
  cart_items TEXT NOT NULL DEFAULT '[]',                -- JSON array of cart items
  total_amount INTEGER NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_incomplete_orders_updated
  ON incomplete_orders (updated_at DESC);

-- ============================================================================
-- INITIAL SEED DATA (Idempotent via INSERT OR IGNORE)
-- ============================================================================
INSERT OR IGNORE INTO store_settings (
  id,
  announcement_enabled,
  announcement_text,
  inside_dhaka_charge,
  outside_dhaka_charge,
  free_delivery_threshold,
  bkash_number,
  nagad_number,
  rocket_number,
  whatsapp_number,
  facebook_pixel_id
) VALUES (
  1,
  1,
  'Free delivery across Bangladesh on orders over ৳2,000',
  80,
  150,
  2000,
  '01929667716',
  '01929667716',
  '01929667716',
  '01929667716',
  ''
);

INSERT OR IGNORE INTO products (
  id,
  title,
  slug,
  category,
  price,
  discount_price,
  sizes,
  stock,
  images,
  description,
  is_featured,
  is_active
) VALUES
(
  'stx-core-hoodie-01',
  'THREADX CORE HEAVYWEIGHT HOODIE',
  'threadx-core-heavyweight-hoodie',
  'Hoodies',
  2850,
  2450,
  '["S","M","L","XL","XXL"]',
  24,
  '["https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=800&fm=webp","https://images.unsplash.com/photo-1521223890158-f9f7c3d5ded1?auto=format&fit=crop&q=80&w=800&fm=webp"]',
  '450 GSM brushed organic cotton fleece with an architectural drop-shoulder boxy silhouette and double-lined structured hood.',
  1,
  1
),
(
  'stx-essential-tee-02',
  'PREMIUM DROP-SHOULDER TEE — JET BLACK',
  'premium-drop-shoulder-tee-jet-black',
  'T-Shirts',
  1150,
  890,
  '["M","L","XL","XXL"]',
  48,
  '["https://images.unsplash.com/photo-1503341504253-dff48153452a?auto=format&fit=crop&q=80&w=800&fm=webp"]',
  '240 GSM combed cotton jersey with enzyme wash finish, dense rib collar, and reinforced twin-needle streetwear hems.',
  1,
  1
);

INSERT OR IGNORE INTO coupons (
  id, code, discount_type, discount_value, min_order_amount, usage_limit, usage_count, expiry_date, is_active
) VALUES
('cpn-street10', 'STREET10', 'percentage', 10, 1000, 500, 12, NULL, 1),
('cpn-dhaka150', 'DHAKA150', 'fixed', 150, 1500, 250, 5, NULL, 1);

INSERT OR IGNORE INTO reviews (
  id, product_id, customer_name, rating, comment, is_approved, verified_purchase, admin_reply
) VALUES
('rev-seed-01', 'stx-core-hoodie-01', 'Tanvir Ahmed', 5, 'Heavy 450 GSM fabric feels super solid for Dhaka winters. Drop-shoulder fit in size L matches the size guide accurately.', 1, 1, ''),
('rev-seed-02', 'stx-essential-tee-02', 'Sadia Islam', 5, 'Thick collar does not lose shape after washing and delivery inside Dhanmondi took less than 24 hours.', 1, 1, ''),
('rev-seed-03', 'stx-core-hoodie-01', 'Rafiqul Hasan', 4, 'Great stitching and structured hood. Waiting on olive colorway restock!', 0, 1, '');
