import type { Session } from "@supabase/supabase-js";
import type { Href } from "expo-router";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { removeSavedAccount, saveAccount } from "@/lib/accounts";
import { supabase } from "@/lib/supabase";
import { unregisterPush } from "@/lib/push";

export type Role = "player" | "owner";

export type Profile = {
  id: string;
  role: Role;
  full_name: string;
  username: string | null; // players only
  phone: string | null; // owners only
  gender: "male" | "female" | "other" | null;
  skill_level: "casual" | "intermediate" | "competitive" | null;
  avatar_path: string | null; // in the public "media" bucket
  bio: string | null;
  is_public: boolean; // false = shown as "Private player" in Who's playing
  read_receipts: boolean; // 046: "Seen" in chats (off = neither side sees it)
  notifications_on: boolean; // 046: in-app notification banners
};

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  ready: boolean; // false only while we first read the saved login on app start
  profileLoading: boolean; // true while the logged-in user's profile is being fetched
  isGuest: boolean; // logged out but chose "browse turfs"
  browseAsGuest: () => void;
  leaveGuestMode: () => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>; // re-read the profile after editing it
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, username, phone, gender, skill_level, avatar_path, bio, is_public, read_receipts, notifications_on")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Profile | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileUserId, setProfileUserId] = useState<string | null>(null); // whose profile we hold
  const [isGuest, setIsGuest] = useState(false);

  // 1) Read the saved login once, then keep listening for log in / log out / token refresh.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoaded(true);
    });
    // Don't call other Supabase functions inside this callback (it can deadlock);
    // we only store the session and let the effect below fetch the profile.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // 2) Whenever the logged-in user changes, load their profile (role, name, ...).
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let ignore = false;
    fetchProfile(userId)
      .catch(() => null)
      .then((row) => {
        if (ignore) return;
        setProfile(row);
        setProfileUserId(userId);
      });
    return () => {
      ignore = true;
    };
  }, [userId]);

  const profileLoading = userId !== null && profileUserId !== userId;
  const currentProfile = userId !== null && profileUserId === userId ? profile : null;
  // 3) Remember this account on the device for "Switch account". Runs again
  //    whenever the login token is refreshed, so the saved token stays valid.
  const refreshToken = session?.refresh_token ?? null;
  const email = session?.user.email ?? null;
  useEffect(() => {
    if (!currentProfile || !refreshToken) return;
    void saveAccount({
      userId: currentProfile.id,
      email: email ?? "",
      name: currentProfile.full_name,
      username: currentProfile.username,
      role: currentProfile.role,
      avatarPath: currentProfile.avatar_path,
      refreshToken,
    });
  }, [currentProfile, refreshToken, email]);

  const [firstLoadDone, setFirstLoadDone] = useState(false);
  if (!firstLoadDone && sessionLoaded && !profileLoading) {
    setFirstLoadDone(true); // allowed: React re-renders straight away, no effect needed
  }

  const value: AuthContextValue = {
    session,
    profile: currentProfile,
    ready: firstLoadDone,
    profileLoading,
    isGuest,
    browseAsGuest: () => setIsGuest(true),
    leaveGuestMode: () => setIsGuest(false),
    signOut: async () => {
      setIsGuest(false);
      // This phone stops getting this account's push notifications.
      await unregisterPush().catch(() => undefined);
      // Logging out also removes this account from "Switch account" on this device.
      if (userId) await removeSavedAccount(userId);
      // "local": log out only THIS phone. (Supabase's default, "global", would
      // also log the same account out on every other phone it's open on.)
      await supabase.auth.signOut({ scope: "local" });
    },
    refreshProfile: async () => {
      if (!userId) return;
      setProfile(await fetchProfile(userId));
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

// Where each role lands after logging in.
export function homeFor(role: Role | undefined): Href {
  // "as Href": Expo's generated route types list Home as "/" or "/index"
  // depending on which tool last wrote them; both open the same screen.
  return role === "owner" ? "/my-turfs" : ("/" as Href);
}
