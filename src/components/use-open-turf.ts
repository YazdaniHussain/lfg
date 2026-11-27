import { router } from "expo-router";
import { useRef } from "react";
import type { HostInstance } from "react-native";

import { useZoomTransition } from "@/components/zoom-transition";
import { SPORT_ICONS } from "@/constants/sports";
import type { Sport } from "@/lib/turfs";

// Opens a turf page with the "sport icon grows into the page" transition.
// Put `iconRef` on the View around the sport icon; call `openTurf()` on press.
export function useOpenTurf(turf: { id: string; sports: Sport[] }) {
  const { zoomFrom } = useZoomTransition();
  const iconRef = useRef<HostInstance>(null);

  function openTurf() {
    const navigate = () => router.push({ pathname: "/turf/[id]", params: { id: turf.id } });
    const iconView = iconRef.current;
    if (!iconView) {
      navigate();
      return;
    }
    // Find where the icon is on screen right now, then grow it from there.
    iconView.measureInWindow((x, y, width, height) => {
      zoomFrom(
        { x: x + width / 2, y: y + height / 2, size: width, icon: SPORT_ICONS[turf.sports[0]] },
        navigate
      );
    });
  }

  return { iconRef, openTurf };
}
