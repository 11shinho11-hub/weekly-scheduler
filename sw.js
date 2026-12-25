/* 주간스케줄 — 화면 파일(index.html) 하나를 폰에 저장해 두고, 열 때 인터넷을 기다리지 않고 바로 보여 준다.
   - 일정·메모는 다루지 않는다(서비스 워커는 localStorage에 접근할 수 없다).
   - 저장해 둔 화면으로 먼저 열고, 새 버전은 뒤에서 받아 두었다가 다음에 열 때 쓴다.
   - 끝까지 온전하게 받은 화면 파일만 저장한다. 오류 페이지나 잘린 파일은 저장하지 않는다.
   - 새 버전(next)은 '정상으로 켜짐' 확인을 받아야 확정(good)된다. 켜지다 멈추면 버리고 이전 버전으로 돌아간다.
   - 아이콘·manifest·백업 통신은 건드리지 않는다. 화면 열기 말고는 브라우저가 평소처럼 처리한다.
   - 끄는 방법: 이 파일을 '캐시 삭제 + 등록 해제'만 하는 내용(커밋 2d70753의 sw.js)으로 바꿔 배포한다. */
const CACHE = "ws-shell";
const ROOT = new URL("./", self.location.href).pathname;
const PAGE = new URL("./index.html", self.location.href).href;
const slotUrl = (name) => new URL("./__shell/" + name, self.location.href).href; // good · next · tried · bad

const isShell = (t) => !!t && t.length > 50000 && t.includes('id="dayList"') && /<\/html>\s*$/.test(t);
const idOf = (t) => (/data-shell-id="([^"]+)"/.exec((t || "").slice(0, 400)) || [])[1] || "";

function hashOf(s) { // cyrb53: 파일 내용이 바뀌었는지 비교용
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const page = (html) => new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });

async function readSlot(name) {
  const hit = await (await caches.open(CACHE)).match(slotUrl(name));
  return hit ? hit.text() : null;
}
async function writeSlot(name, text) {
  await (await caches.open(CACHE)).put(slotUrl(name), page(text));
}
async function dropSlot(...names) {
  const c = await caches.open(CACHE);
  await Promise.all(names.map((n) => c.delete(slotUrl(n))));
}

/* 서버의 화면 파일을 확인해 새 버전이면 next에 받아 둔다. */
async function updateShell(force) {
  const res = await fetch(PAGE, { cache: "no-cache", redirect: "error" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const raw = await res.text();
  if (!isShell(raw)) throw new Error("온전한 화면 파일이 아님");
  const id = hashOf(raw);
  const [good, next, bad] = await Promise.all([readSlot("good"), readSlot("next"), readSlot("bad")]);
  if (idOf(good) === id) { await dropSlot("next", "tried"); return "same"; }
  if (idOf(next) === id) return "ready";
  if (bad === id && !force) return "bad"; // 켜지다 멈췄던 버전은 다시 받지 않는다(↻를 누르면 한 번 더 시도)
  await writeSlot("next", raw.replace("<html ", `<html data-shell-id="${id}" `));
  await dropSlot("tried", "bad");
  return "new";
}

async function confirmNext(id) {
  const next = await readSlot("next");
  if (!next || idOf(next) !== id) return;
  await writeSlot("good", next);
  await dropSlot("next", "tried");
}
async function rejectNext(id) {
  if (idOf(await readSlot("next")) !== id) return;
  await writeSlot("bad", id);
  await dropSlot("next", "tried");
}

/* 이번에 보여 줄 화면을 고른다. next는 두 번까지 열어 보고, 그래도 '정상' 확인이 없으면 버린다. */
async function pickShell(event) {
  const [next, good] = await Promise.all([readSlot("next"), readSlot("good")]);
  if (isShell(next)) {
    const id = idOf(next), [tid, n] = ((await readSlot("tried")) || "").split(":");
    const count = tid === id ? Number(n) : 0;
    if (count < 2) {
      event.waitUntil(writeSlot("tried", `${id}:${count + 1}`));
      return next;
    }
    await rejectNext(id);
  }
  return isShell(good) ? good : null;
}

async function openShell(event) {
  try {
    const html = await Promise.race([pickShell(event), new Promise((r) => setTimeout(() => r(null), 2000))]);
    if (html) return page(html);
  } catch (e) { /* 저장본을 못 읽으면 아래에서 서버에서 받는다 */ }
  try {
    return await fetch(event.request);
  } catch (e) {
    return page(`<!DOCTYPE html><html lang="ko"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>주간스케줄</title><body style="font:15px/1.6 -apple-system,sans-serif;padding:80px 24px;text-align:center"><p>지금은 앱 화면을 받을 수 없어요.<br>인터넷 연결을 확인하고 다시 열어 주세요.</p><p>적어 둔 일정은 폰에 그대로 있어요.</p><button onclick="location.reload()" style="font:inherit;padding:10px 20px">다시 시도</button></body></html>`);
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(updateShell(false).catch(() => {})); // 못 받아도 설치는 계속(다음에 열 때 다시 받는다)
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))); // 예전 방식의 캐시 정리
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate" || req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname !== ROOT && url.pathname !== ROOT + "index.html") return;
  event.respondWith(openShell(event));
  event.waitUntil(updateShell(false).catch(() => {}));
});

self.addEventListener("message", (event) => {
  const { type, id } = event.data || {};
  const reply = (v) => { if (event.ports[0]) event.ports[0].postMessage(v); };
  if (type === "boot-ok") event.waitUntil(confirmNext(id).catch(() => {}));
  else if (type === "boot-fail") event.waitUntil(rejectNext(id).catch(() => {}).then(() => reply("ok")));
  else if (type === "update") event.waitUntil(updateShell(true).then(reply, () => reply("offline")));
});
