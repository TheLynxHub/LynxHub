import SettingsSection from '@lynx/components/SettingsSection';
import {Terminal_Icon} from '@lynx_assets/icons';
import {useTranslation} from '@lynx_shared/localization';

import AutoExitSignalBeforeKill from './AutoExitSignalBeforeKill';
import BlinkCursor from './BlinkCursor';
import CloseOnExit from './CloseOnExit';
import CommandStatusDots from './CommandStatusDots';
import Conpty from './Conpty';
import CursorInactiveStyle from './CursorInactiveStyle';
import CursorStyle from './CursorStyle';
import FlowControl from './FlowControl';
import FontLoadTimeout from './FontLoadTimeout';
import FontSize from './FontSize';
import IpcThrottling from './IpcThrottling';
import Ligatures from './Ligatures';
import LineNumbers from './LineNumbers';
import LinkTooltip from './LinkTooltip';
import OpenLinks from './OpenLinks';
import OutputColor from './OutputColor';
import OverviewRulerSearchHighlights from './OverviewRulerSearchHighlights';
import PauseAfterExit from './PauseAfterExit';
import QuickCommands from './QuickCommands';
import Reset from './Reset';
import ResizeDelay from './ResizeDelay';
import RichPathLinkifier from './RichPathLinkifier';
import ScrollBack from './ScrollBack';
import ScrollbarStyle from './ScrollbarStyle';
import SendYWithExit from './SendYWithExit';
import StickyScroll from './StickyScroll';
import TermStickers from './TermStickers';

/**
 * The DOM ID assigned to the terminal settings wrapper.
 */
export const SettingsTerminalId = 'settings_terminal_elem';

/**
 * Main wrapper component for the Terminal Settings page section.
 * Aggregates all specific configuration sub-components for terminal behavior.
 */
export default function SettingsTerminal() {
  const {t} = useTranslation();
  return (
    <SettingsSection
      id={SettingsTerminalId}
      icon={<Terminal_Icon className="size-5" />}
      title={t('settings.nav.terminal', 'Terminal')}>
      <Conpty />
      <ScrollBack />
      <ResizeDelay />
      <FontLoadTimeout />
      <FontSize />
      <Ligatures />
      <CursorStyle />
      <CursorInactiveStyle />
      <BlinkCursor />
      <ScrollbarStyle />
      <OutputColor />
      <CommandStatusDots />
      <LineNumbers />
      <StickyScroll />
      <IpcThrottling />
      <FlowControl />
      <OverviewRulerSearchHighlights />
      <TermStickers />
      <CloseOnExit />
      <PauseAfterExit />
      <SendYWithExit />
      <AutoExitSignalBeforeKill />
      <OpenLinks />
      <RichPathLinkifier />
      <LinkTooltip />

      <div className="mt-1" />
      <QuickCommands />

      <Reset />
    </SettingsSection>
  );
}
