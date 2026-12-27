/** @type {import('next').NextConfig} */
// Standalone output is only for a self-hosted Docker build (set DOCKER_BUILD=true
// there). Vercel has its own tracing/bundling pipeline and breaks if this is set,
// so it must stay unset for Vercel (and local) builds.
module.exports = {
  output: process.env.DOCKER_BUILD === 'true' ? 'standalone' : undefined,
  // Next allows one dev server per build folder. The signed-in end-to-end tests set this so
  // they can run beside your own `pnpm dev`.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // The Timer page used to be at /focus.
  redirects: async () => [{ source: '/focus/:path*', destination: '/timer/:path*', permanent: false }],
};
