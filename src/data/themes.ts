export interface ColorTheme {
  id: string;
  name: string;
  subtitle: string;
  swatch: string;
  swatchAccent: string;
  ui: {
    bg: string;
    bgDeep: string;
    bgGlow: string;
    surface: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentBright: string;
    oversized: string;
    oversizedStroke: string;
  };
  pbr: {
    shell: string;
    shellRoughness: number;
    shellMetalness: number;
    softPlate: string;
    accentMetal: string;
    accentRoughness: number;
    accentMetalness: number;
    leather: string;
    leatherRoughness: number;
    foam: string;
    darkTrim: string;
    rimA: string;
    rimB: string;
    waveA: string;
    waveB: string;
    led: string;
  };
}

export const COLOR_THEMES: ColorTheme[] = [
  {
    id: "obsidian",
    name: "Obsidienne",
    subtitle: "Noir minuit & Bronze champagne",
    swatch: "#17191f",
    swatchAccent: "#d49b63",
    ui: {
      bg: "#07080b",
      bgDeep: "#040507",
      bgGlow: "rgba(212, 155, 99, 0.14)",
      surface: "rgba(18, 20, 26, 0.72)",
      border: "rgba(255, 255, 255, 0.10)",
      text: "#f5f5f7",
      textMuted: "#9aa0ae",
      accent: "#d49b63",
      accentBright: "#f3c794",
      oversized: "rgba(245, 245, 247, 0.085)",
      oversizedStroke: "rgba(212, 155, 99, 0.24)"
    },
    pbr: {
      shell: "#1a1c22",
      shellRoughness: 0.36,
      shellMetalness: 0.42,
      softPlate: "#121318",
      accentMetal: "#d49b63",
      accentRoughness: 0.22,
      accentMetalness: 0.96,
      leather: "#141519",
      leatherRoughness: 0.56,
      foam: "#18191e",
      darkTrim: "#0e0f13",
      rimA: "#9ec5ff",
      rimB: "#f2b880",
      waveA: "#d49b63",
      waveB: "#5b8def",
      led: "#f5d7b0"
    }
  },
  {
    id: "titanium",
    name: "Titane Argent",
    subtitle: "Aluminium brossé & Gris perle",
    swatch: "#c7ccd4",
    swatchAccent: "#8fa8c8",
    ui: {
      bg: "#0b0e14",
      bgDeep: "#06080c",
      bgGlow: "rgba(165, 195, 230, 0.16)",
      surface: "rgba(22, 27, 36, 0.72)",
      border: "rgba(210, 225, 245, 0.14)",
      text: "#f4f7fb",
      textMuted: "#9aa8bc",
      accent: "#b8cde6",
      accentBright: "#e4effc",
      oversized: "rgba(226, 238, 252, 0.095)",
      oversizedStroke: "rgba(184, 205, 230, 0.28)"
    },
    pbr: {
      shell: "#b9c0ca",
      shellRoughness: 0.26,
      shellMetalness: 0.78,
      softPlate: "#9ba3af",
      accentMetal: "#e6ecf5",
      accentRoughness: 0.16,
      accentMetalness: 0.98,
      leather: "#484e58",
      leatherRoughness: 0.52,
      foam: "#323740",
      darkTrim: "#6a7280",
      rimA: "#d9ebff",
      rimB: "#89b4fa",
      waveA: "#b8cde6",
      waveB: "#6ea8fe",
      led: "#d8eeff"
    }
  },
  {
    id: "sand",
    name: "Sable Sahara",
    subtitle: "Champagne mat & Laiton satiné",
    swatch: "#c9b8a1",
    swatchAccent: "#d9b478",
    ui: {
      bg: "#100d0a",
      bgDeep: "#090705",
      bgGlow: "rgba(217, 180, 120, 0.16)",
      surface: "rgba(29, 23, 18, 0.74)",
      border: "rgba(235, 212, 180, 0.14)",
      text: "#f9f4ec",
      textMuted: "#b6a693",
      accent: "#d9b478",
      accentBright: "#f4dcb2",
      oversized: "rgba(244, 226, 198, 0.09)",
      oversizedStroke: "rgba(217, 180, 120, 0.28)"
    },
    pbr: {
      shell: "#baa78e",
      shellRoughness: 0.38,
      shellMetalness: 0.35,
      softPlate: "#a38f76",
      accentMetal: "#e0be7c",
      accentRoughness: 0.22,
      accentMetalness: 0.95,
      leather: "#5e4b3c",
      leatherRoughness: 0.58,
      foam: "#3d3128",
      darkTrim: "#75634f",
      rimA: "#ffe5bd",
      rimB: "#d49b63",
      waveA: "#e0be7c",
      waveB: "#b37b4c",
      led: "#ffebc7"
    }
  },
  {
    id: "midnight",
    name: "Bleu Minuit",
    subtitle: "Bleu abyssal anodisé & Titane",
    swatch: "#1b2c48",
    swatchAccent: "#639bff",
    ui: {
      bg: "#050912",
      bgDeep: "#03050b",
      bgGlow: "rgba(86, 145, 255, 0.18)",
      surface: "rgba(13, 21, 38, 0.74)",
      border: "rgba(130, 175, 255, 0.15)",
      text: "#f0f5ff",
      textMuted: "#8ea3c7",
      accent: "#639bff",
      accentBright: "#a3c6ff",
      oversized: "rgba(150, 195, 255, 0.09)",
      oversizedStroke: "rgba(99, 155, 255, 0.30)"
    },
    pbr: {
      shell: "#1a2d4d",
      shellRoughness: 0.30,
      shellMetalness: 0.62,
      softPlate: "#132138",
      accentMetal: "#9db8de",
      accentRoughness: 0.20,
      accentMetalness: 0.96,
      leather: "#141d2e",
      leatherRoughness: 0.54,
      foam: "#162033",
      darkTrim: "#101b2e",
      rimA: "#70a8ff",
      rimB: "#38bdf8",
      waveA: "#639bff",
      waveB: "#38bdf8",
      led: "#80bfff"
    }
  },
  {
    id: "terracotta",
    name: "Terracotta",
    subtitle: "Terre cuite studio & Cuivre brossé",
    swatch: "#9e4b34",
    swatchAccent: "#e07a5f",
    ui: {
      bg: "#110908",
      bgDeep: "#090404",
      bgGlow: "rgba(224, 122, 95, 0.17)",
      surface: "rgba(33, 18, 15, 0.74)",
      border: "rgba(240, 165, 140, 0.15)",
      text: "#fcf3f0",
      textMuted: "#bda098",
      accent: "#e07a5f",
      accentBright: "#f7ad97",
      oversized: "rgba(245, 190, 175, 0.09)",
      oversizedStroke: "rgba(224, 122, 95, 0.30)"
    },
    pbr: {
      shell: "#8f402c",
      shellRoughness: 0.40,
      shellMetalness: 0.38,
      softPlate: "#703020",
      accentMetal: "#d9825b",
      accentRoughness: 0.23,
      accentMetalness: 0.95,
      leather: "#2d1a16",
      leatherRoughness: 0.56,
      foam: "#241411",
      darkTrim: "#4a2319",
      rimA: "#ff9b7d",
      rimB: "#f2cc8f",
      waveA: "#e07a5f",
      waveB: "#f2b880",
      led: "#ffbaa3"
    }
  }
];

export interface HotspotSpec {
  id: string;
  label: string;
  metric: string;
  category: string;
  description: string;
  details: string[];
  partRef: "driver" | "anc" | "battery" | "cushion" | "headband";
}

export const HOTSPOTS: HotspotSpec[] = [
  {
    id: "driver",
    label: "Transducteur 40 mm",
    metric: "4 Hz – 40 kHz",
    category: "Acoustique",
    description:
      "Membrane composite titane-carbone pilotée par un aimant néodyme N52 haute densité pour une réponse transitoire chirurgicale.",
    details: ["Impédance 32 Ω", "Distorsion < 0,08 %", "Certifié Hi-Res Audio"],
    partRef: "driver"
  },
  {
    id: "anc",
    label: "ANC Hybride Adaptatif",
    metric: "-48 dB",
    category: "Isolation",
    description:
      "8 microphones MEMS analysent votre environnement 48 000 fois par seconde pour annuler les bruits urbains et aéronautiques.",
    details: ["Mode Transparence naturelle", "Réduction vent IA", "Latence zéro"],
    partRef: "anc"
  },
  {
    id: "cushion",
    label: "Coussinets Mémoire",
    metric: "Cuir protéiné",
    category: "Ergonomie",
    description:
      "Mousse viscoélastique acoustique à double densité gainée de cuir protéiné micro-perforé pour un joint hermétique sans pression.",
    details: ["Épaisseur 22 mm", "Fixation magnétique", "Respirabilité thermique"],
    partRef: "cushion"
  },
  {
    id: "headband",
    label: "Arceau & Glissières",
    metric: "Alliage CNC",
    category: "Architecture",
    description:
      "Glissières télescopiques en alliage anodisé sans cran et pivot bi-axial calibré pour répartir uniformément les 254 grammes.",
    details: ["Ajustement micrométrique", "Charnières testées 50 000 cycles", "Finition brossée"],
    partRef: "headband"
  },
  {
    id: "battery",
    label: "Cellule & USB-C DAC",
    metric: "60 h · USB-C",
    category: "Énergie",
    description:
      "Batterie haute densité offrant 60 h d'écoute avec ANC actif, charge rapide 10 min = 5 h et DAC audio 24-bit/192 kHz intégré.",
    details: ["Bluetooth 5.4 + LDAC", "Multipoint 2 appareils", "Audio filaire lossless"],
    partRef: "battery"
  }
];

export interface MacroTarget {
  id: string;
  label: string;
  subtitle: string;
  description: string;
  camPos: [number, number, number];
  camTarget: [number, number, number];
  fov: number;
}

export const MACRO_TARGETS: MacroTarget[] = [
  {
    id: "ring",
    label: "Anneau usiné CNC",
    subtitle: "Tolérance 0,02 mm",
    description:
      "Chanfrein diamant sur la couronne métallique et plaque capacitive affleurante à toucher soyeux.",
    camPos: [1.85, -0.45, 1.05],
    camTarget: [0.92, -0.56, 0.0],
    fov: 25
  },
  {
    id: "cushion",
    label: "Grain cuir protéiné",
    subtitle: "Mousse viscoélastique",
    description:
      "Micro-texture souple et joint acoustique profilé pour sceller les graves sans échauffement.",
    camPos: [-0.08, -0.52, 1.72],
    camTarget: [0.64, -0.56, 0.05],
    fov: 24
  },
  {
    id: "hinge",
    label: "Glissière & Pivot",
    subtitle: "Friction fluide",
    description:
      "Glissière métallique brossée et articulation silencieuse qui épousent chaque morphologie.",
    camPos: [1.72, 0.38, 1.28],
    camTarget: [0.76, 0.02, 0.0],
    fov: 26
  }
];
