<div align="center">

# ⚡ STREET-THREADX. | Next-Gen E-Commerce & POS Platform

[![React](https://img.shields.io/badge/React-19-blue.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.2-purple.svg)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC.svg)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore-orange.svg)](https://firebase.google.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

[🌐 **Explore Live Demo**](https://ais-pre-nswbiitaekpmvxctnollsm-137241862063.asia-southeast1.run.app/)

</div>

---

## 🚀 Welcome to Street-Threadx

**Street-Threadx** is a cutting-edge, high-performance e-commerce and Point-of-Sale (POS) platform engineered for modern streetwear brands and digital storefronts. Built with a relentless focus on speed, aesthetic precision, and robust business management tools, Street-Threadx provides a seamless shopping experience for customers and a powerhouse management suite for administrators.

---

## ✨ Core Features

### 🛍️ Customer Experience & Storefront
- **Immersive Catalog & Product Swiper:** High-resolution product galleries, interactive variant selection (sizes, colors, stock badges), and quick-view modals.
- **Advanced Member Profile & Spending Analytics:** Year-over-year (YoY) spend comparison charts, peak month analytics, average order value (AOV) tracking, and growth velocity metrics.
- **Smart Order Tracking & Live GPS Telemetry:** Real-time shipment status journey bars, interactive carrier tracking, and simulated live GPS delivery tracking.
- **Interactive Price Drop & Restock Alerts:** Instant email notifications and modal alerts when watched items drop in price or come back in stock.
- **Interactive AI Shopping Assistant:** Smart chatbot integrated with Gemini AI to provide instant size recommendations, support replies, and outfit pairings.

### 💼 Admin Dashboard & POS System
- **Heavy-Duty POS System:** Built-in QR code scanner and printable product QR label generator for lightning-fast offline counter sales.
- **Order Management & Internal Notes:** Comprehensive order Kanban board and list view with private, persistent admin internal annotations.
- **Money Receipt Voucher Builder:** Professional printable invoices and payment breakdown calculators.
- **Expense & Inventory Tracking:** Real-time stock alerts, inventory adjustments, and automated restock management.

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS (v4), Recharts (Analytics & YoY Charts), Lucide Icons.
- **Backend & Database:** Node.js, Express, Firebase Firestore & Authentication, Supabase (SQL support).
- **AI & Integrations:** Google GenAI SDK (`@google/genai`), Stripe Payments, Nodemailer.

---

## 📂 Project Architecture

```tree
├── components/          # Reusable UI components & views
│   ├── views/           # Page views (Store, Admin, Customer Profile, Cart, etc.)
│   └── ...              # Modals, Navbar, POS system, Analytics widgets
├── services/            # API clients, Firebase services, product & order logic
├── hooks/               # Custom React hooks (Theme, Store settings, Metadata)
├── server/              # Express backend server routes & AI integrations
├── utils/               # PDF invoice generation, tracking links, QR utilities
├── public/              # Static assets & PWA manifest
├── types.ts             # Global TypeScript interfaces
└── App.tsx              # Main application router and state coordinator
```

---

## ⚙️ Getting Started & Local Installation

Want to run this project locally? Follow these steps:

1. **Clone the Repository:**
   ```bash
   git clone https://github.com/your-username/street-threadx.git
   cd street-threadx
   ```

2. **Install Dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Create a `.env` file in the root directory and configure your Firebase, Supabase, and Gemini API keys:
   ```env
   VITE_FIREBASE_API_KEY=your_api_key
   VITE_FIREBASE_PROJECT_ID=your_project_id
   STRIPE_SECRET_KEY=your_stripe_key
   ```

4. **Start the Development Server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📦 Deployment

Build the project for production:
```bash
npm run build
```

---

## 📄 License

This project is released under the **MIT License**.
