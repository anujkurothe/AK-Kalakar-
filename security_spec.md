# AK KALAKAR® Security Specification

## 1. Data Invariants
1. **Admin RBAC Integrity**: Only the verified bootstrapped studio owners (`anuukurothe@gmail.com` and `anujkurothe3027@gmail.com` with `email_verified == true`) or UIDs explicitly listed in `/admins/{uid}` may write to `/products`, `/pricingHistory`, `/certificates`, `/siteSettings`, or confirm/update `/orders`.
2. **PII Isolation (`/orders`)**: Orders contain customer names, emails, phone numbers, and shipping addresses. Unauthenticated users and non-owner users can NEVER read or list another user's orders.
3. **Order Creation State Lock**: Authenticated verified users creating an order must set `userId == request.auth.uid`, `status == 'pending'`, `certificateId == ''`, and `createdAt == request.time == updatedAt`. Users cannot create pre-confirmed orders or self-issue certificates.
4. **Terminal Order Lock**: Once an order reaches `'completed'` or `'cancelled'`, non-admins cannot alter it (only `isAdmin()` can transition or correct orders).
5. **Edition & Pricing Integrity**: Limited Editions cap `soldEditions <= maxEditions` (`10`) and enforce positive prices (`basePrice > 0`, `currentPrice > 0`). Only admins can trigger sale confirmations and write `/pricingHistory` or `/certificates`.
6. **Path ID & String Size Guards**: Every document ID must pass `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, `<= 128` chars), and every string/map enforces exact `keys().hasAll(...)` + `keys().hasOnly(...)` + `.size()` caps.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field on Order Create**: `{ ..., isVerified: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Privilege Escalation in `/admins/{uid}`**: Non-admin creating `/admins/attackerUid` -> Blocked by `isBootstrappedAdmin()`.
3. **Spoofed Admin Email (`email_verified: false`)**: Attacker with `email: 'anujkurothe3027@gmail.com'` and `email_verified: false` -> Blocked by `request.auth.token.email_verified == true`.
4. **Pre-Confirmed Order Injection**: User creating `/orders/o1` with `status: 'confirmed'` -> Blocked by `incoming().status == 'pending'`.
5. **Self-Issued Certificate Injection**: User creating `/orders/o1` with `certificateId: 'AKK-FAKE'` -> Blocked by `incoming().certificateId == ''`.
6. **Cross-User Order Theft (`get`)**: User B reading `/orders/userAOrder` -> Blocked by `resource.data.userId == request.auth.uid`.
7. **Blanket Order List Scraping (`list`)**: User B running `getDocs(collection(db, 'orders'))` -> Blocked by `resource.data.userId == request.auth.uid`.
8. **Fake UserId Spoofing on Order Create**: User A creating `/orders/o2` with `userId: 'userB'` -> Blocked by `incoming().userId == request.auth.uid`.
9. **Client Timestamp Forgery**: Creating an order with `createdAt: '2020-01-01'` -> Blocked by `incoming().createdAt == request.time`.
10. **Oversized String DoS**: Creating an order with `shippingAddress` > 400 chars -> Blocked by `.size() <= 400`.
11. **Malformed Document ID Poisoning**: Creating `/orders/bad$id/..` -> Blocked by `isValidId(orderId)`.
12. **Unauthorized Price Manipulation**: Non-admin updating `/products/eclipse-zero` with `currentPrice: 1` -> Blocked by `isAdmin()`.
