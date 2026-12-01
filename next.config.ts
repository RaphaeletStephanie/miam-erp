import type { NextConfig } from "next";

// Rendu dynamique : 2 co-gérants, données toujours à jour.
const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
