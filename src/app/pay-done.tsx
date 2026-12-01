import { Redirect } from "expo-router";

// /pay-done is a page on the LFG WEBSITE (pay-done.web.tsx). In the phone app
// there's nothing to show here.
export default function PayDoneRedirect() {
  return <Redirect href="/" />;
}
