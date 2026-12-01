import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { PeoplePicker } from "@/components/chat/people-picker";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import type { ChatHeader } from "@/lib/chat";
import {
  addGroupMembers,
  fetchMembers,
  groupInviteCode,
  inviteLink,
  leaveGroup,
  removeGroupMember,
  setGroupAdmin,
  setGroupPermissions,
  updateGroup,
  useLiveMembers,
  type Member,
} from "@/lib/groups";
import { buzzSuccess } from "@/lib/haptics";
import { uploadGroupPhoto } from "@/lib/groups";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

type Props = {
  conversationId: string;
  header: ChatHeader;
  me: string;
  onChanged: () => void; // reload the header
};

// The group part of the details page: edit info, members (admins can make
// admins and remove people), add people, invite link, permissions, leave.
export function GroupInfo({ conversationId, header, me, onChanged }: Props) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(header.title);
  const [description, setDescription] = useState(header.group_description ?? "");
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const admin = header.i_am_admin;
  const canEdit = admin || !header.only_admins_edit;

  const load = useCallback(() => {
    fetchMembers(conversationId)
      .then(setMembers)
      .catch(() => setMembers([]));
  }, [conversationId]);
  useEffect(load, [load]);
  useLiveMembers(conversationId, load);

  async function run(key: string, action: () => Promise<void>, done?: string) {
    setBusy(key);
    setError(null);
    setNote(null);
    try {
      await action();
      buzzSuccess();
      if (done) setNote(done);
      onChanged();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function changePhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (r.canceled) return;
    run("photo", async () => {
      const path = await uploadGroupPhoto(me, r.assets[0].uri);
      await updateGroup(conversationId, { avatarPath: path });
    });
  }

  async function shareInvite(reset: boolean) {
    run("invite", async () => {
      const c = await groupInviteCode(conversationId, reset);
      setCode(c);
      if (reset) setNote("New link made. The old link doesn't work any more.");
    });
  }

  return (
    <View style={styles.wrap}>
      {/* About */}
      {editing ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.gap}>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={60}
            placeholder="Group name"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, noFocusRing]}
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            maxLength={500}
            multiline
            placeholder="Description"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.multi, noFocusRing]}
          />
          <View style={styles.row}>
            <Button
              label="Save"
              busy={busy === "info"}
              onPress={() =>
                run("info", async () => {
                  await updateGroup(conversationId, { name, description });
                  setEditing(false);
                })
              }
            />
            <Ghost label="Cancel" onPress={() => setEditing(false)} />
          </View>
        </Animated.View>
      ) : (
        <View style={styles.gap}>
          <Text style={styles.description}>{header.group_description || "No description yet."}</Text>
          {canEdit ? (
            <View style={styles.row}>
              <Ghost label="Edit name & description" onPress={() => setEditing(true)} />
              <Ghost label={busy === "photo" ? "Uploading..." : "Change photo"} onPress={changePhoto} />
            </View>
          ) : null}
        </View>
      )}

      {/* Members */}
      <Text style={styles.heading}>{header.member_count} members</Text>
      {admin ? (
        adding ? (
          <Animated.View entering={FadeIn.duration(150)} style={styles.gap}>
            <PeoplePicker picked={picked} onChange={setPicked} exclude={(members ?? []).map((m) => m.username ?? "").filter(Boolean)} />
            <View style={styles.row}>
              <Button
                label={`Add ${picked.length || ""}`.trim()}
                busy={busy === "add"}
                onPress={() =>
                  run("add", async () => {
                    await addGroupMembers(conversationId, picked);
                    setPicked([]);
                    setAdding(false);
                  })
                }
              />
              <Ghost label="Cancel" onPress={() => setAdding(false)} />
            </View>
          </Animated.View>
        ) : (
          <Action icon="account-plus-outline" label="Add members" onPress={() => setAdding(true)} />
        )
      ) : null}
      {admin ? <Action icon="link-variant" label="Invite link" onPress={() => shareInvite(false)} /> : null}
      {code ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.invite}>
          <Text style={styles.link} selectable numberOfLines={2}>
            {inviteLink(code)}
          </Text>
          <View style={styles.row}>
            <Ghost label="Copy" onPress={() => Clipboard.setStringAsync(inviteLink(code)).then(() => setNote("Link copied."))} />
            <Ghost
              label="WhatsApp"
              onPress={() => {
                const url = `https://wa.me/?text=${encodeURIComponent(`Join my LFG group "${header.title}": ${inviteLink(code)}`)}`;
                if (Platform.OS === "web") window.open(url, "_blank", "noopener");
                else Linking.openURL(url);
              }}
            />
            <Ghost label="Reset link" danger onPress={() => shareInvite(true)} />
          </View>
        </Animated.View>
      ) : null}

      {!members ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        members.map((m) => (
          <Animated.View key={m.user_id} layout={LinearTransition.duration(200)} style={styles.member}>
            <Avatar path={m.avatar_path} name={m.label.replace(/^@/, "")} size={40} />
            <Pressable
              style={styles.flex1}
              onPress={() => m.username && m.user_id !== me && router.push({ pathname: "/u/[username]", params: { username: m.username } })}
            >
              <Text style={styles.memberName} numberOfLines={1}>
                {m.user_id === me ? "You" : m.label}
              </Text>
              {m.role === "admin" ? <Text style={styles.adminTag}>Group admin</Text> : null}
            </Pressable>
            {admin && m.user_id !== me ? (
              <View style={styles.row}>
                <Small
                  label={m.role === "admin" ? "Dismiss admin" : "Make admin"}
                  busy={busy === `admin-${m.user_id}`}
                  onPress={() => run(`admin-${m.user_id}`, () => setGroupAdmin(conversationId, m.user_id, m.role !== "admin"))}
                />
                <Small
                  label="Remove"
                  danger
                  busy={busy === `rm-${m.user_id}`}
                  onPress={() => run(`rm-${m.user_id}`, () => removeGroupMember(conversationId, m.user_id))}
                />
              </View>
            ) : null}
          </Animated.View>
        ))
      )}

      {/* Permissions (admins) */}
      {admin ? (
        <View style={styles.gap}>
          <Text style={styles.heading}>Group settings</Text>
          <Toggle
            label="Only admins can send messages"
            value={header.only_admins_message}
            onChange={(v) => run("perm", () => setGroupPermissions(conversationId, { onlyAdminsMessage: v }))}
          />
          <Toggle
            label="Only admins can edit group info, background and disappearing messages"
            value={header.only_admins_edit}
            onChange={(v) => run("perm", () => setGroupPermissions(conversationId, { onlyAdminsEdit: v }))}
          />
        </View>
      ) : null}

      {note ? <Text style={styles.note}>{note}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Action
        icon="exit-run"
        label={busy === "leave" ? "Leaving..." : "Leave group"}
        danger
        onPress={() =>
          run("leave", async () => {
            await leaveGroup(conversationId);
            router.dismissAll();
            router.replace("/chats");
          })
        }
      />
    </View>
  );
}

function Action({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <MaterialCommunityIcons name={icon} size={22} color={danger ? colors.danger : colors.accent} />
      <Text style={[styles.actionText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

function Button({ label, onPress, busy }: { label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={busy} style={styles.button}>
      {busy ? <ActivityIndicator color={colors.onAccent} size="small" /> : <Text style={styles.buttonText}>{label}</Text>}
    </Pressable>
  );
}

function Ghost({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.ghost}>
      <Text style={[styles.ghostText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

function Small({ label, onPress, danger, busy }: { label: string; onPress: () => void; danger?: boolean; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={busy} style={styles.small}>
      {busy ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : (
        <Text style={[styles.smallText, danger && styles.dangerText]}>{label}</Text>
      )}
    </Pressable>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <Text style={[styles.toggleText, styles.flex1]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: colors.border, true: colors.accent }} thumbColor={colors.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  gap: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  flex1: {
    flex: 1,
  },
  description: {
    color: colors.text,
    fontSize: fontSize.md,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
    marginTop: spacing.sm,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  multi: {
    minHeight: 64,
    textAlignVertical: "top",
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: {
    opacity: 0.6,
  },
  actionText: {
    color: colors.accent,
    fontWeight: "800",
    fontSize: fontSize.md,
  },
  dangerText: {
    color: colors.danger,
  },
  invite: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  link: {
    color: colors.text,
    fontSize: 12,
  },
  member: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 4,
  },
  memberName: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.md,
  },
  adminTag: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "800",
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
  },
  buttonText: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  ghost: {
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  ghostText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 12,
  },
  small: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  smallText: {
    color: colors.accent,
    fontWeight: "800",
    fontSize: 11,
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  toggleText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  note: {
    color: colors.accent,
    fontWeight: "700",
  },
  error: {
    color: colors.danger,
  },
});
