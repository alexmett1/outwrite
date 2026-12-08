"use client";

import { useEffect } from "react";

/** Last-resort boundary for errors in the root layout. Renders its own document and inline styles. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          background: "#fbfbfa",
          color: "#1c1c1a",
        }}
      >
        <title>Outwrite: something went wrong</title>
        <main style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 16, fontWeight: 600 }}>Outwrite couldn&rsquo;t load</h1>
          <p style={{ fontSize: 14, color: "#62625d", lineHeight: 1.5 }}>
            Your workspace data is still saved in this browser. Reload the page to try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 12,
              padding: "6px 14px",
              borderRadius: 6,
              border: 0,
              background: "#3a7556",
              color: "#fff",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
