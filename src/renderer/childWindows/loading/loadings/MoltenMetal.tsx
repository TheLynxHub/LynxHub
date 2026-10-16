import MoltenMetal from '../animations/MoltenMetal';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring MoltenMetal animation.
 */
export default function MoltenMetalLoading() {
  return (
    <Container>
      <MoltenMetal scale={4} speed={0.35} coreColor="#FFFFFF" colors={['#ffffff', '#888888']} />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
