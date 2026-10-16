import LightTunnel from '../animations/LightTunnel';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring LightTunnel animation.
 */
export default function LightTunnelLoading() {
  return (
    <Container>
      <LightTunnel speed={0.12} pulseSpeed={2} cableColor="#ffffff" pulseColor="#ffffff" tunnelColor="#000000" />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
