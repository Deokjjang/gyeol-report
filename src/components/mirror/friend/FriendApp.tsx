"use client";
/** 친구 흐름(SPEC 「친구 흐름」). D3에서 채운다. */
import type { LandingData } from "../../../lib/mirror/landing";

export default function FriendApp({ data }: { data: LandingData; appPath: "/" | "/start" }) {
  return <div data-mirror-friend={data.handle} style={{ color: "#fff", padding: 24 }}>{data.name}</div>;
}
