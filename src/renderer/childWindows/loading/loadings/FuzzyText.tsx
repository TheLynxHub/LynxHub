import {APP_NAME} from '@lynx_common/consts';

import FuzzyText from '../animations/FuzzyText';
import Container from '../Container';

/**
 * Loading screen component featuring FuzzyText animation.
 */
export default function FuzzyTextLoading() {
  return (
    <Container>
      <div className="text-center">
        <FuzzyText
          color="#ffffff"
          fontWeight={700}
          fontSize="3.2rem"
          enableHover={false}
          baseIntensity={0.25}
          hoverIntensity={0.5}>
          {APP_NAME}
        </FuzzyText>
      </div>
    </Container>
  );
}
