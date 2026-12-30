import Link from "next/link";
import { ReportProblem } from "@/components/report-problem";
import { Sidebar } from "@/components/sidebar";
import { getAccount, isAdmin } from "@/lib/data";
import { UiProvider } from "@/components/ui-text";
import { duration } from "@/lib/format";
import { voiceFor } from "@/lib/speech";
import { getUi } from "@/lib/ui/server";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const [account, admin, { lang, chosen, t }] = await Promise.all([getAccount(), isAdmin(), getUi()]);
  const quota = account.limits?.seconds_quota;
  const left = quota ? Math.max(0, quota - account.usedSeconds) : null;
  return (
    <UiProvider lang={lang} chosen={chosen}>
    <div className="shell" lang={lang}>
      <a className="skip" href="#isi">{t.menu.skip}</a>
      <Sidebar admin={admin}>
        <div className="quota">
          <strong>{account.name}</strong>
          {admin ? t.menu.admin : account.limits ? t.menu.planName(t.plan.list[account.limits.plan].name) : <Link href="/langganan">{t.menu.choosePlan}</Link>}
          {!admin && quota && left !== null && (
            <>
              <strong className="left">{duration(left, lang)}</strong>
              {t.menu.leftOf(duration(quota, lang))}
              <div className="bar" aria-hidden="true"><i style={{ width: `${(left / quota) * 100}%` }} /></div>
            </>
          )}
          {!admin && <ReportProblem voice={voiceFor(account.email)} />}
          <form action="/auth/keluar" method="post"><button className="link">{t.menu.logout}</button></form>
        </div>
      </Sidebar>
      <main className="main" id="isi">{children}</main>
    </div>
    </UiProvider>
  );
}
