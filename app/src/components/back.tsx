import Link from "next/link";
import { Icon } from "./icons";
import { getUi } from "@/lib/ui/server";

/** Tujuannya tetap, bukan riwayat browser: setelah acara diakhiri, riwayatnya mengarah ke halaman yang sama lagi. */
export async function Back({ to }: { to: "events" | "transcripts" }) {
  const { t } = await getUi();
  return (
    <Link className="btn plain back" href={to === "events" ? "/dashboard" : "/transkrip"}>
      <Icon name="back" />{t.backTo(t.menu[to])}
    </Link>
  );
}
