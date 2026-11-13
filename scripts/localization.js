import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {basename, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, '..');
const ROOT_DIR = resolve(__dirname, '..');
const LOCALIZATION_DIR = join(ROOT_DIR, 'localization');
const LOCALES_TS_DIR = join(ROOT_DIR, 'src', 'renderer', 'shared', 'locales');
const TEMPLATE_DIR = join(LOCALIZATION_DIR, 'template');
const DEFAULT_OUTPUT_DIR = join(LOCALIZATION_DIR, 'missing');

const KNOWN_METADATA = {
  ar: {
    name: 'Arabic',
    nativeName: 'العربية',
    direction: 'rtl',
    font: {family: 'Vazirmatn', sansStack: 'Vazirmatn, Nunito, system-ui, sans-serif'},
  },
  bn: {
    name: 'Bengali',
    nativeName: 'বাংলা',
    direction: 'ltr',
    font: {family: 'Baloo 2', sansStack: 'Baloo 2, Nunito, system-ui, sans-serif'},
  },
  cs: {name: 'Czech', nativeName: 'Čeština', direction: 'ltr'},
  da: {name: 'Danish', nativeName: 'Dansk', direction: 'ltr'},
  de: {name: 'German', nativeName: 'Deutsch', direction: 'ltr'},
  el: {name: 'Greek', nativeName: 'Ελληνικά', direction: 'ltr'},
  en: {name: 'English', nativeName: 'English', direction: 'ltr'},
  es: {name: 'Spanish', nativeName: 'Español', direction: 'ltr'},
  'es-419': {name: 'Spanish (Latin America)', nativeName: 'Español (Latinoamérica)', direction: 'ltr'},
  fa: {
    name: 'Persian',
    nativeName: 'فارسی',
    direction: 'rtl',
    font: {family: 'Vazirmatn', sansStack: 'Vazirmatn, Nunito, system-ui, sans-serif'},
  },
  fi: {name: 'Finnish', nativeName: 'Suomi', direction: 'ltr'},
  fil: {name: 'Filipino', nativeName: 'Filipino', direction: 'ltr'},
  fr: {name: 'French', nativeName: 'Français', direction: 'ltr'},
  'fr-CA': {name: 'French (Canada)', nativeName: 'Français (Canada)', direction: 'ltr'},
  he: {
    name: 'Hebrew',
    nativeName: 'עברית',
    direction: 'rtl',
    font: {family: 'Rubik', sansStack: 'Rubik, Nunito, system-ui, sans-serif'},
  },
  hi: {
    name: 'Hindi',
    nativeName: 'हिन्दी',
    direction: 'ltr',
    font: {family: 'Baloo 2', sansStack: 'Baloo 2, Nunito, system-ui, sans-serif'},
  },
  hu: {name: 'Hungarian', nativeName: 'Magyar', direction: 'ltr'},
  id: {name: 'Indonesian', nativeName: 'Bahasa Indonesia', direction: 'ltr'},
  it: {name: 'Italian', nativeName: 'Italiano', direction: 'ltr'},
  ja: {
    name: 'Japanese',
    nativeName: '日本語',
    direction: 'ltr',
    font: {family: 'MPLUSRounded1c', sansStack: 'MPLUSRounded1c, Nunito, system-ui, sans-serif'},
  },
  ko: {
    name: 'Korean',
    nativeName: '한국어',
    direction: 'ltr',
    font: {family: 'NotoSansKR', sansStack: 'NotoSansKR, Nunito, system-ui, sans-serif'},
  },
  ms: {name: 'Malay', nativeName: 'Bahasa Melayu', direction: 'ltr'},
  nb: {name: 'Norwegian Bokmål', nativeName: 'Norsk bokmål', direction: 'ltr'},
  nl: {name: 'Dutch', nativeName: 'Nederlands', direction: 'ltr'},
  pl: {name: 'Polish', nativeName: 'Polski', direction: 'ltr'},
  'pt-BR': {name: 'Portuguese (Brazil)', nativeName: 'Português (Brasil)', direction: 'ltr'},
  'pt-PT': {name: 'Portuguese (Portugal)', nativeName: 'Português (Portugal)', direction: 'ltr'},
  ro: {name: 'Romanian', nativeName: 'Română', direction: 'ltr'},
  ru: {name: 'Russian', nativeName: 'Русский', direction: 'ltr'},
  sv: {name: 'Swedish', nativeName: 'Svenska', direction: 'ltr'},
  th: {
    name: 'Thai',
    nativeName: 'ไทย',
    direction: 'ltr',
    font: {family: 'Prompt', sansStack: 'Prompt, Nunito, system-ui, sans-serif'},
  },
  tr: {name: 'Turkish', nativeName: 'Türkçe', direction: 'ltr'},
  uk: {name: 'Ukrainian', nativeName: 'Українська', direction: 'ltr'},
  ur: {
    name: 'Urdu',
    nativeName: 'اردو',
    direction: 'rtl',
    font: {family: 'Vazirmatn', sansStack: 'Vazirmatn, Nunito, system-ui, sans-serif'},
  },
  vi: {name: 'Vietnamese', nativeName: 'Tiếng Việt', direction: 'ltr'},
  'zh-Hans': {
    name: 'Chinese Simplified',
    nativeName: '简体中文',
    direction: 'ltr',
    font: {family: 'NotoSansSC', sansStack: 'NotoSansSC, Nunito, system-ui, sans-serif'},
  },
  'zh-Hant': {
    name: 'Chinese Traditional',
    nativeName: '繁體中文',
    direction: 'ltr',
    font: {family: 'NotoSansTC', sansStack: 'NotoSansTC, Nunito, system-ui, sans-serif'},
  },
};

function toCamelCase(str) {
  return str
    .split(/[-_]/)
    .map((part, index) => {
      if (index === 0) return part.toLowerCase();
      if (/^\d+$/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join('');
}

function readJsonSafe(filePath, fallback = {}) {
  try {
    if (!existsSync(filePath)) return fallback;
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.error(`Failed to read JSON from ${filePath}: ${err.message}`);
    return fallback;
  }
}

function writeJson(filePath, data) {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function flattenKeys(obj, prefix = '') {
  const result = {};
  for (const [key, val] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(result, flattenKeys(val, full));
    } else {
      result[full] = val;
    }
  }
  return result;
}

function setNestedKey(target, keyPath, value) {
  const parts = keyPath.split('.');
  let curr = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!curr[part] || typeof curr[part] !== 'object' || Array.isArray(curr[part])) {
      curr[part] = {};
    }
    curr = curr[part];
  }
  curr[parts[parts.length - 1]] = value;
}

function getMasterDictionary() {
  const templatePath = join(TEMPLATE_DIR, 'translations.json');
  const enPath = join(LOCALIZATION_DIR, 'en', 'translations.json');
  const faPath = join(LOCALIZATION_DIR, 'fa', 'translations.json');

  const templateObj = readJsonSafe(templatePath, {});
  const enObj = readJsonSafe(enPath, {});
  const faObj = readJsonSafe(faPath, {});

  const master = flattenKeys(templateObj);
  const enFlat = flattenKeys(enObj);
  const faFlat = flattenKeys(faObj);

  for (const [key, val] of Object.entries(enFlat)) {
    if (master[key] === undefined) master[key] = val;
  }
  for (const [key, val] of Object.entries(faFlat)) {
    if (master[key] === undefined) master[key] = val;
  }

  return master;
}

function getLanguageDirs() {
  if (!existsSync(LOCALIZATION_DIR)) return [];
  return readdirSync(LOCALIZATION_DIR, {withFileTypes: true})
    .filter(
      entry =>
        entry.isDirectory() &&
        entry.name !== 'template' &&
        entry.name !== 'missing' &&
        !entry.name.startsWith('.') &&
        !entry.name.startsWith('_'),
    )
    .map(entry => entry.name)
    .sort();
}

function ensureLanguageFiles(langCode) {
  const langDir = join(LOCALIZATION_DIR, langCode);
  const manifestPath = join(langDir, 'manifest.json');
  const translationsPath = join(langDir, 'translations.json');
  const tsPath = join(LOCALES_TS_DIR, `${langCode}.ts`);
  const results = {created: []};

  if (!existsSync(langDir)) {
    mkdirSync(langDir, {recursive: true});
    results.created.push(`dir: localization/${langCode}`);
  }

  if (!existsSync(manifestPath)) {
    const known = KNOWN_METADATA[langCode] || {};
    const manifest = {
      id: langCode,
      name: known.name || `${langCode.toUpperCase()} Language`,
      nativeName: known.nativeName || langCode,
      direction: known.direction || 'ltr',
      author: 'LynxHub Community',
      version: '1.0.0',
      font: known.font || {
        family: 'Nunito',
        sansStack: 'Nunito, system-ui, sans-serif',
      },
    };
    writeJson(manifestPath, manifest);
    results.created.push(`file: localization/${langCode}/manifest.json`);
  }

  if (!existsSync(translationsPath)) {
    const templateTrans = readJsonSafe(join(TEMPLATE_DIR, 'translations.json'), {});
    writeJson(translationsPath, templateTrans);
    results.created.push(`file: localization/${langCode}/translations.json`);
  }

  if (!existsSync(tsPath)) {
    if (!existsSync(LOCALES_TS_DIR)) {
      mkdirSync(LOCALES_TS_DIR, {recursive: true});
    }
    const camel = toCamelCase(langCode);
    const tsContent = [
      `import {LanguageManifest, TranslationDictionary} from '@lynx_common/types/localization';`,
      ``,
      `import ${camel}Manifest from '../../../../localization/${langCode}/manifest.json';`,
      `import ${camel}Translations from '../../../../localization/${langCode}/translations.json';`,
      ``,
      `export const ${camel}LanguageManifest: LanguageManifest = ${camel}Manifest as LanguageManifest;`,
      `export const ${camel}LanguageTranslations: TranslationDictionary = ${camel}Translations as TranslationDictionary;`,
      ``,
    ].join('\n');
    writeFileSync(tsPath, tsContent, 'utf8');
    results.created.push(`file: src/renderer/shared/locales/${langCode}.ts`);
  }

  return results;
}

function findMissingTranslations(targetTransObj, masterFlat) {
  const targetFlat = flattenKeys(targetTransObj);
  const missing = [];
  for (const [key, text] of Object.entries(masterFlat)) {
    const val = targetFlat[key];
    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      missing.push({key, text});
    }
  }
  return missing;
}

function generateMissingFiles(outDir = DEFAULT_OUTPUT_DIR) {
  const master = getMasterDictionary();
  const masterKeysCount = Object.keys(master).length;
  const langDirs = getLanguageDirs();

  if (!existsSync(outDir)) {
    mkdirSync(outDir, {recursive: true});
  }

  const allMissingByLang = {};
  let totalMissingEntries = 0;

  for (const lang of langDirs) {
    const transPath = join(LOCALIZATION_DIR, lang, 'translations.json');
    const transObj = readJsonSafe(transPath, {});
    const missing = findMissingTranslations(transObj, master);

    if (missing.length > 0) {
      allMissingByLang[lang] = missing;
      totalMissingEntries += missing.length;
    } else {
      const staleTxt = join(outDir, `${lang}.txt`);
      const staleJson = join(outDir, 'json', `${lang}.json`);
      if (existsSync(staleTxt)) rmSync(staleTxt, {force: true});
      if (existsSync(staleJson)) rmSync(staleJson, {force: true});
    }
  }

  const combinedLines = [
    '# ============================================================================== #',
    '# LYNXHUB LOCALIZATION - MISSING TRANSLATIONS (ALL LANGUAGES)                    #',
    '# ============================================================================== #',
    `# Generated at: ${new Date().toISOString()}`,
    `# Master keys total: ${masterKeysCount}`,
    `# Total languages with missing translations: ${Object.keys(allMissingByLang).length}`,
    `# Total missing entries across all languages: ${totalMissingEntries}`,
    '#',
    '# INSTRUCTIONS FOR AI TRANSLATOR:',
    '# 1. Translate each line value into the target language specified for that section.',
    '# 2. Preserve variables and placeholders like {name}, {count}, {line}, {path}, etc.',
    '# 3. Retain the exact key names on the left of the "=" sign.',
    '# 4. Return translated output using the exact format: key = translated text',
    '# ============================================================================== #',
    '',
  ];

  for (const [lang, missingList] of Object.entries(allMissingByLang)) {
    const manifestPath = join(LOCALIZATION_DIR, lang, 'manifest.json');
    const manifest = readJsonSafe(manifestPath, KNOWN_METADATA[lang] || {});
    const langName = manifest.name || KNOWN_METADATA[lang]?.name || lang;
    const nativeName = manifest.nativeName || KNOWN_METADATA[lang]?.nativeName || lang;
    const dir = manifest.direction || KNOWN_METADATA[lang]?.direction || 'ltr';

    combinedLines.push(
      '# ------------------------------------------------------------------------------ #',
      `### LANGUAGE: ${lang} (${langName} / ${nativeName}) [Dir: ${dir}] [Missing: ${missingList.length}]`,
      '# ------------------------------------------------------------------------------ #',
    );

    const singleLines = [
      '# ============================================================================== #',
      `# LYNXHUB MISSING TRANSLATIONS: ${langName} (${nativeName}) - [${lang}]`,
      '# ============================================================================== #',
      `# Generated at: ${new Date().toISOString()}`,
      `# Total missing texts: ${missingList.length} / ${masterKeysCount}`,
      `# Target Direction: ${dir}`,
      '#',
      '# INSTRUCTIONS FOR AI TRANSLATOR:',
      `# 1. Translate the English text values below into ${langName} (${nativeName}).`,
      '# 2. Preserve placeholders like {name}, {count}, {line}, {path}, etc.',
      '# 3. Keep the key on the left side of the "=" sign unchanged.',
      '# 4. Reply in the same format: key = translated text',
      '# ============================================================================== #',
      '',
    ];

    const jsonFormatObj = {};

    for (const item of missingList) {
      const line = `${item.key} = ${item.text}`;
      combinedLines.push(line);
      singleLines.push(line);
      setNestedKey(jsonFormatObj, item.key, item.text);
    }

    combinedLines.push('');
    singleLines.push('');

    const langTxtPath = join(outDir, `${lang}.txt`);
    writeFileSync(langTxtPath, singleLines.join('\n'), 'utf8');

    const jsonDir = join(outDir, 'json');
    if (!existsSync(jsonDir)) mkdirSync(jsonDir, {recursive: true});
    writeJson(join(jsonDir, `${lang}.json`), jsonFormatObj);
  }

  const combinedTxtPath = join(outDir, 'all_missing.txt');
  writeFileSync(combinedTxtPath, combinedLines.join('\n'), 'utf8');

  return {
    outDir,
    totalMissingEntries,
    languagesCount: Object.keys(allMissingByLang).length,
    allMissingByLang,
    combinedTxtPath,
  };
}

function applyTranslationFile(filePath) {
  if (!existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    return;
  }

  const fileName = basename(filePath);
  const langMatch = fileName.match(/^([a-zA-Z0-9-]+)(\.txt|\.json)?$/);
  let detectedLang = langMatch && !fileName.toLowerCase().startsWith('all_') ? langMatch[1] : null;

  const content = readFileSync(filePath, 'utf8');

  if (filePath.endsWith('.json')) {
    try {
      const data = JSON.parse(content);
      if (!detectedLang) {
        console.error('Could not detect language from json filename. Please name it <lang>.json');
        return;
      }
      const targetTransPath = join(LOCALIZATION_DIR, detectedLang, 'translations.json');
      if (!existsSync(targetTransPath)) {
        console.error(`Language translations file not found: ${targetTransPath}`);
        return;
      }
      const current = readJsonSafe(targetTransPath, {});
      const flat = flattenKeys(data);
      for (const [k, v] of Object.entries(flat)) {
        setNestedKey(current, k, v);
      }
      writeJson(targetTransPath, current);
      console.log(`Applied ${Object.keys(flat).length} translations to ${targetTransPath}`);
      return;
    } catch (e) {
      console.error(`JSON parse error: ${e.message}`);
      return;
    }
  }

  const lines = content.split('\n');
  let currentLang = detectedLang;
  const updatesByLang = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      const langHeader = trimmed.match(/LANGUAGE:\s*([a-zA-Z0-9-]+)/i);
      if (langHeader) {
        currentLang = langHeader[1];
      }
      continue;
    }

    const eqIndex = trimmed.indexOf('=');
    const colonIndex = trimmed.indexOf(':');
    let sepIndex = -1;
    if (eqIndex !== -1 && (colonIndex === -1 || eqIndex < colonIndex)) {
      sepIndex = eqIndex;
    } else if (colonIndex !== -1) {
      sepIndex = colonIndex;
    }

    if (sepIndex === -1) continue;

    const key = trimmed.slice(0, sepIndex).trim();
    let val = trimmed.slice(sepIndex + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }

    if (!currentLang) continue;
    if (!updatesByLang[currentLang]) updatesByLang[currentLang] = {};
    updatesByLang[currentLang][key] = val;
  }

  for (const [lang, pairs] of Object.entries(updatesByLang)) {
    const targetTransPath = join(LOCALIZATION_DIR, lang, 'translations.json');
    if (!existsSync(targetTransPath)) {
      console.warn(`Skipping unknown language ${lang}: ${targetTransPath} does not exist`);
      continue;
    }
    const current = readJsonSafe(targetTransPath, {});
    for (const [k, v] of Object.entries(pairs)) {
      setNestedKey(current, k, v);
    }
    writeJson(targetTransPath, current);
    console.log(`Applied ${Object.keys(pairs).length} translations to ${targetTransPath}`);
  }
}

function fillMissingWithFallback() {
  const master = getMasterDictionary();
  const langDirs = getLanguageDirs();
  let filledTotal = 0;

  for (const lang of langDirs) {
    const transPath = join(LOCALIZATION_DIR, lang, 'translations.json');
    const transObj = readJsonSafe(transPath, {});
    const missing = findMissingTranslations(transObj, master);

    if (missing.length > 0) {
      for (const item of missing) {
        setNestedKey(transObj, item.key, item.text);
      }
      writeJson(transPath, transObj);
      console.log(`Filled ${missing.length} missing keys for [${lang}]`);
      filledTotal += missing.length;
    }
  }

  console.log(`Finished filling missing keys. Total filled across all languages: ${filledTotal}`);
}

function main() {
  const args = process.argv.slice(2);
  const flags = {
    help: args.includes('--help') || args.includes('-h'),
    check: args.includes('--check'),
    fill: args.includes('--fill'),
    apply: args.indexOf('--apply') !== -1 ? args[args.indexOf('--apply') + 1] : null,
    create: args.indexOf('--create') !== -1 ? args[args.indexOf('--create') + 1] : null,
    out: args.indexOf('--out') !== -1 ? args[args.indexOf('--out') + 1] : DEFAULT_OUTPUT_DIR,
  };

  if (flags.help) {
    console.log(`
LynxHub Localization Manager

Usage:
  node scripts/localization.js [options]

Options:
  (no args)             Ensure files exist, scan missing keys, and generate txt files for AI
  --check               Audit existing languages and report missing keys count without writing files
  --create <codes>      Generate localization files (manifest, translations, .ts) for specified languages
                        Example: node scripts/localization.js --create nl,sv,ko
  --out <dir>           Specify custom output directory for missing translations files (default: localization/missing)
  --fill                Auto-fill missing keys in translations.json with master English fallback text
  --apply <path>        Parse translated file/directory and merge translations back into translations.json
  --help, -h            Show this help message
`);
    return;
  }

  console.log('=== LynxHub Localization Tool ===\n');

  if (flags.create) {
    const codes = flags.create
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);
    console.log(`Ensuring localization files for: ${codes.join(', ')}...`);
    for (const code of codes) {
      const res = ensureLanguageFiles(code);
      if (res.created.length > 0) {
        console.log(`Created for [${code}]:\n  - ${res.created.join('\n  - ')}`);
      } else {
        console.log(`All files for [${code}] already exist.`);
      }
    }
    console.log('');
  } else {
    const existingDirs = getLanguageDirs();
    let createdCount = 0;
    for (const code of existingDirs) {
      const res = ensureLanguageFiles(code);
      if (res.created.length > 0) {
        console.log(`Created missing files for [${code}]:\n  - ${res.created.join('\n  - ')}`);
        createdCount += res.created.length;
      }
    }
    if (createdCount === 0) {
      console.log('All existing localization packages have complete manifest, translations, and .ts files.');
    }
    console.log('');
  }

  if (flags.apply) {
    console.log(`Applying translations from: ${flags.apply}...`);
    applyTranslationFile(flags.apply);
    return;
  }

  if (flags.fill) {
    console.log('Filling missing keys with master English text fallback...');
    fillMissingWithFallback();
    return;
  }

  const master = getMasterDictionary();
  const masterCount = Object.keys(master).length;
  console.log(`Master translation dictionary loaded: ${masterCount} keys.\n`);

  if (flags.check) {
    const langDirs = getLanguageDirs();
    console.log('--- Missing Translation Audit ---');
    let totalMissing = 0;
    for (const lang of langDirs) {
      const transPath = join(LOCALIZATION_DIR, lang, 'translations.json');
      const transObj = readJsonSafe(transPath, {});
      const missing = findMissingTranslations(transObj, master);
      if (missing.length > 0) {
        console.log(` - ${lang.padEnd(8)}: ${String(missing.length).padStart(4)} missing keys`);
        totalMissing += missing.length;
      } else {
        console.log(` - ${lang.padEnd(8)}:    0 missing (100% complete)`);
      }
    }
    console.log(`\nTotal missing translations across all languages: ${totalMissing}`);
    return;
  }

  console.log(`Scanning languages and generating missing text files in: ${flags.out}...`);
  const result = generateMissingFiles(flags.out);

  console.log(`\nSuccess!`);
  console.log(` - Combined file written to: ${result.combinedTxtPath}`);
  console.log(` - Per-language files written to: ${result.outDir}/<lang>.txt`);
  console.log(` - JSON format files written to: ${result.outDir}/json/<lang>.json`);
  console.log(` - Total languages with missing keys: ${result.languagesCount}`);
  console.log(` - Total missing entries: ${result.totalMissingEntries}`);
  console.log(`\nReady to supply to AI for translation!`);
}

main();
