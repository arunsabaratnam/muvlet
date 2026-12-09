import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json, plus the Apple team that signs builds for a real iPhone. The team comes from
 * APPLE_TEAM_ID in your own .env.local, so it never goes in the repo. Without it (simulator
 * builds, teammates), nothing is signed for a device, and nothing else changes.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const appleTeamId = process.env.APPLE_TEAM_ID;
  return {
    ...config,
    ios: { ...config.ios, ...(appleTeamId ? { appleTeamId } : {}) },
  } as ExpoConfig;
};
