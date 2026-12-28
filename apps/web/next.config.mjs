/** @type {import('next').NextConfig} */
// GitHub Pages project site is served under /luck-lab/; without basePath
// the exported HTML references /_next/... at the domain root and 404s.
export default {
  output: "export",
  basePath: process.env.BASE_PATH ?? "/luck-lab",
  images: { unoptimized: true },
};
