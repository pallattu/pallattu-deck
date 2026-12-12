import {
  FallbackObsidianPluginBase,
  createObsidianFlowPluginClass,
  tryLoadObsidian,
  type ObsidianPluginBaseConstructor,
} from './plugin-core.js';

const ObsidianBaseClass: ObsidianPluginBaseConstructor =
  tryLoadObsidian()?.Plugin ?? FallbackObsidianPluginBase;

const PallattuFlowObsidianPlugin = createObsidianFlowPluginClass(ObsidianBaseClass);
export default PallattuFlowObsidianPlugin;
