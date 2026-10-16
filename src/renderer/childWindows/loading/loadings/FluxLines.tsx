import FluxLines from '../animations/FluxLines';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring FluxLines animation.
 */
export default function FluxLinesLoading() {
  return (
    <Container>
      <FluxLines speed={0.5} scale={1.6} colors={['#ffffff', '#ffffff', '#ffffff']} />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
