"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { io } from "socket.io-client";
import Tank from "@/components/Tank";

/* ---------- Camera config ---------- */
const CAM_OFFSET = new THREE.Vector3(0, 14, 10);
const CAM_LERP = 3;

export default function Home() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const uiRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLDivElement>(null);
  const deathRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /* ========== Socket.io ========== */
    const socket = io("http://10.29.166.126:4000");
    const enemies: Record<string, Tank> = {};
    const enemiesTargetState: Record<string, any> = {};
    let myId: string | null = null;

    socket.on("connect", () => {
      console.log("Connected to server:", socket.id);
      socket.emit("hello", "Tank Legends client connected!");
    });

    /* ========== Renderer ========== */
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    canvasRef.current?.appendChild(renderer.domElement);

    /* ========== Scene ========== */
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1f14);
    scene.fog = new THREE.Fog(0x1a1f14, 40, 80);

    /* ========== Camera ========== */
    const camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      200
    );

    /* ========== Lights ========== */
    const ambient = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x87ceeb, 0x3a5f0b, 0.5);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfff4e6, 1.8);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 60;
    dirLight.shadow.camera.left = -25;
    dirLight.shadow.camera.right = 25;
    dirLight.shadow.camera.top = 25;
    dirLight.shadow.camera.bottom = -25;
    dirLight.shadow.bias = -0.001;
    scene.add(dirLight);

    /* ========== Ground ========== */
    const groundGeo = new THREE.PlaneGeometry(120, 120, 40, 40);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x3a5f0b,
      roughness: 0.9,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Grid helper for spatial reference
    const grid = new THREE.GridHelper(120, 60, 0x4a7a1a, 0x4a7a1a);
    grid.position.y = 0.01;
    (grid.material as THREE.Material).opacity = 0.15;
    (grid.material as THREE.Material).transparent = true;
    scene.add(grid);

    /* ========== Tank ========== */
    const tank = new Tank();
    scene.add(tank.group);

    // Make directional light follow the tank for consistent shadows
    const updateShadowLight = () => {
      dirLight.position.set(
        tank.group.position.x + 10,
        20,
        tank.group.position.z + 10
      );
      dirLight.target = tank.group;
    };

    /* ========== Multiplayer ========== */
    socket.on("init", ({ id, players }: any) => {
      myId = id;

      // Sync initial local position immediately
      socket.emit("update_state", {
        x: tank.group.position.x,
        y: tank.group.position.y,
        z: tank.group.position.z,
        hullRotationY: tank.group.rotation.y,
        turretRotationY: tank.turretGroup.rotation.y,
      });

      for (const pid in players) {
        if (pid !== myId) {
          const enemy = new Tank(0x8b0000); // Dark Red
          const s = players[pid];
          enemy.group.position.set(s.x, s.y, s.z);
          enemy.group.rotation.y = s.hullRotationY;
          enemy.turretGroup.rotation.y = s.turretRotationY;
          scene.add(enemy.group);
          enemies[pid] = enemy;
        }
      }
    });

    socket.on("player_joined", ({ id, state }: any) => {
      if (id !== myId && !enemies[id]) {
        const enemy = new Tank(0x8b0000);
        enemy.group.position.set(state.x, state.y, state.z);
        enemy.group.rotation.y = state.hullRotationY;
        enemy.turretGroup.rotation.y = state.turretRotationY;
        scene.add(enemy.group);
        enemies[id] = enemy;
      }
    });

    socket.on("player_disconnected", (id: string) => {
      if (enemies[id]) {
        scene.remove(enemies[id].group);
        delete enemies[id];
        delete enemiesTargetState[id];
      }
    });

    socket.on("score_update", ({ id, score }: any) => {
      if (id === myId && scoreRef.current) {
        scoreRef.current.innerText = `Your Kills: ${score}`;
      }
    });

    socket.on("player_respawn", ({ hp, x, z }: any) => {
      myHp = hp;

      // Update position
      tank.group.position.x = x;
      tank.group.position.z = z;
      tank.group.visible = true;

      // Hide death text
      if (deathRef.current) {
        deathRef.current.style.display = "none";
      }

      // Re-add to scene if missing
      if (!scene.children.includes(tank.group)) {
        scene.add(tank.group);
      }
    });

    socket.on("player_died", ({ id, x, y, z }: any) => {
      // Big red explosion
      const geo = new THREE.SphereGeometry(2, 16, 16);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.8 });
      const exp = new THREE.Mesh(geo, mat);
      exp.position.set(x, y, z);
      scene.add(exp);

      const light = new THREE.PointLight(0xff0000, 5, 20);
      light.position.set(x, y, z);
      scene.add(light);

      visualProjectiles.push({ mesh: exp, light: light, isExplosion: true, life: 20 });
    });

    const emitInterval = setInterval(() => {
      if (!myId) return;
      socket.emit("update_state", {
        x: tank.group.position.x,
        y: tank.group.position.y,
        z: tank.group.position.z,
        hullRotationY: tank.group.rotation.y,
        turretRotationY: tank.turretGroup.rotation.y,
      });
    }, 50);

    /* ========== UI Labels ========== */
    const labels: any = {};
    const getLabel = (id: string, displayName: string) => {
      if (!labels[id]) {
        const el = document.createElement("div");
        el.style.position = "absolute";
        el.style.color = "#fff";
        el.style.fontFamily = "sans-serif";
        el.style.fontSize = "12px";
        el.style.textAlign = "center";
        el.style.transform = "translate(-50%, -100%)";
        el.style.textShadow = "1px 1px 2px #000";

        const nameDiv = document.createElement("div");
        nameDiv.innerText = displayName;
        el.appendChild(nameDiv);

        const hpBg = document.createElement("div");
        hpBg.style.width = "40px";
        hpBg.style.height = "6px";
        hpBg.style.background = "#8b0000";
        hpBg.style.marginTop = "2px";
        hpBg.style.border = "1px solid #000";

        const hpBar = document.createElement("div");
        hpBar.style.width = "100%";
        hpBar.style.height = "100%";
        hpBar.style.background = "#00ff00";
        hpBg.appendChild(hpBar);
        el.appendChild(hpBg);

        uiRef.current?.appendChild(el);
        labels[id] = { root: el, hpBar };
      }
      return labels[id];
    };

    const updateLabel = (id: string, pos: THREE.Vector3, hp: number) => {
      if (hp <= 0) {
        if (labels[id]) {
          labels[id].root.remove();
          delete labels[id];
        }
        return;
      }
      const label = getLabel(id, id.substring(0, 4));
      const screenPos = pos.clone().add(new THREE.Vector3(0, 1.8, 0)).project(camera);

      if (screenPos.z < 1) {
        const x = (screenPos.x * 0.5 + 0.5) * window.innerWidth;
        const y = (-(screenPos.y * 0.5) + 0.5) * window.innerHeight;
        label.root.style.left = `${x}px`;
        label.root.style.top = `${y}px`;
        label.root.style.display = "block";
        label.hpBar.style.width = `${Math.max(0, hp)}%`;
      } else {
        label.root.style.display = "none";
      }
    };

    /* ========== Shooting ========== */
    const visualProjectiles: any[] = [];
    const doShoot = (startPos: THREE.Vector3, dir: THREE.Vector3) => {
      const projGeo = new THREE.SphereGeometry(0.15, 8, 8);
      const projMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
      const proj = new THREE.Mesh(projGeo, projMat);
      proj.position.copy(startPos);
      scene.add(proj);
      visualProjectiles.push({ mesh: proj, dir: dir.clone().normalize(), life: 40 });

      // PointLight flash
      const flash = new THREE.PointLight(0xffff00, 3, 6);
      flash.position.copy(startPos);
      scene.add(flash);
      setTimeout(() => scene.remove(flash), 50);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || !myId || myHp <= 0) return;

      const dir = new THREE.Vector3();
      tank.turretGroup.getWorldDirection(dir);
      dir.negate(); // Because barrel points towards -Z locally

      const tipPos = new THREE.Vector3();
      tank.turretGroup.getWorldPosition(tipPos);
      tipPos.add(dir.clone().multiplyScalar(2.0)); // Move to the end of the barrel

      doShoot(tipPos, dir);

      socket.emit("shoot", {
        x: tipPos.x,
        y: tipPos.y,
        z: tipPos.z,
        vx: dir.x * 16 * 0.05,
        vy: dir.y * 16 * 0.05,
        vz: dir.z * 16 * 0.05,
      });
    };
    window.addEventListener("mousedown", onMouseDown);

    socket.on("player_shot", (data: any) => {
      const p = new THREE.Vector3(data.x, data.y, data.z);
      const d = new THREE.Vector3(data.vx, data.vy, data.vz);
      doShoot(p, d);
    });

    let myHp = 100;
    socket.on("state_update", (players: any) => {
      for (const pid in players) {
        if (pid === myId) {
          myHp = players[pid].hp;
        } else {
          enemiesTargetState[pid] = players[pid];
          // Defensive fallback: if we missed init or player_joined somehow
          if (!enemies[pid] && scene && players[pid].hp > 0) {
            const enemy = new Tank(0x8b0000);
            const s = players[pid];
            enemy.group.position.set(s.x, s.y, s.z);
            enemy.group.rotation.y = s.hullRotationY;
            enemy.turretGroup.rotation.y = s.turretRotationY;
            scene.add(enemy.group);
            enemies[pid] = enemy;
          }
        }
      }
    });

    /* ========== Input ========== */
    const keys: Record<string, boolean> = {};

    const onKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    // Mouse → world-space position on ground plane
    const mouse = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const mouseWorldPos = new THREE.Vector3();

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener("mousemove", onMouseMove);

    /* ========== Game loop ========== */
    const clock = new THREE.Clock();

    const animate = () => {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05); // cap delta

      // --- Input direction ---
      let fwd = 0;
      let right = 0;
      if (keys["KeyW"] || keys["ArrowUp"]) fwd -= 1;
      if (keys["KeyS"] || keys["ArrowDown"]) fwd += 1;
      if (keys["KeyA"] || keys["ArrowLeft"]) right -= 1;
      if (keys["KeyD"] || keys["ArrowRight"]) right += 1;
      tank.setInput(fwd, right);

      // --- Own Tank Update ---
      tank.group.visible = myHp > 0;
      if (deathRef.current) {
        deathRef.current.style.display = myHp > 0 ? "none" : "block";
      }

      if (myHp > 0) {
        tank.update(dt);

        // Map borders clamp
        if (tank.group.position.x > 50) tank.group.position.x = 50;
        if (tank.group.position.x < -50) tank.group.position.x = -50;
        if (tank.group.position.z > 50) tank.group.position.z = 50;
        if (tank.group.position.z < -50) tank.group.position.z = -50;
      }
      if (myId) {
        updateLabel(myId, tank.group.position, myHp);
      }

      // --- Turret look at mouse ---
      if (myHp > 0) {
        raycaster.setFromCamera(mouse, camera);
        const hit = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(groundPlane, hit)) {
          mouseWorldPos.copy(hit);
        }
        tank.rotateTurretToward(mouseWorldPos, dt);
      }

      // --- Shadow light follow ---
      updateShadowLight();

      // --- Sync enemies ---
      const angleLerp = (a: number, b: number, t: number) => {
        const d = b - a;
        let diff = ((d + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return a + diff * t;
      };

      for (const pid in enemies) {
        const enemy = enemies[pid];
        const target = enemiesTargetState[pid];
        if (target) {
          if (target.hp <= 0) {
            enemy.group.visible = false;
          } else {
            enemy.group.visible = true;
            enemy.group.position.lerp(new THREE.Vector3(target.x, target.y, target.z), 15 * dt);
            enemy.group.rotation.y = angleLerp(enemy.group.rotation.y, target.hullRotationY, 20 * dt);
            enemy.turretGroup.rotation.y = angleLerp(enemy.turretGroup.rotation.y, target.turretRotationY, 20 * dt);
          }
          updateLabel(pid, enemy.group.position, target.hp);
        }
      }

      // --- Simulate visual projectiles & explosions ---
      for (let i = visualProjectiles.length - 1; i >= 0; i--) {
        const p = visualProjectiles[i];
        if (p.isExplosion) {
          p.mesh.scale.addScalar(15 * dt); // expand
          p.mesh.material.opacity -= 1.5 * dt; // fade
          p.life -= (dt / 0.05);
          if (p.life <= 0) {
            scene.remove(p.mesh);
            if (p.light) scene.remove(p.light);
            visualProjectiles.splice(i, 1);
          }
        } else {
          p.mesh.position.addScaledVector(p.dir, 16 * dt); // move forward
          p.life -= (dt / 0.05);
          if (p.life <= 0) {
            scene.remove(p.mesh);
            visualProjectiles.splice(i, 1);
          }
        }
      }

      // --- Camera follow (lerp) ---
      const desiredPos = tank.group.position.clone().add(CAM_OFFSET);
      camera.position.lerp(desiredPos, Math.min(1, CAM_LERP * dt));
      camera.lookAt(tank.group.position);

      renderer.render(scene, camera);
    };
    animate();

    /* ========== Resize ========== */
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

    /* ========== Cleanup ========== */
    return () => {
      clearInterval(emitInterval);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mousedown", onMouseDown);
      renderer.dispose();
      socket.disconnect();
    };
  }, []);

  return (
    <main
      style={{
        margin: 0,
        padding: 0,
        overflow: "hidden",
        width: "100vw",
        height: "100vh",
        position: "relative",
      }}
    >
      <div
        ref={canvasRef}
        style={{ width: "100%", height: "100%", position: "absolute", top: 0, left: 0 }}
      />

      {/* UI Overlay for HP bars and IDs */}
      <div
        ref={uiRef}
        style={{
          width: "100%",
          height: "100%",
          position: "absolute",
          top: 0,
          left: 0,
          pointerEvents: "none",
          overflow: "hidden",
          zIndex: 5,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 20,
          left: 24,
          zIndex: 10,
          fontFamily: "'Inter', sans-serif",
          color: "#e2e8f0",
          pointerEvents: "none",
        }}
      >
        <h1
          style={{
            fontSize: "1.5rem",
            fontWeight: 700,
            letterSpacing: "-0.02em",
            margin: 0,
            textShadow: "0 2px 8px rgba(0,0,0,0.6)",
          }}
        >
          Tank Legends
        </h1>
        <p style={{ fontSize: "0.75rem", opacity: 0.5, marginTop: 4 }}>
          WASD — move &nbsp;|&nbsp; Mouse — aim turret
        </p>
      </div>

      {/* Scoreboard */}
      <div
        ref={scoreRef}
        style={{
          position: "absolute",
          top: 20,
          right: 24,
          fontFamily: "'Inter', sans-serif",
          color: "#00ff00",
          fontSize: "1.2rem",
          fontWeight: "bold",
          zIndex: 10,
          textShadow: "1px 1px 2px #000",
          pointerEvents: "none",
        }}
      >
        Your Kills: 0
      </div>

      {/* Death Screen */}
      <div
        ref={deathRef}
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          color: "#ff0000",
          fontFamily: "Arial, sans-serif",
          fontSize: "4rem",
          fontWeight: "bold",
          textShadow: "2px 2px 10px #000",
          display: "none",
          zIndex: 20,
          pointerEvents: "none",
        }}
      >
        YOU DIED. Respawning...
      </div>
    </main>
  );
}
