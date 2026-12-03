import { Redirect } from "expo-router";

// Old link (notifications, shared messages): My games now lives in the Games tab.
export default function MyGamesRedirect() {
  return <Redirect href="/games" />;
}
