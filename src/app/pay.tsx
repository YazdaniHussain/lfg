import { Redirect } from "expo-router";

// /pay is a page on the LFG WEBSITE (pay.web.tsx), opened by the phone app in
// its in-app browser. Inside the phone app itself there's nothing to show here.
export default function PayRedirect() {
  return <Redirect href="/" />;
}
