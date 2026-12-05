/**
 * Fallback type declarations for optional local dev plugins when `module/` or
 * `extension/` is not present in the workspace.
 */
declare module '@lynx_module/renderer' {
  const renderer: import('@lynx_common/types/plugins/modules').CardModules;
  export default renderer;
  export const setCurrentBuild: ((build: number) => void) | undefined;
}

declare module '@lynx_extension/renderer/Extension' {
  export const InitialExtensions: import('./extensions/types').ExtensionImport_Renderer['InitialExtensions'];
}
