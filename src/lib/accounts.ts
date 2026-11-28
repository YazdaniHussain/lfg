// Switch account (like Instagram): the accounts you've logged into on this
// device, so you can jump between them without typing the password again.
//
// What's saved per account: who it is (for the list) and its REFRESH TOKEN,
// the same login token the app already keeps for the current account.
// Never a password. AsyncStorage = the phone's app storage; on web it uses
// the browser's localStorage, like Supabase does for the current login.

import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Role } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

const KEY = "lfg.saved-accounts";

export type SavedAccount = {
  userId: string;
  email: string;
  name: string;
  username: string | null; // players
  role: Role;
  avatarPath: string | null;
  refreshToken: string;
};

export async function getSavedAccounts(): Promise<SavedAccount[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedAccount[]) : [];
  } catch {
    return []; // storage blocked (e.g. private browsing): just no saved accounts
  }
}

async function write(list: SavedAccount[]) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Can't save on this device: switching just won't remember accounts.
  }
}

// Add or update an account (called whenever the current login or its token changes).
export async function saveAccount(account: SavedAccount): Promise<void> {
  const list = await getSavedAccounts();
  const others = list.filter((a) => a.userId !== account.userId);
  await write([account, ...others].slice(0, 5)); // up to 5 accounts per device
}

export async function removeSavedAccount(userId: string): Promise<void> {
  await write((await getSavedAccounts()).filter((a) => a.userId !== userId));
}

// Log in as a saved account using its token. If the token no longer works
// (expired, or that account logged out elsewhere), forget it and ask for the
// password instead.
export async function switchToAccount(account: SavedAccount): Promise<void> {
  const { error } = await supabase.auth.refreshSession({ refresh_token: account.refreshToken });
  if (error) {
    await removeSavedAccount(account.userId);
    throw new Error(`Please log in to ${account.username ? `@${account.username}` : account.name} again.`);
  }
}
