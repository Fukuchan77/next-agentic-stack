import { createHash, timingSafeEqual } from "node:crypto";

/**
 * 任意の共有シークレット認証。`secret` が未設定なら認証なし(true)。
 * 設定されていれば `Authorization: Bearer <secret>` を定数時間で比較する。
 * 長さの違いで比較時間が変わらないよう、両者を SHA-256 にしてから比較する。
 */
export function isAuthorized(request: Request, secret: string | undefined): boolean {
	if (!secret) return true;
	const header = request.headers.get("authorization") ?? "";
	const match = /^Bearer (.+)$/.exec(header);
	if (!match?.[1]) return false;
	return timingSafeEqual(digest(match[1]), digest(secret));
}

function digest(value: string): Buffer {
	return createHash("sha256").update(value).digest();
}
