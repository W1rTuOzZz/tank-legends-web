"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { io } from "socket.io-client";

export default function Home() {
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /* ---------- Socket.io ---------- */
    const socket = io("http://localhost:4000");

    socket.on("connect", () => {
      console.log("Connected to server:", socket.id);
      socket.emit("hello", "Tank Legends client connected!");
    });

    /* ---------- Three.js ---------- */
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0a);

    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.z = 4;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    canvasRef.current?.appendChild(renderer.domElement);

    // Cube
    const geometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const material = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      metalness: 0.4,
      roughness: 0.3,
    });
    const cube = new THREE.Mesh(geometry, material);
    scene.add(cube);

    // Wireframe overlay
    const wireGeo = new THREE.EdgesGeometry(geometry);
    const wireMat = new THREE.LineBasicMaterial({ color: 0x67e8f9 });
    const wireframe = new THREE.LineSegments(wireGeo, wireMat);
    cube.add(wireframe);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const pointLight = new THREE.PointLight(0x22d3ee, 80);
    pointLight.position.set(5, 5, 5);
    scene.add(pointLight);

    // Animate
    const animate = () => {
      requestAnimationFrame(animate);
      cube.rotation.x += 0.008;
      cube.rotation.y += 0.012;
      renderer.render(scene, camera);
    };
    animate();

    // Resize handler
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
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
      <div
        style={{
          position: "absolute",
          top: 32,
          left: 0,
          right: 0,
          textAlign: "center",
          zIndex: 10,
          fontFamily: "'Inter', sans-serif",
          color: "#e2e8f0",
        }}
      >
        <h1 style={{ fontSize: "2.5rem", fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>
          Tank Legends
        </h1>
        <p style={{ fontSize: "1rem", opacity: 0.6, marginTop: 8 }}>
          Connection established • Three.js active
        </p>
      </div>
    </main>
  );
}
