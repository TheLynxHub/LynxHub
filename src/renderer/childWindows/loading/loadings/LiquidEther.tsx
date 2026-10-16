import LiquidEther from '../animations/LiquidEther';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring LiquidEther animation.
 */
export default function LiquidEtherLoading() {
  return (
    <Container>
      <LiquidEther intensity={1} autoDemo={true} colors={['#5227FF', '#FF9FFC', '#B497CF']} />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
