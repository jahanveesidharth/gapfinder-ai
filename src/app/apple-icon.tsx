import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "40px",
          background: "linear-gradient(135deg, #070c12 0%, #0d9488 55%, #0284c7 100%)",
          color: "#ffffff",
        }}
      >
        <div
          style={{
            fontSize: "78px",
            fontWeight: 800,
            letterSpacing: "-0.04em",
            lineHeight: 1,
          }}
        >
          GF
        </div>
        <div
          style={{
            marginTop: "6px",
            fontSize: "18px",
            fontWeight: 700,
            color: "#99f6e4",
            letterSpacing: "0.08em",
          }}
        >
          AI
        </div>
      </div>
    ),
    { ...size }
  );
}
