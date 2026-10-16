import WebThreads from '../animations/WebThreads';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring WebThreads animation.
 */
export default function WebThreadsLoading() {
  return (
    <Container>
      <WebThreads speed={0.2} threadCount={6} coreColor="#FFFFFF" colors={['#ffffff', '#888888']} />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
