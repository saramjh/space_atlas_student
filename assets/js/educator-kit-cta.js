// Measure adult educator kit callout clicks on non-model pages.
// The interactive model pages use teacher-distribution.js instead.
const CAMPAIGN = 'space_atlas_teacher_test';
document.querySelectorAll('.educator-kit-callout a.educator-kit-link').forEach((link) => {
  let destination;
  try {
    destination = new URL(link.href, window.location.href);
  } catch {
    return;
  }
  if (destination.origin !== 'https://shop.spaceatlasedu.org'
      || !destination.pathname.startsWith('/teaching-resources/')) return;
  link.addEventListener('click', () => {
    if (typeof window.gtag !== 'function') return;
    const pageKey = window.location.pathname.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'home';
    window.gtag('event', 'educator_kit_cta_click', {
      event_category: 'growth_experiment',
      experiment: CAMPAIGN,
      page_key: pageKey,
      placement: 'educator_callout',
    });
  });
});
