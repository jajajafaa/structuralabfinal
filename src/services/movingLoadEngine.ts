import { StructuralLoad, TrussNode, TrussNodeLoad } from '../types/structural';

export type MovingVehicleId = 'car' | 'medium_truck' | 'tank';

export interface MovingVehicleSpec {
  id: MovingVehicleId;
  name: string;
  shortName: string;
  description: string;
  totalLoadKn: number;
  frontAxleKn: number; // P1 (kN)
  rearAxleKn: number;  // P2 (kN)
  axleSpacing: number; // d (m)
}

export const MOVING_VEHICLES: MovingVehicleSpec[] = [
  {
    id: 'car',
    name: 'Mobil Penumpang (20 kN)',
    shortName: 'Mobil (20 kN)',
    description: 'P₁ = 8 kN, P₂ = 12 kN, d = 2.0 m',
    totalLoadKn: 20,
    frontAxleKn: 8,
    rearAxleKn: 12,
    axleSpacing: 2.0
  },
  {
    id: 'medium_truck',
    name: 'Truk Engkel / Sedang (50 kN)',
    shortName: 'Truk Sedang (50 kN)',
    description: 'P₁ = 15 kN, P₂ = 35 kN, d = 2.5 m',
    totalLoadKn: 50,
    frontAxleKn: 15,
    rearAxleKn: 35,
    axleSpacing: 2.5
  },
  {
    id: 'tank',
    name: 'Tank Tempur (Beban Militer)',
    shortName: 'Tank Tempur (300 kN)',
    description: 'P₁ = 150 kN, P₂ = 150 kN, d = 3.0 m',
    totalLoadKn: 300,
    frontAxleKn: 150,
    rearAxleKn: 150,
    axleSpacing: 3.0
  }
];

export function getMovingVehicleById(id: MovingVehicleId): MovingVehicleSpec {
  return MOVING_VEHICLES.find(v => v.id === id) || MOVING_VEHICLES[1];
}

export interface AxlePositionsOnSpan {
  xFront: number;
  xRear: number;
  isFrontOnSpan: boolean;
  isRearOnSpan: boolean;
}

/**
 * Computes front (P1) and rear (P2) axle coordinates and checks which axles
 * currently lie within the active structural span [spanMinX, spanMaxX].
 */
export function getVehicleAxlesOnSpan(
  xFront: number,
  spanMinX: number,
  spanMaxX: number,
  vehicle: MovingVehicleSpec
): AxlePositionsOnSpan {
  const eps = 1e-6;
  const xRear = xFront - vehicle.axleSpacing;
  const isFrontOnSpan = xFront >= spanMinX - eps && xFront <= spanMaxX + eps;
  const isRearOnSpan = xRear >= spanMinX - eps && xRear <= spanMaxX + eps;
  return {
    xFront,
    xRear,
    isFrontOnSpan,
    isRearOnSpan
  };
}

/**
 * Appends active moving wheel point loads (P1 at x_depan, P2 at x_belakang = x_depan - d)
 * onto a copy of the static beam loads without mutating the original array.
 * Only axles inside [0, beamLength] load the beam.
 */
export function buildBeamMovingLoads(
  staticLoads: StructuralLoad[],
  beamLength: number,
  xFront: number,
  vehicle: MovingVehicleSpec
): StructuralLoad[] {
  if (!Number.isFinite(beamLength) || beamLength <= 0) {
    return staticLoads;
  }

  const axles = getVehicleAxlesOnSpan(xFront, 0, beamLength, vehicle);
  const dynamicLoads: StructuralLoad[] = [];

  if (axles.isFrontOnSpan) {
    const pos = Math.max(0, Math.min(beamLength, Number(axles.xFront.toFixed(4))));
    dynamicLoads.push({
      id: '__moving-axle-front__',
      type: 'point',
      startPos: pos,
      magnitude: vehicle.frontAxleKn,
      direction: 'down',
      label: `P1 (${vehicle.frontAxleKn} kN)`
    });
  }

  if (axles.isRearOnSpan) {
    const pos = Math.max(0, Math.min(beamLength, Number(axles.xRear.toFixed(4))));
    dynamicLoads.push({
      id: '__moving-axle-rear__',
      type: 'point',
      startPos: pos,
      magnitude: vehicle.rearAxleKn,
      direction: 'down',
      label: `P2 (${vehicle.rearAxleKn} kN)`
    });
  }

  return [...staticLoads, ...dynamicLoads];
}

export interface TrussDeckInfo {
  deckElevation: number;
  deckNodes: TrussNode[];
  minX: number;
  maxX: number;
  spanLength: number;
}

/**
 * Identifies the bridge floor/deck nodes of a 2D truss:
 * nodes located at the minimum Y elevation, ordered from smallest X to largest X.
 * Deduplicates coincident X coordinates at the floor elevation so panel intervals have dx > 0.
 */
export function identifyTrussDeckNodes(nodes: TrussNode[]): TrussDeckInfo {
  if (!nodes || nodes.length === 0) {
    return {
      deckElevation: 0,
      deckNodes: [],
      minX: 0,
      maxX: 0,
      spanLength: 0
    };
  }

  const minY = Math.min(...nodes.map(n => n.y));
  const rawFloor = nodes
    .filter(n => Math.abs(n.y - minY) <= 1e-4)
    .sort((a, b) => a.x - b.x);

  const deckNodes: TrussNode[] = [];
  for (const node of rawFloor) {
    const prev = deckNodes[deckNodes.length - 1];
    if (!prev || node.x - prev.x > 1e-5) {
      deckNodes.push(node);
    }
  }

  if (deckNodes.length === 0) {
    return {
      deckElevation: minY,
      deckNodes: [],
      minX: 0,
      maxX: 0,
      spanLength: 0
    };
  }

  const minX = deckNodes[0].x;
  const maxX = deckNodes[deckNodes.length - 1].x;

  return {
    deckElevation: minY,
    deckNodes,
    minX,
    maxX,
    spanLength: Math.max(0, maxX - minX)
  };
}

export interface EquivalentNodalDistribution {
  deckInfo: TrussDeckInfo;
  axles: AxlePositionsOnSpan;
  equivalentLoads: TrussNodeLoad[];
}

/**
 * Distributes each active axle load (P1 at x_front, P2 at x_rear) onto the two
 * adjacent bridge floor nodes (x_i <= x_wheel <= x_j) using simple beam equilibrium:
 *   Fy_i = -P * (x_j - x_wheel) / (x_j - x_i)
 *   Fy_j = -P * (x_wheel - x_i) / (x_j - x_i)
 */
export function computeTrussEquivalentNodalLoads(
  nodes: TrussNode[],
  xFront: number,
  vehicle: MovingVehicleSpec
): EquivalentNodalDistribution {
  const deckInfo = identifyTrussDeckNodes(nodes);
  const { deckNodes, minX, maxX } = deckInfo;

  const axles = getVehicleAxlesOnSpan(xFront, minX, maxX, vehicle);

  if (deckNodes.length < 2 || deckInfo.spanLength <= 1e-5) {
    return {
      deckInfo,
      axles,
      equivalentLoads: []
    };
  }

  const nodalFyMap = new Map<string, number>();

  const distributeAxle = (xWheel: number, loadKn: number) => {
    const eps = 1e-6;
    if (xWheel < minX - eps || xWheel > maxX + eps) return;
    const clampedX = Math.max(minX, Math.min(maxX, xWheel));

    // Locate flanking deck nodes x_i <= clampedX <= x_j
    let leftIdx = 0;
    for (let k = 0; k < deckNodes.length - 1; k++) {
      if (clampedX >= deckNodes[k].x - eps && clampedX <= deckNodes[k + 1].x + eps) {
        leftIdx = k;
        break;
      }
      if (clampedX > deckNodes[k + 1].x) {
        leftIdx = k + 1;
      }
    }

    if (leftIdx >= deckNodes.length - 1) {
      leftIdx = deckNodes.length - 2;
    }

    const nodeI = deckNodes[leftIdx];
    const nodeJ = deckNodes[leftIdx + 1];
    const panelLen = nodeJ.x - nodeI.x;

    if (panelLen <= 1e-7) {
      nodalFyMap.set(nodeI.id, (nodalFyMap.get(nodeI.id) || 0) - loadKn);
      return;
    }

    const ratioJ = Math.max(0, Math.min(1, (clampedX - nodeI.x) / panelLen));
    const ratioI = 1 - ratioJ;

    const fyI = -loadKn * ratioI;
    const fyJ = -loadKn * ratioJ;

    if (Math.abs(fyI) > 1e-6) {
      nodalFyMap.set(nodeI.id, (nodalFyMap.get(nodeI.id) || 0) + fyI);
    }
    if (Math.abs(fyJ) > 1e-6) {
      nodalFyMap.set(nodeJ.id, (nodalFyMap.get(nodeJ.id) || 0) + fyJ);
    }
  };

  if (axles.isFrontOnSpan) {
    distributeAxle(axles.xFront, vehicle.frontAxleKn);
  }
  if (axles.isRearOnSpan) {
    distributeAxle(axles.xRear, vehicle.rearAxleKn);
  }

  const equivalentLoads: TrussNodeLoad[] = [];
  deckNodes.forEach(node => {
    const fy = nodalFyMap.get(node.id);
    if (fy !== undefined && Math.abs(fy) > 1e-4) {
      equivalentLoads.push({
        id: `__moving-truss-${node.id}__`,
        nodeId: node.id,
        Fx: 0,
        Fy: Number(fy.toFixed(4))
      });
    }
  });

  return {
    deckInfo,
    axles,
    equivalentLoads
  };
}

/**
 * Combines static truss loads (optionally) with equivalent moving vehicle nodal loads
 * without mutating the user's static load array.
 */
export function mergeTrussLoads(
  staticLoads: TrussNodeLoad[],
  equivalentLoads: TrussNodeLoad[],
  includeStatic: boolean
): TrussNodeLoad[] {
  if (!includeStatic) {
    return equivalentLoads;
  }
  return [...staticLoads, ...equivalentLoads];
}
