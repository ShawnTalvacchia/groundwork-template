import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The /system dashboard reads docs/ at build time (lib/system.ts,
  // lib/styleguide.ts) via node:fs. Nothing here is request-time dynamic.

  // `next build` and `next dev` share `.next` by default, so verifying a
  // production build while the dev server runs corrupts its manifests and
  // every page answers "Internal Server Error" until dev restarts — a
  // confusing failure that looks like a code bug. `npm run verify` sets
  // NEXT_DIST_DIR so the two never touch the same directory.
  //
  // Set ONLY when the env var is present: naming distDir explicitly, even as
  // ".next", changes how the deploy platform detects build output.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),

  // `next dev` writes agent instructions into AGENTS.md at the root. The general
  // rules block stays off: CLAUDE.md is this project's one briefing. The upgrade
  // reminder stays on, because it names a security advisory in the installed
  // version. It keeps a short block in AGENTS.md, so commit that file.
  agentRules: false,
  experimental: { agentUpgrade: "security" },
};

export default nextConfig;
