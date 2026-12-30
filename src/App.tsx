import React, { useEffect, useRef, useState, useCallback } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Play,
  Pause,
  RotateCcw,
  Layers,
  Sparkles,
  Volume2,
  ArrowDown,
  Check,
  X,
  Sliders
} from "lucide-react";
import {
  COLOR_THEMES,
  ColorTheme,
  HOTSPOTS,
  HotspotSpec,
  MACRO_TARGETS
} from "./data/themes";
import { AudioEngine, AudioPreset } from "./engine/AudioEngine";
import { HeadphoneScene, HotspotScreenPos } from "./engine/HeadphoneScene";

gsap.registerPlugin(ScrollTrigger);

const CHAPTER_NAV = [
  { id: "hero", label: "Hero" },
  { id: "morph", label: "3GS" },
  { id: "sculpt", label: "360°" },
  { id: "macro", label: "Macro" },
  { id: "exploded", label: "Éclaté" },
  { id: "wave", label: "Son" },
  { id: "configurator", label: "Couleurs" },
  { id: "specs", label: "Specs" }
];

function applyThemeCss(theme: ColorTheme) {
  const root = document.documentElement;
  root.style.setProperty("--bg", theme.ui.bg);
  root.style.setProperty("--bg-deep", theme.ui.bgDeep);
  root.style.setProperty("--bg-glow", theme.ui.bgGlow);
  root.style.setProperty("--surface", theme.ui.surface);
  root.style.setProperty("--border", theme.ui.border);
  root.style.setProperty("--text", theme.ui.text);
  root.style.setProperty("--text-muted", theme.ui.textMuted);
  root.style.setProperty("--accent", theme.ui.accent);
  root.style.setProperty("--accent-bright", theme.ui.accentBright);
  root.style.setProperty("--oversized", theme.ui.oversized);
  root.style.setProperty("--oversized-stroke", theme.ui.oversizedStroke);
}

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HeadphoneScene | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const hotspotElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const oversizedRef = useRef<HTMLDivElement | null>(null);

  const [loadPct, setLoadPct] = useState(0);
  const [ready, setReady] = useState(false);
  const [activeChapter, setActiveChapter] = useState(0);
  const [scrollPct, setScrollPct] = useState(0);
  const [theme, setTheme] = useState<ColorTheme>(COLOR_THEMES[0]);

  // Interactive effect controls
  const [morphManual, setMorphManual] = useState<number | null>(null);
  const [morphDisplay, setMorphDisplay] = useState(0.5);
  const [macroIdx, setMacroIdx] = useState(0);
  const [macroManual, setMacroManual] = useState<number | null>(null);
  const [isMacroActive, setIsMacroActive] = useState(false);
  const [hotspotsVisible, setHotspotsVisible] = useState(false);
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotSpec>(HOTSPOTS[0]);
  const [isExplodedManual, setIsExplodedManual] = useState<boolean | null>(null);

  // Audio state
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioPreset, setAudioPreset] = useState<AudioPreset>("neutral");

  // Preorder modal
  const [preorderOpen, setPreorderOpen] = useState(false);
  const [preorderDone, setPreorderDone] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");

  // Sync theme to CSS + 3D Scene
  const handleSelectTheme = useCallback((next: ColorTheme) => {
    setTheme(next);
    applyThemeCss(next);
    sceneRef.current?.setTheme(next);
  }, []);

  // Keep refs for scroll callback to avoid stale closures
  const macroManualRef = useRef<number | null>(null);
  useEffect(() => {
    macroManualRef.current = macroManual;
  }, [macroManual]);

  const morphManualRef = useRef<number | null>(null);
  useEffect(() => {
    morphManualRef.current = morphManual;
  }, [morphManual]);

  // Mount Three.js + AudioEngine + Lenis + ScrollTrigger
  useEffect(() => {
    applyThemeCss(COLOR_THEMES[0]);

    const audio = new AudioEngine();
    audioRef.current = audio;

    if (!canvasHostRef.current) return;
    const scene = new HeadphoneScene({
      container: canvasHostRef.current,
      audioEngine: audio,
      onProgress: (pct) => setLoadPct(pct),
      onReady: () => {
        window.setTimeout(() => setReady(true), 220);
      },
      onHotspotsUpdate: (positions: HotspotScreenPos[]) => {
        for (const p of positions) {
          const el = hotspotElsRef.current[p.id];
          if (!el) continue;
          if (p.visible) {
            el.style.opacity = "1";
            el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
          } else {
            el.style.opacity = "0";
          }
        }
      }
    });
    sceneRef.current = scene;

    // Smooth scrolling with Lenis
    const lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
      touchMultiplier: 1.4
    });
    lenisRef.current = lenis;

    lenis.on("scroll", ScrollTrigger.update);
    const tickLenis = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickLenis);
    gsap.ticker.lagSmoothing(0);

    // Master scroll choreography driven by section positions
    const updateScrollChoreography = () => {
      const vh = Math.max(1, window.innerHeight);
      const scrollY = window.scrollY;

      const getEl = (id: string) => document.getElementById(id);
      const secHero = getEl("hero");
      const secMorph = getEl("morph");
      const secSculpt = getEl("sculpt");
      const secMacro = getEl("macro");
      const secExploded = getEl("exploded");
      const secWave = getEl("wave");
      const secConfig = getEl("configurator");
      const secSpecs = getEl("specs");

      if (!secHero || !secMorph || !secSculpt || !secMacro || !secExploded || !secWave || !secConfig || !secSpecs) {
        return;
      }

      const sectionProgress = (el: HTMLElement) => {
        const top = el.offsetTop;
        const h = Math.max(1, el.offsetHeight);
        return Math.max(0, Math.min(1, (scrollY - top + vh * 0.35) / h));
      };

      // Determine active chapter by viewport center
      const center = scrollY + vh * 0.45;
      const secs = [secHero, secMorph, secSculpt, secMacro, secExploded, secWave, secConfig, secSpecs];
      let ch = 0;
      for (let i = 0; i < secs.length; i++) {
        if (center >= secs[i].offsetTop) ch = i;
      }
      setActiveChapter(ch);

      const totalScrollable = Math.max(1, document.body.scrollHeight - vh);
      setScrollPct(Math.max(0, Math.min(100, (scrollY / totalScrollable) * 100)));

      // Oversized typography subtle depth parallax behind the 3D headphone
      if (oversizedRef.current) {
        const mobileView = window.innerWidth <= 768;
        if (mobileView) {
          oversizedRef.current.style.opacity = ch === 7 ? "0" : ch === 0 ? "1" : "0.42";
          oversizedRef.current.style.transform = "translate3d(0, 0, 0) scale(1)";
        } else {
          const heroFade = Math.max(0.14, 1 - Math.max(0, scrollY / (vh * 1.4)) * 0.72);
          const shiftY = -Math.min(120, scrollY * 0.06);
          const scale = 1 + Math.min(0.12, scrollY / (vh * 8));
          oversizedRef.current.style.opacity = ch === 7 ? "0.08" : String(heroFade);
          oversizedRef.current.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        }
      }

      // Default neutral state
      let morph = 1.0;
      let explode = 0.0;
      let waveOpacity = 0.0;
      let macroFactor = 0.0;
      let mIdx = 0;
      let showHotspots = false;
      let camPos: [number, number, number] = [0, 0.14, 4.15];
      let camTarget: [number, number, number] = [0, 0.0, 0];
      let camFov = 34;
      let modelRotY = -0.32;
      let modelRotX = 0.06;
      let modelPosX = 0;
      let modelPosY = 0.04;

      if (ch === 0) {
        // Chapter 0: Full Screen Hero + Oversized Type behind product
        const p = sectionProgress(secHero);
        camPos = [0, 0.08 - p * 0.04, 4.78 - p * 0.14];
        modelRotY = -0.32 + p * 0.45;
        modelRotX = 0.05;
        modelPosX = 0;
        modelPosY = 0.14;
      } else if (ch === 1) {
        // Chapter 1: 3GS — Flat 2D Image -> 3D Gaussian Splats -> Solid PBR Mesh
        const p = sectionProgress(secMorph);
        morph = Math.max(0.02, Math.min(1.0, p * 1.15));
        if (morphManualRef.current === null) {
          setMorphDisplay(morph);
        }
        camPos = [0, 0.05, 4.35];
        modelRotY = -0.15 + p * 0.72;
        modelRotX = 0.04;
        modelPosX = 0.68;
        modelPosY = 0.0;
      } else if (ch === 2) {
        // Chapter 2: Scroll Scrub 360° & Rimlight Silhouette
        const p = sectionProgress(secSculpt);
        camPos = [0, 0.18, 3.95];
        modelRotY = 0.35 + p * Math.PI * 2.05;
        modelRotX = 0.14 - Math.sin(p * Math.PI) * 0.24;
        modelPosX = -0.68;
        modelPosY = 0.02;
      } else if (ch === 3) {
        // Chapter 3: Macro Zoom + Depth of Field
        const p = sectionProgress(secMacro);
        macroFactor = 1.0;
        mIdx =
          macroManualRef.current !== null
            ? macroManualRef.current
            : p < 0.36
            ? 0
            : p < 0.70
            ? 1
            : 2;
        setMacroIdx(mIdx);
        const target = MACRO_TARGETS[mIdx];
        camPos = target.camPos;
        camTarget = target.camTarget;
        camFov = target.fov;
        modelRotY = mIdx === 1 ? -0.45 : 0.18;
        modelRotX = 0.02;
        modelPosX = 0.0;
        modelPosY = 0.0;
      } else if (ch === 4) {
        // Chapter 4: Exploded View + 3D Hotspots + Spring Animation
        const p = sectionProgress(secExploded);
        // Explode opens smoothly on entry and stays open through the chapter
        explode = p < 0.12 ? p / 0.12 : p > 0.88 ? (1 - p) / 0.12 : 1.0;
        showHotspots = explode > 0.45;
        camPos = [0.28, 0.20, 5.65];
        camTarget = [0.05, 0.02, 0];
        camFov = 35;
        modelRotY = -0.46 + (p - 0.5) * 0.42;
        modelRotX = 0.13;
        modelPosX = 0.32;
        modelPosY = 0.04;
      } else if (ch === 5) {
        // Chapter 5: Wave Shader + Live Web Audio (Spring automatically reassembles!)
        const p = sectionProgress(secWave);
        explode = 0.0;
        waveOpacity = 1.0;
        camPos = [0, 0.08, 4.55];
        camTarget = [0, 0.0, 0];
        camFov = 35;
        modelRotY = -0.32 + p * 0.65;
        modelRotX = 0.05;
        modelPosX = 0.62;
        modelPosY = 0.06;
      } else if (ch === 6) {
        // Chapter 6: Color Configurator
        const p = sectionProgress(secConfig);
        camPos = [0, 0.10, 4.55];
        modelRotY = -0.52 + p * 0.45;
        modelRotX = 0.08;
        modelPosX = 0.68;
        modelPosY = 0.04;
      } else {
        // Chapter 7: Specs & Preorder
        camPos = [0, 0.25, 4.6];
        modelRotY = 0.3;
        modelPosX = 0;
        modelPosY = 0.18;
      }

      // Clear manual explode override when leaving exploded chapter so spring reassembles naturally
      if (ch !== 4) {
        scene.clearExplodeOverride();
        setIsExplodedManual(null);
      }
      if (ch !== 1 && morphManualRef.current !== null) {
        scene.setMorphOverride(null);
        setMorphManual(null);
      }

      setIsMacroActive(ch === 3);
      setHotspotsVisible(showHotspots);

      scene.setScrollState({
        progress: scrollY / Math.max(1, document.body.scrollHeight - vh),
        chapter: ch,
        morph,
        explode,
        waveOpacity,
        macroFactor,
        macroIndex: mIdx,
        hotspotsVisible: showHotspots,
        camPos,
        camTarget,
        camFov,
        modelRotY,
        modelRotX,
        modelPosX,
        modelPosY
      });
    };

    window.addEventListener("scroll", updateScrollChoreography, { passive: true });
    window.addEventListener("resize", updateScrollChoreography);
    updateScrollChoreography();

    return () => {
      window.removeEventListener("scroll", updateScrollChoreography);
      window.removeEventListener("resize", updateScrollChoreography);
      gsap.ticker.remove(tickLenis);
      lenis.destroy();
      scene.dispose();
      audio.dispose();
    };
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.2 });
    } else {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Interactive 3GS morph replay
  const handleReplayMorph = () => {
    const obj = { val: 0.0 };
    setMorphManual(0.0);
    setMorphDisplay(0.0);
    sceneRef.current?.setMorphOverride(0.0);
    gsap.to(obj, {
      val: 1.0,
      duration: 3.4,
      ease: "power2.inOut",
      onUpdate: () => {
        setMorphManual(obj.val);
        setMorphDisplay(obj.val);
        sceneRef.current?.setMorphOverride(obj.val);
      }
    });
  };

  const handleMorphSlider = (val: number) => {
    setMorphManual(val);
    setMorphDisplay(val);
    sceneRef.current?.setMorphOverride(val);
  };

  // Interactive Spring Reassemble / Explode toggle
  const handleSpringToggle = () => {
    const nextExploded = isExplodedManual === false ? true : false;
    setIsExplodedManual(nextExploded);
    sceneRef.current?.triggerSpringExplode(nextExploded ? 1 : 0);
    setHotspotsVisible(nextExploded);
  };

  // Interactive Audio toggle
  const handleToggleAudio = async () => {
    if (!audioRef.current) return;
    const nowPlaying = await audioRef.current.toggle();
    setAudioPlaying(nowPlaying);
  };

  const handleAudioPreset = (preset: AudioPreset) => {
    setAudioPreset(preset);
    audioRef.current?.setPreset(preset);
  };

  const handlePreorderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPreorderDone(true);
  };

  const morphStageLabel =
    morphDisplay < 0.25
      ? "01 · Photo 2D plane"
      : morphDisplay < 0.65
      ? "02 · Nuage 3D Gaussian Splats"
      : "03 · Maillage PBR temps réel";

  return (
    <>
      {/* Preloader */}
      <div className={`preloader ${ready ? "hidden" : ""}`} aria-hidden={ready}>
        <div className="preloader-brand">SONÆ</div>
        <div className="preloader-bar-wrap">
          <div className="preloader-bar" style={{ width: `${loadPct}%` }} />
        </div>
        <div className="preloader-meta">Chargement studio 3D · {loadPct}%</div>
      </div>

      {/* Z-0: Studio Chromatic Backdrop */}
      <div className="studio-backdrop" />

      {/* Z-1: Oversized Typography strictly BEHIND the 3D headphones */}
      <div className="oversized-layer" aria-hidden="true">
        <div ref={oversizedRef} style={{ textAlign: "center" }}>
          <div className="oversized-word">SONÆ</div>
          <div className="oversized-sub">S1 STUDIO · ARCHITECTURE ACOUSTIQUE</div>
        </div>
      </div>

      {/* Z-2: Live 3D PBR WebGL Canvas */}
      <div ref={canvasHostRef} className="webgl-stage" aria-label="Modèle 3D interactif du casque SONÆ S1" />

      {/* Mobile-only 2px studio divider & chapter progress line at 48svh */}
      <div className="mobile-stage-progress" aria-hidden="true">
        <div className="mobile-stage-progress-fill" style={{ width: `${scrollPct.toFixed(1)}%` }} />
      </div>

      {/* Z-3: Macro Optical Depth-of-Field Vignette */}
      <div className={`macro-dof-overlay ${isMacroActive ? "active" : ""}`} aria-hidden="true">
        <div className="macro-reticle" />
      </div>

      {/* Z-15: 3D-Projected Interactive Hotspots */}
      <div
        className="hotspots-layer"
        style={{ opacity: hotspotsVisible ? 1 : 0, pointerEvents: "none" }}
      >
        {HOTSPOTS.map((hs) => (
          <div
            key={hs.id}
            ref={(el) => {
              hotspotElsRef.current[hs.id] = el;
            }}
            className="hotspot-pin"
          >
            <button
              type="button"
              className={`hotspot-dot ${selectedHotspot.id === hs.id ? "selected" : ""}`}
              onClick={() => setSelectedHotspot(hs)}
              onMouseEnter={() => setSelectedHotspot(hs)}
              aria-label={`Inspecter ${hs.label}`}
            >
              <span className="hotspot-dot-core" />
            </button>
            <span className="hotspot-tag">{hs.label}</span>
          </div>
        ))}
      </div>

      {/* Top Navigation */}
      <header className="top-nav">
        <a
          href="#hero"
          className="nav-logo"
          onClick={(e) => {
            e.preventDefault();
            scrollToSection("hero");
          }}
        >
          SONÆ <span>S1</span>
        </a>

        <nav className="nav-links" aria-label="Navigation produit">
          {CHAPTER_NAV.slice(1, 7).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={activeChapter === idx + 1 ? "active" : ""}
              onClick={() => scrollToSection(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="nav-cta"
          onClick={() => {
            setPreorderDone(false);
            setPreorderOpen(true);
          }}
        >
          Précommander
        </button>
      </header>

      {/* Right Scroll Chapter Rail */}
      <aside className="scroll-rail" aria-label="Progression des chapitres">
        {CHAPTER_NAV.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            className={`scroll-dot ${activeChapter === idx ? "active" : ""}`}
            onClick={() => scrollToSection(item.id)}
            title={item.label}
            aria-label={`Aller à ${item.label}`}
          />
        ))}
      </aside>

      {/* Quick Floating Color Configurator Pill */}
      <div className="floating-palette" aria-label="Sélecteur rapide de finition">
        {COLOR_THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`floating-swatch ${theme.id === t.id ? "active" : ""}`}
            style={{ background: `linear-gradient(135deg, ${t.swatch} 55%, ${t.swatchAccent} 100%)` }}
            onClick={() => handleSelectTheme(t)}
            title={t.name}
            aria-label={`Finition ${t.name}`}
          />
        ))}
      </div>

      {/* ==================== SCROLL CHAPTERS ==================== */}
      <main className="scroll-content">
        {/* 01 · FULL SCREEN HERO + OVERSIZED TYPE + PBR + RIMLIGHT */}
        <section id="hero" className="chapter hero-chapter">
          <div className="chapter-inner">
            <div className="hero-top">
              <div className="hero-badge">
                <span className="hero-badge-dot" />
                Édition Studio · {theme.name}
              </div>
            </div>

            <div className="hero-bottom">
              <div className="hero-headline">
                <h1>Le silence sculpté dans le métal.</h1>
                <p>
                  Casque circum-auriculaire sans fil à transducteurs néodyme 40 mm, alliage
                  anodisé CNC et réduction de bruit adaptative -48 dB.
                </p>
                <div className="hero-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => scrollToSection("morph")}
                  >
                    Explorer en 3D <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => scrollToSection("configurator")}
                  >
                    Configurer la finition
                  </button>
                </div>
              </div>

              <div className="hero-metrics">
                <div className="metric-item">
                  <div className="metric-val">60 h</div>
                  <div className="metric-lbl">Autonomie ANC</div>
                </div>
                <div className="metric-item">
                  <div className="metric-val">-48 dB</div>
                  <div className="metric-lbl">Isolation hybride</div>
                </div>
                <div className="metric-item">
                  <div className="metric-val">254 g</div>
                  <div className="metric-lbl">Alliage & Cuir</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 02 · 3GS : DE L'IMAGE PLATE À L'OBJET 3D */}
        <section id="morph" className="chapter chapter-tall">
          <div className="chapter-inner" style={{ justifyContent: "center" }}>
            <div className="glass-card align-left">
              <div className="eyebrow">02 · Synthèse 3GS temps réel</div>
              <h2 className="chapter-title">D&apos;une image plane à la matière 3D.</h2>
              <p className="chapter-desc">
                Une simple silhouette 2D se fragmente en 16 000 splats gaussiens lumineux,
                reconstruit le volume dans l&apos;espace, puis se solidifie sous l&apos;onde de scan
                en maillage PBR physique.
              </p>

              <div className="morph-slider-wrap">
                <div className="morph-slider-labels">
                  <span>{morphStageLabel}</span>
                  <span>{Math.round(morphDisplay * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={morphDisplay}
                  onChange={(e) => handleMorphSlider(parseFloat(e.target.value))}
                  className="morph-slider"
                  aria-label="Contrôle de la morphose 2D vers 3D"
                />
              </div>

              <div className="pill-row">
                <button
                  type="button"
                  className={`pill-btn ${morphDisplay < 0.25 ? "active" : ""}`}
                  onClick={() => handleMorphSlider(0.02)}
                >
                  Image 2D
                </button>
                <button
                  type="button"
                  className={`pill-btn ${morphDisplay >= 0.25 && morphDisplay < 0.72 ? "active" : ""}`}
                  onClick={() => handleMorphSlider(0.52)}
                >
                  Nuage 3GS
                </button>
                <button
                  type="button"
                  className={`pill-btn ${morphDisplay >= 0.72 ? "active" : ""}`}
                  onClick={() => handleMorphSlider(1.0)}
                >
                  Mesh PBR
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={handleReplayMorph}
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                >
                  <Sparkles size={13} /> Rejouer
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 03 · SCROLL SCRUB 360° & RIMLIGHT */}
        <section id="sculpt" className="chapter chapter-tall">
          <div className="chapter-inner" style={{ justifyContent: "center" }}>
            <div className="glass-card align-right">
              <div className="eyebrow">03 · PBR &amp; Éclairage Rimlight</div>
              <h2 className="chapter-title">Chaque reflet obéit à la physique.</h2>
              <p className="chapter-desc">
                Faites défiler — ou glissez directement sur le casque — pour contrôler son orbite
                à 360°. L&apos;HDRI studio et le double éclairage de contour découpent la couronne
                métallique anodisée, le cuir protéiné texturé et la coque soft-touch.
              </p>
              <div className="pill-row">
                <span className="hotspot-spec-chip">HDRI Studio 32-bit</span>
                <span className="hotspot-spec-chip">ACES Filmic</span>
                <span className="hotspot-spec-chip">Double Rimlight</span>
              </div>
            </div>
          </div>
        </section>

        {/* 04 · MACRO ZOOM & PROFONDEUR DE CHAMP */}
        <section id="macro" className="chapter chapter-tall">
          <div className="chapter-inner" style={{ justifyContent: "flex-end" }}>
            <div className="glass-card align-left">
              <div className="eyebrow">04 · Plongée Macro · {MACRO_TARGETS[macroIdx].subtitle}</div>
              <h2 className="chapter-title">{MACRO_TARGETS[macroIdx].label}</h2>
              <p className="chapter-desc">{MACRO_TARGETS[macroIdx].description}</p>
              <div className="pill-row">
                {MACRO_TARGETS.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`pill-btn ${macroIdx === idx ? "active" : ""}`}
                    onClick={() => {
                      setMacroManual(idx);
                      setMacroIdx(idx);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 05 · EXPLODED VIEW + 3D HOTSPOTS + SPRING ANIMATION */}
        <section id="exploded" className="chapter chapter-tall">
          <div className="chapter-inner" style={{ justifyContent: "center" }}>
            <div className="align-left" style={{ maxWidth: 430 }}>
              <div className="glass-card">
                <div className="eyebrow">05 · Vue éclatée &amp; Hotspots 3D</div>
                <h2 className="chapter-title">20 pièces, un seul bloc acoustique.</h2>
                <p className="chapter-desc">
                  Chaque couche se détache le long de son axe mécanique pour révéler les
                  transducteurs 40 mm internes. Cliquez sur les points 3D ou déclenchez le
                  réassemblage par ressort physique.
                </p>

                <div className="hero-actions" style={{ marginTop: "1rem" }}>
                  <button type="button" className="btn-primary" onClick={handleSpringToggle}>
                    {isExplodedManual === false ? (
                      <>
                        <Layers size={16} /> Éclater les pièces
                      </>
                    ) : (
                      <>
                        <RotateCcw size={16} /> Réassembler (Ressort)
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Mobile-friendly quick selector pills synced with the 3D Hotspot pins */}
              <div className="mobile-hotspot-pills" role="tablist" aria-label="Composants du casque">
                {HOTSPOTS.map((hs) => (
                  <button
                    key={hs.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedHotspot.id === hs.id}
                    className={`pill-btn ${selectedHotspot.id === hs.id ? "active" : ""}`}
                    onClick={() => setSelectedHotspot(hs)}
                  >
                    {hs.label.split(" ")[0]}
                  </button>
                ))}
              </div>

              {/* Active 3D Hotspot Technical Card */}
              <div className="hotspot-detail-card">
                <div className="eyebrow" style={{ marginBottom: "0.35rem" }}>
                  {selectedHotspot.category} · {selectedHotspot.metric}
                </div>
                <h3
                  style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: "1.18rem",
                    marginBottom: "0.45rem"
                  }}
                >
                  {selectedHotspot.label}
                </h3>
                <p className="chapter-desc" style={{ fontSize: "0.86rem" }}>
                  {selectedHotspot.description}
                </p>
                <div className="hotspot-specs">
                  {selectedHotspot.details.map((d) => (
                    <span key={d} className="hotspot-spec-chip">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 06 · WAVE SHADER & SIGNATURE ACOUSTIQUE */}
        <section id="wave" className="chapter">
          <div className="chapter-inner" style={{ justifyContent: "center" }}>
            <div className="glass-card align-left" style={{ maxWidth: 440 }}>
              <div className="eyebrow">06 · Wave Shader GLSL · Web Audio</div>
              <h2 className="chapter-title">Visualisez l&apos;onde sonore en temps réel.</h2>
              <p className="chapter-desc">
                Un champ d&apos;ondes GLSL multi-couches synchronisé sur l&apos;analyse spectrale
                FFT 32 bandes. Lancez la signature sonore studio pour voir le champ acoustique
                réagir aux basses, médiums et harmoniques.
              </p>

              <div className="hero-actions" style={{ marginTop: "1.15rem" }}>
                <button type="button" className="btn-primary" onClick={handleToggleAudio}>
                  {audioPlaying ? <Pause size={16} /> : <Play size={16} />}
                  {audioPlaying ? "Mettre en pause" : "Écouter l'onde acoustique"}
                </button>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.72rem",
                    color: "var(--text-muted)"
                  }}
                >
                  <Volume2 size={14} /> {audioPlaying ? "FFT Audio actif" : "Onde harmonique active"}
                </span>
              </div>

              <div className="pill-row">
                {(
                  [
                    { id: "neutral", label: "Studio neutre" },
                    { id: "bass", label: "Basses profondes" },
                    { id: "vocal", label: "Voix cristallines" }
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`pill-btn ${audioPreset === p.id ? "active" : ""}`}
                    onClick={() => handleAudioPreset(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 07 · COLOR CONFIGURATOR */}
        <section id="configurator" className="chapter">
          <div className="chapter-inner" style={{ justifyContent: "center" }}>
            <div className="glass-card align-left" style={{ maxWidth: 480 }}>
              <div className="eyebrow">07 · Configurateur Chromatique</div>
              <h2 className="chapter-title">{theme.name}</h2>
              <p className="chapter-desc">
                {theme.subtitle}. Un clic transforme instantanément les matériaux PBR du casque,
                l&apos;éclairage rimlight et toute la palette chromatique du studio.
              </p>

              <div className="swatch-grid">
                {COLOR_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`swatch-btn ${theme.id === t.id ? "active" : ""}`}
                    onClick={() => handleSelectTheme(t)}
                  >
                    <span
                      className="swatch-circle"
                      style={{
                        background: `linear-gradient(135deg, ${t.swatch} 55%, ${t.swatchAccent} 100%)`
                      }}
                    />
                    <span className="swatch-label">{t.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* 08 · FICHE TECHNIQUE, COMPARATIF & PRÉCOMMANDE (outside .scroll-content stacking context so it glides over mobile 48svh stage) */}
      <section id="specs" className="specs-section">
          <div className="specs-container">
            <div className="eyebrow">08 · Ingénierie &amp; Spécifications</div>
            <h2 className="chapter-title" style={{ maxWidth: 680 }}>
              Pensé pour le mastering, taillé pour le quotidien.
            </h2>

            <div className="specs-grid">
              <div className="spec-card">
                <div className="spec-num">40 mm</div>
                <div className="spec-name">Transducteurs Néodyme N52</div>
                <p className="spec-text">
                  Réponse étendue 4 Hz – 40 kHz, membrane composite titane-carbone, distorsion
                  harmonique inférieure à 0,08 %.
                </p>
              </div>
              <div className="spec-card">
                <div className="spec-num">-48 dB</div>
                <div className="spec-name">ANC Hybride 8 Micros</div>
                <p className="spec-text">
                  Calibration dynamique de l&apos;isolation acoustique et mode Transparence
                  naturelle sans effet de souffle.
                </p>
              </div>
              <div className="spec-card">
                <div className="spec-num">60 h</div>
                <div className="spec-name">Autonomie &amp; Charge Rapide</div>
                <p className="spec-text">
                  60 h avec ANC actif, jusqu&apos;à 80 h sans ANC. 10 minutes de charge USB-C
                  offrent 5 heures d&apos;écoute.
                </p>
              </div>
              <div className="spec-card">
                <div className="spec-num">24-bit</div>
                <div className="spec-name">Bluetooth 5.4 LDAC &amp; USB-C DAC</div>
                <p className="spec-text">
                  Audio sans fil haute résolution jusqu&apos;à 990 kbps ou écoute filaire lossless
                  192 kHz directe par USB-C.
                </p>
              </div>
              <div className="spec-card">
                <div className="spec-num">254 g</div>
                <div className="spec-name">Confort Longue Session</div>
                <p className="spec-text">
                  Arceau équilibré, glissières CNC sans cran et coussinets magnétiques en cuir
                  protéiné à mémoire de forme.
                </p>
              </div>
              <div className="spec-card">
                <div className="spec-num">IP54</div>
                <div className="spec-name">Châssis Scellé &amp; Étui Rigide</div>
                <p className="spec-text">
                  Protection contre la poussière et les éclaboussures. Livré avec étui rigide
                  tissé, câble USB-C tressé et jack 3,5 mm.
                </p>
              </div>
            </div>

            {/* Comparison Table */}
            <div className="compare-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Caractéristique</th>
                    <th>SONÆ S1 (Présenté)</th>
                    <th>SONÆ S1 Pro Studio</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Transducteurs</td>
                    <td className="compare-highlight">40 mm Néodyme N52</td>
                    <td>45 mm Planaire Magnétique</td>
                  </tr>
                  <tr>
                    <td>Réduction de bruit (ANC)</td>
                    <td className="compare-highlight">-48 dB (8 micros)</td>
                    <td>-52 dB (10 micros + calibration oreille)</td>
                  </tr>
                  <tr>
                    <td>Autonomie (ANC actif)</td>
                    <td className="compare-highlight">60 heures</td>
                    <td>55 heures</td>
                  </tr>
                  <tr>
                    <td>Connectivité</td>
                    <td className="compare-highlight">BT 5.4 · LDAC · USB-C DAC</td>
                    <td>BT 5.4 · LDAC · USB-C · Jack 6,35 mm</td>
                  </tr>
                  <tr>
                    <td>Tarif indicatif</td>
                    <td className="compare-highlight">249 000 FCFA (379 €)</td>
                    <td>349 000 FCFA (529 €)</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Preorder CTA Banner */}
            <div className="preorder-banner">
              <div>
                <div className="eyebrow">Livraison Q2 · Édition limitée</div>
                <h3
                  style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: "clamp(1.5rem, 3vw, 2.3rem)",
                    marginBottom: "0.45rem"
                  }}
                >
                  SONÆ S1 — Finition {theme.name}
                </h3>
                <p className="chapter-desc" style={{ maxWidth: 460 }}>
                  Garantie 3 ans, coussinets magnétiques remplaçables et essai studio 30 jours.
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "1.5rem", flexWrap: "wrap" }}>
                <div className="preorder-price">
                  249 000 FCFA
                  <small>ou 379 € · Concept fictif portfolio</small>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setPreorderDone(false);
                    setPreorderOpen(true);
                  }}
                >
                  <Sliders size={16} /> Précommander
                </button>
              </div>
            </div>

            {/* Minimalist Footer with License Credits */}
            <footer className="site-footer">
              <div>
                <strong>SONÆ Audio</strong> — Projet vitrine 3D interactif (marque fictive) ·
                Design &amp; développement par Fortuné Assouan
              </div>
              <div className="footer-credits">
                Modèle 3D : Over-Ear Headphones par Vinish.Dev (CC BY 4.0) · HDRI : Poly Haven (CC0)
              </div>
            </footer>
          </div>
      </section>

      {/* Preorder Interactive Modal */}
      {preorderOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Précommander SONÆ S1"
          onClick={() => setPreorderOpen(false)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setPreorderOpen(false)}
              aria-label="Fermer"
            >
              <X size={16} />
            </button>

            {preorderDone ? (
              <div style={{ textAlign: "center", padding: "1.2rem 0" }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: "50%",
                    background: "var(--accent)",
                    color: "#07080b",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: "1rem"
                  }}
                >
                  <Check size={26} />
                </div>
                <h3 style={{ fontFamily: "var(--font-heading)", fontSize: "1.45rem" }}>
                  Réservation enregistrée
                </h3>
                <p className="chapter-desc" style={{ marginTop: "0.6rem" }}>
                  Merci {buyerName || "pour votre intérêt"} ! Votre SONÆ S1 en finition{" "}
                  <strong>{theme.name}</strong> est pré-réservé (démonstration interactive sans
                  paiement).
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: "1.4rem" }}
                  onClick={() => setPreorderOpen(false)}
                >
                  Retour au studio 3D
                </button>
              </div>
            ) : (
              <form onSubmit={handlePreorderSubmit}>
                <div className="eyebrow">Précommande · 249 000 FCFA</div>
                <h3 style={{ fontFamily: "var(--font-heading)", fontSize: "1.5rem" }}>
                  SONÆ S1 — {theme.name}
                </h3>
                <p className="chapter-desc" style={{ marginTop: "0.35rem", fontSize: "0.86rem" }}>
                  Choisissez votre finition et réservez votre exemplaire de la première série.
                </p>

                <div className="swatch-grid" style={{ marginTop: "1rem" }}>
                  {COLOR_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`floating-swatch ${theme.id === t.id ? "active" : ""}`}
                      style={{
                        width: 24,
                        height: 24,
                        background: `linear-gradient(135deg, ${t.swatch} 55%, ${t.swatchAccent} 100%)`
                      }}
                      onClick={() => handleSelectTheme(t)}
                      title={t.name}
                      aria-label={t.name}
                    />
                  ))}
                </div>

                <div className="modal-field">
                  <label htmlFor="buyer-name">Nom complet</label>
                  <input
                    id="buyer-name"
                    type="text"
                    required
                    placeholder="Ex. Kofi Mensah"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                  />
                </div>
                <div className="modal-field">
                  <label htmlFor="buyer-email">Adresse e-mail</label>
                  <input
                    id="buyer-email"
                    type="email"
                    required
                    placeholder="vous@exemple.com"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  style={{ width: "100%", justifyContent: "center", marginTop: "1.4rem" }}
                >
                  Confirmer la précommande
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
