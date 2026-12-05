import {spawnSync} from 'node:child_process';
import {existsSync, rmSync} from 'node:fs';
import {join, resolve} from 'node:path';

export const ExtensionList = {
  PythonToolkit: 0,
  HardwareMonitor: 1,
  CustomActions: 2,
  SkillsToolkit: 3,
  AINews: 4,
} as const;

export const ModuleList = {
  LocalAICollection: 0,
} as const;

/**
 * Configuration lists for Extensions and Modules
 */
export const EXTENSIONS: string[] = [
  'https://github.com/TheLynxHub/Python-Toolkit',
  'https://github.com/TheLynxHub/Hardware-Monitor',
  'https://github.com/TheLynxHub/Custom-Actions',
  'https://github.com/TheLynxHub/Skills-Toolkit',
  'https://github.com/TheLynxHub/AI-News',
];

export const MODULES: string[] = ['https://github.com/TheLynxHub/Local-AI-Collection'];

/**
 * Set to `true` to work on an extension, or `false` to work on a module.
 */
export const IS_EXTENSION = true;

/**
 * Default index from the array to clone when running without arguments.
 */
export const DEFAULT_INDEX: number = ExtensionList.HardwareMonitor;

/**
 * Root directory of LynxHub repository (one directory up from devFiles).
 */
const ROOT_DIR = resolve(import.meta.dirname ?? '.', '..');

function printUsage() {
  console.log(`
LynxHub Plugin Switcher / Setup Tool

Usage:
  npx tsx scripts/switchPlugin.ts [options] [custom_url]

Options:
  --extension, -e     Target extensions (overrides IS_EXTENSION)
  --module, -m        Target modules (overrides IS_EXTENSION)
  --index <n>, -i <n> Select array index (default: ${DEFAULT_INDEX})
  --list, -l          List all configured extension and module URLs
  --help, -h          Show this help message

Examples:
  npx tsx scripts/switchPlugin.ts                     # Uses defaults (IS_EXTENSION = ${IS_EXTENSION})
  npx tsx scripts/switchPlugin.ts --extension         # Switch extension to EXTENSIONS[0]
  npx tsx scripts/switchPlugin.ts --module            # Switch module to MODULES[0]
  npx tsx scripts/switchPlugin.ts -e -i 1             # Switch to EXTENSIONS[1]
  npx tsx scripts/switchPlugin.ts https://github.com/user/my-ext # Clone custom repo URL
`);
}

function listPlugins() {
  console.log('\n--- Configured Extensions ---');
  if (EXTENSIONS.length === 0) {
    console.log('  (None configured)');
  } else {
    EXTENSIONS.forEach((url, i) => console.log(`  [${i}] ${url}`));
  }

  console.log('\n--- Configured Modules ---');
  if (MODULES.length === 0) {
    console.log('  (None configured)');
  } else {
    MODULES.forEach((url, i) => console.log(`  [${i}] ${url}`));
  }
  console.log('');
}

function runCmd(command: string, args: string[], cwd: string): boolean {
  console.log(`> Executing: ${command} ${args.join(' ')} (in ${cwd})`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  return result.status === 0;
}

function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    printUsage();
    return;
  }

  if (args.includes('--list') || args.includes('-l')) {
    listPlugins();
    return;
  }

  let isExt = IS_EXTENSION;
  let targetIndex = DEFAULT_INDEX;
  let customUrl: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--extension' || arg === '-e') {
      isExt = true;
    } else if (arg === '--module' || arg === '-m') {
      isExt = false;
    } else if (arg === '--index' || arg === '-i') {
      const nextArg = args[i + 1];
      if (nextArg && !nextArg.startsWith('-')) {
        targetIndex = parseInt(nextArg, 10);
        i++;
      }
    } else if (!arg.startsWith('-')) {
      customUrl = arg;
    }
  }

  const targetType = isExt ? 'extension' : 'module';
  const targetFolder = join(ROOT_DIR, targetType);
  const repoList = isExt ? EXTENSIONS : MODULES;

  let gitUrl = customUrl;
  if (!gitUrl) {
    if (repoList.length === 0) {
      console.error(`[ERROR] No ${targetType} repository URLs configured in scripts/switchPlugin.ts array!`);
      listPlugins();
      process.exit(1);
    }
    if (targetIndex < 0 || targetIndex >= repoList.length) {
      console.error(`[ERROR] Invalid index ${targetIndex} for ${targetType} array (length: ${repoList.length}).`);
      listPlugins();
      process.exit(1);
    }
    gitUrl = repoList[targetIndex];
  }

  console.log(`\n==================================================`);
  console.log(` LynxHub ${targetType.toUpperCase()} Setup Script`);
  console.log(`==================================================`);
  console.log(`  Target Folder : ${targetFolder}`);
  console.log(`  Repository    : ${gitUrl}`);
  console.log(`==================================================\n`);

  // Step 1: Remove existing folder
  if (existsSync(targetFolder)) {
    console.log(`[1/3] Removing existing '${targetType}' folder in root...`);
    try {
      rmSync(targetFolder, {recursive: true, force: true});
      console.log(`  ✓ Removed '${targetType}' folder successfully.`);
    } catch (err) {
      console.error(`  ✗ Failed to remove existing '${targetType}' folder:`, err);
      process.exit(1);
    }
  } else {
    console.log(`[1/3] No existing '${targetType}' folder found in root.`);
  }

  // Step 2: Clone repository
  console.log(`\n[2/3] Cloning target repository as '${targetType}'...`);
  const cloneSuccess = runCmd('git', ['clone', gitUrl, targetFolder], ROOT_DIR);
  if (!cloneSuccess) {
    console.error(`  ✗ Git clone failed!`);
    process.exit(1);
  }
  console.log(`  ✓ Cloned repo into '${targetType}' successfully.`);

  // Step 3: Run npm install inside target folder
  console.log(`\n[3/3] Installing dependencies ('npm i') in '${targetFolder}'...`);
  const npmSuccess = runCmd('npm', ['install'], targetFolder);
  if (!npmSuccess) {
    console.error(`  ✗ 'npm install' failed in '${targetType}' folder!`);
    process.exit(1);
  }

  console.log(`\n==================================================`);
  console.log(` 🎉 Done! Successfully setup '${targetType}'!`);
  console.log(`==================================================\n`);
}

main();
