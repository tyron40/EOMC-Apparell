# Eyes Open Mouths Closed — Wix storefront replica

This preview branch recreates the public Wix Studio storefront using the original photos and public product catalog, without altering the original Wix account or the main GitHub branch.

- Imported 68 public products, original slug, price, gallery, option labels, and product-level stock status (snapshot 2026-12-11).
- Rebuilt ten collection pages, hero slides, top-seller gallery, seven arrivals, Bear Minimum feature, collection tiles, customer screenshots and footer.
- Responsive CSS, cross-fade carousel, scroll-entry reveals, hover effects, image lightbox, product quantity, and a persistent local shopping bag.
- Existing Supabase account and administration routes remain available with the original configuration. They are not connected to the imported catalog snapshot.
- Purchasing opens the matching original Wix product page. The preview cart is local and does not transfer items or payments. Wix members/chat/payment APIs were not included. The original 41-second campaign film is embedded from the Wix Media Manager with muted loop and viewport playback. The chat is a support links panel, not an AI agent.
- Original media URLs are referenced directly rather than re-uploading the photos. Stock and prices are a point-in-time copy, not live synced. No private customer information or Wix keys were exported.

## Run

```sh
npm ci
npm run dev
npm run build
```

Use Vercel's existing Vite settings. Start at /; all collection and product deep links use the existing SPA rewrite. The current main branch is untouched.
