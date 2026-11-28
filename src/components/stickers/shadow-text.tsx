import { Text as SvgText } from "react-native-svg";

import { STICKER_FONT } from "@/components/stickers/sticker-font";
type Props = {
  x: number;
  y: number;
  size: number;
  weight: "500" | "700" | "800" | "900";
  fill: string;
  children: string;
  spacing?: number;
  anchor?: "start" | "middle" | "end";
};

// SVG text that stays readable on ANY photo: a soft dark copy underneath,
// then the real text on top (like a drop shadow).
export function ShadowText({ x, y, size, weight, fill, children, spacing = 0, anchor = "start" }: Props) {
  return (
    <>
      <SvgText fontFamily={STICKER_FONT} x={x + 3} y={y + 4} fill="#000000" fillOpacity={0.55} fontSize={size} fontWeight={weight} letterSpacing={spacing} textAnchor={anchor}>
        {children}
      </SvgText>
      <SvgText fontFamily={STICKER_FONT} x={x} y={y} fill={fill} fontSize={size} fontWeight={weight} letterSpacing={spacing} textAnchor={anchor}>
        {children}
      </SvgText>
    </>
  );
}
