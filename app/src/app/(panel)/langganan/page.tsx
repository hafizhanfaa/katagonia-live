import { activateTestPlan } from "@/app/(panel)/actions";
import { getAccount } from "@/lib/data";
import { duration } from "@/lib/format";
import type { PlanCode } from "@/lib/types";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.menu.plan);

const PLANS: PlanCode[] = ["per_acara", "starter", "pro", "enterprise"];

export default async function Page() {
  const [account, { lang, t: ui }] = await Promise.all([getAccount(), getUi()]);
  const t = ui.plan;
  const testing = process.env.ALLOW_TEST_PLANS === "1";
  const limits = account.limits;
  const quota = limits?.seconds_quota ?? null;
  const left = quota === null ? null : Math.max(0, quota - account.usedSeconds);
  return (
    <>
      <div className="head"><div><h1>{ui.menu.plan}</h1><p>{t.help}</p></div></div>
      {limits ? (
        <section className="split">
          <div>
            <h2>{ui.menu.planName(t.list[limits.plan].name)}</h2>
            <p>{t.overQuota}</p>
          </div>
          <div>
            {quota !== null && left !== null && (
              <>
                <p className="left">{duration(left, lang)}</p>
                <p>{ui.menu.leftOf(duration(quota, lang))}{account.plan === "per_acara" ? "" : t.thisMonth}</p>
                <div className={`bar light${left < quota * 0.2 ? " low" : ""}`} aria-hidden="true"><i style={{ width: `${(left / quota) * 100}%` }} /></div>
              </>
            )}
            {limits.max_events !== null && <p>{t.eventsLeft(Math.max(0, limits.max_events - account.usedEvents), limits.max_events)}</p>}
          </div>
        </section>
      ) : <p className="empty">{t.none}</p>}
      <section className="section">
        <h2>{t.options}</h2>
        <p className={testing ? "notice warn" : "notice"} style={{ marginBottom: 14 }}>
          {testing ? t.testing : t.closed}
        </p>
        <div className="plans">
          {PLANS.map((code) => ({ code, ...t.list[code] })).map((p) => (
            <div key={p.code} className={`card plan${account.plan === p.code ? " on" : ""}`}>
              <h3>{p.name}</h3>
              <p className="price">{p.price} <small>{p.per}</small></p>
              <ul>{p.items.map((item) => <li key={item}>{item}</li>)}</ul>
              {account.plan === p.code && p.code !== "per_acara"
                ? <p className="title">{t.current}</p>
                : testing && p.code !== "enterprise" && (
                    <form action={activateTestPlan}><input type="hidden" name="plan" value={p.code} /><button className="btn plain wide">{t.tryPlan(p.name)}</button></form>
                  )}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
