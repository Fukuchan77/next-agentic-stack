import nextConfig from "../next.config";

test("next.config applies baseline security headers to every route", async () => {
	const rules = (await nextConfig.headers?.()) ?? [];
	const all = rules.find((rule) => rule.source === "/:path*");
	const names = all?.headers.map((header) => header.key);

	expect(names).toEqual(
		expect.arrayContaining([
			"X-Content-Type-Options",
			"Referrer-Policy",
			"X-Frame-Options",
			"Permissions-Policy",
		]),
	);
});
