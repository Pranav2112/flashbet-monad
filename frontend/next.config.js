/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  webpack: (config) => {
    // Stub out optional native/server deps pulled in by wagmi connectors
    Object.assign(config.resolve.alias, {
      '@react-native-async-storage/async-storage': false,
      'pino-pretty': false,
      'lokijs': false,
    });
    return config;
  },
};

module.exports = nextConfig;
