import GradientWaves from '../animations/GradientWaves';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring GradientWaves animation.
 */
export default function GradientWavesLoading() {
  return (
    <Container>
      <GradientWaves speed={0.4} amplitude={2.5} waveColor="#FFFFFF" crestColor="#FFFFFF" horizonColor="#FFFFFF" />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
