import { ImageResponse } from "next/og";

export const alt = "GapFinder AI — Clinical Diagnostic Study Engine";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background: "linear-gradient(135deg, #070c12 0%, #0d1b24 55%, #0b2930 100%)",
          color: "#f1f5f9",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #2dd4bf 0%, #38bdf8 100%)",
              color: "#06131c",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              fontWeight: 800,
            }}
          >
            GF
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "26px", fontWeight: 700, color: "#ffffff" }}>
              GapFinder AI
            </span>
            <span style={{ fontSize: "16px", color: "#5eead4" }}>
              Diagnostic Study Engine
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            Test. Pinpoint Gaps. Prescribe Your Revision Plan.
          </div>
          <div style={{ fontSize: "24px", lineHeight: 1.4, color: "#94a3b8" }}>
            Citation-backed quizzes, exam-weighted topic mastery, active recall flashcards, and dynamic study schedules grounded strictly in your material.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              padding: "10px 20px",
              borderRadius: "999px",
              background: "rgba(45, 212, 191, 0.14)",
              border: "1px solid rgba(45, 212, 191, 0.4)",
              color: "#5eead4",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            100% Source-Cited AI
          </div>
          <div
            style={{
              padding: "10px 20px",
              borderRadius: "999px",
              background: "rgba(56, 189, 248, 0.14)",
              border: "1px solid rgba(56, 189, 248, 0.4)",
              color: "#7dd3fc",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            Exam-Weighted Mastery
          </div>
          <div
            style={{
              padding: "10px 20px",
              borderRadius: "999px",
              background: "rgba(167, 139, 250, 0.14)",
              border: "1px solid rgba(167, 139, 250, 0.4)",
              color: "#c4b5fd",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            Dynamic Plan Diffs
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
