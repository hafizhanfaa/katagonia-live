import Link from "next/link";
import { saveLanguage, saveProfile } from "@/app/(panel)/actions";
import { ActionForm } from "@/components/action-form";
import { DeleteAccount } from "@/components/delete-account";
import { Field } from "@/components/field";
import { Select } from "@/components/select";
import { getAccount, isAdmin } from "@/lib/data";
import { UI_LANGS } from "@/lib/ui";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.menu.settings);

export default async function Page() {
  const [account, admin, { lang, t: ui }] = await Promise.all([getAccount(), isAdmin(), getUi()]);
  const t = ui.settings;
  return (
    <>
      <div className="head"><div><h1>{ui.menu.settings}</h1><p>{t.signedIn(account.email)}</p></div></div>
      <section className="split">
        <div><h2>{t.profile}</h2><p>{admin ? t.profileHelpAdmin : t.profileHelp}</p></div>
        <div className="card">
          <ActionForm action={saveProfile} submit={t.save}>
            <div className={admin ? undefined : "two"}>
              <Field label={t.name} name="name" required minLength={2} maxLength={60} defaultValue={account.name} autoComplete="name" />
              {admin ? <input type="hidden" name="source" value={account.sourceLang} /> : <Select label={t.source} name="source" defaultValue={account.sourceLang} options={(["id", "en"] as const).map((value) => ({ value, label: ui.lang[value] }))} />}
            </div>
          </ActionForm>
        </div>
      </section>
      <section className="split">
        <div><h2>{t.appLang}</h2><p>{t.appLangHelp}</p></div>
        <div className="card">
          <ActionForm action={saveLanguage} submit={t.saveLang}>
            <Select label={t.language} name="ui" defaultValue={lang} options={UI_LANGS} />
          </ActionForm>
        </div>
      </section>
      <section className="split">
        <div><h2>{t.password}</h2><p>{t.passwordHelp}</p></div>
        <div><Link className="btn plain" href="/ganti-sandi">{t.changePassword}</Link></div>
      </section>
      {!admin && (
        <section className="split">
          <div><h2>{t.remove}</h2><p>{t.removeHelp}</p></div>
          <div><DeleteAccount /></div>
        </section>
      )}
    </>
  );
}
