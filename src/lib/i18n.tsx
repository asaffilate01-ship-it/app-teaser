import { useSyncExternalStore } from "react";
import { isSupportedLanguage } from "./language-preference";
import { languages, langOrder } from "./content";
import { I18nContext, changeLanguage, usePublicLanguage, useI18n } from "./i18n-state";

function subscribeHydration() {
  return () => undefined;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const lang = usePublicLanguage();

  return (
    <I18nContext.Provider value={{ lang, setLang: changeLanguage, t: languages[lang] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function LanguageSelect({ className = "" }: { className?: string }) {
  const { lang, setLang } = useI18n();
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  return (
    <select
      value={lang}
      disabled={!hydrated}
      onChange={(event) => {
        if (isSupportedLanguage(event.target.value)) setLang(event.target.value);
      }}
      aria-label="Language"
      className={`min-h-11 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 ${className}`}
    >
      {langOrder.map((l) => (
        <option key={l} value={l}>
          {languages[l].langName}
        </option>
      ))}
    </select>
  );
}
