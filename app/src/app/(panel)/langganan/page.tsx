import { activateTestPlan } from "@/app/(panel)/actions";
import { getAccount } from "@/lib/data";
import { duration } from "@/lib/format";
import type { PlanCode } from "@/lib/types";

export const metadata = { title: "Langganan" };

const PLANS: { code: PlanCode; name: string; price: string; per: string; items: string[] }[] = [
  { code: "per_acara", name: "Per acara", price: "Rp 499.000", per: "sekali bayar", items: ["1 acara, sampai 4 jam", "500 penonton di ponsel", "Terjemahan 1 bahasa", "Teks untuk video siaran", "Glosarium", "Ringkasan AI (segera hadir)"] },
  { code: "starter", name: "Starter", price: "Rp 299.000", per: "per bulan", items: ["3 jam per bulan", "100 penonton per acara", "Teks langsung satu bahasa", "QR dan layar LED", "Unduh transkrip"] },
  { code: "pro", name: "Pro", price: "Rp 899.000", per: "per bulan", items: ["10 jam per bulan", "1.000 penonton per acara", "Terjemahan 1 bahasa", "Teks untuk video siaran", "Glosarium", "Ringkasan AI (segera hadir)"] },
  { code: "enterprise", name: "Enterprise", price: "Sesuai kontrak", per: "", items: ["Jam dan penonton sesuai kebutuhan", "Bisa beberapa bahasa", "Anggota tim"] },
];

export default async function Page() {
  const account = await getAccount();
  const testing = process.env.ALLOW_TEST_PLANS === "1";
  const limits = account.limits;
  const quota = limits?.seconds_quota ?? null;
  const left = quota === null ? null : Math.max(0, quota - account.usedSeconds);
  return (
    <>
      <div className="head"><div><h1>Langganan</h1><p>Paket dan sisa jatah Anda.</p></div></div>
      {limits ? (
        <section className="split">
          <div>
            <h2>Paket {limits.label}</h2>
            <p>Kalau jatah habis di tengah acara, teks tetap berjalan sampai acara selesai.</p>
          </div>
          <div>
            {quota !== null && left !== null && (
              <>
                <p className="left">{left ? duration(left) : "0 menit"}</p>
                <p>tersisa dari {duration(quota)}{account.plan === "per_acara" ? "" : " bulan ini"}</p>
                <div className={`bar light${left < quota * 0.2 ? " low" : ""}`} aria-hidden="true"><i style={{ width: `${(left / quota) * 100}%` }} /></div>
              </>
            )}
            {limits.max_events !== null && <p>{Math.max(0, limits.max_events - account.usedEvents)} dari {limits.max_events} acara belum dipakai.</p>}
          </div>
        </section>
      ) : <p className="empty">Anda belum punya paket. Pilih salah satu di bawah.</p>}
      <section className="section">
        <h2>Pilihan paket</h2>
        <p className={testing ? "notice warn" : "notice"} style={{ marginBottom: 14 }}>
          {testing ? "Mode uji: paket langsung aktif tanpa pembayaran." : "Pembayaran belum dibuka. Paket belum bisa dibeli."}
        </p>
        <div className="plans">
          {PLANS.map((p) => (
            <div key={p.code} className={`card plan${account.plan === p.code ? " on" : ""}`}>
              <h3>{p.name}</h3>
              <p className="price">{p.price} <small>{p.per}</small></p>
              <ul>{p.items.map((item) => <li key={item}>{item}</li>)}</ul>
              {account.plan === p.code && p.code !== "per_acara"
                ? <p className="title">Paket Anda sekarang</p>
                : testing && p.code !== "enterprise" && (
                    <form action={activateTestPlan}><input type="hidden" name="plan" value={p.code} /><button className="btn plain wide">Coba paket {p.name}</button></form>
                  )}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
