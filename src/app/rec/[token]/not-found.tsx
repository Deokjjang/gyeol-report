import { mirrorMainPath } from "../../../lib/mirror/gate";
import { MirrorNotFound } from "../../../components/mirror/NotFound";

/** 없는 · 틀린 꼴 · 탈퇴한 주인의 기록 링크(/rec/토큰): /@아이디 404와 같은 막다른 화면(문구 · 버튼 · 2027 배너 — MAIN-05.1 [4]). */
export default function NotFound() {
  return <MirrorNotFound appPath={mirrorMainPath()} />;
}
