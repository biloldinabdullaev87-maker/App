import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useReducedMotion } from 'motion/react';
import * as THREE from 'three';
import {
  createTesseractEdges,
  createTesseractVertices,
  projectVertex4Dto3D,
  type TesseractEdge,
  type Vec3Tuple,
} from './tesseractMath';
import {
  CanvasErrorBoundary,
  detectSoftwareWebGL,
  schedulePacedInvalidate,
  StudioEnvironmentSetup,
} from './webGlStudioUtils';

const TESSERACT_VERTICES = createTesseractVertices();
const TESSERACT_EDGES = createTesseractEdges();
const OUTER_EDGES = TESSERACT_EDGES.filter((e) => e.group === 'outer');
const INNER_EDGES = TESSERACT_EDGES.filter((e) => e.group === 'inner');
const BRIDGE_EDGES = TESSERACT_EDGES.filter((e) => e.group === 'bridge');

// Pre-allocated scratch helpers outside render loop (zero per-frame GC)
const _upAxis = new THREE.Vector3(0, 1, 0);
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _mat = new THREE.Matrix4();

function updateStrutInstancedMesh(
  mesh: THREE.InstancedMesh | null,
  edges: TesseractEdge[],
  projected: Vec3Tuple[],
) {
  if (!mesh) return;
  for (let i = 0; i < edges.length; i += 1) {
    const edge = edges[i];
    const a = projected[edge.a];
    const b = projected[edge.b];
    _pA.set(a.x, a.y, a.z);
    _pB.set(b.x, b.y, b.z);
    _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
    _dir.subVectors(_pB, _pA);
    const len = Math.max(0.001, _dir.length());
    _dir.divideScalar(len);
    _quat.setFromUnitVectors(_upAxis, _dir);
    _scale.set(1, len, 1);
    _mat.compose(_mid, _quat, _scale);
    mesh.setMatrixAt(i, _mat);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Multi-part 4D -> 3D Apple Studio Titanium & Sapphire Tesseract:
 * 1. 12 Brushed Titanium Outer-Cell Struts
 * 2. 12 Luminous Sapphire Inner-Cell Struts
 * 3. 8 Violet-Platinum 4D W-Bridge Connectors
 * 4. 16 Polished Titanium Vertex Micro-Nodes
 * 5. Central Counter-Rotating Faceted Sapphire Core
 */
function TesseractHyperGroup({
  isDark,
  isSoftwareGl,
  accentHex,
  spinPulse,
  pointerTarget,
}: {
  isDark: boolean;
  isSoftwareGl: boolean;
  accentHex: string;
  spinPulse: number;
  pointerTarget: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const nodesRef = useRef<THREE.InstancedMesh>(null);
  const outerStrutsRef = useRef<THREE.InstancedMesh>(null);
  const innerStrutsRef = useRef<THREE.InstancedMesh>(null);
  const bridgeStrutsRef = useRef<THREE.InstancedMesh>(null);

  const { gl, invalidate } = useThree();
  const pendingRef = useRef({ timerId: 0, scheduled: false });
  const xwAngleRef = useRef(0.62);
  const yzAngleRef = useRef(0.38);
  const yawAngleRef = useRef(0.45);
  const spinVelocityRef = useRef(0);
  const lastPulseRef = useRef(spinPulse);
  const lastClockRef = useRef<number | null>(null);

  const projectedRef = useRef<Vec3Tuple[]>(
    Array.from({ length: 16 }, () => ({ x: 0, y: 0, z: 0 })),
  );

  // Shared geometries disposed cleanly on unmount
  const strutOuterGeo = useMemo(() => new THREE.CylinderGeometry(0.028, 0.028, 1, 10), []);
  const strutInnerGeo = useMemo(() => new THREE.CylinderGeometry(0.032, 0.032, 1, 10), []);
  const strutBridgeGeo = useMemo(() => new THREE.CylinderGeometry(0.022, 0.022, 1, 8), []);
  const nodeGeo = useMemo(() => new THREE.SphereGeometry(0.052, 12, 12), []);

  useEffect(() => {
    return () => {
      strutOuterGeo.dispose();
      strutInnerGeo.dispose();
      strutBridgeGeo.dispose();
      nodeGeo.dispose();
    };
  }, [strutOuterGeo, strutInnerGeo, strutBridgeGeo, nodeGeo]);

  useEffect(() => {
    [nodesRef.current, outerStrutsRef.current, innerStrutsRef.current, bridgeStrutsRef.current].forEach(
      (mesh) => {
        if (mesh) mesh.frustumCulled = false;
      },
    );
  }, []);

  useEffect(() => {
    if (spinPulse !== lastPulseRef.current) {
      lastPulseRef.current = spinPulse;
      spinVelocityRef.current = Math.min(8.5, spinVelocityRef.current + 4.4);
      invalidate();
    }
  }, [spinPulse, invalidate]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastClockRef.current = performance.now();
        invalidate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (pendingRef.current.timerId) {
        window.clearTimeout(pendingRef.current.timerId);
        pendingRef.current.timerId = 0;
        pendingRef.current.scheduled = false;
      }
    };
  }, [invalidate]);

  useFrame(() => {
    const root = rootRef.current;
    if (!root) return;

    const now = performance.now();
    const rawDt =
      lastClockRef.current === null ? 0.016 : (now - lastClockRef.current) / 1000;
    lastClockRef.current = now;
    const dt = Math.min(Math.max(rawDt, 0.008), 0.12);

    const speedBoost = spinVelocityRef.current;
    spinVelocityRef.current = THREE.MathUtils.damp(speedBoost, 0, 4.2, dt);

    xwAngleRef.current += dt * (0.72 + speedBoost * 0.9);
    yzAngleRef.current += dt * (0.44 + speedBoost * 0.55);
    yawAngleRef.current += dt * (0.48 + speedBoost * 1.15);

    const desiredPitch = 0.28 + pointerTarget.current.y * 0.42;
    const desiredYaw = yawAngleRef.current + pointerTarget.current.x * 0.58;
    root.rotation.x = THREE.MathUtils.damp(root.rotation.x, desiredPitch, 6.5, dt);
    root.rotation.y = THREE.MathUtils.damp(root.rotation.y, desiredYaw, 8.5, dt);

    if (coreRef.current) {
      coreRef.current.rotation.y = -yawAngleRef.current * 0.9;
      coreRef.current.rotation.x = xwAngleRef.current * 0.65;
    }

    const projected = projectedRef.current;
    for (let i = 0; i < 16; i += 1) {
      const p = projectVertex4Dto3D(
        TESSERACT_VERTICES[i],
        xwAngleRef.current,
        yzAngleRef.current,
        0,
        3.35,
        0.41,
        projected[i],
      );
      if (nodesRef.current) {
        _mid.set(p.x, p.y, p.z);
        _quat.identity();
        _scale.set(1, 1, 1);
        _mat.compose(_mid, _quat, _scale);
        nodesRef.current.setMatrixAt(i, _mat);
      }
    }
    if (nodesRef.current) {
      nodesRef.current.instanceMatrix.needsUpdate = true;
    }

    updateStrutInstancedMesh(outerStrutsRef.current, OUTER_EDGES, projected);
    updateStrutInstancedMesh(innerStrutsRef.current, INNER_EDGES, projected);
    updateStrutInstancedMesh(bridgeStrutsRef.current, BRIDGE_EDGES, projected);

    schedulePacedInvalidate(gl, invalidate, isSoftwareGl, pendingRef.current);
  });

  const sapphireColor = accentHex || '#536DFF';

  return (
    <group ref={rootRef} rotation={[0.28, 0.45, 0]}>
      {/* 1. Outer Hypercube Cell Struts (Brushed Platinum Titanium) */}
      <instancedMesh
        ref={outerStrutsRef}
        args={[strutOuterGeo, undefined, OUTER_EDGES.length]}
      >
        <meshPhysicalMaterial
          color={isDark ? '#DCE4F8' : '#4C556A'}
          metalness={isSoftwareGl ? 0.72 : 0.94}
          roughness={isSoftwareGl ? 0.28 : 0.18}
          clearcoat={0.65}
          anisotropy={0.75}
        />
      </instancedMesh>

      {/* 2. Inner Hypercube Cell Struts (Luminous Sapphire Optical Bars) */}
      <instancedMesh
        ref={innerStrutsRef}
        args={[strutInnerGeo, undefined, INNER_EDGES.length]}
      >
        <meshPhysicalMaterial
          color={sapphireColor}
          emissive={sapphireColor}
          emissiveIntensity={isDark ? 0.88 : 0.42}
          metalness={0.35}
          roughness={0.14}
          clearcoat={0.95}
        />
      </instancedMesh>

      {/* 3. 4D W-Axis Bridge Connectors */}
      <instancedMesh
        ref={bridgeStrutsRef}
        args={[strutBridgeGeo, undefined, BRIDGE_EDGES.length]}
      >
        <meshStandardMaterial
          color={isDark ? '#B9A6FF' : '#6A5CE0'}
          emissive="#7C68FF"
          emissiveIntensity={isDark ? 0.55 : 0.25}
          metalness={isSoftwareGl ? 0.52 : 0.72}
          roughness={0.26}
        />
      </instancedMesh>

      {/* 4. 16 Vertex Joint Micro-Spheres */}
      <instancedMesh
        ref={nodesRef}
        args={[nodeGeo, undefined, TESSERACT_VERTICES.length]}
      >
        <meshPhysicalMaterial
          color={isDark ? '#F0F5FF' : '#3B4254'}
          metalness={isSoftwareGl ? 0.75 : 0.95}
          roughness={0.14}
          clearcoat={0.85}
        />
      </instancedMesh>

      {/* 5. Central Faceted Sapphire Prism Core */}
      <mesh ref={coreRef} scale={0.32}>
        <octahedronGeometry args={[0.85, 0]} />
        <meshPhysicalMaterial
          color={sapphireColor}
          emissive={sapphireColor}
          emissiveIntensity={isDark ? 0.95 : 0.45}
          metalness={isSoftwareGl ? 0.2 : 0.1}
          roughness={0.08}
          clearcoat={1}
          ior={1.77}
          transmission={isSoftwareGl ? 0 : 0.62}
          thickness={0.8}
          transparent
          opacity={isSoftwareGl ? 0.86 : 0.95}
          flatShading
        />
      </mesh>
    </group>
  );
}

function StaticTesseractFallback({
  isDark,
  accentHex,
}: {
  isDark: boolean;
  accentHex: string;
}) {
  return (
    <div
      className={`w-full h-full rounded-[20px] flex items-center justify-center ${
        isDark ? 'lg-titanium-dark' : 'lg-titanium-light'
      }`}
    >
      <svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="14"
          y="14"
          width="36"
          height="36"
          rx="3"
          stroke={isDark ? 'rgba(220,228,248,0.8)' : 'rgba(68,76,96,0.8)'}
          strokeWidth="2"
        />
        <rect
          x="23"
          y="23"
          width="18"
          height="18"
          rx="2"
          stroke={accentHex}
          strokeWidth="2"
        />
        <line x1="14" y1="14" x2="23" y2="23" stroke="#9D8BFF" strokeWidth="1.6" />
        <line x1="50" y1="14" x2="41" y2="23" stroke="#9D8BFF" strokeWidth="1.6" />
        <line x1="14" y1="50" x2="23" y2="41" stroke="#9D8BFF" strokeWidth="1.6" />
        <line x1="50" y1="50" x2="41" y2="41" stroke="#9D8BFF" strokeWidth="1.6" />
      </svg>
    </div>
  );
}

/**
 * 3D/4D Rotating Apple Studio Titanium & Sapphire Tesseract Emblem
 * matching SapphireVaultEmblem's dimensions, glass container, and pointer/tap controls.
 */
export function TesseractVaultEmblem({
  isDark,
  accentHex = '#536DFF',
  onSpin,
  ariaLabel = 'Interactive 3D Tesseract Emblem',
}: {
  isDark: boolean;
  accentHex?: string;
  onSpin?: () => void;
  ariaLabel?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [spinPulse, setSpinPulse] = useState(0);
  const pointerTarget = useRef({ x: 0, y: 0 });
  const invalidateFn = useRef<(() => void) | null>(null);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  const fallback = (
    <StaticTesseractFallback isDark={isDark} accentHex={accentHex} />
  );

  if (prefersReduced) {
    return (
      <div
        data-testid="tesseract-vault-3d"
        className="w-full aspect-square shrink-0"
      >
        {fallback}
      </div>
    );
  }

  return (
    <div
      data-testid="tesseract-vault-3d"
      data-no-swipe="true"
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onClick={() => {
        setSpinPulse((p) => p + 1);
        onSpin?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setSpinPulse((p) => p + 1);
          onSpin?.();
        }
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        pointerTarget.current = { x: nx, y: ny };
        invalidateFn.current?.();
      }}
      onPointerLeave={() => {
        pointerTarget.current = { x: 0, y: 0 };
        invalidateFn.current?.();
      }}
      className={`relative w-full aspect-square rounded-[20px] shrink-0 cursor-pointer select-none touch-none overflow-hidden focus-visible:outline-2 focus-visible:outline-[#536DFF]/70 ${
        isDark ? 'lg-titanium-dark' : 'lg-titanium-light'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 rounded-full opacity-60"
        style={{
          background: isDark
            ? `radial-gradient(circle, ${accentHex}44 0%, transparent 72%)`
            : `radial-gradient(circle, ${accentHex}2a 0%, transparent 72%)`,
        }}
      />
      <CanvasErrorBoundary fallback={fallback}>
        <Canvas
          frameloop="demand"
          dpr={isSoftwareGl ? 1 : [1, 1.75]}
          camera={{ position: [0, 0, 4.75], fov: 36 }}
          gl={{
            antialias: !isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.15,
          }}
          onCreated={(state) => {
            invalidateFn.current = state.invalidate;
            state.invalidate();
          }}
        >
          <StudioEnvironmentSetup />
          <hemisphereLight
            color={isDark ? '#8FA3FF' : '#D5E0FF'}
            groundColor={isDark ? '#141624' : '#94A3B8'}
            intensity={0.95}
          />
          <directionalLight
            position={[3.5, 4.5, 4]}
            intensity={2.25}
            color="#FFF7EC"
          />
          <pointLight
            position={[-3.2, -1.8, 2.5]}
            intensity={4.5}
            color={accentHex}
          />
          <pointLight position={[2.2, -2.5, -2]} intensity={3.2} color="#9D8BFF" />
          <TesseractHyperGroup
            isDark={isDark}
            isSoftwareGl={isSoftwareGl}
            accentHex={accentHex}
            spinPulse={spinPulse}
            pointerTarget={pointerTarget}
          />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
