import { ImageResponse } from "next/og";

export const size = {
  width: 32,
  height: 32,
};
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "8px",
          background: "linear-gradient(135deg, #0d9488 0%, #0284c7 100%)",
          color: "#ffffff",
          fontWeight: 800,
          fontSize: "18px",
          letterSpacing: "-0.04em",
        }}
      >
        G
      </div>
    ),
    { ...size }
  );
}
