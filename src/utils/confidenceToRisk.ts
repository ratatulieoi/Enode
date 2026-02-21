import { RiskLevel } from '../types';

export function confidenceToRiskLevel(confidence: number): RiskLevel {
  if (confidence >= 0.8) {
    return 'low';
  } else if (confidence >= 0.5) {
    return 'medium';
  } else if (confidence >= 0.3) {
    return 'high';
  } else {
    return 'critical';
  }
}

export function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}
