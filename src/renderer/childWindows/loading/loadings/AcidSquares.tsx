import AcidSquares from '../animations/AcidSquares';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring AcidSquares animation.
 */
export default function AcidSquaresLoading() {
  return (
    <Container>
      <AcidSquares speed={0.5} tileSize={1} accentColor="#a855f7" secondaryColor="#3b82f6" />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
