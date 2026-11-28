// Shared by the notifications provider, the banner and the inbox.

export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

// Icon for each kind of notification.
export const NOTIFICATION_ICONS: Record<string, string> = {
  slot_joined: "account-plus-outline",
  new_booking: "calendar-plus",
  turf_live: "check-decagram-outline",
  turf_hidden: "eye-off-outline",
  game_on: "check-circle-outline", // an individual game reached its players
  game_called_off: "calendar-remove-outline", // not enough players 3 hours before
  turf_closed: "store-remove-outline", // the owner closed the turf at your game's time
  new_tournament: "trophy-outline", // at a turf you've played
  tournament_registered: "ticket-confirmation-outline", // you're in
  tournament_registration: "account-plus-outline", // owner: someone registered
  tournament_cancelled: "trophy-broken", // refunded
  tournament_withdrawn: "account-remove-outline", // you withdrew
  tournament_withdrawal: "account-remove-outline", // owner: a team withdrew
  new_follower: "account-heart-outline", // someone followed you
  friend_game: "account-group", // someone you follow opened a game
  turf_post: "bullhorn-outline", // a turf you follow posted an update
  turf_follower: "heart-outline", // owner: someone followed your turf
};

// "now", "5m ago", "3h ago", "2d ago", then "28 Nov"
export function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d ago`;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
