import AeroShards from '../animations/AeroShards';
import {AppName} from '../AppName';
import Container from '../Container';

/**
 * Loading screen component featuring AeroShards animation.
 */
export default function AeroShardsLoading() {
  return (
    <Container>
      <AeroShards count={900} speed={0.8} shardColor="#f6f6f6" accentColor="#ffffff" />
      <div
        className="absolute top-1/2 -translate-y-1/2 w-full text-center
        bg-LynxRaisinBlack/70 py-3 shadow-xl backdrop-blur-md">
        <AppName className="text-center" />
      </div>
    </Container>
  );
}
