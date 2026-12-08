import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image Docker légère : le serveur autonome ne garde que les fichiers utiles.
  output: "standalone",
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
