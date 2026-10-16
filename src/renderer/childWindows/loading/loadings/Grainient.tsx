import Grainient from '../animations/Grainient';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring Grainient animation.
 */
export default function GrainientLoading() {
  return (
    <Container>
      <Grainient speed={0.8} scale={1.2} grainAmount={0.08} colors={['#18181b', '#2e1065', '#7c3aed', '#c084fc']} />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
