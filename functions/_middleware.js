// www.theviewpension.co.kr 로 들어오면 맨주소로 301 (같은 페이지가 두 주소로 열리면 구글이 「대체 페이지」로 본다, 12/26).
// Pages _redirects 는 도메인 단위 넘기기를 못 해서 여기서 한다.
// ponytail: 사진(/images/*)을 뺀 모든 요청이 함수를 한 번 거친다(static/_routes.json) — 하루 10만 건을 넘으면 Cloudflare Redirect Rules 로 옮길 것.
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname === "www.theviewpension.co.kr") {
    url.hostname = "theviewpension.co.kr";
    return Response.redirect(url.toString(), 301);
  }
  return next();
}
