import {
	clientKey,
	createRateLimiter,
	type RateLimitWindow,
	UNTRUSTED_CLIENT_KEY,
} from "@/lib/rate-limit";

function fakeClock(start = 0) {
	let at = start;
	return {
		now: () => new Date(at),
		advance: (ms: number) => {
			at += ms;
		},
	};
}

test("rate limiter allows up to the limit and then blocks until the window resets", () => {
	const clock = fakeClock();
	const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: clock.now });

	expect(limiter.check("a")).toMatchObject({ allowed: true, remaining: 1 });
	expect(limiter.check("a")).toMatchObject({ allowed: true, remaining: 0 });
	expect(limiter.check("a")).toMatchObject({ allowed: false, remaining: 0, resetSeconds: 60 });

	clock.advance(59_500);
	expect(limiter.check("a")).toMatchObject({ allowed: false, resetSeconds: 1 });

	clock.advance(500);
	expect(limiter.check("a")).toMatchObject({ allowed: true, remaining: 1 });
});

test("rate limiter counts each key independently", () => {
	const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: fakeClock().now });

	expect(limiter.check("a").allowed).toBe(true);
	expect(limiter.check("b").allowed).toBe(true);
	expect(limiter.check("a").allowed).toBe(false);
});

function requestWith(headers: Record<string, string>) {
	return new Request("http://localhost", { headers });
}

// 要件: クライアントが送る X-Forwarded-For では、レート制限のキーを選べてはならない
test("clientKey ignores forwarding headers unless a trusted proxy count is configured", () => {
	const spoofed = requestWith({ "x-forwarded-for": "198.51.100.7", "x-real-ip": "198.51.100.8" });

	expect(clientKey(spoofed)).toBe(UNTRUSTED_CLIENT_KEY);
	expect(clientKey(spoofed, 0)).toBe(UNTRUSTED_CLIENT_KEY);
});

test("clientKey takes the Nth address from the right, so a spoofed leading value is irrelevant", () => {
	// 攻撃者が先頭に任意の値を入れても、信頼するプロキシが追記した右端の値は変わらない
	const forged = (fake: string) => requestWith({ "x-forwarded-for": `${fake}, 203.0.113.1` });

	expect(clientKey(forged("198.51.100.1"), 1)).toBe("203.0.113.1");
	expect(clientKey(forged("198.51.100.2"), 1)).toBe("203.0.113.1");
	expect(
		clientKey(requestWith({ "x-forwarded-for": "198.51.100.3, 203.0.113.1, 10.0.0.1" }), 2),
	).toBe("203.0.113.1");
});

test.each([
	["a missing header", {}, 1],
	["fewer addresses than trusted hops", { "x-forwarded-for": "203.0.113.1" }, 2],
	["a non-IP value", { "x-forwarded-for": "not-an-ip" }, 1],
	["an overlong value", { "x-forwarded-for": "a".repeat(5000) }, 1],
])("clientKey falls back to the shared bucket for %s", (_label, headers, hops) => {
	expect(clientKey(requestWith(headers), hops)).toBe(UNTRUSTED_CLIENT_KEY);
});

test("rate limiter never holds more than maxEntries windows and shares one overflow bucket", () => {
	const store = new Map<string, RateLimitWindow>();
	const limiter = createRateLimiter({
		limit: 1,
		windowMs: 60_000,
		now: fakeClock().now,
		maxEntries: 3,
		store,
	});

	for (const key of ["a", "b"]) expect(limiter.check(key).allowed).toBe(true);
	// 上限に達したあとの新規キーは overflow バケットを共有する(1 件目は通り、2 件目以降は制限される)
	expect(limiter.check("c").allowed).toBe(true);
	expect(limiter.check("d").allowed).toBe(false);
	for (let i = 0; i < 100; i++) limiter.check(`flood-${i}`);

	expect(store.size).toBeLessThanOrEqual(3);
	// 既存キーは引き続き独立して数える
	expect(limiter.check("a").allowed).toBe(false);
});

test("rate limiter frees capacity once windows expire", () => {
	const clock = fakeClock();
	const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now, maxEntries: 2 });

	limiter.check("a");
	limiter.check("b");
	clock.advance(1000);

	expect(limiter.check("c").allowed).toBe(true);
	expect(limiter.check("d").allowed).toBe(true);
	expect(limiter.check("c").allowed).toBe(false);
});

test("rate limiter pushes overlong keys into the shared bucket instead of storing them", () => {
	const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: fakeClock().now });

	expect(limiter.check("x".repeat(1000)).allowed).toBe(true);
	expect(limiter.check("y".repeat(1000)).allowed).toBe(false);
});

test("rate limiter prune visits only the expired windows and stops at the first live one", () => {
	const clock = fakeClock();
	let visited = 0;
	class CountingMap extends Map<string, RateLimitWindow> {
		override [Symbol.iterator](): MapIterator<[string, RateLimitWindow]> {
			const inner = super[Symbol.iterator]();
			return {
				...inner,
				next() {
					const result = inner.next();
					if (!result.done) visited += 1;
					return result;
				},
				[Symbol.iterator]() {
					return this;
				},
			} as MapIterator<[string, RateLimitWindow]>;
		}
	}
	const store = new CountingMap();
	const limiter = createRateLimiter({ limit: 5, windowMs: 1000, now: clock.now, store });
	for (let i = 0; i < 100; i++) limiter.check(`old${i}`);
	clock.advance(500);
	for (let i = 0; i < 100; i++) limiter.check(`live${i}`);
	clock.advance(500);

	visited = 0;
	limiter.check("trigger");

	// 期限切れ 100 件 + 打ち切りの契機になる生存 1 件だけを走査し、残りの生存 99 件は読まない
	expect(visited).toBe(101);
	expect(store.size).toBe(101);
});

test("clientKey keys IPv6 clients by their /64 prefix", () => {
	const key = (address: string) => clientKey(requestWith({ "x-forwarded-for": address }), 1);

	expect(key("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
	expect(key("2001:DB8:1:2::1")).toBe("2001:db8:1:2::/64");
	expect(key("2001:db8:1:2:ffff::")).toBe(key("2001:db8:1:2::9"));
	expect(key("2001:db8:1:3::1")).not.toBe(key("2001:db8:1:2::1"));
	expect(key("2001:db8::1")).toBe("2001:db8:0:0::/64");
	expect(key("::1")).toBe("0:0:0:0::/64");
	expect(key("::ffff:203.0.113.5")).toBe("203.0.113.5");
});
