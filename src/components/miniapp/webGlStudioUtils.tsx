import { Component, useEffect, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function detectSoftwareWebGL(): boolean {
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

export class CanvasErrorBoundary extends Component<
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

export function StudioEnvironmentSetup() {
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
 * Schedules the next R3F demand frame safely:
 * - On GPU: immediately calls `invalidate()` for smooth 60fps animation.
 * - On software WebGL (SwiftShader/llvmpipe): waits for `fenceSync` completion
 *   and adds an 85ms breather so headless/VDI browsers never starve the main thread.
 */
export function schedulePacedInvalidate(
  renderer: THREE.WebGLRenderer,
  invalidate: () => void,
  isSoftwareGl: boolean,
  pendingRef: { timerId: number; scheduled: boolean },
) {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return;
  }
  if (!isSoftwareGl) {
    invalidate();
    return;
  }
  if (pendingRef.scheduled) return;
  pendingRef.scheduled = true;

  const ctx = renderer.getContext();
  const isWebGL2 =
    typeof WebGL2RenderingContext !== 'undefined' &&
    ctx instanceof WebGL2RenderingContext;

  if (isWebGL2 && typeof ctx.fenceSync === 'function') {
    const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
    ctx.flush();
    const poll = () => {
      const state = sync ? ctx.getSyncParameter(sync, ctx.SYNC_STATUS) : ctx.SIGNALED;
      if (state === ctx.UNSIGNALED) {
        pendingRef.timerId = window.setTimeout(poll, 6);
      } else {
        if (sync) ctx.deleteSync(sync);
        pendingRef.timerId = window.setTimeout(() => {
          pendingRef.scheduled = false;
          invalidate();
        }, 85);
      }
    };
    pendingRef.timerId = window.setTimeout(poll, 6);
    return;
  }

  pendingRef.timerId = window.setTimeout(() => {
    pendingRef.scheduled = false;
    invalidate();
  }, 90);
}
