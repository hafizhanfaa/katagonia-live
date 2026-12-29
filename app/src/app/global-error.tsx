"use client";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "20vh 24px", color: "#283272" }}>
        <title>Ada gangguan | Katagonia Live</title>
        <h1>Ada gangguan di server</h1>
        <p>Maaf, halaman ini belum bisa dibuka.</p>
        <button onClick={() => retry()} style={{ padding: "12px 24px", font: "inherit" }}>Coba lagi</button>
      </body>
    </html>
  );
}
