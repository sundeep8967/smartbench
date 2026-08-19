/**
 * Language Taxonomy and Construction Proficiency Scale
 * Based on docs/languages.md
 */

export interface LanguageOption {
    name: string;
    native?: string;
}

export interface ProficiencyOption {
    value: string;
    label: string;
    description: string;
}

export const PROFICIENCIES: ProficiencyOption[] = [
    {
        value: "Native / Bilingual",
        label: "Native / Bilingual",
        description: "Communicates effortlessly with zero language barrier",
    },
    {
        value: "Fluent / Professional",
        label: "Fluent / Professional",
        description: "Speaks and understands complex instructions & safety protocols",
    },
    {
        value: "Conversational",
        label: "Conversational",
        description: "Handles everyday interactions and standard trade tasks",
    },
    {
        value: "Basic / Minimal",
        label: "Basic / Minimal",
        description: "Understands essential commands, keywords, and safety signals",
    },
    {
        value: "None",
        label: "None",
        description: "Does not speak or understand the language",
    },
];

/**
 * Top 10 Featured Languages across U.S. construction sites (Alphabetical)
 */
export const FEATURED_LANGUAGES: LanguageOption[] = [
    { name: "Arabic", native: "العربية" },
    { name: "Haitian Creole", native: "Kreyòl Ayisyen" },
    { name: "Mandarin", native: "中文 - 普通话" },
    { name: "Polish", native: "Polski" },
    { name: "Portuguese", native: "Português" },
    { name: "Russian", native: "Русский" },
    { name: "Spanish", native: "Español" },
    { name: "Tagalog", native: "Filipino" },
    { name: "Ukrainian", native: "Українська" },
    { name: "Vietnamese", native: "Tiếng Việt" },
];

/**
 * Remaining 41 Searchable Languages (Alphabetical)
 */
export const OTHER_LANGUAGES: LanguageOption[] = [
    { name: "Albanian", native: "Shqip" },
    { name: "American Sign Language (ASL)", native: "ASL" },
    { name: "Amharic", native: "አማርኛ" },
    { name: "Armenian", native: "Հայերեն" },
    { name: "Bengali", native: "বাংলা" },
    { name: "Bosnian", native: "Bosanski" },
    { name: "Burmese", native: "မြန်မာစာ" },
    { name: "Cantonese", native: "粵語 / 广东话" },
    { name: "Croatian", native: "Hrvatski" },
    { name: "Czech", native: "Čeština" },
    { name: "Dutch", native: "Nederlands" },
    { name: "Farsi / Persian", native: "فارسی" },
    { name: "French", native: "Français" },
    { name: "German", native: "Deutsch" },
    { name: "Greek", native: "Ελληνικά" },
    { name: "Gujarati", native: "ગુજરાતી" },
    { name: "Hebrew", native: "עברית" },
    { name: "Hindi", native: "हिन्दी" },
    { name: "Hmong", native: "Hmoob" },
    { name: "Hungarian", native: "Magyar" },
    { name: "Ilocano", native: "Ilokano" },
    { name: "Italian", native: "Italiano" },
    { name: "Japanese", native: "日本語" },
    { name: "Khmer", native: "ភាសាខ្មែរ" },
    { name: "K'iche'", native: "Qatzijob'al" },
    { name: "Korean", native: "한국어" },
    { name: "Laotian", native: "ພາສາລາວ" },
    { name: "Mam", native: "Qyol Mam" },
    { name: "Mixtec", native: "Tu'un Sávi" },
    { name: "Navajo", native: "Diné Bizaad" },
    { name: "Nepali", native: "नेपाली" },
    { name: "Punjabi", native: "ਪੰਜਾਬੀ" },
    { name: "Q'eqchi'", native: "Q'eqchi'" },
    { name: "Romanian", native: "Română" },
    { name: "Serbian", native: "Srpski / Српски" },
    { name: "Somali", native: "Soomaali" },
    { name: "Swahili", native: "Kiswahili" },
    { name: "Tamil", native: "தமிழ்" },
    { name: "Telugu", native: "తెలుగు" },
    { name: "Thai", native: "ภาษาไทย" },
    { name: "Turkish", native: "Türkçe" },
];

export const ALL_AVAILABLE_LANGUAGES: LanguageOption[] = [
    ...FEATURED_LANGUAGES,
    ...OTHER_LANGUAGES,
];
