import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";

import { HeaderActions } from "@/components/header-actions";
import { colors, fontSize } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { useChat } from "@/lib/chat";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

function tabIcon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    // The tab bar always passes a real colour string here.
    return <MaterialCommunityIcons name={name} size={size} color={color as string} />;
  };
}

export default function TabsLayout() {
  const { profile } = useAuth();
  const isOwner = profile?.role === "owner"; // guests and players get player tabs
  const { unreadChats, requests } = useChat();
  const chatBadge = unreadChats + requests > 0 ? unreadChats + requests : undefined;
  const chatsTab = {
    title: "Chats",
    tabBarIcon: tabIcon("message-text-outline"),
    tabBarBadge: chatBadge,
    tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent, fontWeight: "900" as const },
  };

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerRight: () => <HeaderActions showSearch={!isOwner} />,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        sceneStyle: { backgroundColor: colors.background },
        animation: "shift", // switching tabs slides the screens slightly sideways
      }}
    >
      {/* Player tabs */}
      <Tabs.Protected guard={!isOwner}>
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
            headerTitle: "LFG",
            headerTitleStyle: { color: colors.accent, fontWeight: "900", fontSize: fontSize.xxl },
            tabBarIcon: tabIcon("home-variant"),
          }}
        />
        <Tabs.Screen
          name="tournaments"
          options={{ title: "Tournaments", tabBarIcon: tabIcon("trophy-outline") }}
        />
        <Tabs.Screen name="chats" options={chatsTab} />
        <Tabs.Screen
          name="my-games"
          options={{ title: "My games", tabBarIcon: tabIcon("calendar-check-outline") }}
        />
      </Tabs.Protected>

      {/* Owner tabs */}
      <Tabs.Protected guard={isOwner}>
        <Tabs.Screen
          name="my-turfs"
          options={{ title: "My turfs", tabBarIcon: tabIcon("soccer-field") }}
        />
        <Tabs.Screen
          name="bookings"
          options={{ title: "Bookings", tabBarIcon: tabIcon("clipboard-list-outline") }}
        />
        <Tabs.Screen name="owner-chats" options={chatsTab} />
        <Tabs.Screen
          name="insights"
          options={{ title: "Insights", tabBarIcon: tabIcon("chart-bar") }}
        />
      </Tabs.Protected>

      {/* Both roles */}
      <Tabs.Screen
        name="profile"
        options={{ title: "Profile", tabBarIcon: tabIcon("account-circle-outline") }}
      />
    </Tabs>
  );
}
