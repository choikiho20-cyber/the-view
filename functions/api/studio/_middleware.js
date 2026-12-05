// /api/studio/* 문지기 — 로그인·로그아웃 말고는 전부 로그인 필요. 바꾸는 요청은 x-studio 머리글까지 확인(다른 사이트가 몰래 보내는 요청 막기)
import { isAuthed, fail, Friendly } from "../../../lib/studio.js";

export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname;
  if (request.method !== "GET" && request.headers.get("x-studio") !== "1") return fail("잘못된 요청입니다.", 403);
  if (!["/api/studio/login", "/api/studio/logout"].includes(path) && !(await isAuthed(request, env))) {
    return fail("다시 로그인해 주세요.", 401);
  }
  try {
    return await next();
  } catch (e) {
    if (e instanceof Friendly) return fail(e.message, 400);
    console.error(e);
    return fail("문제가 생겼습니다. 잠시 뒤 다시 눌러 주세요.", 500);
  }
}
