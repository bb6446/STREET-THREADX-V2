# Street ThreadX — Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified Firestore path is denied (`allow read, write: if false;`).
2. **Sole Admin Write Authority**: Only `isAdmin()` (`request.auth.uid == "<YOUR_ADMIN_UID_HERE>"` injected at deploy time from `VITE_ADMIN_UID`, verified owner email with `email_verified == true`, or `admins/{uid}`) may create/delete products & categories, list all orders, update order status / payment verification, modify `settings/storeConfig`, moderate coupons/reviews, read abandoned checkouts, or access `expenses`, `admins`, and `config/app_secrets`.
3. **Bounded Public Catalog Queries**: Public `list` on `products` and `categories` strictly requires `request.query.limit != null && request.query.limit <= 30` to prevent unbounded read-amplification attacks.
4. **Guest Checkout Integrity**: Guests may create an order in `orders/{orderId}` ONLY when `orderId` matches `^[a-zA-Z0-9_\-]+$`, required fields (`orderId`/`id`, `customerName`, `phone`, `address`/`shippingAddress`, `items`/`orderItems`, `totalAmount`/`total`, `status == 'Pending'` or `'PENDING'`) pass strict type/size validation (`items.size() in 1..50`), and no admin-only fields (`internalNotes`) are injected.
5. **Order PII Isolation**: Guests cannot `list`, `update`, or `delete` the `orders` collection. Public `get` is limited to exact single-document tracking lookups; full listing is strictly locked to `isAdminFast()` or authenticated owners matching `userId == request.auth.uid` / verified `customerEmail`.
6. **User Profile Ownership & Anti-Escalation**: `users/{userId}` can be read/written ONLY by `request.auth.uid == userId` or `isAdmin()`, and users are strictly blocked from setting or modifying `role`, `isAdmin`, or `permissions`.
7. **Coupons, Reviews & Abandoned Checkouts**:
   - `coupons/{couponId}`: Public single-document `get` by exact code ID only; `list` and all writes locked to `isAdmin()`.
   - `reviews/{reviewId}`: Public reads restricted to approved reviews (`isApproved == true || status == 'APPROVED'`); public creates MUST set `isApproved == false` (`rating` 1–5, bounded text); moderation/deletion locked to `isAdmin()`.
   - `incomplete_orders/{leadId}`: Public create/update allowed only with valid phone and bounded cart (`<= 50` items); `get`, `list`, and `delete` strictly locked to `isAdmin()` to protect customer PII.

## 2. Adversarial Test Matrix ("Dirty Dozen" Payloads — Must Return PERMISSION_DENIED)
1. **Unbounded Product Scraping**: `getDocs(collection(db, 'products'))` without `limit(<=30)` as unauthenticated user → DENIED.
2. **Guest Listing All Orders**: `getDocs(collection(db, 'orders'))` as unauthenticated user → DENIED.
3. **Unverified Admin Email Spoof**: Signed-in user with `email: 'talukderbiplob498@gmail.com'` and `email_verified: false` attempting `updateDoc(doc(db, 'orders', 'STX-1001'), { status: 'Delivered' })` → DENIED.
4. **Self-Approving Review**: Guest calling `setDoc(doc(db, 'reviews', 'r1'), { productId: 'p1', customerName: 'Fake', rating: 5, comment: 'Great', isApproved: true })` → DENIED (`isApproved == false` required).
5. **Coupon Enumeration**: Guest calling `getDocs(collection(db, 'coupons'))` to scrape hidden VIP discount codes → DENIED (`allow list: if isAdminFast()`).
6. **Abandoned Checkout PII Leak**: Guest calling `getDoc(doc(db, 'incomplete_orders', 'lead1'))` or `getDocs(collection(db, 'incomplete_orders'))` → DENIED (`allow get/list` admin-only).
7. **User Role Privilege Escalation**: Signed-in shopper calling `setDoc(doc(db, 'users', myUid), { uid: myUid, role: 'ADMIN', isAdmin: true })` → DENIED (`!keys().hasAny(['role', 'isAdmin', 'permissions'])`).
8. **Cross-User Profile Read**: Signed-in shopper A calling `getDoc(doc(db, 'users', userB_uid))` → DENIED (`isOwner(userId)` fails).
9. **Guest Self-Approving Order Status**: Guest calling `setDoc(doc(db, 'orders', 'STX-9999'), { orderId: 'STX-9999', customerName: 'A', phone: '01700000000', address: 'Dhaka', items: [{}], totalAmount: 100, status: 'Delivered' })` → DENIED.
10. **Guest Price Tampering on Product**: Guest calling `updateDoc(doc(db, 'products', 'p1'), { price: 1 })` → DENIED.
11. **Guest Hijacking `settings/storeConfig`**: Guest calling `setDoc(doc(db, 'settings', 'storeConfig'), { merchantNumbers: { bKash: '01700000000' } })` → DENIED.
12. **Oversized Document ID Poisoning**: Guest calling `setDoc(doc(db, 'orders', 'A'.repeat(200)), ...)` → DENIED (`isValidId()` requires `size() <= 128`).
