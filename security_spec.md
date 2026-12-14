# Security Specification & Red-Team Payloads

## 1. Data Invariants
1. `menu_items/{itemId}`, `sets/{setId}`, and `campaigns/{campaignId}` are publicly readable by restaurant guests (`get`, `list`), but **only** the verified admin (`request.auth.token.email == 'arefvozz@gmail.com' && request.auth.token.email_verified == true`) can create, update, or delete them.
2. `media/{mediaId}` allows single-document `get` by `mediaId` (`isValidId`) for rendering uploaded 4:3 photos, forbids public `list`, forbids updates, enforces `dataUrl <= 450000` bytes with valid `data:image/(webp|jpeg|png);base64,` prefix, and restricts `create`/`delete` to the verified admin.
3. `site_settings/main` and `catalog_state/main` allow single-document `get` only on `main`, forbid `list`, and allow writes only from the verified admin with strict field allowlists and immutable `createdAt`.
4. All document IDs (`itemId`, `setId`, `campaignId`, `mediaId`, `orderId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
5. Every `orders/{orderId}` document must belong to `request.auth.uid` on creation, start in `status == 'Hazırlanır'`, use server `request.time` for `createdAt`, and forbid non-admins from reading or mutating other users' orders.
6. `createdAt` is immutable on updates; `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated `create` on `menu_items/bad1` or `sets/bad1`.
2. Signed-in non-admin (`other@gmail.com`) `create` on `sets/bad2` or `media/bad2`.
3. Spoofed unverified email (`arefvozz@gmail.com`, `email_verified: false`) `create` on `menu_items/bad3`.
4. Admin `create` on `sets/bad4` with an extra shadow field `isHacked: true` or wrong category (`'toyuq-doneri'`).
5. Admin `create` on `menu_items/bad5` with negative `price: -5`.
6. Admin `create` on `media/bad6` with oversized `dataUrl` (> 450000 chars) or non-image `data:text/html;base64,...` prefix.
7. Admin `create` on `sets/bad7` with client-forged `createdAt` not equal to `request.time`.
8. Invalid path ID `media/bad$id!` on `create` or public `list` on `/media`.
9. Non-admin `create` or `update` on `site_settings/main` or `catalog_state/main`, or admin writing `site_settings/other`.
10. Customer creating an order with `userId` set to another user's UID.
11. Customer creating an order with `status: 'Təhvil verildi'` (skipping initial `'Hazırlanır'` state).
12. Customer updating an existing order's `total` or `status` (non-admin update blocked).
