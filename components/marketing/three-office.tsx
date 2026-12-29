"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { MergedMarketingBot } from "@/lib/marketing/workspace";

type DeskMeta = {
  x: number;
  z: number;
  tag: string;
  shirt: string;
  hair: string;
  skin: string;
};

const DESK_POSITIONS: Record<string, DeskMeta> = {
  intel: { x: -3.5, z: -0.7, tag: "ODI Gaps", shirt: "#e11d48", hair: "#27272a", skin: "#fed7aa" },
  seo: { x: 0, z: -0.7, tag: "SEO / GEO", shirt: "#f97316", hair: "#451a03", skin: "#fde68a" },
  creative: { x: 3.5, z: -0.7, tag: "Creative", shirt: "#ec4899", hair: "#1e3a8a", skin: "#fed7aa" },
  scheduler: { x: -3.5, z: 2.5, tag: "Schedule", shirt: "#8b5cf6", hair: "#3f3f46", skin: "#ffedd5" },
  publisher: { x: 0, z: 2.5, tag: "Publish!", shirt: "#14b8a6", hair: "#18181b", skin: "#fed7aa" },
  analytics: { x: 3.5, z: 2.5, tag: "GA4 / Ads", shirt: "#f59e0b", hair: "#292524", skin: "#fde68a" },
};

const STATUS_META: Record<string, { label: string; dot: string }> = {
  working: { label: "Working", dot: "#22c55e" },
  awaiting: { label: "Approve!", dot: "#f59e0b" },
  queued: { label: "Queued", dot: "#38bdf8" },
  paused: { label: "Paused", dot: "#ef4444" },
  idle: { label: "Ready", dot: "#a1a1aa" },
};

type AnimatedBotRig = {
  botId: string;
  botColor: string;
  status: string;
  group: THREE.Group;
  anchorWorld: THREE.Vector3;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  hoverRing: THREE.Mesh;
  screenMat: THREE.MeshStandardMaterial;
  screenCanvas: HTMLCanvasElement;
  screenCtx: CanvasRenderingContext2D;
  screenTex: THREE.CanvasTexture;
  phase: number;
};

type CablePulse = {
  mesh: THREE.Mesh;
  points: THREE.Vector3[];
  progress: number;
  speed: number;
};

export function ThreeOffice({
  bots,
  onOpenAgent,
}: {
  bots: MergedMarketingBot[];
  onOpenAgent: (botId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onOpenAgentRef = useRef(onOpenAgent);

  const botsRef = useRef(bots);
  useEffect(() => {
    botsRef.current = bots;
    onOpenAgentRef.current = onOpenAgent;
  });

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const hoveredIdRef = useRef<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const makePixelTexture = (
      w: number,
      h: number,
      draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
      repeatX = 1,
      repeatY = 1,
    ) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      draw(ctx, w, h);
      const tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      if (repeatX > 1 || repeatY > 1) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
      }
      textures.push(tex);
      return { tex, canvas, ctx };
    };

    // Scene & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#120f12");

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    // Orthographic Isometric Camera
    const frustumSize = 11.2;
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;
    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      0.1,
      100,
    );
    camera.position.set(14, 12.8, 14);
    camera.lookAt(0, 0.7, 0.4);
    renderer.setSize(width, height, false);

    // Lighting
    const ambient = new THREE.AmbientLight("#f5e6d3", 0.95);
    scene.add(ambient);

    const sunLight = new THREE.DirectionalLight("#fff3db", 1.35);
    sunLight.position.set(-8, 14, 7);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 36;
    sunLight.shadow.camera.left = -9;
    sunLight.shadow.camera.right = 9;
    sunLight.shadow.camera.top = 9;
    sunLight.shadow.camera.bottom = -9;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight("#93c5fd", 0.38);
    rimLight.position.set(10, 8, -8);
    scene.add(rimLight);

    // Procedural Pixel Textures
    const { tex: floorTex } = makePixelTexture(
      64,
      64,
      (ctx) => {
        ctx.fillStyle = "#362419";
        ctx.fillRect(0, 0, 64, 64);
        const shades = ["#3f2a1d", "#312016", "#463022", "#2b1c13"];
        for (let y = 0; y < 64; y += 8) {
          ctx.fillStyle = shades[(y / 8) % shades.length];
          ctx.fillRect(0, y, 64, 7);
          ctx.fillStyle = "#1b110b";
          ctx.fillRect(0, y + 7, 64, 1);
          const seam = ((y * 3) % 48) + 8;
          ctx.fillRect(seam, y, 1, 7);
        }
      },
      6,
      5,
    );

    const { tex: brickTex } = makePixelTexture(
      64,
      64,
      (ctx) => {
        ctx.fillStyle = "#221413";
        ctx.fillRect(0, 0, 64, 64);
        const bricks = ["#3d2421", "#351e1c", "#472a26", "#2f1b19"];
        for (let row = 0; row < 8; row++) {
          const offset = (row % 2) * 8;
          for (let col = -1; col < 4; col++) {
            ctx.fillStyle = bricks[(row + col + 4) % bricks.length];
            ctx.fillRect(col * 16 + offset + 1, row * 8 + 1, 14, 6);
          }
        }
      },
      4,
      2,
    );

    const { tex: slateTex } = makePixelTexture(
      64,
      64,
      (ctx) => {
        ctx.fillStyle = "#171921";
        ctx.fillRect(0, 0, 64, 64);
        for (let y = 0; y < 64; y += 16) {
          for (let x = 0; x < 64; x += 16) {
            ctx.fillStyle = (x + y) % 32 === 0 ? "#1f222d" : "#1b1d27";
            ctx.fillRect(x + 1, y + 1, 14, 14);
          }
        }
      },
      4,
      2,
    );

    const { tex: windowTex } = makePixelTexture(64, 48, (ctx) => {
      const grad = ctx.createLinearGradient(0, 0, 0, 48);
      grad.addColorStop(0, "#7dd3fc");
      grad.addColorStop(1, "#fef3c7");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 48);
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = 0.35;
      ctx.fillRect(8, 8, 14, 5);
      ctx.fillRect(36, 14, 18, 6);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#3f3f46";
      ctx.fillRect(0, 0, 64, 3);
      ctx.fillRect(0, 45, 64, 3);
      ctx.fillRect(0, 0, 3, 48);
      ctx.fillRect(61, 0, 3, 48);
      ctx.fillRect(30, 0, 3, 48);
      ctx.fillRect(0, 22, 64, 3);
    });

    const { tex: whiteboardTex } = makePixelTexture(128, 64, (ctx) => {
      ctx.fillStyle = "#e4e4e7";
      ctx.fillRect(0, 0, 128, 64);
      ctx.fillStyle = "#52525b";
      ctx.fillRect(0, 0, 128, 3);
      ctx.fillRect(0, 61, 128, 3);
      ctx.fillRect(0, 0, 3, 64);
      ctx.fillRect(125, 0, 3, 64);
      ctx.fillStyle = "#18181b";
      ctx.font = "bold 9px monospace";
      ctx.fillText("MISSION LOG · GROWTH", 10, 15);
      ctx.fillStyle = "#a1a1aa";
      ctx.fillRect(10, 19, 108, 1);
      // Flow boxes
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(10, 26, 28, 14);
      ctx.fillStyle = "#ea580c";
      ctx.fillRect(48, 26, 30, 14);
      ctx.fillStyle = "#0d9488";
      ctx.fillRect(88, 26, 28, 14);
      ctx.fillStyle = "#52525b";
      ctx.fillRect(38, 32, 10, 2);
      ctx.fillRect(78, 32, 10, 2);
      ctx.fillStyle = "#b45309";
      ctx.font = "bold 7px monospace";
      ctx.fillText("GA4 + META FEEDBACK", 14, 52);
    });

    const { tex: booksTex } = makePixelTexture(48, 64, (ctx) => {
      ctx.fillStyle = "#452719";
      ctx.fillRect(0, 0, 48, 64);
      const colors = ["#dc2626", "#0284c7", "#f59e0b", "#10b981", "#a855f7", "#ec4899"];
      for (let shelf = 0; shelf < 3; shelf++) {
        const y = 6 + shelf * 20;
        ctx.fillStyle = "#24130b";
        ctx.fillRect(4, y, 40, 15);
        for (let b = 0; b < 7; b++) {
          ctx.fillStyle = colors[(shelf * 3 + b) % colors.length];
          ctx.fillRect(6 + b * 5, y + 2 + (b % 2), 4, 13 - (b % 2));
        }
      }
    });

    // Room Floor & Walls
    const floor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12.6, 0.32, 10.6)),
      trackMat(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 })),
    );
    floor.position.set(0, -0.16, 0.2);
    floor.receiveShadow = true;
    scene.add(floor);

    const leftWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 4.4, 10.6)),
      trackMat(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 })),
    );
    leftWall.position.set(-6.3, 2.04, 0.2);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12.6, 4.4, 0.32)),
      trackMat(new THREE.MeshStandardMaterial({ map: slateTex, roughness: 0.85 })),
    );
    rightWall.position.set(0, 2.04, -5.1);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    // Sunlit Window on Left Wall
    const winMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 1.8, 2.5)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: windowTex,
          emissive: new THREE.Color("#fde68a"),
          emissiveIntensity: 0.25,
        }),
      ),
    );
    winMesh.position.set(-6.12, 2.35, -1.3);
    scene.add(winMesh);

    // Mission Log Whiteboard on Back Wall
    const whiteboard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.2, 1.6, 0.12)),
      trackMat(new THREE.MeshStandardMaterial({ map: whiteboardTex, roughness: 0.5 })),
    );
    whiteboard.position.set(3.2, 2.35, -4.88);
    scene.add(whiteboard);

    // MCP & Data Server Rack (Back-Right)
    const serverLeds: THREE.Mesh[] = [];
    const serverGroup = new THREE.Group();
    serverGroup.position.set(-3.4, 0, -4.45);
    const rackMat = trackMat(new THREE.MeshStandardMaterial({ color: "#18181b", roughness: 0.55 }));
    for (let r = 0; r < 2; r++) {
      const rack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 2.2, 0.72)), rackMat);
      rack.position.set(r * 1.1, 1.1, 0);
      rack.castShadow = true;
      rack.receiveShadow = true;
      serverGroup.add(rack);

      for (let row = 0; row < 5; row++) {
        const ledColor = row % 2 === 0 ? "#22c55e" : r === 0 ? "#dc2626" : "#38bdf8";
        const led = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.1, 0.08, 0.06)),
          trackMat(
            new THREE.MeshStandardMaterial({
              color: ledColor,
              emissive: new THREE.Color(ledColor),
              emissiveIntensity: 1.4,
            }),
          ),
        );
        led.position.set(r * 1.1 - 0.22 + (row % 2) * 0.16, 0.45 + row * 0.34, 0.37);
        serverGroup.add(led);
        serverLeds.push(led);
      }
    }
    scene.add(serverGroup);

    // Coffee & Ideas Bar (Left-Back)
    const coffeeGroup = new THREE.Group();
    coffeeGroup.position.set(-5.25, 0, -3.7);
    const counter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.3, 0.95, 1.7)),
      trackMat(new THREE.MeshStandardMaterial({ color: "#6b3e24", roughness: 0.8 })),
    );
    counter.position.set(0, 0.475, 0);
    counter.castShadow = true;
    coffeeGroup.add(counter);
    const espresso = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 0.48, 0.45)),
      trackMat(new THREE.MeshStandardMaterial({ color: "#d4d4d8", roughness: 0.4 })),
    );
    espresso.position.set(-0.1, 1.19, -0.3);
    coffeeGroup.add(espresso);
    const espressoLight = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.08)),
      trackMat(new THREE.MeshStandardMaterial({ color: "#ef4444", emissive: "#ef4444", emissiveIntensity: 1.2 })),
    );
    espressoLight.position.set(0.14, 1.26, -0.3);
    coffeeGroup.add(espressoLight);
    scene.add(coffeeGroup);

    // Claims & Docs Bookshelf (Left-Front)
    const shelf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.65, 2.1, 1.6)),
      trackMat(new THREE.MeshStandardMaterial({ map: booksTex, roughness: 0.85 })),
    );
    shelf.position.set(-5.7, 1.05, 2.3);
    shelf.castShadow = true;
    scene.add(shelf);

    // Potted Plants
    const potMat = trackMat(new THREE.MeshStandardMaterial({ color: "#b45309", roughness: 0.85 }));
    const leafMat1 = trackMat(new THREE.MeshStandardMaterial({ color: "#16a34a", roughness: 0.8 }));
    const leafMat2 = trackMat(new THREE.MeshStandardMaterial({ color: "#22c55e", roughness: 0.8 }));
    [
      [-5.5, 4.4],
      [5.4, -4.3],
      [5.4, 4.4],
    ].forEach(([px, pz]) => {
      const pot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 6)), potMat);
      pot.position.set(px, 0.21, pz);
      pot.castShadow = true;
      scene.add(pot);
      const leafA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.46, 0.46)), leafMat1);
      leafA.position.set(px, 0.62, pz);
      leafA.rotation.y = 0.4;
      scene.add(leafA);
      const leafB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.4, 0.32)), leafMat2);
      leafB.position.set(px + 0.06, 0.9, pz - 0.04);
      scene.add(leafB);
    });

    // CEO Brain Hub + Marketing Lead Podium (Center-Back)
    const ceoBrain = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.42, 0)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: "#dc2626",
          emissive: new THREE.Color("#dc2626"),
          emissiveIntensity: 1.1,
          roughness: 0.3,
        }),
      ),
    );
    ceoBrain.position.set(0, 2.45, -4.55);
    scene.add(ceoBrain);
    const ceoAnchor = new THREE.Vector3(0, 3.15, -4.55);
    const ceoHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.3, 1.3, 1.3)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    ceoHit.position.copy(ceoBrain.position);
    ceoHit.userData.botId = "__ceo";
    scene.add(ceoHit);

    const podiumGroup = new THREE.Group();
    podiumGroup.position.set(0, 0, -3.15);
    const podiumBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.1, 0.82, 1.0)),
      trackMat(new THREE.MeshStandardMaterial({ color: "#27272a", roughness: 0.65 })),
    );
    podiumBase.position.set(0, 0.41, 0);
    podiumBase.castShadow = true;
    podiumGroup.add(podiumBase);
    const podiumTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.16, 0.1, 1.06)),
      trackMat(new THREE.MeshStandardMaterial({ color: "#dc2626", emissive: "#dc2626", emissiveIntensity: 0.45 })),
    );
    podiumTrim.position.set(0, 0.82, 0);
    podiumGroup.add(podiumTrim);
    // Marketing Lead Voxel Avatar
    const leadTorso = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.52, 0.58, 0.36)),
      trackMat(new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.6 })),
    );
    leadTorso.position.set(0, 1.16, -0.15);
    podiumGroup.add(leadTorso);
    const leadHead = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.42)),
      trackMat(new THREE.MeshStandardMaterial({ color: "#fed7aa", roughness: 0.6 })),
    );
    leadHead.position.set(0, 1.66, -0.15);
    podiumGroup.add(leadHead);
    const headHit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, 2.0, 1.2)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    headHit.position.set(0, 1.0, 0);
    headHit.userData.botId = "__marketing_head";
    podiumGroup.add(headHit);
    const headAnchor = new THREE.Vector3(0, 2.25, -3.15);
    scene.add(podiumGroup);

    // Floor Collaboration Cables & Glowing Data Pulses
    const cableMat = trackMat(new THREE.MeshStandardMaterial({ color: "#27272a", roughness: 0.9 }));
    const pulseMatRed = trackMat(
      new THREE.MeshStandardMaterial({ color: "#f87171", emissive: "#dc2626", emissiveIntensity: 1.6 }),
    );
    const pulseMatAmber = trackMat(
      new THREE.MeshStandardMaterial({ color: "#fbbf24", emissive: "#f59e0b", emissiveIntensity: 1.6 }),
    );
    const pulses: CablePulse[] = [];

    const addCable = (from: THREE.Vector3, to: THREE.Vector3, amber = false, speed = 0.45) => {
      const mid = new THREE.Vector3(from.x, 0.02, to.z);
      const pts = [from.clone().setY(0.02), mid, to.clone().setY(0.02)];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const len = a.distanceTo(b);
        if (len < 0.01) continue;
        const seg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.02, len)), cableMat);
        seg.position.copy(a).add(b).multiplyScalar(0.5);
        seg.lookAt(b);
        scene.add(seg);
      }
      const pulseMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.14)),
        amber ? pulseMatAmber : pulseMatRed,
      );
      scene.add(pulseMesh);
      pulses.push({ mesh: pulseMesh, points: pts, progress: Math.random(), speed });
    };

    const brainFloor = new THREE.Vector3(0, 0.02, -4.35);
    const leadFloor = new THREE.Vector3(0, 0.02, -3.15);
    // Bidirectional: CEO -> Marketing Head (amber) and Marketing Head -> CEO knowledge update (amber upward)
    addCable(brainFloor, leadFloor, true, 0.65);
    addCable(leadFloor, brainFloor, true, 0.72);

    // 6 Interactive Employee Workstations
    const botRigs: AnimatedBotRig[] = [];
    const pickables: THREE.Object3D[] = [ceoHit, headHit];
    const deskWoodTopMat = trackMat(new THREE.MeshStandardMaterial({ color: "#92572b", roughness: 0.75 }));
    const deskLegMat = trackMat(new THREE.MeshStandardMaterial({ color: "#4a2a14", roughness: 0.85 }));
    const darkPlasticMat = trackMat(new THREE.MeshStandardMaterial({ color: "#18181b", roughness: 0.6 }));
    const chairMat = trackMat(new THREE.MeshStandardMaterial({ color: "#27272a", roughness: 0.7 }));
    const lampMat = trackMat(new THREE.MeshStandardMaterial({ color: "#f59e0b", emissive: "#f59e0b", emissiveIntensity: 0.45 }));

    bots.forEach((bot, idx) => {
      const meta = DESK_POSITIONS[bot.id] ?? {
        x: (idx % 3 - 1) * 3.5,
        z: idx < 3 ? -0.7 : 2.5,
        tag: bot.id,
        shirt: bot.color,
        hair: "#18181b",
        skin: "#fed7aa",
      };

      const group = new THREE.Group();
      group.position.set(meta.x, 0, meta.z);
      scene.add(group);

      // Bidirectional: Marketing Head -> Bot desk (task) and Bot desk -> Marketing Head (report back)
      addCable(leadFloor, new THREE.Vector3(meta.x, 0.02, meta.z - 0.55), bot.status === "awaiting", 0.35 + idx * 0.04);
      addCable(new THREE.Vector3(meta.x, 0.02, meta.z - 0.55), leadFloor, true, 0.3 + idx * 0.03);

      // Hover Floor Ring
      const hoverRing = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(1.18, 1.32, 24)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: bot.color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.16,
          }),
        ),
      );
      hoverRing.rotation.x = -Math.PI / 2;
      hoverRing.position.y = 0.015;
      group.add(hoverRing);

      // Wooden Desk
      const deskTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.12, 0.98)), deskWoodTopMat);
      deskTop.position.set(0, 0.74, -0.15);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      group.add(deskTop);

      [
        [-0.78, -0.52],
        [0.78, -0.52],
        [-0.78, 0.22],
        [0.78, 0.22],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.72, 0.12)), deskLegMat);
        leg.position.set(lx, 0.36, lz);
        leg.castShadow = true;
        group.add(leg);
      });

      // Monitor Stand + Screen
      const stand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.22, 0.14)), darkPlasticMat);
      stand.position.set(0.05, 0.91, -0.38);
      group.add(stand);

      const monitorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.98, 0.62, 0.08)), darkPlasticMat);
      monitorFrame.position.set(0.05, 1.24, -0.38);
      monitorFrame.castShadow = true;
      group.add(monitorFrame);

      const { tex: screenTex, canvas: screenCanvas, ctx: screenCtx } = makePixelTexture(32, 20, (ctx) => {
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(0, 0, 32, 20);
      });
      const screenMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: screenTex,
          emissive: new THREE.Color(bot.color),
          emissiveMap: screenTex,
          emissiveIntensity: bot.status === "working" ? 1.15 : 0.35,
        }),
      );
      const screenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.88, 0.52)), screenMat);
      screenPlane.position.set(0.05, 1.24, -0.335);
      group.add(screenPlane);

      // Desk Lamp
      const lampStem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.32, 0.06)), darkPlasticMat);
      lampStem.position.set(-0.68, 0.96, -0.36);
      group.add(lampStem);
      const lampShade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.18, 6)), lampMat);
      lampShade.position.set(-0.64, 1.14, -0.32);
      group.add(lampShade);

      // Ergonomic Chair
      const chairSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.1, 0.52)), chairMat);
      chairSeat.position.set(0, 0.46, 0.52);
      group.add(chairSeat);
      const chairBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.56, 0.1)), chairMat);
      chairBack.position.set(0, 0.78, 0.76);
      chairBack.castShadow = true;
      group.add(chairBack);

      // Voxel Bot Character
      const torsoMat = trackMat(new THREE.MeshStandardMaterial({ color: meta.shirt, roughness: 0.65 }));
      const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: meta.skin, roughness: 0.7 }));
      const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: meta.hair, roughness: 0.8 }));
      const eyeMat = trackMat(new THREE.MeshStandardMaterial({ color: "#09090b" }));

      const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.5, 0.32)), torsoMat);
      torso.position.set(0, 0.76, 0.46);
      torso.castShadow = true;
      group.add(torso);

      const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.38, 0.38)), skinMat);
      head.position.set(0, 1.22, 0.46);
      head.castShadow = true;
      group.add(head);

      const hair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.14, 0.4)), hairMat);
      hair.position.set(0, 0.18, 0);
      head.add(hair);

      const eyeL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.06, 0.04)), eyeMat);
      eyeL.position.set(-0.08, 0.01, -0.19);
      const eyeR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.06, 0.04)), eyeMat);
      eyeR.position.set(0.08, 0.01, -0.19);
      head.add(eyeL, eyeR);

      const leftArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.34, 0.14)), torsoMat);
      leftArm.position.set(-0.3, 0.78, 0.32);
      leftArm.rotation.x = -0.8;
      group.add(leftArm);

      const rightArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.34, 0.14)), torsoMat);
      rightArm.position.set(0.3, 0.78, 0.32);
      rightArm.rotation.x = -0.8;
      group.add(rightArm);

      // Invisible generous hit target for crisp raycasting
      const hitBox = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.1, 1.85, 1.9)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      hitBox.position.set(0, 0.92, 0.15);
      hitBox.userData.botId = bot.id;
      group.add(hitBox);
      pickables.push(hitBox);

      botRigs.push({
        botId: bot.id,
        botColor: bot.color,
        status: bot.status,
        group,
        anchorWorld: new THREE.Vector3(meta.x, 2.15, meta.z),
        torso,
        head,
        leftArm,
        rightArm,
        hoverRing,
        screenMat,
        screenCanvas,
        screenCtx,
        screenTex,
        phase: idx * 1.15,
      });
    });

    // Raycaster & Pointer Events
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const pickBot = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      return hits.length > 0 ? (hits[0].object.userData.botId as string) : null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const hit = pickBot(e.clientX, e.clientY);
      if (hit !== hoveredIdRef.current) {
        hoveredIdRef.current = hit;
        setHoveredId(hit);
        renderer.domElement.style.cursor = hit ? "pointer" : "default";
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 8) return;
      const hit = pickBot(e.clientX, e.clientY);
      if (hit) onOpenAgentRef.current(hit);
    };
    const onPointerLeave = () => {
      if (hoveredIdRef.current !== null) {
        hoveredIdRef.current = null;
        setHoveredId(null);
        renderer.domElement.style.cursor = "default";
      }
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);

    // ResizeObserver
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(320, Math.floor(entry.contentRect.width));
      const h = Math.max(260, Math.floor(entry.contentRect.height));
      const a = w / h;
      camera.left = (-frustumSize * a) / 2;
      camera.right = (frustumSize * a) / 2;
      camera.top = frustumSize / 2;
      camera.bottom = -frustumSize / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    // Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    let lastScreenTick = 0;
    const projVec = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      // Rotate CEO Brain
      ceoBrain.rotation.y += dt * 0.9;
      ceoBrain.position.y = 2.45 + Math.sin(t * 2.1) * 0.08;

      // Blink Server LEDs
      serverLeds.forEach((led, idx) => {
        const mat = led.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.5 + 1.1 * Math.abs(Math.sin(t * 2.5 + idx * 0.7));
      });

      // Sync latest bot statuses from ref
      const latestMap = new Map(botsRef.current.map((b) => [b.id, b]));
      const anyWorking = botsRef.current.some((b) => b.status === "working");

      // Animate Cable Pulses
      pulses.forEach((p) => {
        p.progress = (p.progress + dt * p.speed * (anyWorking ? 1.35 : 0.45)) % 1;
        const totalSegs = p.points.length - 1;
        const scaled = p.progress * totalSegs;
        const segIdx = Math.min(totalSegs - 1, Math.floor(scaled));
        const localT = scaled - segIdx;
        p.mesh.position.lerpVectors(p.points[segIdx], p.points[segIdx + 1], localT);
        p.mesh.visible = anyWorking || p.speed > 0.5;
      });

      // Redraw working monitor screens ~5 times/sec
      const redrawScreens = now - lastScreenTick > 200;
      if (redrawScreens) lastScreenTick = now;

      const cw = container.clientWidth || 1;
      const ch = container.clientHeight || 1;

      const ceoEl = overlayRefs.current["__ceo"];
      if (ceoEl) {
        projVec.copy(ceoAnchor).project(camera);
        ceoEl.style.transform = `translate3d(${(((projVec.x + 1) / 2) * cw).toFixed(1)}px, ${(((-projVec.y + 1) / 2) * ch).toFixed(1)}px, 0) translate(-50%, -100%)`;
        ceoEl.style.opacity = "1";
      }
      const headEl = overlayRefs.current["__marketing_head"];
      if (headEl) {
        projVec.copy(headAnchor).project(camera);
        headEl.style.transform = `translate3d(${(((projVec.x + 1) / 2) * cw).toFixed(1)}px, ${(((-projVec.y + 1) / 2) * ch).toFixed(1)}px, 0) translate(-50%, -100%)`;
        headEl.style.opacity = "1";
      }

      botRigs.forEach((rig) => {
        const live = latestMap.get(rig.botId);
        const status = live?.status ?? rig.status;
        const isWorking = status === "working";
        const isHovered = hoveredIdRef.current === rig.botId;

        // Hover ring highlight
        const ringMat = rig.hoverRing.material as THREE.MeshBasicMaterial;
        ringMat.opacity = isHovered ? 0.72 : isWorking ? 0.3 : 0.1;
        rig.hoverRing.scale.setScalar(isHovered ? 1.07 : 1);

        // Character animation
        if (isWorking) {
          const bob = Math.sin(t * 8 + rig.phase) * 0.035;
          rig.torso.position.y = 0.76 + bob;
          rig.head.position.y = 1.22 + bob * 1.2;
          rig.head.rotation.y = Math.sin(t * 2.4 + rig.phase) * 0.14;
          rig.leftArm.rotation.x = -0.85 + Math.sin(t * 14 + rig.phase) * 0.28;
          rig.rightArm.rotation.x = -0.85 - Math.sin(t * 14 + rig.phase) * 0.28;
          rig.screenMat.emissiveIntensity = 1.15;
        } else {
          const sway = Math.sin(t * 1.6 + rig.phase) * 0.015;
          rig.torso.position.y = 0.76 + sway;
          rig.head.position.y = 1.22 + sway;
          rig.head.rotation.y = Math.sin(t * 0.9 + rig.phase) * 0.22;
          rig.leftArm.rotation.x = -0.55;
          rig.rightArm.rotation.x = -0.55;
          rig.screenMat.emissiveIntensity = 0.35;
        }

        if (redrawScreens) {
          const ctx = rig.screenCtx;
          ctx.fillStyle = isWorking ? "#0f172a" : "#18181b";
          ctx.fillRect(0, 0, 32, 20);
          if (isWorking) {
            const bar1 = 8 + Math.floor((Math.sin(t * 5 + rig.phase) + 1) * 9);
            const bar2 = 6 + Math.floor((Math.cos(t * 4 + rig.phase) + 1) * 10);
            ctx.fillStyle = rig.botColor;
            ctx.fillRect(3, 4, bar1, 3);
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(3, 9, bar2, 3);
            ctx.fillStyle = "#a1a1aa";
            ctx.fillRect(3, 14, 16, 2);
          } else {
            ctx.fillStyle = "#3f3f46";
            ctx.fillRect(4, 9, 24, 2);
          }
          rig.screenTex.needsUpdate = true;
        }

        // Project 3D anchor -> 2D HTML overlay bubble
        const el = overlayRefs.current[rig.botId];
        if (el) {
          projVec.copy(rig.anchorWorld).project(camera);
          const left = ((projVec.x + 1) / 2) * cw;
          const top = ((-projVec.y + 1) / 2) * ch;
          el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) translate(-50%, -100%)`;
          el.style.opacity = "1";
        }
      });

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((tx) => tx.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [bots.length]);

  return (
    <div className="relative h-[430px] w-full overflow-hidden rounded-2xl border border-border bg-[#120f12] shadow-inner sm:h-[520px]">
      <div ref={containerRef} className="h-full w-full" aria-label="3D Isometric Marketing Department Office" />

      {/* Projected HTML Speech/Status Bubbles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <button
          type="button"
          ref={(node) => {
            overlayRefs.current["__ceo"] = node;
          }}
          onClick={() => onOpenAgent("__ceo")}
          style={{ opacity: 0 }}
          className="pointer-events-auto absolute left-0 top-0 flex flex-col items-center rounded-lg border border-red-500/70 bg-zinc-950/90 px-2 py-0.5 shadow-md backdrop-blur-sm hover:border-red-400"
        >
          <span className="whitespace-nowrap text-[10px] font-bold text-red-400">AI CEO</span>
          <span className="whitespace-nowrap text-[8px] text-zinc-400">Knowledge Hub</span>
        </button>

        <button
          type="button"
          ref={(node) => {
            overlayRefs.current["__marketing_head"] = node;
          }}
          onClick={() => onOpenAgent("__marketing_head")}
          style={{ opacity: 0 }}
          className="pointer-events-auto absolute left-0 top-0 flex flex-col items-center rounded-lg border border-amber-500/70 bg-zinc-950/90 px-2 py-0.5 shadow-md backdrop-blur-sm hover:border-amber-400"
        >
          <span className="whitespace-nowrap text-[10px] font-bold text-amber-300">Marketing Head</span>
          <span className="whitespace-nowrap text-[8px] text-zinc-400">Reports → AI CEO</span>
        </button>

        {bots.map((bot) => {
          const meta = DESK_POSITIONS[bot.id];
          const st = STATUS_META[bot.status] ?? STATUS_META.idle;
          const isHovered = hoveredId === bot.id;
          const bubbleText = bot.status === "awaiting" ? "Approve!" : meta?.tag ?? bot.title;

          return (
            <button
              key={bot.id}
              type="button"
              ref={(node) => {
                overlayRefs.current[bot.id] = node;
              }}
              onClick={() => onOpenAgent(bot.id)}
              style={{ opacity: 0 }}
              className={`pointer-events-auto absolute left-0 top-0 flex flex-col items-center gap-0.5 rounded-lg border px-2 py-1 text-left shadow-md backdrop-blur-sm transition-colors ${
                isHovered
                  ? "border-primary bg-zinc-950/95 ring-1 ring-primary/40"
                  : bot.status === "awaiting"
                    ? "border-amber-500/80 bg-zinc-950/90"
                    : "border-zinc-700/80 bg-zinc-950/85 hover:border-primary/70"
              }`}
            >
              <span className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold text-zinc-100">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: st.dot }} />
                {bot.display_name}
              </span>
              <span className="whitespace-nowrap text-[9px] font-medium text-zinc-400">{bubbleText}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
