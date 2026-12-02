/**
 * The languages and countries a parent can pick for YouTube Kids (Kids
 * parent settings). YouTube Kids picks its videos, and names its categories,
 * by them. Unset, the gateway's apply: English, and the country YouTube sees
 * the server in.
 */
export const KIDS_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "nl", name: "Nederlands" },
  { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
  { code: "it", name: "Italiano" },
  { code: "pt", name: "Português" },
  { code: "pl", name: "Polski" },
  { code: "sv", name: "Svenska" },
  { code: "da", name: "Dansk" },
  { code: "nb", name: "Norsk" },
  { code: "fi", name: "Suomi" },
  { code: "tr", name: "Türkçe" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
] as const;

export const KIDS_COUNTRIES = [
  { code: "NL", name: "Netherlands" },
  { code: "BE", name: "Belgium" },
  { code: "DE", name: "Germany" },
  { code: "AT", name: "Austria" },
  { code: "CH", name: "Switzerland" },
  { code: "FR", name: "France" },
  { code: "GB", name: "United Kingdom" },
  { code: "IE", name: "Ireland" },
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "NZ", name: "New Zealand" },
  { code: "ES", name: "Spain" },
  { code: "IT", name: "Italy" },
  { code: "PT", name: "Portugal" },
  { code: "PL", name: "Poland" },
  { code: "SE", name: "Sweden" },
  { code: "NO", name: "Norway" },
  { code: "DK", name: "Denmark" },
  { code: "FI", name: "Finland" },
] as const;

export type KidsLanguage = (typeof KIDS_LANGUAGES)[number]["code"];
export type KidsCountry = (typeof KIDS_COUNTRIES)[number]["code"];

export const KIDS_LANGUAGE_CODES = KIDS_LANGUAGES.map((l) => l.code) as [
  KidsLanguage,
  ...KidsLanguage[],
];
export const KIDS_COUNTRY_CODES = KIDS_COUNTRIES.map((c) => c.code) as [
  KidsCountry,
  ...KidsCountry[],
];
