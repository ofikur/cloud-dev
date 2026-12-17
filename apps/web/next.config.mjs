/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@ofikur-cloud/shared"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
