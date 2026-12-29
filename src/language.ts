// Only application text uses the selected language. Job data is never translated.
export type Language = 'zh' | 'en'
let language: Language = 'zh'

export function getLanguage(): Language {
  return language
}

export function setLanguage(value: Language) {
  language = value
}

export function tr(zh: string, en: string) {
  return language === 'en' ? en : zh
}
