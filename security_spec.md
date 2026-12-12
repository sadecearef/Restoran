# Security Specification & Red-Team Payloads

## 1. Data Invariants
1. `menu_items/{itemId}` and `campaigns/{campaignId}` are publicly readable by restaurant guests (`get`, `list`), but **only** the verified admin (`request.auth.token.email == 'arefvozz@gmail.com' && request.auth.token.email_verified == true`) can create, update, or delete them.
2. All document IDs (`itemId`, `campaignId`, `orderId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
3. Every `orders/{orderId}` document must belong to `request.auth.uid` on creation, start in `status == 'Hazırlanır'`, use server `request.time` for `createdAt`, and forbid non-admins from reading or mutating other users' orders.
4. `createdAt` is immutable on updates; `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated `create` on `menu_items/bad1`.
2. Signed-in non-admin (`other@gmail.com`) `create` on `menu_items/bad2`.
3. Spoofed unverified email (`arefvozz@gmail.com`, `email_verified: false`) `create` on `menu_items/bad3`.
4. Admin `create` on `menu_items/bad4` with an extra shadow field `isHacked: true`.
5. Admin `create` on `menu_items/bad5` with negative `price: -5`.
6. Admin `create` on `menu_items/bad6` with oversized `name` (> 80 chars).
7. Admin `create` on `menu_items/bad7` with client-forged `createdAt` not equal to `request.time`.
8. Invalid path ID `menu_items/bad$id!` on `create`.
9. Non-admin user reading another user's `orders/order1` (`get` or `list` without `userId == request.auth.uid`).
10. Customer creating an order with `userId` set to another user's UID.
11. Customer creating an order with `status: 'Təhvil verildi'` (skipping initial `'Hazırlanır'` state).
12. Customer updating an existing order's `total` or `status` (non-admin update blocked).
