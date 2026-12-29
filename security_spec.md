# Mudron Firestore Security Specification

## 1. Data Invariants
1. Every document ID must match `^[a-zA-Z0-9_-]+$` (and pairing codes must be exactly 6 numeric digits `^[0-9]{6}$`).
2. `mudron_pairings` are single-use: once `used` transitions from `false` to `true`, it can never be reverted to `false`.
3. `mudron_devices` keep `id`, `shopSlug`, and `tokenHash` immutable after creation, and cap `printers` at 20 entries.
4. `mudron_orders` keep `id`, `shopSlug`, `tokenNumber`, `createdAt`, `fileName`, `mimeType`, `fileSizeBytes`, `pageCount`, `copies`, `paperSize`, `colorMode`, `sideMode`, `unitPrice`, `totalPrice`, and `source` immutable after creation.
5. Terminal state locking: once an order reaches `completed` or `cancelled`, `status` cannot be changed back to `pending` or `printing`.
6. Temporary print file chunks in `mudron_order_files/{orderId}/chunks/{chunkId}` are strictly bounded (`<= 700000` chars per chunk) and deleted when orders complete or cancel.
7. Default catch-all denies all unspecified collections.
