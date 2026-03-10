import type { IScenario } from '@memlab/core';

export const leakFilter: IScenario['leakFilter'] = (
  node,
  _snapshot,
  _leakedNodeIds
) => {
  if (node.retainedSize < 40000) {
    return false;
  }
  if (node.pathEdge?.type === 'internal' || node.pathEdge?.type === 'hidden') {
    return false;
  }
  if (
    (!node.name && node.type === 'object') ||
    node.name === 'Object' ||
    node.type === 'hidden' ||
    node.type.includes('system ') ||
    node.name.includes('system ')
  ) {
    return false;
  }
  return true;
};
