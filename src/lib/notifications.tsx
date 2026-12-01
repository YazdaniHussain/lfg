import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { NotificationBanner } from "@/components/notification-banner";
import { useAuth } from "@/lib/auth";
import type { AppNotification } from "@/lib/notification-types";
import { supabase } from "@/lib/supabase";

export type { AppNotification };

type NotificationsContextValue = {
  unreadCount: number;
  latest: AppNotification | null; // the newest one that arrived live (inbox adds it to the top)
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

const BANNER_MS = 4500;

export async function fetchNotifications(): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as AppNotification[];
}

// Wraps the app (root layout). While someone is logged in it keeps their
// unread count and listens for new notifications with Supabase Realtime.
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  // Count + whose count it is, so a logged-out user never sees an old number.
  const [counter, setCounter] = useState<{ userId: string | null; count: number }>({ userId: null, count: 0 });
  const [latest, setLatest] = useState<AppNotification | null>(null);
  const [banner, setBanner] = useState<AppNotification | null>(null);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Profile switch (Chat settings): no pop-up banners when turned off.
  const { profile } = useAuth();
  const bannersOn = useRef(true);
  useEffect(() => {
    bannersOn.current = profile?.notifications_on !== false;
  }, [profile]);

  useEffect(() => {
    if (!userId) return;

    // 1) How many unread right now (head: true = count only, no rows sent).
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
      .then(({ count }) => setCounter({ userId, count: count ?? 0 }));

    // 2) Live: every new row in notifications for ME (the read rule also
    //    makes sure Realtime only ever sends you your own).
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          const item = payload.new as AppNotification;
          setCounter((c) => ({ userId, count: (c.userId === userId ? c.count : 0) + 1 }));
          setLatest(item);
          if (!bannersOn.current) return; // still counted on the bell, just no pop-up
          setBanner(item);
          if (bannerTimer.current) clearTimeout(bannerTimer.current);
          bannerTimer.current = setTimeout(() => setBanner(null), BANNER_MS);
        }
      )
      .subscribe();

    // Logging out (or switching accounts): stop listening.
    return () => {
      supabase.removeChannel(channel);
      if (bannerTimer.current) clearTimeout(bannerTimer.current);
    };
  }, [userId]);

  const unreadCount = userId && counter.userId === userId ? counter.count : 0;

  async function markRead(id: string) {
    const { data, error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .is("read_at", null) // already read: nothing changes, count stays right
      .select("id");
    if (error) throw new Error(error.message);
    if ((data ?? []).length > 0) {
      setCounter((c) => ({ ...c, count: Math.max(0, c.count - 1) }));
    }
  }

  async function markAllRead() {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    if (error) throw new Error(error.message);
    setCounter((c) => ({ ...c, count: 0 }));
  }

  return (
    <NotificationsContext.Provider value={{ unreadCount, latest, markRead, markAllRead }}>
      {children}
      <NotificationBanner
        notification={banner}
        onOpen={(item) => {
          setBanner(null);
          markRead(item.id).catch(() => {});
        }}
        onDismiss={() => setBanner(null)}
      />
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications must be used inside <NotificationsProvider>");
  return value;
}

