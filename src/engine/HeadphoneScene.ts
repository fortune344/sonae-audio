import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { COLOR_THEMES, ColorTheme, HOTSPOTS } from "../data/themes";
import { AudioEngine } from "./AudioEngine";

export interface ScrollSceneState {
  /** Normalized global scroll 0..1 */
  progress: number;
  /** Active chapter index 0..7 */
  chapter: number;
  /** 3GS Morph progress: 0 = flat 2D image, 0.5 = 3D Gaussian Splats, 1 = solid PBR 3D mesh */
  morph: number;
  /** Exploded view target 0..1 */
  explode: number;
  /** Wave shader visibility 0..1 */
  waveOpacity: number;
  /** Macro zoom active 0..1 */
  macroFactor: number;
  /** Active macro target index 0..2 */
  macroIndex: number;
  /** Hotspots visible */
  hotspotsVisible: boolean;
  /** Camera target & position overrides per chapter */
  camPos: [number, number, number];
  camTarget: [number, number, number];
  camFov: number;
  modelRotY: number;
  modelRotX: number;
  modelPosX: number;
  modelPosY: number;
}

export interface HotspotScreenPos {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

interface ExplodablePart {
  mesh: THREE.Object3D;
  restPos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  explodeRot?: THREE.Euler;
}

const MODEL_SCALE = 10.0;
const MODEL_CENTER_Y = 0.1115;

export class HeadphoneScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId: number | null = null;
  private disposed = false;

  // Scene hierarchy
  private stageRoot = new THREE.Group();
  private modelPivot = new THREE.Group();
  private gltfWrapper = new THREE.Group();
  private contactShadow: THREE.Mesh;

  // Lighting
  private keyLight: THREE.DirectionalLight;
  private rimLightA: THREE.SpotLight;
  private rimLightB: THREE.SpotLight;
  private fillLight: THREE.PointLight;
  private rimColorTargetA = new THREE.Color(COLOR_THEMES[0].pbr.rimA);
  private rimColorTargetB = new THREE.Color(COLOR_THEMES[0].pbr.rimB);

  // Materials by role for smooth Color Configurator transitions
  private matRoles: Record<string, THREE.MeshPhysicalMaterial[]> = {
    shell: [],
    softPlate: [],
    accentMetal: [],
    leather: [],
    foam: [],
    darkTrim: [],
    led: []
  };
  private currentTheme: ColorTheme = COLOR_THEMES[0];
  private targetTheme: ColorTheme = COLOR_THEMES[0];
  private themeLerp = 1.0;

  // Exploded view + Spring physics
  private explodableParts: ExplodablePart[] = [];
  private internalDrivers: THREE.Group[] = [];
  private hotspotAnchors: Record<string, THREE.Object3D> = {};
  private explodePos = 0;
  private explodeVel = 0;
  private targetExplode = 0;
  private manualExplodeOverride: number | null = null;

  // 3GS (Image -> 3D Gaussian Splats -> PBR Mesh)
  private splatPoints: THREE.Points | null = null;
  private splatMat: THREE.ShaderMaterial | null = null;
  private photoFrame: THREE.LineLoop | null = null;
  private scanRing: THREE.Mesh | null = null;
  private clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
  private allPbrMaterials: THREE.Material[] = [];
  private morphCurrent = 1.0;
  private manualMorphOverride: number | null = null;

  // Wave Shader (GLSL)
  private waveGroup = new THREE.Group();
  private waveMats: THREE.ShaderMaterial[] = [];
  private waveOpacityCurrent = 0;

  // Camera & Interaction smoothing
  private camPosCurrent = new THREE.Vector3(0, 0.15, 4.35);
  private camTargetCurrent = new THREE.Vector3(0, 0.0, 0);
  private camFovCurrent = 34;
  private modelRotYCurrent = -0.35;
  private modelRotXCurrent = 0.06;
  private modelPosXCurrent = 0;
  private modelPosYCurrent = 0;

  private pointerX = 0;
  private pointerY = 0;
  private dragRotOffsetY = 0;
  private isDragging = false;
  private lastDragX = 0;

  private state: ScrollSceneState = {
    progress: 0,
    chapter: 0,
    morph: 1,
    explode: 0,
    waveOpacity: 0,
    macroFactor: 0,
    macroIndex: 0,
    hotspotsVisible: false,
    camPos: [0, 0.15, 4.35],
    camTarget: [0, 0.0, 0],
    camFov: 34,
    modelRotY: -0.35,
    modelRotX: 0.06,
    modelPosX: 0,
    modelPosY: 0
  };

  private audioEngine: AudioEngine;
  private onHotspotsUpdate?: (positions: HotspotScreenPos[]) => void;
  private onProgress?: (pct: number) => void;
  private onReady?: () => void;
  private isReady = false;
  private isMobile = false;

  constructor(opts: {
    container: HTMLElement;
    audioEngine: AudioEngine;
    onHotspotsUpdate?: (positions: HotspotScreenPos[]) => void;
    onProgress?: (pct: number) => void;
    onReady?: () => void;
  }) {
    this.container = opts.container;
    this.audioEngine = opts.audioEngine;
    this.onHotspotsUpdate = opts.onHotspotsUpdate;
    this.onProgress = opts.onProgress;
    this.onReady = opts.onReady;
    this.isMobile = window.innerWidth <= 768;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      34,
      this.container.clientWidth / Math.max(1, this.container.clientHeight),
      0.08,
      60
    );
    this.camera.position.copy(this.camPosCurrent);

    this.scene.add(this.stageRoot);
    this.stageRoot.add(this.modelPivot);
    this.modelPivot.add(this.gltfWrapper);

    // Studio Lighting + Dramatic Dual Rimlight Rig
    const hemi = new THREE.HemisphereLight(0xdce8ff, 0x16141a, 0.45);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff5ea, 1.35);
    this.keyLight.position.set(2.8, 4.2, 3.8);
    this.scene.add(this.keyLight);

    // Rimlight A: Cool crisp contour light back-left
    this.rimLightA = new THREE.SpotLight(0x9ec5ff, 22, 16, Math.PI * 0.38, 0.72, 1.4);
    this.rimLightA.position.set(-3.4, 2.5, -2.9);
    this.rimLightA.target = this.modelPivot;
    this.scene.add(this.rimLightA);

    // Rimlight B: Warm / themed accent contour light back-right
    this.rimLightB = new THREE.SpotLight(0xf2b880, 26, 16, Math.PI * 0.38, 0.72, 1.4);
    this.rimLightB.position.set(3.4, 1.7, -2.7);
    this.rimLightB.target = this.modelPivot;
    this.scene.add(this.rimLightB);

    // Subtle bottom-front studio fill for leather detail
    this.fillLight = new THREE.PointLight(0xffffff, 1.8, 8, 2);
    this.fillLight.position.set(0, -1.8, 2.4);
    this.scene.add(this.fillLight);

    // Soft grounded contact shadow plane
    this.contactShadow = this.createContactShadow();
    this.contactShadow.position.set(0, -1.24, 0);
    this.stageRoot.add(this.contactShadow);

    // Build GLSL Wave Shader Field
    this.createWaveShaderField();
    this.scene.add(this.waveGroup);

    // Bind events
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    this.renderer.domElement.addEventListener("pointerdown", this.handlePointerDown);
    window.addEventListener("pointerup", this.handlePointerUp);

    // Debug hook for QC
    (window as unknown as Record<string, unknown>).__SONAE_SCENE__ = {
      isReady: () => this.isReady,
      setTheme: (id: string) => {
        const found = COLOR_THEMES.find((t) => t.id === id);
        if (found) this.setTheme(found);
      },
      triggerSpring: (target: number) => this.triggerSpringExplode(target),
      setMorphOverride: (v: number | null) => this.setMorphOverride(v)
    };

    // Load assets and start render loop
    this.loadAssets();
    this.animate();
  }

  private createContactShadow(): THREE.Mesh {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.58)");
    grad.addColorStop(0.45, "rgba(0, 0, 0, 0.24)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.1), mat);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  private async loadAssets() {
    let hdriPct = 0;
    let glbPct = 0;
    const emitProgress = () => {
      const total = Math.round(hdriPct * 0.4 + glbPct * 0.6);
      this.onProgress?.(Math.min(99, total));
    };

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const rgbeLoader = new RGBELoader();
    const gltfLoader = new GLTFLoader();

    try {
      const [hdrTex, gltf] = await Promise.all([
        new Promise<THREE.DataTexture>((resolve, reject) => {
          rgbeLoader.load(
            "/hdri/studio_small_09_1k.hdr",
            (tex) => {
              hdriPct = 100;
              emitProgress();
              resolve(tex);
            },
            (evt) => {
              if (evt.total > 0) {
                hdriPct = (evt.loaded / evt.total) * 100;
                emitProgress();
              }
            },
            reject
          );
        }),
        new Promise<{ scene: THREE.Group }>((resolve, reject) => {
          gltfLoader.load(
            "/models/sonae-s1.glb",
            (data) => {
              glbPct = 100;
              emitProgress();
              resolve(data);
            },
            (evt) => {
              if (evt.total > 0) {
                glbPct = (evt.loaded / evt.total) * 100;
                emitProgress();
              }
            },
            reject
          );
        })
      ]);

      if (this.disposed) {
        hdrTex.dispose();
        pmrem.dispose();
        return;
      }

      const envRT = pmrem.fromEquirectangular(hdrTex);
      this.scene.environment = envRT.texture;
      hdrTex.dispose();
      pmrem.dispose();

      this.setupHeadphoneModel(gltf.scene);
      this.createGaussianSplats(gltf.scene);
      this.applyThemeImmediate(this.currentTheme);

      this.isReady = true;
      this.onProgress?.(100);
      this.onReady?.();
    } catch (err) {
      console.error("SONÆ 3D asset load error:", err);
      this.isReady = true;
      this.onProgress?.(100);
      this.onReady?.();
    }
  }

  private setupHeadphoneModel(root: THREE.Group) {
    // Center and scale real-world GLB (0.223m -> 2.23 world units)
    root.position.set(0, -MODEL_CENTER_Y, 0);
    this.gltfWrapper.scale.setScalar(MODEL_SCALE);
    this.gltfWrapper.add(root);

    // Upgrade materials to MeshPhysicalMaterial preserving original normal/albedo maps
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const orig = obj.material as THREE.MeshStandardMaterial;
      if (!orig) return;
      const matName = orig.name || "";

      const isRecolorable =
        matName === "Black" ||
        matName === "Black_Soft" ||
        matName === "Leather" ||
        matName === "Foam";
      const phys = new THREE.MeshPhysicalMaterial({
        name: matName,
        color: orig.color ? orig.color.clone() : new THREE.Color(0xffffff),
        map: isRecolorable ? null : (orig.map || null),
        normalMap: orig.normalMap || null,
        normalScale: orig.normalScale ? orig.normalScale.clone() : new THREE.Vector2(1, 1),
        roughnessMap: orig.roughnessMap || null,
        metalnessMap: orig.metalnessMap || null,
        roughness: orig.roughness ?? 0.5,
        metalness: orig.metalness ?? 0.1,
        envMapIntensity: 1.45,
        clippingPlanes: [this.clipPlane],
        clipShadows: true
      });

      if (matName === "Black") {
        phys.clearcoat = 0.28;
        phys.clearcoatRoughness = 0.26;
        this.matRoles.shell.push(phys);
      } else if (matName === "Black_Soft") {
        phys.clearcoat = 0.12;
        phys.clearcoatRoughness = 0.55;
        this.matRoles.softPlate.push(phys);
      } else if (matName === "Bronze") {
        phys.metalness = 0.96;
        phys.roughness = 0.22;
        phys.clearcoat = 0.35;
        phys.clearcoatRoughness = 0.15;
        phys.envMapIntensity = 2.0;
        this.matRoles.accentMetal.push(phys);
      } else if (matName === "Leather") {
        phys.sheen = 0.45;
        phys.sheenRoughness = 0.6;
        phys.sheenColor = new THREE.Color(0x3a3a42);
        phys.normalScale.set(1.25, 1.25);
        this.matRoles.leather.push(phys);
      } else if (matName === "Foam") {
        phys.roughness = 0.92;
        this.matRoles.foam.push(phys);
      } else if (matName === "Dark" || matName === "Grey_Dark") {
        phys.metalness = 0.25;
        phys.roughness = 0.48;
        this.matRoles.darkTrim.push(phys);
      } else if (matName === "LED_White") {
        phys.emissive = new THREE.Color(0xf5d7b0);
        phys.emissiveIntensity = 2.4;
        this.matRoles.led.push(phys);
      }

      obj.material = phys;
      this.allPbrMaterials.push(phys);
    });

    // Register every primitive sub-mesh for engineering-axis Exploded View
    const bandNode = root.getObjectByName("Band");
    const leftCup = root.getObjectByName("Cup_Left");
    const rightCup = root.getObjectByName("Cup_Right");

    const registerPart = (
      mesh: THREE.Object3D,
      dx: number,
      dy: number,
      dz: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      this.explodableParts.push({
        mesh,
        restPos: mesh.position.clone(),
        explodeDelta: new THREE.Vector3(dx, dy, dz),
        explodeRot: new THREE.Euler(rx, ry, rz)
      });
    };

    if (bandNode) {
      bandNode.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mName = (child.material as THREE.Material).name;
        if (mName === "Leather") {
          // Inner top headband cushion rises highest
          registerPart(child, 0, 0.082, 0);
        } else if (mName === "Black") {
          // Headband arch
          registerPart(child, 0, 0.044, 0);
        } else if (mName === "Bronze") {
          // Sliders & pivots
          registerPart(child, 0, 0.018, 0);
        }
      });
    }

    const setupCupExplosion = (cup: THREE.Object3D | undefined, dir: 1 | -1) => {
      if (!cup) return;
      cup.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mName = (child.material as THREE.Material).name;
        if (mName === "Leather") {
          // Ear cushion moves INWARD
          registerPart(child, -dir * 0.048, 0, 0);
        } else if (mName === "Foam" || mName === "Print") {
          // Acoustic scrim moves INWARD
          registerPart(child, -dir * 0.025, 0, 0);
        } else if (mName === "Grey_Dark") {
          // Inner chassis ring
          registerPart(child, dir * 0.016, 0, 0);
        } else if (mName === "Dark") {
          // Acoustic chamber
          registerPart(child, dir * 0.036, 0, 0);
        } else if (mName === "Black") {
          // Main anodized outer shell
          registerPart(child, dir * 0.064, 0, 0);
        } else if (mName === "LED_White") {
          // LED indicator follows outer shell
          registerPart(child, dir * 0.064, -0.008, 0);
        } else if (mName === "Bronze") {
          // Signature CNC metallic ring
          registerPart(child, dir * 0.094, 0, 0);
        } else if (mName === "Black_Soft") {
          // Outer capacitive faceplate furthest out
          registerPart(child, dir * 0.122, 0, 0);
        }
      });

      // Precision internal 40mm Neodymium Driver revealed inside the cavity when exploded!
      const driver = this.createInternalDriver(dir);
      driver.position.set(dir * 0.003, 0, 0);
      driver.visible = false;
      cup.add(driver);
      this.internalDrivers.push(driver);
      registerPart(driver, -dir * 0.004, 0, 0);
    };

    setupCupExplosion(leftCup, 1);
    setupCupExplosion(rightCup, -1);

    // Create 3D Hotspot Anchor Objects attached to real moving sub-parts
    const makeAnchor = (parent: THREE.Object3D, x: number, y: number, z: number, explodeDx: number, explodeDy: number) => {
      const anchor = new THREE.Object3D();
      anchor.position.set(x, y, z);
      parent.add(anchor);
      registerPart(anchor, explodeDx, explodeDy, 0);
      return anchor;
    };

    if (leftCup) {
      this.hotspotAnchors.driver = makeAnchor(leftCup, 0.004, 0.005, 0.025, -0.004, 0);
      this.hotspotAnchors.anc = makeAnchor(leftCup, 0.022, 0.012, 0.022, 0.094, 0);
      this.hotspotAnchors.battery = makeAnchor(leftCup, 0.012, -0.036, 0.018, 0.064, -0.005);
    }
    if (rightCup) {
      this.hotspotAnchors.cushion = makeAnchor(rightCup, 0.010, -0.006, 0.028, 0.048, 0);
    }
    if (bandNode) {
      this.hotspotAnchors.headband = makeAnchor(bandNode, -0.065, 0.175, 0.015, 0, 0.048);
    }
  }

  private createInternalDriver(dir: 1 | -1): THREE.Group {
    const group = new THREE.Group();

    const basketMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a2d36,
      metalness: 0.85,
      roughness: 0.3,
      clippingPlanes: [this.clipPlane]
    });
    const copperMat = new THREE.MeshPhysicalMaterial({
      color: 0xd98045,
      metalness: 0.96,
      roughness: 0.22,
      envMapIntensity: 2.0,
      clippingPlanes: [this.clipPlane]
    });
    const diaphragmMat = new THREE.MeshPhysicalMaterial({
      color: 0x9aa4b2,
      metalness: 0.72,
      roughness: 0.25,
      clearcoat: 0.6,
      clippingPlanes: [this.clipPlane]
    });
    this.allPbrMaterials.push(basketMat, copperMat, diaphragmMat);

    // Driver housing ring (40mm = 0.04m diameter -> radius 0.02m)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0028, 14, 36), basketMat);
    ring.rotation.y = Math.PI / 2;
    group.add(ring);

    // Copper voice coil
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0022, 12, 32), copperMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.x = dir * 0.002;
    group.add(coil);

    // Titanium dome diaphragm
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.014, 0.004, 32), diaphragmMat);
    dome.rotation.z = Math.PI / 2;
    group.add(dome);

    // Center neodymium magnet cap
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 24), copperMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = -dir * 0.002;
    group.add(cap);

    return group;
  }

  /**
   * Samples 16,000 surface points from the real GLB triangles for the
   * 3GS (Flat 2D Image -> 3D Gaussian Splat Cloud -> Solid PBR Mesh) morph!
   */
  private createGaussianSplats(root: THREE.Group) {
    root.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry) {
        meshes.push(obj);
      }
    });

    const TARGET_POINTS = this.isMobile ? 8500 : 16500;
    const pos3D = new Float32Array(TARGET_POINTS * 3);
    const pos2D = new Float32Array(TARGET_POINTS * 3);
    const colors = new Float32Array(TARGET_POINTS * 3);
    const rands = new Float32Array(TARGET_POINTS * 3);

    // Collect triangle list with areas
    interface TriInfo {
      a: THREE.Vector3;
      b: THREE.Vector3;
      c: THREE.Vector3;
      area: number;
      color: THREE.Color;
    }
    const tris: TriInfo[] = [];
    let totalArea = 0;
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const tmpC = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const cross = new THREE.Vector3();

    // Transform into modelPivot space (scaled by 10, centered at 0)
    this.gltfWrapper.updateMatrixWorld(true);
    const invPivot = new THREE.Matrix4().copy(this.modelPivot.matrixWorld).invert();

    for (const mesh of meshes) {
      const geom = mesh.geometry;
      const posAttr = geom.getAttribute("position");
      if (!posAttr) continue;
      const idxAttr = geom.getIndex();
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      const isBronze = mat.name === "Bronze";
      const baseColor = isBronze
        ? new THREE.Color(0xf0b578)
        : mat.name === "Leather"
        ? new THREE.Color(0x6e7485)
        : new THREE.Color(0xa6b4cc);

      const matToPivot = new THREE.Matrix4().multiplyMatrices(invPivot, mesh.matrixWorld);
      const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;

      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

        tmpA.fromBufferAttribute(posAttr, i0).applyMatrix4(matToPivot);
        tmpB.fromBufferAttribute(posAttr, i1).applyMatrix4(matToPivot);
        tmpC.fromBufferAttribute(posAttr, i2).applyMatrix4(matToPivot);

        ab.subVectors(tmpB, tmpA);
        ac.subVectors(tmpC, tmpA);
        const area = cross.crossVectors(ab, ac).length() * 0.5;
        if (area <= 1e-8) continue;

        totalArea += area;
        tris.push({
          a: tmpA.clone(),
          b: tmpB.clone(),
          c: tmpC.clone(),
          area,
          color: baseColor
        });
      }
    }

    if (tris.length === 0) return;

    // Build CDF for area-weighted sampling
    const cdf = new Float32Array(tris.length);
    let acc = 0;
    for (let i = 0; i < tris.length; i++) {
      acc += tris[i].area / totalArea;
      cdf[i] = acc;
    }

    const pt = new THREE.Vector3();
    for (let i = 0; i < TARGET_POINTS; i++) {
      const r = Math.random();
      // Binary search CDF
      let lo = 0;
      let hi = tris.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cdf[mid] < r) lo = mid + 1;
        else hi = mid;
      }
      const tri = tris[lo];
      let u = Math.random();
      let v = Math.random();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const w = 1 - u - v;
      pt.set(
        tri.a.x * u + tri.b.x * v + tri.c.x * w,
        tri.a.y * u + tri.b.y * v + tri.c.y * w,
        tri.a.z * u + tri.b.z * v + tri.c.z * w
      );

      pos3D[i * 3] = pt.x;
      pos3D[i * 3 + 1] = pt.y;
      pos3D[i * 3 + 2] = pt.z;

      // Flat 2D studio image projection (z = 0)
      pos2D[i * 3] = pt.x * 1.06;
      pos2D[i * 3 + 1] = pt.y * 1.06;
      pos2D[i * 3 + 2] = 0.0;

      colors[i * 3] = tri.color.r;
      colors[i * 3 + 1] = tri.color.g;
      colors[i * 3 + 2] = tri.color.b;

      rands[i * 3] = Math.random();
      rands[i * 3 + 1] = Math.random();
      rands[i * 3 + 2] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos3D, 3));
    geo.setAttribute("aPos2D", new THREE.BufferAttribute(pos2D, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("aRand", new THREE.BufferAttribute(rands, 3));

    this.splatMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMorph: { value: 1.0 },
        uScanY: { value: 10.0 },
        uTime: { value: 0.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uAccent: { value: new THREE.Color(this.currentTheme.pbr.rimB) }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPos2D;
        attribute vec3 aColor;
        attribute vec3 aRand;

        uniform float uMorph;
        uniform float uScanY;
        uniform float uTime;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vScanGlow;

        void main() {
          // Stage 1 (0 -> 0.58): Flat 2D image lifts and swirls into 3D Gaussian Splat cloud
          float liftT = smoothstep(0.04, 0.62, uMorph);
          float swirlEnv = sin(liftT * 3.14159265);

          vec3 basePos = mix(aPos2D, position, liftT);

          // Organic 3D Gaussian Splat dispersion burst during transition
          float angle = aRand.x * 6.28318 + uTime * 1.4;
          vec3 burst = vec3(
            cos(angle) * (aRand.y - 0.5),
            sin(angle * 0.7) * (aRand.z - 0.5),
            (aRand.x - 0.5) * 1.4
          ) * swirlEnv * 0.42;

          vec3 finalPos = basePos + burst;

          // Stage 2 (0.58 -> 1.0): Holographic scanline sweeps up and materializes PBR mesh
          float distToScan = finalPos.y - uScanY;
          float aboveScan = smoothstep(-0.12, 0.16, distToScan);
          vScanGlow = exp(-pow(distToScan * 6.5, 2.0)) * smoothstep(0.45, 0.65, uMorph) * (1.0 - smoothstep(0.95, 1.0, uMorph));

          vColor = aColor;
          float fadeEnd = 1.0 - smoothstep(0.94, 1.0, uMorph);
          vAlpha = mix(0.82, 0.96, swirlEnv) * aboveScan * fadeEnd + vScanGlow * 0.95;

          vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float baseSize = mix(10.5, 16.5, aRand.y) * (1.0 + swirlEnv * 0.45 + vScanGlow * 0.7);
          gl_PointSize = clamp(baseSize * uPixelRatio / max(0.8, -mvPosition.z), 1.5, 28.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uAccent;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vScanGlow;

        void main() {
          vec2 uv = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(uv, uv);
          if (r2 > 1.0) discard;
          // True Gaussian splat radial falloff
          float gauss = exp(-r2 * 4.2);
          vec3 col = mix(vColor, uAccent, 0.35 + vScanGlow * 0.65);
          gl_FragColor = vec4(col, gauss * vAlpha);
        }
      `
    });

    this.splatPoints = new THREE.Points(geo, this.splatMat);
    this.splatPoints.visible = false;
    this.modelPivot.add(this.splatPoints);

    // Sleek 2D studio photo frame shown when morph is near 0 (flat image state)
    const fw = 1.25;
    const fh = 1.38;
    const frameGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-fw, -fh, 0),
      new THREE.Vector3(fw, -fh, 0),
      new THREE.Vector3(fw, fh, 0),
      new THREE.Vector3(-fw, fh, 0)
    ]);
    const frameMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(this.currentTheme.pbr.rimB),
      transparent: true,
      opacity: 0
    });
    this.photoFrame = new THREE.LineLoop(frameGeo, frameMat);
    this.photoFrame.visible = false;
    this.modelPivot.add(this.photoFrame);

    // Glowing holographic scan ring for the PBR materialization sweep
    const ringGeo = new THREE.RingGeometry(1.12, 1.18, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.currentTheme.pbr.rimB),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.scanRing = new THREE.Mesh(ringGeo, ringMat);
    this.scanRing.rotation.x = Math.PI / 2;
    this.scanRing.visible = false;
    this.modelPivot.add(this.scanRing);
  }

  /**
   * Custom GLSL 3D Acoustic Wave Ribbon Field reactive to Web Audio FFT
   */
  private createWaveShaderField() {
    const layers = [
      { z: -1.45, y: -0.15, scale: 1.0, phase: 0.0, alpha: 0.92 },
      { z: -1.95, y: 0.12, scale: 1.18, phase: 1.8, alpha: 0.58 },
      { z: -1.05, y: -0.42, scale: 0.86, phase: 3.4, alpha: 0.52 }
    ];

    for (const layer of layers) {
      const geo = new THREE.PlaneGeometry(10.5 * layer.scale, 3.8 * layer.scale, 128, 32);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: layer.phase },
          uOpacity: { value: 0 },
          uLayerAlpha: { value: layer.alpha },
          uBass: { value: 0.2 },
          uMid: { value: 0.2 },
          uHigh: { value: 0.2 },
          uSpectrum: { value: this.audioEngine.spectrum },
          uColorA: { value: new THREE.Color(this.currentTheme.pbr.waveA) },
          uColorB: { value: new THREE.Color(this.currentTheme.pbr.waveB) }
        },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          uniform float uBass;
          uniform float uMid;
          uniform float uHigh;
          uniform float uSpectrum[32];

          varying vec2 vUv;
          varying float vElevation;

          void main() {
            vUv = uv;
            vec3 pos = position;

            int bin = int(clamp(uv.x * 31.0, 0.0, 31.0));
            float spec = uSpectrum[bin];

            float radial = 1.0 - abs(uv.x - 0.5) * 1.65;
            radial = clamp(radial, 0.0, 1.0);

            float wave1 = sin(pos.x * 1.45 - uTime * 2.4 + uPhase) * (0.28 + uBass * 0.72);
            float wave2 = cos(pos.x * 3.1 + pos.y * 1.8 + uTime * 3.2 - uPhase) * (0.14 + uMid * 0.44);
            float wave3 = sin(pos.x * 6.2 - uTime * 4.8) * (0.04 + uHigh * 0.22);

            float elev = (wave1 + wave2 + wave3 + spec * 0.52) * radial * (1.0 - abs(uv.y - 0.5) * 1.5);
            pos.z += elev * 1.15;
            pos.y += elev * 0.45;
            vElevation = elev;

            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          uniform float uLayerAlpha;
          uniform vec3 uColorA;
          uniform vec3 uColorB;

          varying vec2 vUv;
          varying float vElevation;

          void main() {
            // Crisp horizontal acoustic frequency contour lines
            float lines = abs(fract(vUv.y * 18.0 + vElevation * 1.4) - 0.5);
            float lineMask = 1.0 - smoothstep(0.02, 0.14, lines);

            // Soft luminous glow body
            float edgeX = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
            float edgeY = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
            float envelope = edgeX * edgeY;

            vec3 col = mix(uColorB, uColorA, clamp(vUv.x * 0.75 + vElevation * 0.7 + 0.2, 0.0, 1.0));
            float intensity = (lineMask * 0.78 + 0.16) * envelope * uOpacity * uLayerAlpha;
            col *= (1.0 + max(0.0, vElevation) * 0.9);

            gl_FragColor = vec4(col, intensity);
          }
        `
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, layer.y, layer.z);
      mesh.rotation.x = -0.22;
      this.waveGroup.add(mesh);
      this.waveMats.push(mat);
    }
    this.waveGroup.visible = false;
  }

  public setTheme(theme: ColorTheme) {
    if (theme.id === this.targetTheme.id) return;
    this.currentTheme = this.targetTheme;
    this.targetTheme = theme;
    this.themeLerp = 0.0;
    this.rimColorTargetA.set(theme.pbr.rimA);
    this.rimColorTargetB.set(theme.pbr.rimB);
  }

  private applyThemeImmediate(theme: ColorTheme) {
    const applyColor = (mats: THREE.MeshPhysicalMaterial[], hex: string, rough?: number, metal?: number) => {
      const c = new THREE.Color(hex);
      for (const m of mats) {
        m.color.copy(c);
        if (rough !== undefined) m.roughness = rough;
        if (metal !== undefined) m.metalness = metal;
      }
    };
    applyColor(this.matRoles.shell, theme.pbr.shell, theme.pbr.shellRoughness, theme.pbr.shellMetalness);
    applyColor(this.matRoles.softPlate, theme.pbr.softPlate);
    applyColor(this.matRoles.accentMetal, theme.pbr.accentMetal, theme.pbr.accentRoughness, theme.pbr.accentMetalness);
    applyColor(this.matRoles.leather, theme.pbr.leather, theme.pbr.leatherRoughness);
    applyColor(this.matRoles.foam, theme.pbr.foam);
    applyColor(this.matRoles.darkTrim, theme.pbr.darkTrim);
    for (const m of this.matRoles.led) {
      m.color.set(theme.pbr.led);
      m.emissive.set(theme.pbr.led);
    }
    this.rimLightA.color.set(theme.pbr.rimA);
    this.rimLightB.color.set(theme.pbr.rimB);
    for (const wm of this.waveMats) {
      wm.uniforms.uColorA.value.set(theme.pbr.waveA);
      wm.uniforms.uColorB.value.set(theme.pbr.waveB);
    }
    if (this.splatMat) this.splatMat.uniforms.uAccent.value.set(theme.pbr.rimB);
  }

  private updateThemeTransition(dt: number) {
    if (this.themeLerp >= 1.0) return;
    this.themeLerp = Math.min(1.0, this.themeLerp + dt * 2.8);
    const t = 1 - Math.pow(1 - this.themeLerp, 3);
    const p = this.targetTheme.pbr;

    const lerpRole = (mats: THREE.MeshPhysicalMaterial[], hex: string, rough?: number, metal?: number) => {
      const target = new THREE.Color(hex);
      for (const m of mats) {
        m.color.lerp(target, t * 0.25 + 0.08);
        if (rough !== undefined) m.roughness += (rough - m.roughness) * 0.14;
        if (metal !== undefined) m.metalness += (metal - m.metalness) * 0.14;
      }
    };

    lerpRole(this.matRoles.shell, p.shell, p.shellRoughness, p.shellMetalness);
    lerpRole(this.matRoles.softPlate, p.softPlate);
    lerpRole(this.matRoles.accentMetal, p.accentMetal, p.accentRoughness, p.accentMetalness);
    lerpRole(this.matRoles.leather, p.leather, p.leatherRoughness);
    lerpRole(this.matRoles.foam, p.foam);
    lerpRole(this.matRoles.darkTrim, p.darkTrim);

    const ledTarget = new THREE.Color(p.led);
    for (const m of this.matRoles.led) {
      m.color.lerp(ledTarget, 0.16);
      m.emissive.lerp(ledTarget, 0.16);
    }

    this.rimLightA.color.lerp(this.rimColorTargetA, 0.14);
    this.rimLightB.color.lerp(this.rimColorTargetB, 0.14);

    const waveA = new THREE.Color(p.waveA);
    const waveB = new THREE.Color(p.waveB);
    for (const wm of this.waveMats) {
      wm.uniforms.uColorA.value.lerp(waveA, 0.14);
      wm.uniforms.uColorB.value.lerp(waveB, 0.14);
    }
    if (this.splatMat) {
      this.splatMat.uniforms.uAccent.value.lerp(this.rimColorTargetB, 0.14);
    }
    if (this.photoFrame) {
      (this.photoFrame.material as THREE.LineBasicMaterial).color.lerp(this.rimColorTargetB, 0.14);
    }
    if (this.scanRing) {
      (this.scanRing.material as THREE.MeshBasicMaterial).color.lerp(this.rimColorTargetB, 0.14);
    }

    if (this.themeLerp >= 1.0) {
      this.applyThemeImmediate(this.targetTheme);
    }
  }

  public setScrollState(next: Partial<ScrollSceneState>) {
    Object.assign(this.state, next);
  }

  /** Trigger physical spring animation (explode or snappy reassemble with overshoot!) */
  public triggerSpringExplode(target: number) {
    this.manualExplodeOverride = target;
    // Give a lively mechanical impulse so the spring overshoot & bounce is unmistakable
    this.explodeVel += target > this.explodePos ? 2.4 : -3.2;
  }

  public clearExplodeOverride() {
    this.manualExplodeOverride = null;
  }

  public setMorphOverride(val: number | null) {
    this.manualMorphOverride = val;
  }

  private handleResize = () => {
    if (this.disposed) return;
    this.isMobile = window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio, this.isMobile ? 1.5 : 2);
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(dpr);
    if (this.splatMat) {
      this.splatMat.uniforms.uPixelRatio.value = dpr;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    this.pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    this.pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    if (this.isDragging) {
      const dx = e.clientX - this.lastDragX;
      this.dragRotOffsetY += dx * 0.008;
      this.lastDragX = e.clientX;
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.isDragging = true;
    this.lastDragX = e.clientX;
  };

  private handlePointerUp = () => {
    this.isDragging = false;
  };

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // 1. Update Theme smooth color transition
    this.updateThemeTransition(dt);

    // 2. Spring Physics for Exploded View / Reassembly
    this.targetExplode =
      this.manualExplodeOverride !== null ? this.manualExplodeOverride : this.state.explode;
    const stiffness = 170;
    const damping = 12.5;
    const accel = (this.targetExplode - this.explodePos) * stiffness - this.explodeVel * damping;
    this.explodeVel += accel * dt;
    this.explodePos += this.explodeVel * dt;

    // Apply exploded offsets to all 20 sub-parts + internal 40mm drivers
    const safeExplode = Math.max(-0.04, this.explodePos);
    const showDrivers = safeExplode > 0.08;
    for (const d of this.internalDrivers) d.visible = showDrivers;

    const explodeScale = this.isMobile ? 0.72 : 1.0;
    for (const part of this.explodableParts) {
      part.mesh.position.set(
        part.restPos.x + part.explodeDelta.x * safeExplode * explodeScale,
        part.restPos.y + part.explodeDelta.y * safeExplode * explodeScale,
        part.restPos.z + part.explodeDelta.z * safeExplode * explodeScale
      );
    }

    // Subtle elastic scale bounce on reassembly overshoot!
    const bounceScale = this.explodePos < 0 ? 1.0 + this.explodePos * 0.45 : 1.0;
    this.modelPivot.scale.setScalar(bounceScale);

    // 3. Update 3GS Morph (2D Image -> 3D Gaussian Splats -> PBR Mesh)
    const targetMorph =
      this.manualMorphOverride !== null ? this.manualMorphOverride : this.state.morph;
    this.morphCurrent += (targetMorph - this.morphCurrent) * Math.min(1, dt * 8.5);

    const isMorphing = this.morphCurrent < 0.992;
    if (this.splatPoints && this.splatMat) {
      this.splatPoints.visible = isMorphing;
      this.splatMat.uniforms.uMorph.value = this.morphCurrent;
      this.splatMat.uniforms.uTime.value = elapsed;

      if (isMorphing) {
        // Clipping plane sweeps upward from -1.45 to +1.45 during morph 0.56 -> 0.98
        const scanT = THREE.MathUtils.clamp((this.morphCurrent - 0.54) / 0.44, 0, 1);
        const scanY = THREE.MathUtils.lerp(-1.42, 1.42, scanT);
        this.clipPlane.constant = scanY;
        this.splatMat.uniforms.uScanY.value = scanY;

        if (this.photoFrame) {
          const frameAlpha = 1.0 - THREE.MathUtils.smoothstep(this.morphCurrent, 0.02, 0.24);
          this.photoFrame.visible = frameAlpha > 0.01;
          (this.photoFrame.material as THREE.LineBasicMaterial).opacity = frameAlpha * 0.65;
        }
        if (this.scanRing) {
          const ringVis = scanT > 0.02 && scanT < 0.98;
          this.scanRing.visible = ringVis;
          this.scanRing.position.y = scanY;
          (this.scanRing.material as THREE.MeshBasicMaterial).opacity =
            Math.sin(scanT * Math.PI) * 0.85;
        }
      } else {
        this.clipPlane.constant = 10.0;
        if (this.photoFrame) this.photoFrame.visible = false;
        if (this.scanRing) this.scanRing.visible = false;
      }
    }

    // 4. Update Wave Shader + Web Audio FFT
    const audioBands = this.audioEngine.update(elapsed);
    this.waveOpacityCurrent += (this.state.waveOpacity - this.waveOpacityCurrent) * Math.min(1, dt * 5.0);
    const waveVis = this.waveOpacityCurrent > 0.01;
    this.waveGroup.visible = waveVis;
    if (waveVis) {
      for (const wm of this.waveMats) {
        wm.uniforms.uTime.value = elapsed;
        wm.uniforms.uOpacity.value = this.waveOpacityCurrent;
        wm.uniforms.uBass.value = audioBands.bass;
        wm.uniforms.uMid.value = audioBands.mid;
        wm.uniforms.uHigh.value = audioBands.high;
      }
    }

    // 5. Smooth Camera + Model Choreography (Scroll Scrub + Macro Zoom + Dedicated Mobile 48svh Framing)
    let targetCamPos: THREE.Vector3;
    let targetCamLook: THREE.Vector3;
    let desiredFov = this.state.camFov;

    if (this.isMobile) {
      const ch = this.state.chapter;
      if (ch === 3) {
        // Macro Zoom on mobile: keep exact detail target, slight pull-back for 48svh aspect
        const look = new THREE.Vector3(...this.state.camTarget);
        const pos = new THREE.Vector3(...this.state.camPos);
        const offset = pos.clone().sub(look).multiplyScalar(1.22);
        targetCamPos = look.clone().add(offset);
        targetCamLook = look;
        desiredFov = this.state.camFov + 3;
      } else if (ch === 4) {
        // Exploded View on mobile: entire 20-piece spread fits cleanly inside 360-393px width
        targetCamPos = new THREE.Vector3(0.16, 0.16, 6.85);
        targetCamLook = new THREE.Vector3(0, -0.02, 0);
        desiredFov = 36;
      } else if (ch === 1) {
        // 3GS Morph on mobile: full 2D photo frame + splats + scan ring framed with margin
        targetCamPos = new THREE.Vector3(0, 0.04, 5.75);
        targetCamLook = new THREE.Vector3(0, -0.04, 0);
        desiredFov = 35;
      } else {
        // Hero, 360°, Wave, Configurator: full headphone centered cleanly below compact mobile header
        targetCamPos = new THREE.Vector3(0, 0.08, 5.25);
        targetCamLook = new THREE.Vector3(0, -0.04, 0);
        desiredFov = 34;
      }
    } else {
      targetCamPos = new THREE.Vector3(...this.state.camPos);
      targetCamLook = new THREE.Vector3(...this.state.camTarget);
    }

    const smooth = Math.min(1, dt * 6.0);
    this.camPosCurrent.lerp(targetCamPos, smooth);
    this.camTargetCurrent.lerp(targetCamLook, smooth);
    this.camFovCurrent += (desiredFov - this.camFovCurrent) * smooth;

    if (Math.abs(this.camera.fov - this.camFovCurrent) > 0.02) {
      this.camera.fov = this.camFovCurrent;
      this.camera.updateProjectionMatrix();
    }

    // Gentle floating breath + subtle pointer parallax (damped during macro zoom)
    const parallaxAmt = (1.0 - this.state.macroFactor * 0.85) * (this.isMobile ? 0.35 : 1.0);
    this.camera.position.set(
      this.camPosCurrent.x + this.pointerX * 0.16 * parallaxAmt,
      this.camPosCurrent.y - this.pointerY * 0.10 * parallaxAmt,
      this.camPosCurrent.z
    );
    this.camera.lookAt(this.camTargetCurrent);

    // Decay drag offset smoothly when not dragging
    if (!this.isDragging) {
      this.dragRotOffsetY *= Math.pow(0.25, dt);
    }

    const floatY = Math.sin(elapsed * 1.35) * 0.045 * (1.0 - this.state.macroFactor * 0.8);
    // Subtle audio beat pulse when Wave Shader is active
    const beatLift = this.waveOpacityCurrent * audioBands.bass * 0.08;

    this.modelRotYCurrent += (this.state.modelRotY - this.modelRotYCurrent) * smooth;
    this.modelRotXCurrent += (this.state.modelRotX - this.modelRotXCurrent) * smooth;
    this.modelPosXCurrent += (this.state.modelPosX * (this.isMobile ? 0.0 : 1.0) - this.modelPosXCurrent) * smooth;
    const targetModelY = this.isMobile ? (this.state.chapter === 3 ? 0.0 : -0.10) : this.state.modelPosY;
    this.modelPosYCurrent += (targetModelY - this.modelPosYCurrent) * smooth;

    this.modelPivot.rotation.y = this.modelRotYCurrent + this.dragRotOffsetY + this.pointerX * 0.08 * parallaxAmt;
    this.modelPivot.rotation.x = this.modelRotXCurrent + this.pointerY * 0.05 * parallaxAmt;
    this.modelPivot.position.set(
      this.modelPosXCurrent,
      this.modelPosYCurrent + floatY + beatLift,
      0
    );

    // Contact shadow follows model X and fades during morph/macro/wave
    this.contactShadow.position.x = this.modelPosXCurrent;
    const shadowAlpha =
      (1.0 - this.state.macroFactor * 0.9) *
      (1.0 - this.waveOpacityCurrent * 0.65) *
      THREE.MathUtils.smoothstep(this.morphCurrent, 0.7, 1.0);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = shadowAlpha * 0.82;

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // 6. Project 3D Hotspots to screen coordinates
    if (this.onHotspotsUpdate && this.state.hotspotsVisible) {
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      const tmp = new THREE.Vector3();
      const projected: HotspotScreenPos[] = HOTSPOTS.map((hs) => {
        const anchor = this.hotspotAnchors[hs.partRef];
        if (!anchor) return { id: hs.id, x: -999, y: -999, visible: false };
        anchor.getWorldPosition(tmp);
        tmp.project(this.camera);
        const visible = tmp.z < 1.0 && tmp.x >= -1.05 && tmp.x <= 1.05 && tmp.y >= -1.05 && tmp.y <= 1.05;
        return {
          id: hs.id,
          x: (tmp.x * 0.5 + 0.5) * w,
          y: (-tmp.y * 0.5 + 0.5) * h,
          visible
        };
      });
      this.onHotspotsUpdate(projected);
    }
  };

  public dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointerMove);
    this.renderer.domElement.removeEventListener("pointerdown", this.handlePointerDown);
    window.removeEventListener("pointerup", this.handlePointerUp);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
