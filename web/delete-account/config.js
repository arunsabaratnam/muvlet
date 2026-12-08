// Public values only: a project URL and its publishable key (spec D7), like the app ships.
// Served from this machine it talks to the local Supabase stack; anywhere else, the dev project.
// The production project replaces the second set at launch (spec Phase 5).
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
window.MUVLET = local
  ? { url: 'http://127.0.0.1:54321', publishableKey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH' }
  : { url: 'https://npuaidndndtfhjhnoksu.supabase.co', publishableKey: 'sb_publishable_e8jApHZbtv_4MjMxDq1BWQ_eTQQZmIi' };
