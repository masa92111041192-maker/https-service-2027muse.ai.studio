import type {
  DeploymentAnalysisResult,
  RaceData,
  SimulationTimeline,
} from '../types/racing';

/**
 * Extension point contracts for upcoming phases.
 * Prediction logic, AI deployment analysis, and race animation are intentionally
 * NOT implemented in this release.
 */

export interface FormationEngine {
  readonly id: string;
  calculate(race: RaceData): Promise<SimulationTimeline>;
}

export interface DeploymentAnalyzer {
  readonly id: string;
  analyze(race: RaceData): Promise<DeploymentAnalysisResult>;
}

export interface EngineAvailability {
  formationEngineReady: boolean;
  aiAnalyzerReady: boolean;
  animationRendererReady: boolean;
}

export function getEngineAvailability(): EngineAvailability {
  return {
    formationEngineReady: false,
    aiAnalyzerReady: false,
    animationRendererReady: false,
  };
}
