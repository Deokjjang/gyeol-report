import { mirrorMainPath } from "../../../lib/mirror/gate";
import { MirrorNotFound } from "../../../components/mirror/NotFound";

/** 없는 · 탈퇴한 아이디(/@아이디): v2 모양의 404(문구 한 줄 + 할 일 버튼 하나). */
export default function NotFound() {
  return <MirrorNotFound appPath={mirrorMainPath()} />;
}
