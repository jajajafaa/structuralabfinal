import React from 'react';
import { MovingVehicleSpec } from '../services/movingLoadEngine';
import { useTheme } from '../context/ThemeContext';

interface MovingVehicleSvgProps {
  vehicle: MovingVehicleSpec;
  frontCanvasX: number;
  rearCanvasX: number;
  contactY: number; // Y coordinate of beam top surface or truss deck line
  isFrontActive: boolean;
  isRearActive: boolean;
  p1Label: string;
  p2Label: string;
  arrowMarkerId: string;
  wheelClearance?: number;
  renderLayer?: 'all' | 'vehicle' | 'loads';
}

/**
 * Normalized 100-unit wheelbase vertical heights (above rolling plane y=0)
 * so every dimension scales strictly proportionally with wheelbasePx.
 */
const VEHICLE_TOP_UNITS: Record<MovingVehicleSpec['id'], number> = {
  car: 47,
  medium_truck: 60,
  tank: 52
};

/**
 * Renders a span-invariant, uniformly proportioned CAD vector vehicle
 * (Passenger Car, Medium Design Truck, or Military Tank) anchored strictly
 * between rearCanvasX (P2) and frontCanvasX (P1) with tires/tracks flush on
 * the rolling plane directly above the orange axle load arrows.
 */
export const MovingVehicleSvg: React.FC<MovingVehicleSvgProps> = ({
  vehicle,
  frontCanvasX,
  rearCanvasX,
  contactY,
  isFrontActive,
  isRearActive,
  p1Label,
  p2Label,
  arrowMarkerId,
  wheelClearance = 20,
  renderLayer = 'all'
}) => {
  const { isDark } = useTheme();

  // Live horizontal pixel distance between front and rear axles
  const wheelbasePx = Math.max(24, Math.abs(frontCanvasX - rearCanvasX));
  const scale = wheelbasePx / 100;
  const anchorX = Math.min(rearCanvasX, frontCanvasX);
  const rollingPlaneY = contactY - wheelClearance;

  const topUnits = VEHICLE_TOP_UNITS[vehicle.id] ?? 50;
  const vehicleTopY = rollingPlaneY - topUnits * scale;
  const badgeY = vehicleTopY - 22;

  // Prevent horizontal collision between P1 and P2 badges when wheelbasePx is narrow (long spans)
  const minBadgeGap = 68;
  const shiftEach = wheelbasePx < minBadgeGap ? (minBadgeGap - wheelbasePx) / 2 : 0;

  const guideLeftX =
    anchorX - (vehicle.id === 'car' ? 26 : vehicle.id === 'medium_truck' ? 28 : 22) * scale;
  const guideRightX =
    anchorX + (vehicle.id === 'car' ? 128 : vehicle.id === 'medium_truck' ? 126 : 122) * scale;

  const renderWheelArrow = (
    wx: number,
    badgeCenterX: number,
    label: string,
    active: boolean,
    key: string
  ) => {
    if (!active) return null;
    const arrowStartY = rollingPlaneY + 1.5;
    const arrowEndY = contactY - 3;
    const badgeW = Math.max(56, label.length * 5.6 + 10);

    return (
      <g key={key} pointerEvents="none">
        <line
          x1={wx}
          y1={arrowStartY}
          x2={wx}
          y2={arrowEndY}
          stroke="#D97706"
          strokeWidth="2.5"
          markerEnd={`url(#${arrowMarkerId})`}
        />
        <circle
          cx={wx}
          cy={contactY}
          r="2.8"
          fill={isDark ? '#F59E0B' : '#D97706'}
          stroke={isDark ? '#0F172A' : '#FFFFFF'}
          strokeWidth="1"
        />
        <rect
          x={badgeCenterX - badgeW / 2}
          y={badgeY}
          width={badgeW}
          height="15"
          rx="4"
          fill={isDark ? '#451A03' : '#FFFBEB'}
          stroke={isDark ? '#F59E0B' : '#D97706'}
          strokeWidth="1"
        />
        <text
          x={badgeCenterX}
          y={badgeY + 10.5}
          fill={isDark ? '#FDE68A' : '#B45309'}
          fontSize="8.8"
          fontFamily="monospace"
          fontWeight="bold"
          textAnchor="middle"
        >
          {label}
        </text>
      </g>
    );
  };

  /**
   * Renders a wheel in normalized 100-unit wheelbase coordinates:
   * center at (cx, -r), outer bottom resting strictly flush on y = 0.
   */
  const renderNormalizedWheel = (
    cx: number,
    r: number,
    active: boolean,
    withSpokes = false
  ) => {
    const cy = -r;
    const sidewallR = r * 0.78;
    const rimLipR = r * 0.58;
    const rimR = r * 0.52;
    const hubR = r * 0.21;
    const nutR = r * 0.085;
    const spokeW = r * 0.095;
    const treadRingW = r * 0.11;

    return (
      <g opacity={active ? 1 : 0.48}>
        {/* Outer Rubber Tire (exact bottom at cy + r = 0) */}
        <circle cx={cx} cy={cy} r={r} fill="#0F172A" />
        {/* Subtle Tire Sidewall Contour for contrast against dark wheel-well liner */}
        <circle
          cx={cx}
          cy={cy}
          r={r - treadRingW * 0.5}
          fill="none"
          stroke={isDark ? '#64748B' : '#334155'}
          strokeWidth={treadRingW}
        />
        <circle cx={cx} cy={cy} r={sidewallR} fill="#1E293B" />
        {/* Alloy Rim Lip & Face */}
        <circle cx={cx} cy={cy} r={rimLipR} fill="#94A3B8" />
        <circle cx={cx} cy={cy} r={rimR} fill="#F1F5F9" />
        {withSpokes &&
          [0, 72, 144, 216, 288].map(deg => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={cx + Math.cos(rad) * (hubR * 0.85)}
                y1={cy + Math.sin(rad) * (hubR * 0.85)}
                x2={cx + Math.cos(rad) * (rimR * 0.92)}
                y2={cy + Math.sin(rad) * (rimR * 0.92)}
                stroke="#475569"
                strokeWidth={spokeW}
                strokeLinecap="round"
              />
            );
          })}
        <circle cx={cx} cy={cy} r={hubR} fill="#334155" />
        <circle cx={cx} cy={cy} r={nutR} fill="#CBD5E1" />
      </g>
    );
  };

  const showVehicle = renderLayer === 'all' || renderLayer === 'vehicle';
  const showLoads = renderLayer === 'all' || renderLayer === 'loads';

  return (
    <g pointerEvents="none">
      {showVehicle && (
        <>
          {/* Tire / Track Rolling Plane Guide */}
          <line
            x1={guideLeftX}
            y1={rollingPlaneY}
            x2={guideRightX}
            y2={rollingPlaneY}
            stroke="#D97706"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.5"
          />

          {/* Uniformly Scaled Vehicle Group: (0, 0) = Rear Axle Contact, (100, 0) = Front Axle Contact */}
          <g transform={`translate(${anchorX}, ${rollingPlaneY}) scale(${scale})`}>
        {/* 1. PASSENGER CAR (Modern Sedan / Crossover SUV in Cobalt Blue #0284C7) */}
        {vehicle.id === 'car' && (() => {
          const wheelR = 11.2;
          const archR = 13.8;
          const sillY = -5.2;
          // Exact circle-sill intersection for wheel center cy = -wheelR
          const archDx = Math.sqrt(Math.max(0, archR * archR - Math.pow(sillY - (-wheelR), 2)));
          const rearArchL = 0 - archDx;
          const rearArchR = 0 + archDx;
          const frontArchL = 100 - archDx;
          const frontArchR = 100 + archDx;

          const bodyLeftX = -21;
          const bodyRightX = 123;
          const beltY = -28;
          const roofY = -44.5;

          const cabinStartX = -9;
          const cabinEndX = 85;
          const roofStartX = 13;
          const roofEndX = 59;
          const roofMidX = 36;
          const midPillarX = 35;
          const midBeltPillarX = 36.5;

          const glassFill = isDark ? '#0F172A' : '#1E293B';
          const glassAccent = isDark ? '#38BDF8' : '#7DD3FC';

          return (
            <g>
              {/* Dark Recessed Wheel-Well Liners (large-arc-flag=1 arches over top of tires) */}
              <path
                d={`M ${rearArchL.toFixed(2)} ${sillY} A ${archR} ${archR} 0 1 1 ${rearArchR.toFixed(2)} ${sillY} Z`}
                fill="#0B1220"
                opacity="0.92"
              />
              <path
                d={`M ${frontArchL.toFixed(2)} ${sillY} A ${archR} ${archR} 0 1 1 ${frontArchR.toFixed(2)} ${sillY} Z`}
                fill="#0B1220"
                opacity="0.92"
              />

              {/* Sculpted Lower Body with True Wheel-Well Arch Cutouts (large-arc-flag=1) & Sloped Hood */}
              <path
                d={[
                  `M ${bodyLeftX + 2.5} ${sillY}`,
                  `L ${bodyLeftX + 0.5} ${sillY - 7}`,
                  `L ${bodyLeftX + 2} ${beltY + 3.5}`,
                  `Q ${cabinStartX - 3} ${beltY} ${cabinStartX} ${beltY}`,
                  `L ${cabinEndX} ${beltY}`,
                  `Q ${cabinEndX + 22} ${beltY + 0.6} ${bodyRightX - 1.5} ${sillY - 12.8}`,
                  `L ${bodyRightX} ${sillY - 3}`,
                  `L ${bodyRightX - 3} ${sillY}`,
                  `L ${frontArchR.toFixed(2)} ${sillY}`,
                  `A ${archR} ${archR} 0 1 0 ${frontArchL.toFixed(2)} ${sillY}`,
                  `L ${rearArchR.toFixed(2)} ${sillY}`,
                  `A ${archR} ${archR} 0 1 0 ${rearArchL.toFixed(2)} ${sillY}`,
                  'Z'
                ].join(' ')}
                fill="#0284C7"
                stroke={isDark ? '#38BDF8' : '#0369A1'}
                strokeWidth="1.35"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />

              {/* Subtle Wheel-Arch Fender Trim Arcs */}
              <path
                d={`M ${rearArchL.toFixed(2)} ${sillY} A ${archR} ${archR} 0 1 1 ${rearArchR.toFixed(2)} ${sillY}`}
                fill="none"
                stroke={isDark ? '#1E293B' : '#0C4A6E'}
                strokeWidth="1.4"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={`M ${frontArchL.toFixed(2)} ${sillY} A ${archR} ${archR} 0 1 1 ${frontArchR.toFixed(2)} ${sillY}`}
                fill="none"
                stroke={isDark ? '#1E293B' : '#0C4A6E'}
                strokeWidth="1.4"
                vectorEffect="non-scaling-stroke"
              />

              {/* Side Character Crease & Door Seam */}
              <line
                x1={rearArchR + 2.5}
                y1={beltY + 7.5}
                x2={frontArchL - 2.5}
                y2={beltY + 7}
                stroke="#7DD3FC"
                strokeWidth="1.1"
                opacity="0.72"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={midBeltPillarX}
                y1={beltY + 0.8}
                x2={midBeltPillarX}
                y2={sillY - 2.2}
                stroke="#0369A1"
                strokeWidth="0.95"
                opacity="0.65"
                vectorEffect="non-scaling-stroke"
              />

              {/* Painted Roof Arch & Greenhouse Outer Shell */}
              <path
                d={`M ${cabinStartX} ${beltY + 0.5} L ${roofStartX} ${roofY} Q ${roofMidX} ${roofY - 3} ${roofEndX} ${roofY} L ${cabinEndX} ${beltY + 0.5} Z`}
                fill="#0284C7"
                stroke={isDark ? '#38BDF8' : '#0369A1'}
                strokeWidth="1.3"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />

              {/* Tinted Rear & Front Side Windows */}
              <path
                d={`M ${cabinStartX + 4.5} ${beltY - 1} L ${roofStartX + 2.2} ${roofY + 2.2} L ${midPillarX - 1.6} ${roofY + 1.5} L ${midBeltPillarX - 1.4} ${beltY - 1} Z`}
                fill={glassFill}
                stroke="#0369A1"
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={`M ${midBeltPillarX + 1.4} ${beltY - 1} L ${midPillarX + 1.6} ${roofY + 1.5} L ${roofEndX - 2.2} ${roofY + 2.2} L ${cabinEndX - 4.5} ${beltY - 1} Z`}
                fill={glassFill}
                stroke="#0369A1"
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
              />

              {/* Diagonal Window Reflection Sheen */}
              <polygon
                points={`${midBeltPillarX + 5},${beltY - 1.8} ${midPillarX + 4},${roofY + 3} ${midPillarX + 11},${roofY + 3} ${midBeltPillarX + 12},${beltY - 1.8}`}
                fill={glassAccent}
                opacity="0.24"
              />

              {/* Side Mirror, Rocker Sill Accent, LED Headlight & Taillight */}
              <rect x={cabinEndX - 5} y={beltY - 1.5} width="4.2" height="2.8" rx="1" fill="#0369A1" />
              <rect
                x={rearArchR + 1}
                y={sillY - 2}
                width={frontArchL - rearArchR - 2}
                height="2"
                rx="0.8"
                fill="#0F172A"
                opacity="0.55"
              />
              <path
                d={`M ${bodyRightX - 7.5} ${beltY + 10.5} L ${bodyRightX - 1.5} ${beltY + 12} L ${bodyRightX - 1.8} ${beltY + 15.2} L ${bodyRightX - 7.5} ${beltY + 14} Z`}
                fill="#FEF08A"
              />
              <rect x={bodyLeftX + 1} y={beltY + 6} width="4.5" height="4.2" rx="1" fill="#F43F5E" />

              {/* Wheels strictly centered at x=0 (P2) and x=100 (P1) */}
              {renderNormalizedWheel(0, wheelR, isRearActive, true)}
              {renderNormalizedWheel(100, wheelR, isFrontActive, true)}
            </g>
          );
        })()}

        {/* 2. MEDIUM DESIGN TRUCK (Span-Invariant Proportional Box Truck) */}
        {vehicle.id === 'medium_truck' && (() => {
          const wheelR = 13.0;
          const bodyLeftX = -24;
          const bodyRightX = 122;
          const bodyW = bodyRightX - bodyLeftX; // 146
          const chassisTopY = -18;
          const cargoTopY = -60;
          const cargoW = 100; // -24 to 76
          const cabX = 80;
          const cabW = 42; // 80 to 122
          const cabTopY = -54;

          return (
            <g>
              {/* Steel Chassis Frame */}
              <rect x={bodyLeftX} y={chassisTopY} width={bodyW} height="6" rx="1.5" fill="#334155" />

              {/* Cargo Box */}
              <rect
                x={bodyLeftX}
                y={cargoTopY}
                width={cargoW}
                height={chassisTopY - cargoTopY}
                rx="2.5"
                fill="#F8FAFC"
                stroke="#0284C7"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
              {/* Cargo Structural Ribs & Blue Stripe */}
              <rect x={bodyLeftX + 2} y={-40} width={cargoW - 4} height="4.5" fill="#BAE6FD" />
              {[0.25, 0.5, 0.75].map((frac, idx) => (
                <line
                  key={idx}
                  x1={bodyLeftX + cargoW * frac}
                  y1={cargoTopY + 2}
                  x2={bodyLeftX + cargoW * frac}
                  y2={chassisTopY - 1.5}
                  stroke="#CBD5E1"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              ))}

              {/* Forward Cab */}
              <path
                d={`M ${cabX} ${chassisTopY} L ${cabX} ${cabTopY} L ${cabX + cabW * 0.65} ${cabTopY} L ${bodyRightX} ${chassisTopY - 16} L ${bodyRightX} ${chassisTopY} Z`}
                fill="#0284C7"
                stroke={isDark ? '#38BDF8' : '#0369A1'}
                strokeWidth="1.4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {/* Cab Windshield */}
              <polygon
                points={`${cabX + cabW * 0.30},${cabTopY + 3.5} ${cabX + cabW * 0.62},${cabTopY + 3.5} ${bodyRightX - 3.5},${chassisTopY - 17} ${cabX + cabW * 0.30},${chassisTopY - 17}`}
                fill={isDark ? '#0F172A' : '#E0F2FE'}
                stroke="#0369A1"
                strokeWidth="0.7"
                vectorEffect="non-scaling-stroke"
              />
              {/* Headlight & Front Bumper */}
              <rect x={bodyRightX - 5} y={chassisTopY - 8} width="4.2" height="4" rx="1" fill="#FDE047" />
              <rect x={bodyRightX - 3.5} y={chassisTopY - 1} width="4.5" height="4.2" rx="1" fill="#1E293B" />

              {/* Wheels strictly centered at x=0 (P2) and x=100 (P1) */}
              {renderNormalizedWheel(0, wheelR, isRearActive, false)}
              {renderNormalizedWheel(100, wheelR, isFrontActive, false)}
            </g>
          );
        })()}

        {/* 3. MILITARY TANK ("Tank Tempur (Beban Militer)" — Uniformly Scaled) */}
        {vehicle.id === 'tank' && (() => {
          const roadWheelR = 8.2;
          const roadWheelY = -roadWheelR; // Track bottom rests flush on y = 0
          const sprocketR = 7.2;
          const trackLeftX = -18;
          const trackRightX = 118;
          const trackW = trackRightX - trackLeftX; // 136
          const rearIdlerX = -10.5;
          const frontSprocketX = 110.5;
          const sprocketY = -12.5;
          const trackTopY = -18.5;

          const skirtTopY = -21;
          const skirtBottomY = -7.5;
          const hullTopY = -34;
          const turretLeftX = 16;
          const turretRightX = 84;
          const turretW = turretRightX - turretLeftX; // 68
          const turretTopY = -48;
          const barrelY = -41.5;
          const barrelTipX = 152;
          const evacuatorX = 114;

          const armorDark = '#365314';
          const armorBase = '#3F6212';
          const armorLight = '#4D7C0F';
          const armorStroke = isDark ? '#84CC16' : '#1A2E05';
          const armorStrokeAlpha = isDark ? 0.72 : 1;

          const trackLoopPath = [
            `M 0 0`,
            `L 100 0`,
            `L ${trackRightX} ${sprocketY + sprocketR * 0.35}`,
            `Q ${trackRightX + 1.5} ${trackTopY} ${frontSprocketX} ${trackTopY}`,
            `L ${rearIdlerX} ${trackTopY}`,
            `Q ${trackLeftX - 1.5} ${trackTopY} ${trackLeftX} ${sprocketY + sprocketR * 0.35}`,
            'Z'
          ].join(' ');

          return (
            <g>
              {/* Armored Caterpillar Track Loop */}
              <path
                d={trackLoopPath}
                fill="#1E293B"
                stroke="#0F172A"
                strokeWidth="2.4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {/* Track Tread Cleats Outline */}
              <path
                d={trackLoopPath}
                fill="none"
                stroke={isDark ? '#94A3B8' : '#475569'}
                strokeWidth="1.2"
                strokeDasharray="3.5 3"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />

              {/* Elevated Rear Idler & Front Drive Sprocket */}
              {[rearIdlerX, frontSprocketX].map((sx, idx) => (
                <g key={`sprocket-${idx}`}>
                  <circle
                    cx={sx}
                    cy={sprocketY}
                    r={sprocketR}
                    fill="#0F172A"
                    stroke={isDark ? '#64748B' : '#334155'}
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <circle cx={sx} cy={sprocketY} r={sprocketR * 0.56} fill={armorBase} />
                  <circle cx={sx} cy={sprocketY} r={sprocketR * 0.24} fill="#94A3B8" />
                </g>
              ))}

              {/* 5 Internal Bogie Road Wheels aligned cleanly from x=0 (P2) to x=100 (P1) */}
              {[0, 25, 50, 75, 100].map((rx, idx) => {
                const isEndpointActive =
                  (idx === 0 && !isRearActive) || (idx === 4 && !isFrontActive) ? 0.55 : 1;
                return (
                  <g key={`road-wheel-${idx}`} opacity={isEndpointActive}>
                    <circle
                      cx={rx}
                      cy={roadWheelY}
                      r={roadWheelR}
                      fill="#0F172A"
                      stroke={isDark ? '#64748B' : '#334155'}
                      strokeWidth="1.15"
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle cx={rx} cy={roadWheelY} r={roadWheelR * 0.62} fill={armorLight} />
                    <circle cx={rx} cy={roadWheelY} r={roadWheelR * 0.25} fill="#1E293B" />
                  </g>
                );
              })}

              {/* Armored Ballistic Track Side Skirt */}
              <path
                d={`M ${trackLeftX + 2} ${skirtTopY} L ${trackRightX - 2} ${skirtTopY} L ${trackRightX - 6} ${skirtBottomY} L ${trackLeftX + 5} ${skirtBottomY} Z`}
                fill={armorDark}
                stroke={armorStroke}
                strokeOpacity={armorStrokeAlpha}
                strokeWidth="1.2"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {[0.2, 0.4, 0.6, 0.8].map((frac, idx) => (
                <line
                  key={`skirt-seam-${idx}`}
                  x1={trackLeftX + 4 + (trackW - 8) * frac}
                  y1={skirtTopY + 1}
                  x2={trackLeftX + 4 + (trackW - 8) * frac}
                  y2={skirtBottomY - 1}
                  stroke="#1A2E05"
                  strokeWidth="1"
                  opacity="0.7"
                  vectorEffect="non-scaling-stroke"
                />
              ))}

              {/* Sloped Tactical Armored Hull */}
              <path
                d={[
                  `M ${trackLeftX + 4} ${skirtTopY + 1.5}`,
                  `L ${trackLeftX + 6} ${hullTopY + 2}`,
                  `L 80 ${hullTopY}`,
                  `L ${trackRightX - 3} ${skirtTopY - 0.5}`,
                  `L ${trackRightX - 3} ${skirtTopY + 1.5}`,
                  'Z'
                ].join(' ')}
                fill={armorBase}
                stroke={armorStroke}
                strokeOpacity={armorStrokeAlpha}
                strokeWidth="1.3"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {/* Rear Engine Deck Louvers & Front Glacis Headlamp */}
              {[-6, 1, 8].map((lx, idx) => (
                <line
                  key={`louver-${idx}`}
                  x1={lx}
                  y1={hullTopY + 3}
                  x2={lx}
                  y2={skirtTopY - 1.5}
                  stroke="#1A2E05"
                  strokeWidth="1.15"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <rect x={trackRightX - 11} y={-27} width="3.8" height="2.8" rx="0.8" fill="#FEF08A" />

              {/* Main Smoothbore Cannon Barrel + Bore Evacuator + Muzzle Brake */}
              <g>
                <rect
                  x={turretRightX - 5}
                  y={barrelY - 2}
                  width={barrelTipX - turretRightX + 5}
                  height="4"
                  rx="1"
                  fill={armorDark}
                  stroke={armorStroke}
                  strokeOpacity={armorStrokeAlpha}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <rect
                  x={evacuatorX - 7}
                  y={barrelY - 3.2}
                  width="14"
                  height="6.4"
                  rx="1.5"
                  fill={armorLight}
                  stroke={armorStroke}
                  strokeOpacity={armorStrokeAlpha}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <rect
                  x={barrelTipX - 7}
                  y={barrelY - 3.4}
                  width="7.5"
                  height="6.8"
                  rx="1"
                  fill="#1E293B"
                  stroke={isDark ? '#94A3B8' : '#0F172A'}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              </g>

              {/* Low-Profile Angled Composite Turret */}
              <path
                d={[
                  `M ${turretLeftX} ${hullTopY}`,
                  `L ${turretLeftX + 5} ${turretTopY + 2}`,
                  `L ${turretLeftX + turretW * 0.62} ${turretTopY}`,
                  `L ${turretRightX} ${turretTopY + 6.5}`,
                  `L ${turretRightX - 6} ${hullTopY}`,
                  'Z'
                ].join(' ')}
                fill={armorLight}
                stroke={armorStroke}
                strokeOpacity={armorStrokeAlpha}
                strokeWidth="1.35"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {/* Turret Cheek Shadow, Commander Cupola & Optic Sight */}
              <polygon
                points={`${turretLeftX + turretW * 0.62},${turretTopY + 1.2} ${turretRightX - 2.2},${turretTopY + 6.5} ${turretRightX - 6.8},${hullTopY - 1.2} ${turretLeftX + turretW * 0.58},${hullTopY - 1.2}`}
                fill={armorBase}
                opacity="0.72"
              />
              <rect
                x={turretLeftX + turretW * 0.24}
                y={turretTopY - 4}
                width="15"
                height="4"
                rx="1.2"
                fill={armorDark}
                stroke={armorStroke}
                strokeOpacity={armorStrokeAlpha}
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
              <rect x={turretLeftX + turretW * 0.56} y={turretTopY - 2.6} width="5.5" height="2.6" rx="0.6" fill="#38BDF8" />
            </g>
          );
        })()}
          </g>
        </>
      )}

      {/* Dual Amber Wheel / Bogie Load Arrows (#D97706) in crisp pixel coordinates */}
      {showLoads && (
        <>
          {renderWheelArrow(rearCanvasX, rearCanvasX - shiftEach, p2Label, isRearActive, 'rear-wheel-arrow')}
          {renderWheelArrow(frontCanvasX, frontCanvasX + shiftEach, p1Label, isFrontActive, 'front-wheel-arrow')}
        </>
      )}
    </g>
  );
};
