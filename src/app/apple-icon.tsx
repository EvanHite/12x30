import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Same mark as icon.svg: two bars in the players' colors and the 12h line.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#12161e" }}>
        <div style={{ position: "absolute", left: 39, top: 34, width: 45, height: 112, borderRadius: 8, background: "#f0541e" }} />
        <div style={{ position: "absolute", left: 96, top: 73, width: 45, height: 73, borderRadius: 8, background: "#2b5cff" }} />
        <div style={{ position: "absolute", left: 28, top: 53, width: 124, height: 8, borderRadius: 4, background: "#ffffff" }} />
      </div>
    ),
    size,
  );
}
