import PixelSnow from '../animations/PixelSnow';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring PixelSnow animation.
 */
export default function PixelSnowLoading() {
  return (
    <Container>
      <PixelSnow speed={0.8} density={1} pixelSize={2} color="#ffffff" flakeSize={0.25} />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
