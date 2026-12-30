import Link from "next/link";
import { addTerm, deleteTerm } from "@/app/(panel)/actions";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { LocalDate } from "@/components/local-time";
import { getAccount } from "@/lib/data";
import { voiceFor } from "@/lib/speech";
import { serverClient } from "@/lib/supabase/server";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.menu.glossary);
type Term = { id: number; term_id: string; term_en: string; created_at: string };

export default async function Page() {
  const [account, { t: ui }] = await Promise.all([getAccount(), getUi()]);
  const t = ui.glossary;
  const db = await serverClient();
  const { data, error } = await db.from("glossary_terms").select("id,term_id,term_en,created_at").order("created_at", { ascending: false }).returns<Term[]>();
  if (error) throw error;
  return (
    <>
      <div className="head"><div>
        <h1>{ui.menu.glossary}</h1>
        <p>{t.help}</p>
      </div></div>
      {account.limits?.can_glossary ? (
        <section className="split">
          <div><h2>{t.add}</h2><p>{voiceFor(account.email) === "soniox" ? t.used : t.unused}</p></div>
          <ActionForm action={addTerm} submit={t.add} resetOnSuccess>
            <div className="two">
              <Field label={t.termId} name="term_id" required maxLength={80} placeholder={t.exampleId} />
              <Field label={t.termEn} name="term_en" required maxLength={80} placeholder={t.exampleEn} />
            </div>
          </ActionForm>
        </section>
      ) : <p className="notice">{t.plan} <Link href="/langganan">{ui.seePlans}</Link></p>}
      <section className="section">
        <h2>{t.count(data.length)}</h2>
        {data.length ? (
          <table className="terms">
            <thead><tr><th>{t.id}</th><th>{t.en}</th><th>{t.added}</th><th><span className="sr">{t.action}</span></th></tr></thead>
            <tbody>
              {data.map((term) => (
                <tr key={term.id}>
                  <td lang="id">{term.term_id}</td><td lang="en">{term.term_en}</td><td><LocalDate at={term.created_at} /></td>
                  <td><form action={deleteTerm}><input type="hidden" name="id" value={term.id} /><button className="link danger" aria-label={`${t.remove} ${term.term_id}`}>{t.remove}</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">{t.empty}</p>}
      </section>
    </>
  );
}
