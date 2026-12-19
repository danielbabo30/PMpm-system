/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  // ספר אפיון: כתובות ה-AI הציבוריות ממופות לנתיבים הפנימיים (נתיבים קיימים כמו /api/ai/spec/export נשארים כפי שהם)
  async rewrites() {
    return [
      { source: '/api/ai/index', destination: '/api/specbook/ai/index' },
      { source: '/api/ai/spec/:slug', destination: '/api/specbook/ai/spec/:slug' },
    ];
  },
  // Allow Microsoft Teams to embed the app in an iFrame
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self' https://teams.microsoft.com https://*.teams.microsoft.com https://teams.cloud.microsoft https://*.cloud.microsoft https://*.office.com https://*.microsoft365.com https://*.skype.com",
          },
          // X-Frame-Options removed — CSP frame-ancestors handles it for modern browsers
          // ALLOWALL was a clickjacking vulnerability
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
