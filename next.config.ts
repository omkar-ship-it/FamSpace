import type { NextConfig } from "next";

/**
 * One id per build, baked into both the app and the server. The app compares
 * its own against the server's to notice when a newer version is live.
 */
const build = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? `local-${Date.now()}`;

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD: build },
};

export default nextConfig;
