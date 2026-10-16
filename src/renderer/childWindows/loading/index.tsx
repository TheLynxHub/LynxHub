import '@lynx_shared/styles.css';

import applicationIpc from '@lynx_shared/ipc/application';
import {createRoot} from 'react-dom/client';

import AcidSquaresLoading from './loadings/AcidSquares';
import AeroShardsLoading from './loadings/AeroShards';
import CrystalizedBallLoading from './loadings/CrystalizedBall';
import FluxLinesLoading from './loadings/FluxLines';
import FuzzyTextLoading from './loadings/FuzzyText';
import GhostFibersLoading from './loadings/GhostFibers';
import GlitchTextLoading from './loadings/GlitchText';
import GradientWavesLoading from './loadings/GradientWaves';
import GrainientLoading from './loadings/Grainient';
import LightPillarLoading from './loadings/LightPillar';
import LightTunnelLoading from './loadings/LightTunnel';
import LiquidChromeLoading from './loadings/LiquidChrome';
import LiquidEtherLoading from './loadings/LiquidEther';
import MoltenMetalLoading from './loadings/MoltenMetal';
import PixelSnowLoading from './loadings/PixelSnow';
import PlasmaLoading from './loadings/Plasma';
import RippleLoading from './loadings/Ripple';
import SimpleLoading from './loadings/Simple';
import ThreadsLoading from './loadings/Threads';
import TopographyLoading from './loadings/Topography';
import WebThreadsLoading from './loadings/WebThreads';

/**
 * Initializes the loading screen.
 * It checks if loading animations are disabled and selects a random animation component accordingly.
 */
applicationIpc.invoke.disableLoadingAnimations().then(isDisabled => {
  let TargetComponent = SimpleLoading;

  if (!isDisabled) {
    const components = [
      ThreadsLoading,
      LiquidChromeLoading,
      RippleLoading,
      LightPillarLoading,
      PlasmaLoading,
      AcidSquaresLoading,
      AeroShardsLoading,
      CrystalizedBallLoading,
      FluxLinesLoading,
      FuzzyTextLoading,
      GhostFibersLoading,
      GlitchTextLoading,
      GradientWavesLoading,
      GrainientLoading,
      LightTunnelLoading,
      LiquidEtherLoading,
      MoltenMetalLoading,
      PixelSnowLoading,
      TopographyLoading,
      WebThreadsLoading,
    ];
    const randomIndex = Math.floor(Math.random() * components.length);
    TargetComponent = components[randomIndex];
  }

  createRoot(document.getElementById('root') as HTMLElement).render(<TargetComponent />);
});
