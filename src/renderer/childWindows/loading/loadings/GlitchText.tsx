import {APP_NAME} from '@lynx_common/consts';

import GlitchText from '../animations/GlitchText';
import Container from '../Container';

/**
 * Loading screen component featuring GlitchText animation.
 */
export default function GlitchTextLoading() {
  return (
    <Container>
      <div className="text-center">
        <GlitchText
          speed={0.8}
          fontSize="4rem"
          enableShadows={true}
          enableOnHover={false}
          className="text-[4rem] font-bold tracking-tighter text-white">
          {APP_NAME}
        </GlitchText>
      </div>
    </Container>
  );
}
