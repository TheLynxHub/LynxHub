import {platform} from 'node:os';

import {EXTENSION_API_VERSION, LYNXHUB_WEBSITE, MODULE_API_VERSION} from '@lynx_common/consts';
import {
  PluginEngines,
  PluginItem,
  PluginSyncItem,
  PluginVersions,
  VersionItem,
  VersionItemValidated,
} from '@lynx_common/types/plugins';
import {getUpdateType} from '@lynx_common/utils/plugins';
import classHolder from '@lynx_main/managers/classHolder';
import axios from 'axios';
import {rcompare, satisfies, valid} from 'semver';

/**
 * Finds the latest compatible version for the given plugin type.
 * Sorts versions by semver descending to ensure the newest compatible version is chosen.
 * @param versions - List of available versions.
 * @param type - The type of plugin (module or extension).
 * @returns The compatible version item or undefined.
 */
export function getTargetVersion(versions: PluginVersions, type: 'module' | 'extension') {
  const sorted = [...versions].sort((a, b) => {
    const vA = valid(a.version) ? a.version : '0.0.0';
    const vB = valid(b.version) ? b.version : '0.0.0';
    return rcompare(vA, vB);
  });
  return sorted.find(version => isVersionCompatible(version, type).compatible);
}

/**
 * Checks if an update is available and determines if it's an upgrade or downgrade.
 * @param id - Plugin ID.
 * @param currentVersion - The version currently installed.
 * @returns A PluginSyncItem if an update is available, otherwise undefined.
 */
export async function isSyncRequired(id: string, currentVersion: string): Promise<PluginSyncItem | undefined> {
  const {staticManager} = classHolder;
  const versioning = await staticManager?.getPluginVersioningById(id);
  const metadata = await staticManager?.getPluginMetadataById(id);

  if (!versioning || !metadata) return undefined;

  const targetVersion = getTargetVersion(versioning.versions, metadata.type);

  if (!targetVersion) return undefined;

  const {version} = targetVersion;

  const updateType = getUpdateType(versioning.versions, currentVersion, version);

  if (currentVersion === version || !updateType) return undefined;

  return {
    id,
    type: updateType,
    version,
  };
}

/**
 * Gets the latest compatible version string for a plugin.
 * @param id - The plugin ID.
 * @returns The version string or undefined.
 */
export async function getLatestCompatibleVersion(id: string) {
  const {staticManager} = classHolder;
  const versioning = await staticManager!.getPluginVersioningById(id);
  const metadata = await staticManager!.getPluginMetadataById(id);

  if (!versioning || !metadata) return undefined;

  return getTargetVersion(versioning.versions, metadata.type)?.version;
}

/**
 * Checks compatibility based on the operating system platform.
 */
function checkPlatformCompatibility(version: Pick<VersionItem, 'platforms' | 'version'>): {
  compatible: boolean;
  reason: string | undefined;
} {
  const currentPlatform = platform();
  const platforms = version.platforms;

  if (!platforms || !platforms.includes(currentPlatform)) {
    const supportedPlatforms = platforms?.join(', ') || 'none';
    return {
      compatible: false,
      reason:
        `Version ${version.version} is not compatible with your operating system` +
        `\n(${currentPlatform}). It only supports: ${supportedPlatforms}.`,
    };
  }

  return {compatible: true, reason: undefined};
}

/**
 * Checks compatibility based on the API version (engines).
 */
function checkApiVersionCompatibility(
  version: VersionItem,
  type: 'module' | 'extension',
): {compatible: boolean; reason: string | undefined} {
  const engines = version.engines;

  if (!engines || typeof engines !== 'object') {
    return {
      compatible: false,
      reason: `Could not find compatibility information for version ${version.version}.`,
    };
  }

  const isExtension = type === 'extension';
  const apiType = isExtension ? 'extensionApi' : 'moduleApi';
  const currentApiVersion = isExtension ? EXTENSION_API_VERSION : MODULE_API_VERSION;

  const requiredRange = engines[apiType as keyof PluginEngines];

  if (!requiredRange) {
    return {
      compatible: false,
      reason:
        `Could not verify compatibility for version ${version.version}.` +
        `\nThe package metadata may be missing or corrupted.`,
    };
  }

  if (!satisfies(currentApiVersion, requiredRange)) {
    return {
      compatible: false,
      reason:
        `Version ${version.version} requires a different application version.` +
        `\nIt needs ${type} api version ${requiredRange}, but current version api is ${currentApiVersion}.`,
    };
  }

  return {compatible: true, reason: undefined};
}

/**
 * Checks if a version is compatible with the current environment.
 * @param version - The version item to check.
 * @param type - The type of plugin.
 * @returns Compatibility status and reason.
 */
export function isVersionCompatible(
  version: VersionItem,
  type: 'module' | 'extension',
): {compatible: boolean; reason: string | undefined} {
  const checks = [() => checkPlatformCompatibility(version), () => checkApiVersionCompatibility(version, type)];

  for (const check of checks) {
    const result = check();
    if (!result.compatible) return result;
  }

  return {compatible: true, reason: undefined};
}

/**
 * Gets the list of available plugins.
 * @returns A list of plugin items.
 */
export async function getList(): Promise<PluginItem[]> {
  const {staticManager} = classHolder;

  const list = await staticManager!.getPluginsList();
  const validated: PluginItem[] = [];

  let downloadsRes: Record<string, number> = {};
  try {
    const res = await axios.get(`${LYNXHUB_WEBSITE}/api/plugins/downloads`, {timeout: 3000});
    if (res.status === 200) {
      downloadsRes = res.data;
    }
  } catch (e: any) {
    console.warn('Failed to fetch download counts in main process:', e.message);
  }

  for (const item of list) {
    const versions: VersionItemValidated[] = item.versioning.versions.map(v => {
      const {compatible: isCompatible, reason: incompatibleReason} = isVersionCompatible(v, item.metadata.type);
      return {...v, isCompatible, incompatibleReason};
    });

    const isCompatible = versions.some(v => v.isCompatible);
    let incompatibleReason: string | undefined = undefined;

    if (!isCompatible) {
      const platformCompatibleVersion = versions.find(v => checkPlatformCompatibility(v).compatible);
      if (platformCompatibleVersion) {
        incompatibleReason = platformCompatibleVersion.incompatibleReason;
      } else {
        incompatibleReason = versions[0]?.incompatibleReason;
      }
    }

    validated.push({
      isCompatible,
      metadata: item.metadata,
      url: item.url,
      versions,
      incompatibleReason,
      changes: item.versioning.changes,
      downloadsCount: downloadsRes[item.metadata.id] || 0,
    });
  }

  return validated;
}
