import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useReducedMotion } from 'motion/react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function StudioEnvironmentSetup() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new RoomEnvironment();
    const renderTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = renderTarget.texture;
    return () => {
      scene.environment = null;
      renderTarget.dispose();
      pmrem.dispose();
      envScene.dispose();
    };
  }, [gl, scene]);

  return null;
}

/**
 * Multi-part Apple Studio Titanium & Sapphire Crystal 3D Gem Emblem:
 * 1. Faceted Sapphire Octahedron Shell
 * 2. Inner Diamond Refractor Core
 * 3. Equatorial Anodized Titanium Gimbal Ring
 * 4. Tilted Meridian Titanium Ring
 * 5. Four Cardinal Titanium Micro-Studs
 *
 * Uses `frameloop="demand"` + `THREE.MathUtils.damp` so it stays at 0% idle CPU
 * and settles smoothly after pointer hover or tap spin impulse.
 */
function SapphireGimbalGroup({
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
  const innerRingRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const { invalidate } = useThree();

  const targetYaw = useRef(0.58);
  const targetPitch = useRef(0.24);
  const lastPulse = useRef(spinPulse);

  useEffect(() => {
    if (spinPulse !== lastPulse.current) {
      lastPulse.current = spinPulse;
      targetYaw.current += Math.PI * 0.72;
      invalidate();
    }
  }, [spinPulse, invalidate]);

  const cardinalOffsets = useMemo(
    () => [
      [1.18, 0, 0] as const,
      [-1.18, 0, 0] as const,
      [0, 1.18, 0] as const,
      [0, -1.18, 0] as const,
    ],
    [],
  );

  useFrame((_state, delta) => {
    const root = rootRef.current;
    if (!root) return;
    const dt = Math.min(delta, 0.05);
    const desiredYaw = targetYaw.current + pointerTarget.current.x * 0.55;
    const desiredPitch = targetPitch.current + pointerTarget.current.y * 0.35;

    root.rotation.y = THREE.MathUtils.damp(root.rotation.y, desiredYaw, 6, dt);
    root.rotation.x = THREE.MathUtils.damp(root.rotation.x, desiredPitch, 6, dt);

    if (innerRingRef.current) {
      innerRingRef.current.rotation.z = root.rotation.y * 0.45;
    }
    if (outerRingRef.current) {
      outerRingRef.current.rotation.x = Math.PI * 0.34 + root.rotation.x * 0.4;
      outerRingRef.current.rotation.y = -root.rotation.y * 0.32;
    }

    const settling =
      Math.abs(root.rotation.y - desiredYaw) > 0.0015 ||
      Math.abs(root.rotation.x - desiredPitch) > 0.0015;
    if (settling) {
      invalidate();
    }
  });

  const titaniumColor = isDark ? '#9BA4BA' : '#5E667A';
  const sapphireColor = accentHex || '#536DFF';

  return (
    <group ref={rootRef} rotation={[0.24, 0.58, 0]}>
      {/* 1. Faceted Sapphire Outer Crystal */}
      <mesh>
        <octahedronGeometry args={[0.78, 0]} />
        <meshPhysicalMaterial
          color={sapphireColor}
          metalness={isSoftwareGl ? 0.18 : 0.08}
          roughness={0.09}
          clearcoat={1}
          clearcoatRoughness={0.06}
          ior={1.77}
          reflectivity={0.95}
          transmission={isSoftwareGl ? 0 : 0.55}
          thickness={1.2}
          transparent
          opacity={isSoftwareGl ? 0.88 : 0.96}
          flatShading
        />
      </mesh>

      {/* 2. Inner Luminous Diamond Core */}
      <mesh scale={0.54} rotation={[0.4, 0.78, 0.2]}>
        <octahedronGeometry args={[0.78, 0]} />
        <meshStandardMaterial
          color="#9D8BFF"
          emissive={sapphireColor}
          emissiveIntensity={isDark ? 1.15 : 0.65}
          metalness={0.55}
          roughness={0.18}
          flatShading
        />
      </mesh>

      {/* 3. Brushed Titanium Equatorial Gimbal */}
      <mesh ref={innerRingRef}>
        <torusGeometry args={[1.14, 0.042, 20, 72]} />
        <meshPhysicalMaterial
          color={titaniumColor}
          metalness={isSoftwareGl ? 0.68 : 0.92}
          roughness={isSoftwareGl ? 0.3 : 0.2}
          clearcoat={0.45}
          anisotropy={0.8}
        />
      </mesh>

      {/* 4. Tilted Meridian Titanium Ring */}
      <mesh ref={outerRingRef} rotation={[Math.PI * 0.34, 0.4, 0]}>
        <torusGeometry args={[1.3, 0.026, 16, 72]} />
        <meshStandardMaterial
          color={isDark ? '#B7C0D6' : '#4E5668'}
          metalness={isSoftwareGl ? 0.65 : 0.9}
          roughness={isSoftwareGl ? 0.32 : 0.22}
        />
      </mesh>

      {/* 5. Four Cardinal Brushed Titanium Micro-Studs */}
      {cardinalOffsets.map(([cx, cy, cz], idx) => (
        <mesh key={idx} position={[cx, cy, cz]}>
          <sphereGeometry args={[0.065, 16, 16]} />
          <meshStandardMaterial
            color={isDark ? '#DCE3F5' : '#6A7388'}
            metalness={isSoftwareGl ? 0.7 : 0.94}
            roughness={0.18}
          />
        </mesh>
      ))}
    </group>
  );
}

function StaticCrystalFallback({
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
        <defs>
          <linearGradient id="static-gem-grad" x1="8" y1="8" x2="56" y2="56">
            <stop offset="0%" stopColor={accentHex} />
            <stop offset="100%" stopColor="#9D8BFF" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="25"
          stroke={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(17,17,19,0.16)'}
          strokeWidth="1.5"
        />
        <polygon
          points="32,12 48,32 32,52 16,32"
          fill="url(#static-gem-grad)"
          fillOpacity="0.88"
        />
      </svg>
    </div>
  );
}

/**
 * Selective 3D Apple Studio Sapphire & Titanium Jewel for the Keynote Hero.
 * Isolated WebGL canvas container (zero CSS backdrop-filter overlaid on WebGL)
 * using `frameloop="demand"` and software-WebGL guard.
 */
export function SapphireVaultEmblem({
  isDark,
  accentHex = '#536DFF',
  onSpin,
  ariaLabel = 'Interactive 3D Sapphire Vault Emblem',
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
    <StaticCrystalFallback isDark={isDark} accentHex={accentHex} />
  );

  if (prefersReduced) {
    return (
      <div className="w-[108px] h-[108px] sm:w-[120px] sm:h-[120px] shrink-0">
        {fallback}
      </div>
    );
  }

  return (
    <div
      data-testid="sapphire-vault-3d"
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
      className={`relative w-[108px] h-[108px] sm:w-[120px] sm:h-[120px] rounded-[22px] shrink-0 cursor-pointer select-none overflow-hidden focus-visible:outline-2 focus-visible:outline-[#536DFF]/70 ${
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
            intensity={0.9}
          />
          <directionalLight
            position={[3.5, 4.5, 4]}
            intensity={2.2}
            color="#FFF7EC"
          />
          <pointLight
            position={[-3.2, -1.8, 2.5]}
            intensity={4.5}
            color={accentHex}
          />
          <pointLight position={[2.2, -2.5, -2]} intensity={3.2} color="#9D8BFF" />
          <SapphireGimbalGroup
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
