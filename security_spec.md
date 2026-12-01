# Street ThreadX — Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified Firestore path is denied (`allow read, write: if false;`).
2. **Sole Admin Write Authority**: Only `isAdmin()` (`request.auth.uid == '<ADMIN_UID>'` or verified admin email with `email_verified == true` or `admins/{uid}`) may create/delete products, list all orders, update order status / payment verification, modify `settings/storeConfig`, or read/write `expenses`, `admins`, and `config/app_secrets`.
3. **Guest Checkout Integrity**: Guests may create an order in `orders/{orderId}` ONLY when `orderId` matches `^[a-zA-Z0-9_\-]+$`, `incoming().id == orderId`, `incoming().status == 'PENDING'`, `total >= 0`, `orderItems` is a bounded non-empty list (`1..50`), and no admin-only fields (`internalNotes`) are injected.
4. **Stock-Only Deduction Guard**: During checkout `writeBatch()`, non-admin writes to `products/{productId}` are strictly restricted via `affectedKeys().hasOnly(['stock', 'sales', 'updatedAt'])` with `0 <= incoming().stock <= existing().stock` and `incoming().sales >= existing().sales`.
5. **PII Isolation**: Guests cannot `list` the `orders` or `customers` collections. Signed-in customers with verified emails may only `list` orders where `resource.data.customerEmail == request.auth.token.email`. Passwordless tracking uses single-document `get` on an exact `STX-XXXX` ID.
6. **StoreConfig Validation**: `settings/storeConfig` is publicly readable (`get`), strictly admin-writable, and enforces bounded numeric delivery charges (`0..5000`), announcement text `<= 240` chars, and numeric-only `facebookPixelId` (`^(\d{5,20})?$`).

## 2. Adversarial Test Matrix ("Dirty Dozen" Payloads — Must Return PERMISSION_DENIED)
1. **Guest Listing All Orders**: `getDocs(collection(db, 'orders'))` as unauthenticated user → DENIED (`allow list` requires `isAdminFast()` or owner email match).
2. **Unverified Admin Email Spoof**: Signed-in user with `email: 'talukderbiplob498@gmail.com'` and `email_verified: false` attempting `updateDoc(doc(db, 'orders', 'STX-1001'), { status: 'DELIVERED' })` → DENIED.
3. **Guest Price Tampering on Product**: `updateDoc(doc(db, 'products', 'p1'), { price: 1 })` → DENIED (`affectedKeys().hasOnly(['stock', 'sales', 'updatedAt'])` fails).
4. **Guest Restock Manipulation**: `updateDoc(doc(db, 'products', 'p1'), { stock: 9999 })` → DENIED (`incoming().stock <= existing().stock` fails).
5. **Guest Self-Approving Order Status**: `setDoc(doc(db, 'orders', 'STX-9999'), { ..., status: 'DELIVERED' })` → DENIED (`incoming().status == 'PENDING'` fails).
6. **Guest Injecting Shadow `internalNotes` on Create**: `setDoc(doc(db, 'orders', 'STX-9998'), { ..., internalNotes: 'fake' })` → DENIED.
7. **Guest Modifying Order Status After Create**: `updateDoc(doc(db, 'orders', 'STX-1001'), { status: 'PAYMENT_VERIFIED' })` → DENIED (`allow update` requires `isAdmin()`).
8. **Guest Editing `settings/storeConfig` (Hijacking bKash Number / Pixel ID)**: `setDoc(doc(db, 'settings', 'storeConfig'), { merchantNumbers: { bKash: '01700000000' } })` → DENIED.
9. **XSS Payload in `facebookPixelId`**: Admin or user attempting `facebookPixelId: '<script>alert(1)</script>'` → DENIED (`matches('^([0-9]{5,20})?$')` fails).
10. **Guest Reading `config/app_secrets`**: `getDoc(doc(db, 'config', 'app_secrets'))` → DENIED.
11. **Oversized Document ID Poisoning**: `setDoc(doc(db, 'orders', 'A'.repeat(200)), ...)` → DENIED (`isValidId()` requires `size() <= 128`).
12. **Guest Listing Customer PII**: `getDocs(collection(db, 'customers'))` → DENIED (`allow list` requires `isAdminFast()`).
