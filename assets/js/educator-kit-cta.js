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

// Measure clicks on the listed free teacher-reviewed samples only. GA4 stays on its
// existing settings: no new storage, personal identifiers, or pupil records.
const FREE_RESOURCE_EVENTS = Object.freeze({
  earth_worksheet: 'educator_earth_worksheet_click',
  moon_printable: 'educator_moon_printable_click',
  moon_shadow_check: 'educator_moon_shadow_check_click',
  gravity_sample: 'educator_gravity_sample_click',
  gravity_key: 'educator_gravity_key_click',
  scale_sample: 'educator_scale_sample_click',
  cosmic_worksheet: 'educator_cosmic_worksheet_click',
  star_worksheet: 'educator_star_worksheet_click',
});
if (window.location.pathname === '/for-educators/astronomy-worksheets/') {
  document.querySelectorAll('a[data-educator-resource]').forEach((link) => {
    const eventName = FREE_RESOURCE_EVENTS[link.dataset.educatorResource];
    if (!eventName) return;
    let destination;
    try {
      destination = new URL(link.href, window.location.href);
    } catch {
      return;
    }
    if (!['https://spaceatlasedu.org', 'https://shop.spaceatlasedu.org'].includes(destination.origin)) return;
    link.addEventListener('click', () => {
      if (typeof window.gtag !== 'function') return;
      window.gtag('event', eventName, {
        event_category: 'growth_experiment',
        experiment: CAMPAIGN,
        placement: 'adult_free_resource_guide',
      });
    });
  });
}


// An adult-guide-only, topic-matched upgrade path next to the free worksheet.
// The other classroom callout retains its original separate event.
if (window.location.pathname === '/for-educators/astronomy-worksheets/') {
  document.querySelectorAll('a[data-educator-paid-kit="earth_seasons"]').forEach((link) => {
    let destination;
    try {
      destination = new URL(link.href, window.location.href);
    } catch {
      return;
    }
    if (destination.origin !== 'https://shop.spaceatlasedu.org'
        || destination.pathname !== '/teaching-resources/earth-seasons/') return;
    link.addEventListener('click', () => {
      if (typeof window.gtag !== 'function') return;
      window.gtag('event', 'educator_earth_seasons_kit_click', {
        event_category: 'growth_experiment',
        experiment: CAMPAIGN,
        placement: 'adult_earth_worksheet_card',
      });
    });
  });
}

// Topic-matched paid continuation from the existing free teacher resource.
if (window.location.pathname === '/for-educators/astronomy-worksheets/') {
  document.querySelectorAll('a[data-educator-paid-kit="moon_phases"]').forEach((link) => {
    let destination;
    try { destination = new URL(link.href, window.location.href); } catch { return; }
    if (destination.origin !== 'https://shop.spaceatlasedu.org'
        || destination.pathname !== '/teaching-resources/moon-phases/') return;
    link.addEventListener('click', () => {
      if (typeof window.gtag !== 'function') return;
      window.gtag('event', 'educator_moon_phases_kit_click', {
        event_category: 'growth_experiment',
        experiment: 'moon_kit_first_order',
        placement: 'adult_moon_worksheet_card',
      });
    });
  });
}
