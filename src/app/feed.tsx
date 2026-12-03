import { Stack, useLocalSearchParams } from "expo-router";

import { FeedView } from "@/components/feed/feed-view";

// The feed as a full screen: ?turf=<id>&name=... = every post tagged with
// that turf (turf page "See all"); without it, your feed (owners, ☰ -> Feed).
export default function FeedScreen() {
  const { turf, name } = useLocalSearchParams<{ turf?: string; name?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: turf ? (name ?? "Posts here") : "Feed" }} />
      <FeedView turf={turf} name={name} />
    </>
  );
}
