import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from "@/lib/admin-session";
import { buildReplacementAAreas, type AMenuArea } from "@/lib/bodyfix-ai/richmenu-a-update";

export const runtime = "nodejs";
export const maxDuration = 60;

const API = "https://api.line.me/v2/bot";
const DATA_API = "https://api-data.line.me/v2/bot";
const A_ALIAS = "bodyfix-a";
// Only the user-approved image is accepted. No image hosting or new account is needed.
const APPROVED_IMAGE_SHA256 = "41502a3df6a638e0bf5373674a0c2f716b2b93ceea2f971b664b478be2c83f96";
const APPROVED_WIDTH = 2500;
const APPROVED_HEIGHT = 1686;

type Menu = {
  size: { width: number; height: number };
  selected: boolean;
  name: string;
  chatBarText: string;
  areas: AMenuArea[];
};

const safe = (v: unknown) => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function page(title: string, content: string, status = 200) {
  return new Response(
    '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8" />' +
    '<meta name="viewport" content="width=device-width,initial-scale=1" />' +
    '<title>BodyFix｜更新 LINE A 頁</title><style>' +
    '*{box-sizing:border-box}body{margin:0;background:#0b1d34;color:#f5eee3;padding:28px 16px;font-family:system-ui,-apple-system,sans-serif}' +
    'main{max-width:680px;margin:auto;padding:24px;border:1px solid #c5a473;border-radius:18px}' +
    'h1{color:#e6bd81;font-size:25px}p{line-height:1.8}button{width:100%;background:#d8ad73;border:0;border-radius:14px;padding:16px;font-weight:700;font-size:17px;color:#0b1d34}' +
    'input[type=file]{width:100%;padding:16px 0}a,code{color:#e6bd81;overflow-wrap:anywhere}</style></head><body><main>' +
    '<h1>' + safe(title) + '</h1>' + content + '</main></body></html>',
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

function previewOnly() { return process.env.VERCEL_ENV === "preview"; }
async function authorized() {
  const cookieStore = await cookies();
  return verifyAdminSessionToken(cookieStore.get(ADMIN_SESSION_COOKIE)?.value);
}
function headers(extra: Record<string,string> = {}) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) throw new Error("LINE_CHANNEL_ACCESS_TOKEN 尚未設定");
  return { Authorization: "Bearer " + token, ...extra };
}
async function checked(res: Response, label: string) {
  if (!res.ok) {
    const body = (await res.text()).slice(0, 280);
    throw new Error(label + "失敗（HTTP " + res.status + "）：" + body);
  }
  return res;
}
async function lineJson(path: string) {
  const res = await checked(await fetch(API + path, { headers: headers(), cache: "no-store" }), "讀取 LINE");
  return res.json() as Promise<Record<string, unknown>>;
}
async function post(path: string, data?: unknown) {
  return checked(await fetch(API + path, {
    method: "POST", headers: headers(data === undefined ? {} : { "Content-Type": "application/json" }),
    body: data === undefined ? undefined : JSON.stringify(data), cache: "no-store"
  }), "LINE 更新");
}
async function aliasId(name: string) {
  const data = await lineJson("/richmenu/alias/" + encodeURIComponent(name));
  if (typeof data.richMenuId !== "string" || !data.richMenuId) throw new Error("LINE Alias 遺失：" + name);
  return data.richMenuId;
}
async function optionalMenu(path: string): Promise<string | null> {
  const res = await fetch(API + path, { headers: headers(), cache: "no-store" });
  if (res.status === 404) return null;
  await checked(res, "讀取已指派選單");
  const result = (await res.json()) as { richMenuId?: string };
  return result.richMenuId || null;
}
function dimensionsOfJpeg(bytes: Buffer) {
  if (bytes.length < 10 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("圖片內容不是有效 JPEG");
  let cursor = 2;
  while (cursor < bytes.length - 9) {
    if (bytes[cursor] !== 0xff) break;
    while (bytes[cursor] === 0xff) cursor++;
    const marker = bytes[cursor++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = bytes.readUInt16BE(cursor);
    if (length < 2 || cursor + length > bytes.length) throw new Error("JPEG 格式損壞");
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
      return { height: bytes.readUInt16BE(cursor + 3), width: bytes.readUInt16BE(cursor + 5) };
    }
    cursor += length;
  }
  throw new Error("無法確認 JPEG 圖片尺寸");
}

export async function GET() {
  if (!previewOnly()) return page("此功能不對外開放", "<p>只允許在 Vercel Preview 更新 LINE 選單。</p>", 403);
  if (!(await authorized())) return page("需要管理者身分", '<p>沿用 BodyFix OS 原本的管理登入即可，無須登入 LINE 後台。</p><a href="/admin">BodyFix OS 管理登入</a>', 401);
  return page("只更換 LINE A 頁", 
    "<p>上傳已核准的「骨盆核心主推」A 頁圖片。系統會自動調整 A 頁點擊區域，" +
    "保留 B、C 頁全部圖片、切換及連結，不新增預約網站。</p>" +
    "<p>右上骨盆核心點擊後，在 LINE 直接顯示詳細服務介紹；下方第二格是放鬆按摩。</p>" +
    '<form method="POST" enctype="multipart/form-data">' +
    '<input type="hidden" name="confirm" value="YES_CHANGE_A" />' +
    '<input aria-label="新版 A 頁 JPEG 圖片" name="image" type="file" accept="image/jpeg" required />' +
    '<button type="submit">更新 A 頁（不動 B、C）</button></form>' +
    "<p>只接受這次已核准的圖片檔；保留舊版 Rich Menu ID，可復原。</p>"
  );
}

export async function POST(req: Request) {
  if (!previewOnly()) return page("無法更新", "<p>此更新入口不在 Production 開放。</p>", 403);
  if (!(await authorized())) return page("無法更新", "<p>需要原本的 BodyFix 管理身分。</p>", 401);
  if (req.headers.get("origin") !== new URL(req.url).origin) {
    return page("無法更新", "<p>請從 BodyFix 管理頁面送出，無法跨網站操作。</p>", 403);
  }
  let oldId = "";
  let newId = "";
  let aliasChanged = false;
  let defaultChanged = false;
  let ownerChanged = false;
  let previousDefault: string | null = null;
  let ownerMenu: string | null = null;
  let ownerId: string | undefined;
  const errors: string[] = [];

  try {
    const form = await req.formData();
    if (form.get("confirm") !== "YES_CHANGE_A") throw new Error("未確認更新 A 頁");
    const file = form.get("image");
    if (!(file instanceof File) || file.type !== "image/jpeg" || file.size < 1000 || file.size > 1_000_000) {
      throw new Error("請選擇符合規格的 JPEG 圖片（2500×1686、1 MB 以下）");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const size = dimensionsOfJpeg(bytes);
    if (size.width !== APPROVED_WIDTH || size.height !== APPROVED_HEIGHT) {
      throw new Error("新版 A 頁圖片尺寸不符合 2500×1686");
    }
    if (createHash("sha256").update(bytes).digest("hex") !== APPROVED_IMAGE_SHA256) {
      throw new Error("這張圖片不是已核准的 A 頁版本，已停止操作");
    }

    const [currentA, currentB, currentC] = await Promise.all([
      aliasId(A_ALIAS), aliasId("bodyfix-b"), aliasId("bodyfix-c")
    ]);
    oldId = currentA;
    const original = await lineJson("/richmenu/" + encodeURIComponent(oldId)) as unknown as Menu;
    if (original.size?.width !== APPROVED_WIDTH || original.size?.height !== APPROVED_HEIGHT ||
        !Array.isArray(original.areas) || typeof original.chatBarText !== "string") {
      throw new Error("現有 A 頁尺寸或熱區不符合預期，未更動選單");
    }
    const newAreas = buildReplacementAAreas(original.areas);
    previousDefault = await optionalMenu("/user/all/richmenu");
    ownerId = process.env.GAVIN_LINE_USER_ID;
    if (ownerId) ownerMenu = await optionalMenu("/user/" + encodeURIComponent(ownerId) + "/richmenu");

    const definition: Menu = {
      size: original.size,
      selected: original.selected,
      name: "BodyFix A｜服務・價格（骨盆核心主推）",
      chatBarText: original.chatBarText,
      areas: newAreas
    };
    await post("/richmenu/validate", definition);
    const created = await post("/richmenu", definition);
    newId = ((await created.json()) as { richMenuId?: string }).richMenuId || "";
    if (!newId) throw new Error("LINE 沒有回傳新版 A 頁 ID");

    await checked(await fetch(
      DATA_API + "/richmenu/" + encodeURIComponent(newId) + "/content",
      { method: "POST", headers: headers({ "Content-Type": "image/jpeg" }), body: bytes }
    ), "上傳新版 A 圖片");

    await post("/richmenu/alias/" + A_ALIAS, { richMenuId: newId });
    aliasChanged = true;
    if (previousDefault === oldId) {
      await post("/user/all/richmenu/" + encodeURIComponent(newId));
      defaultChanged = true;
    }
    if (ownerId && ownerMenu === oldId) {
      await post("/user/" + encodeURIComponent(ownerId) + "/richmenu/" + encodeURIComponent(newId));
      ownerChanged = true;
    }
    if (await aliasId(A_ALIAS) !== newId) throw new Error("新版 A Alias 驗證失敗");
    if (await aliasId("bodyfix-b") !== currentB || await aliasId("bodyfix-c") !== currentC) {
      throw new Error("B/C Alias 狀態異常，需要復查");
    }
    return page("A 頁已更新 ✅",
      "<p>已上傳核准圖片，更新 A 頁點擊區域及 <code>bodyfix-a</code> 別名。" +
      "骨盆核心會先顯示 LINE 服務介紹，放鬆按摩在第二排第二格。</p>" +
      "<p>B／C 頁沒有修改。若手機顯示舊圖片，請關閉並重新進入聊天室。</p>" +
      "<p>原 A ID（復原用）：<code>" + safe(oldId) + "</code></p>" +
      "<p>新 A ID：<code>" + safe(newId) + "</code></p>");
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
    if (ownerChanged && ownerId && ownerMenu) {
      try { await post("/user/" + encodeURIComponent(ownerId) + "/richmenu/" + encodeURIComponent(ownerMenu)); }
      catch { errors.push("Gavin 個人選單復原失敗"); }
    }
    if (defaultChanged && previousDefault) {
      try { await post("/user/all/richmenu/" + encodeURIComponent(previousDefault)); }
      catch { errors.push("預設選單復原失敗"); }
    }
    if (aliasChanged && oldId) {
      try { await post("/richmenu/alias/" + A_ALIAS, { richMenuId: oldId }); }
      catch { errors.push("A Alias 復原失敗，請立即人工檢查"); }
    }
    // Delete only when the new menu is not referenced by an alias/default/user.
    const restored = !errors.some(x => x.includes("復原失敗"));
    if (newId && restored) {
      try { await fetch(API + "/richmenu/" + encodeURIComponent(newId), { method: "DELETE", headers: headers() }); }
      catch { /* old A is still retained */ }
    }
    return page("A 頁未能完整更新",
      "<p>" + errors.map(safe).join("</p><p>") + "</p>" +
      "<p>原 A 頁未刪除。請先確認錯誤，不要連續重複提交。</p>", 500);
  }
}
