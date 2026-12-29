import Link from "next/link";
import { Sidebar } from "@/components/sidebar";
import { getAccount } from "@/lib/data";
import { duration } from "@/lib/format";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  const quota = account.limits?.seconds_quota;
  const left = quota ? Math.max(0, quota - account.usedSeconds) : null;
  return (
    <div className="shell">
      <a className="skip" href="#isi">Langsung ke isi</a>
      <Sidebar>
        <div className="quota">
          <strong>{account.name}</strong>
          {account.limits ? `Paket ${account.limits.label}` : <Link href="/langganan">Pilih paket</Link>}
          {quota && left !== null && (
            <>
              <strong className="left">{left ? duration(left) : "0 menit"}</strong>
              tersisa dari {duration(quota)}
              <div className="bar" aria-hidden="true"><i style={{ width: `${(left / quota) * 100}%` }} /></div>
            </>
          )}
          <form action="/auth/keluar" method="post"><button className="link">Keluar</button></form>
        </div>
      </Sidebar>
      <main className="main" id="isi">{children}</main>
    </div>
  );
}
