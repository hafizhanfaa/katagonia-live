import Link from "next/link";
import { redirect } from "next/navigation";
import { createEvent } from "@/app/(panel)/actions";
import { Back } from "@/components/back";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { getAccount } from "@/lib/data";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.create.title);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [account, { nama }, { t }] = await Promise.all([getAccount(), searchParams, getUi()]);
  if (!account.limits) redirect("/langganan");
  const canTranslate = account.limits.can_translate;
  return (
    <>
      <Back to="events" />
      <div className="head">
        <div>
          <h1>{t.create.title}</h1>
          <p>{t.create.help}</p>
        </div>
      </div>
      <ActionForm action={createEvent} submit={t.create.submit}>
        <div className="form-grid">
        <div className="card stack">
          <Field label={t.events.name} name="title" required minLength={3} maxLength={120} placeholder={t.create.nameExample} defaultValue={typeof nama === "string" ? nama.trim().slice(0, 120) : ""} />
          <Field label={t.create.speaker} name="speaker" maxLength={80} />
          <fieldset>
            <legend>{t.create.kind}</legend>
            <div className="pills">
              {Object.entries(t.kind).map(([value, label], i) => (
                <label key={value}><input type="radio" name="kind" value={value} defaultChecked={i === 0} /><span>{label}</span></label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="card stack">
          <fieldset>
            <legend>{t.create.source}</legend>
            <div className="pills">
              {(["id", "en"] as const).map((l) => (
                <label key={l}><input type="radio" name="source" value={l} defaultChecked={account.sourceLang === l} /><span>{t.lang[l]}</span></label>
              ))}
            </div>
          </fieldset>
          <label className="check">
            <input type="checkbox" name="translate" defaultChecked={canTranslate} disabled={!canTranslate} />
            <span>
              <span className="title">{t.create.translate}</span><br />
              {t.create.translateHelp}
              {!canTranslate && <> {t.create.translatePlan} <Link href="/langganan">{t.seePlans}</Link></>}
            </span>
          </label>
        </div>
        </div>
      </ActionForm>
    </>
  );
}
