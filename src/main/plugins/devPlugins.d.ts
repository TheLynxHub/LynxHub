/**
 * Fallback type declarations for optional local dev plugins when `module/` or
 * `extension/` is not present in the workspace.
 */
declare module '@lynx_module/main' {
  const main: import('@lynx_common/types/plugins/modules').MainModuleImportType['default'];
  export default main;
}

declare module '@lynx_extension/main/lynxExtension' {
  export const initialExtension: import('./extensions/types').ExtensionImport_Main['initialExtension'];
}
