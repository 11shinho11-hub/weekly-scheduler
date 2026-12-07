/* 주간스케줄 — 서비스 워커 정리용.
   2026-12-08: 캐시 저장 기능을 없애기로 하면서, 이전 버전이 등록해 둔
   서비스 워커가 남아 있는 기기에서도 캐시를 모두 지우고 스스로 등록을 해제한다.
   새로 설치되는 기기에서는 아무도 이 파일을 등록하지 않는다. */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (e) {
        /* 캐시를 못 지워도 등록 해제는 진행한다 */
      }
      try {
        await self.registration.unregister();
      } catch (e) {
        /* 이미 해제되었으면 그대로 둔다 */
      }
    })()
  );
});

/* 캐시를 쓰지 않는다. 모든 요청은 브라우저가 평소처럼 네트워크로 보낸다. */
self.addEventListener("fetch", () => {});
