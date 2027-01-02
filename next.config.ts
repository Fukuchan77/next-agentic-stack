import type { NextConfig } from "next";

// LLM の出力は React のテキストノードとして描画するため、基本のヘッダで十分(CSP は用途に応じて追加する)
const securityHeaders = [
	{ key: "X-Content-Type-Options", value: "nosniff" },
	{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
	{ key: "X-Frame-Options", value: "DENY" },
	{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
	// 開発サーバーは 127.0.0.1 で待ち受ける。この指定がないと、そのアドレスで開いた画面に
	// 開発用のスクリプトを返さず、画面が操作できない
	allowedDevOrigins: ["127.0.0.1"],
	typedRoutes: true,
	async headers() {
		return [{ source: "/:path*", headers: securityHeaders }];
	},
};

export default nextConfig;
