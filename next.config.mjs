/** @type {import('next').NextConfig} */
const nextConfig = {
  // ws / ElevenLabs SDK는 서버에서만 쓰이고 네이티브 애드온(bufferutil 등)을 참조하므로
  // webpack 번들에서 제외해야 WebSocket 프레임 마스킹이 정상 동작한다.
  experimental: {
    serverComponentsExternalPackages: ["ws", "@elevenlabs/elevenlabs-js"],
  },
};

export default nextConfig;
