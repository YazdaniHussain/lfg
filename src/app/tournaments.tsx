import { Redirect } from "expo-router";

// Old link: Tournaments now live in the Games tab.
export default function TournamentsRedirect() {
  return <Redirect href={{ pathname: "/games", params: { view: "tournaments" } }} />;
}
