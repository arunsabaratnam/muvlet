/* global __dirname: readonly */
const fs = require('node:fs');
const path = require('node:path');

// Shared app.json remains the default. Only the explicitly selected personal
// build profile uses the git-ignored account identifiers, including on EAS.
module.exports = ({ config }) => {
  if (process.env.MUVLET_PERSONAL_BUILD !== '1') return config;
  const filename = path.join(__dirname, 'muvlet.personal.json');
  if (!fs.existsSync(filename)) {
    throw new Error('Personal build requires muvlet.personal.json. See docs/form-tracking-iphone.md.');
  }
  const personal = JSON.parse(fs.readFileSync(filename, 'utf8'));
  for (const name of ['owner', 'slug', 'bundleIdentifier']) {
    if (typeof personal[name] !== 'string' || !personal[name].trim()) throw new Error(`Personal config requires ${name}.`);
  }
  if (personal.owner === config.owner || personal.bundleIdentifier === config.ios.bundleIdentifier) {
    throw new Error('Personal build must use a separate owner and bundle identifier.');
  }
  if (personal.projectId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(personal.projectId)) {
    throw new Error('Personal projectId must be the UUID from your Expo project.');
  }
  const extra = { ...config.extra };
  if (personal.projectId) extra.eas = { projectId: personal.projectId };
  else extra.eas = {}; // Allows eas project:init without touching the shared ID.
  return {
    ...config,
    name: 'Muvlet Form Lab',
    owner: personal.owner,
    slug: personal.slug,
    scheme: 'muvlet-form-lab',
    ios: { ...config.ios, bundleIdentifier: personal.bundleIdentifier },
    android: { ...config.android, package: personal.bundleIdentifier },
    extra,
  };
};
