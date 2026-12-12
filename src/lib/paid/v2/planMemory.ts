/**
 * PKG-1 03 §9 — 10장 올해 계획 「해 볼 것」 체크를 이 기기에 남긴다(localStorage · 책마다 열쇠).
 *  JS 조각 없이 책 HTML 안 짧은 인라인 스크립트로 한다(신년 · 종합이 한 주소를 나눠 쓰는 /dev/book-v2에서 종합 책 JS를 늘리지 않게 — 종합 여유 0.7KB).
 *  - 열 때: 저장된 id의 칸을 체크한다. 바꿀 때: 문서에 건 change 하나로 체크된 id를 모두 적는다(React가 칸을 다시 그려도 듣기는 남는다).
 *  - localStorage를 못 쓰면(사생활 모드 · 막힘) try/catch로 넘어가고 체크만 된다(저장 없음).
 *  React 19는 hydration 때 사용자가 바꾼 checked를 그대로 둔다(hydrateInput — isHydrating ? element.checked).
 */
export const PLAN_TIP_ATTR = "data-plan-tip";
/** 책마다 열쇠(책 id). */
export const planKey = (bookId: string): string => `gyeol:book-plan:${bookId}`;

/** 인라인 스크립트 본문 — 열쇠는 JSON 글자로(</script> 깨짐을 막으려고 「<」는 유니코드 탈출 글자로 바꾼다). */
export function planMemoryScript(bookId: string): string {
  const k = JSON.stringify(planKey(bookId)).replace(/</g, "\\u003c");
  const q = `"[${PLAN_TIP_ATTR}]"`;
  return `(function(k){var ls=null,on=[];try{ls=window.localStorage;on=JSON.parse(ls.getItem(k)||"[]")}catch(e){}if(!Array.isArray(on))on=[];`
    + `document.querySelectorAll(${q}).forEach(function(c){if(on.indexOf(c.getAttribute("${PLAN_TIP_ATTR}"))>=0)c.checked=true});`
    + `document.addEventListener("change",function(e){var t=e.target;if(!ls||!t||!t.matches||!t.matches(${q}))return;try{var on=[];document.querySelectorAll(${q}).forEach(function(c){if(c.checked)on.push(c.getAttribute("${PLAN_TIP_ATTR}"))});ls.setItem(k,JSON.stringify(on))}catch(e){}})})(${k})`;
}
