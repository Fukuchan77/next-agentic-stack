import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// LLM の出力は React のテキストノードとして描画するため、基本のヘッダで十分(CSP は用途に応じて追加する)
const securityHeaders = [
	{ key: "X-Content-Type-Options", value: "nosniff" },
	{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
	{ key: "X-Frame-Options", value: "DENY" },
	{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Without these, a page opened through this machine's LAN address gets a 403 for `/_next/hmr`
// and never becomes interactive
function lanAddresses(): string[] {
	return Object.values(networkInterfaces())
		.flatMap((addresses) => addresses ?? [])
		.filter(({ family, internal }) => family === "IPv4" && !internal)
		.map(({ address }) => address);
}

const nextConfig: NextConfig = {
	// Next.js always allows loopback origins, so only `mise run dev:lan` needs extra entries
	allowedDevOrigins: process.env.DEV_LAN === "1" ? lanAddresses() : [],
	typedRoutes: true,
	async headers() {
		return [{ source: "/:path*", headers: securityHeaders }];
	},
};

export default nextConfig;
