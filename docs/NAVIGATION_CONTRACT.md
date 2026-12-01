# Space Atlas navigation contract

The shared owners are `templates/nav.html`, `templates/footer.html`, `assets/js/search-modal.js` and the header rules in `assets/css/style.css`. Keep the Space Atlas brand, fonts and existing topic groups.

- Main learning pages belong to `https://spaceatlasedu.org/`. The store belongs to `https://shop.spaceatlasedu.org/teaching-resources/`.
- Home and the brand lead to the main learning homepage. Teaching kits follows Home in desktop and mobile navigation. All topics and the four existing subject groups remain available on mobile.
- On the store, topic links and search results lead to the main site. Store root redirects to the existing catalog; mirrored learning routes redirect to their main-site equivalents. Assets and commerce APIs stay on the store.
- Only the store marks Teaching kits as the current location and uses the teaching-kit brand subtitle. Store footer identifies educator materials and provides support and purchase recovery. Existing privacy notices remain visible.
- Commerce build metadata uses the store host for teaching-resource pages and previews. The main site's 31 indexed paths and sitemap are preserved.

Do use links for destinations, buttons for dropdown/search actions, and the existing horizontal mobile rail. Do use semantic current-location state and visible keyboard focus. Do not inject another copy of Teaching kits, duplicate a header per product, route learners into a second shop-hosted learning site, or attach tracking to the store.

Changed header dimensions use shared spacing, touch-size and radius tokens. Spacing follows the four-pixel scale. Dropdown corners use the global radius; no nested rounded surface is added. Keep labels short and factual.
