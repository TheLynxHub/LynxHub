import CrystalizedBall from '../animations/CrystalizedBall';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring CrystalizedBall animation.
 */
export default function CrystalizedBallLoading() {
  return (
    <Container>
      <CrystalizedBall size={0.95} speed={0.8} preset="aurora" color="#c2c0c0" />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
