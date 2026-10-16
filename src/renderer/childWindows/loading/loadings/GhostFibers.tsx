import GhostFibers from '../animations/GhostFibers';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring GhostFibers animation.
 */
export default function GhostFibersLoading() {
  return (
    <Container>
      <GhostFibers speed={0.8} lineColor="#dfd1fc" glowColor="#8b5cf6" secondaryColor="#6f4ac5" />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
