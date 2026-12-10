import { isIP } from "node:net";
import type { Clock } from "./clock";

export interface RateLimitOptions {
	/** ウィンドウ内に許可するリクエスト数 */
	limit: number;
	/** ウィンドウ長(ミリ秒) */
	windowMs: number;
	now: Clock;
	/** 同時に保持するキー数の上限。超えたら新規キーは共有の overflow バケットで数える */
	maxEntries?: number;
}

export interface RateLimitResult {
	allowed: boolean;
	limit: number;
	remaining: number;
	/** ウィンドウがリセットされるまでの秒数(切り上げ) */
	resetSeconds: number;
}

export interface RateLimiter {
	check(key: string): RateLimitResult;
}

/** 既定のキー数上限。メモリ使用量をキー長 × 件数で固定する */
export const DEFAULT_MAX_ENTRIES = 10_000;
/** これより長いキーは IP ではあり得ないため overflow バケットに寄せる(IPv6 は最大 45 文字) */
const MAX_KEY_LENGTH = 64;
const OVERFLOW_KEY = "__overflow__";
/** 信頼できるクライアント識別子が得られないときのキー(全員で 1 バケットを共有する) */
export const UNTRUSTED_CLIENT_KEY = "__untrusted__";

interface Window {
	startedAt: number;
	count: number;
}

/**
 * キー(クライアント IP 等)ごとの固定ウィンドウ方式レート制限。
 *
 * 状態はプロセス内メモリに持つため、複数インスタンス / サーバーレスでは
 * インスタンスごとに独立して数える。本番で厳密に制限するなら Redis 等の共有ストアに置き換えること。
 */
export function createRateLimiter({
	limit,
	windowMs,
	now,
	maxEntries = DEFAULT_MAX_ENTRIES,
}: RateLimitOptions): RateLimiter {
	const windows = new Map<string, Window>();

	// Map は挿入順を保つ。ウィンドウは新規作成時にだけ挿入され(期限切れは先に削除される)、
	// 先頭ほど startedAt が古い。期限内のエントリに当たった時点で打ち切れるため、
	// 1 回の掃除は O(期限切れ件数) で済む。
	function prune(at: number) {
		for (const [key, window] of windows) {
			if (at - window.startedAt < windowMs) break;
			windows.delete(key);
		}
	}

	return {
		check(rawKey) {
			const at = now().getTime();
			// キーが際限なく増えてメモリを圧迫しないよう、期限切れのウィンドウを都度掃除する
			prune(at);

			let key = rawKey.length > MAX_KEY_LENGTH ? OVERFLOW_KEY : rawKey;
			// 攻撃者が新しいキーを作り続けても Map は上限で頭打ちにする(超過分は 1 つのバケットを共有)
			if (!windows.has(key) && windows.size >= maxEntries) key = OVERFLOW_KEY;

			const window = windows.get(key) ?? { startedAt: at, count: 0 };
			const resetSeconds = Math.max(1, Math.ceil((window.startedAt + windowMs - at) / 1000));
			if (window.count >= limit) {
				return { allowed: false, limit, remaining: 0, resetSeconds };
			}

			window.count += 1;
			windows.set(key, window);
			return { allowed: true, limit, remaining: limit - window.count, resetSeconds };
		},
	};
}

/**
 * レート制限のキーにするクライアント IP。
 *
 * X-Forwarded-For は**クライアントが自由に送れる**ヘッダで、追記型のプロキシ(nginx の
 * `$proxy_add_x_forwarded_for` 等)は先頭を書き換えない。したがって先頭の値は信用できず、
 * 信頼できるのは「自分のプロキシが追記した右側の値」だけである。
 *
 * - `trustedProxyHops` = 0(既定): ヘッダを一切信用せず、全クライアントが 1 つのバケットを共有する。
 * - `trustedProxyHops` = N: 右から N 番目の値を採用する(直前のプロキシが追記した、接続元 IP)。
 *   値は `net.isIP` で検証し、不正・欠落なら共有バケットにフォールバックする。
 */
export function clientKey(request: Request, trustedProxyHops = 0): string {
	if (trustedProxyHops < 1) return UNTRUSTED_CLIENT_KEY;
	const parts = request.headers.get("x-forwarded-for")?.split(",") ?? [];
	const candidate = parts.at(-trustedProxyHops)?.trim();
	return candidate && isIP(candidate) !== 0 ? candidate : UNTRUSTED_CLIENT_KEY;
}
