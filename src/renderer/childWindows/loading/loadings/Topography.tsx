import Topography from '../animations/Topography';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring Topography animation.
 */
export default function TopographyLoading() {
  return (
    <Container>
      <Topography speed={0.25} lineCount={24} color="#ffffff" lineWidth={1.2} />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
