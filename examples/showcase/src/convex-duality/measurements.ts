import type { Tetrahedralization } from '@holotope/core';
import { convexStatistics4, massPropertiesFromConvexBoundary4 } from '@holotope/physics';

// Presentation state belongs to the exhibit, independently of the integration.
export function measure(boundary: Tetrahedralization, revision: number, density = 1) {
  try {
    const metrics = convexStatistics4(massPropertiesFromConvexBoundary4(boundary, { density }));
    return { status: 'full' as const, revision, ...metrics };
  } catch (e) {
    return {
      status: 'indeterminate' as const,
      revision,
      reason: e instanceof Error ? e.message : String(e)
    };
  }
}
