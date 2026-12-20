
import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Página antiga removida: o plano agora é ativado pelo webhook da Cakto, no servidor.
  async redirects() {
    return [{ source: '/payment-success', destination: '/dash', permanent: false }];
  },
  // Login com Google no domínio próprio: o handler do Firebase Auth continua hospedado no domínio padrão do projeto,
  // e este proxy (rewrite, não redirect) o serve em www.useproovaai.com.br/__/auth/*.
  async rewrites() {
    return [
      {
        source: '/__/auth/:path*',
        destination: 'https://studio-1166590320-ddf7e.firebaseapp.com/__/auth/:path*',
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'studio-1166590320-ddf7e.firebasestorage.app',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
