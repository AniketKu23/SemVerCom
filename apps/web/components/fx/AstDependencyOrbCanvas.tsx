'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export interface AstOrbNode {
  id: string;
  label: string;
  transition: string;
  verdict: string;
  rule: string;
  color: string;
  href: string;
  position: [number, number, number];
}

interface NodeVisual {
  node: AstOrbNode;
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
}

/**
 * Renders the interactive 3D AST orb directly with Three.js + THREE.Timer so
 * we avoid deprecated THREE.Clock warnings from @react-three/fiber under three@0.187.
 */
export function AstDependencyOrbCanvas({
  nodes,
  selectedId,
  onHoverNode,
  onSelectNode,
}: {
  nodes: AstOrbNode[];
  selectedId: string;
  onHoverNode: (id: string) => void;
  onSelectNode: (node: AstOrbNode) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedIdRef = useRef(selectedId);
  const callbacksRef = useRef({ onHoverNode, onSelectNode });
  const visualsRef = useRef<NodeVisual[]>([]);

  selectedIdRef.current = selectedId;
  callbacksRef.current = { onHoverNode, onSelectNode };

  useEffect(() => {
    for (const v of visualsRef.current) {
      const isSelected = v.node.id === selectedId;
      v.mesh.scale.setScalar(isSelected ? 1.32 : 1);
      v.mesh.material.emissiveIntensity = isSelected ? 0.9 : 0.45;
      v.line.material.opacity = isSelected ? 0.9 : 0.42;
    }
  }, [selectedId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 5.2);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
    dirLight.position.set(4, 5, 4);
    scene.add(dirLight);
    const pointLight = new THREE.PointLight(0x3b82f6, 0.85);
    pointLight.position.set(-4, -3, 2);
    scene.add(pointLight);

    const group = new THREE.Group();
    scene.add(group);

    // Central TypeScript AST Core
    const coreGeo = new THREE.IcosahedronGeometry(0.72, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#047857',
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.55,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    // Outer SemVer Shield Cage
    const shieldGeo = new THREE.IcosahedronGeometry(1.15, 0);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: '#3b82f6',
      wireframe: true,
      transparent: true,
      opacity: 0.32,
    });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    group.add(shieldMesh);

    // Equatorial Orbital Ring
    const ringGeo = new THREE.TorusGeometry(1.95, 0.014, 12, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#64748b',
      transparent: true,
      opacity: 0.38,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.set(Math.PI / 2.4, 0.2, 0);
    group.add(ringMesh);

    // Orbiting Package Nodes + Dependency Edge Beams
    const sphereGeo = new THREE.SphereGeometry(0.21, 20, 20);
    const visuals: NodeVisual[] = nodes.map((node) => {
      const isSelected = node.id === selectedIdRef.current;

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(...node.position),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: node.color,
        transparent: true,
        opacity: isSelected ? 0.9 : 0.42,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      group.add(line);

      const sphereMat = new THREE.MeshStandardMaterial({
        color: node.color,
        emissive: node.color,
        emissiveIntensity: isSelected ? 0.9 : 0.45,
        roughness: 0.25,
        metalness: 0.4,
      });
      const mesh = new THREE.Mesh(sphereGeo, sphereMat);
      mesh.position.set(...node.position);
      mesh.scale.setScalar(isSelected ? 1.32 : 1);
      mesh.userData = { orbNode: node };
      group.add(mesh);

      return { node, mesh, line };
    });
    visualsRef.current = visuals;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(0, 0);
    const interactiveMeshes = visuals.map((v) => v.mesh);

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickNode = (): AstOrbNode | null => {
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (!hits.length) return null;
      return (hits[0].object.userData?.orbNode as AstOrbNode | undefined) ?? null;
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e);
      const hit = pickNode();
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        callbacksRef.current.onHoverNode(hit.id);
      } else {
        renderer.domElement.style.cursor = 'auto';
      }
    };

    const onPointerLeave = () => {
      renderer.domElement.style.cursor = 'auto';
      pointer.set(0, 0);
    };

    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = pickNode();
      if (hit) {
        callbacksRef.current.onSelectNode(hit);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('click', onClick);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 1);
      const h = Math.max(entry.contentRect.height, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const timer = new THREE.Timer();
    timer.connect(document);
    let rafId = 0;

    const animate = (timestamp?: number) => {
      rafId = window.requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(timer.getDelta(), 0.1);

      group.rotation.y += delta * 0.22;
      const targetX = pointer.y * 0.22;
      const targetZ = -pointer.x * 0.16;
      group.rotation.x += (targetX - group.rotation.x) * 0.06;
      group.rotation.z += (targetZ - group.rotation.z) * 0.06;

      coreMesh.rotation.x += delta * 0.35;
      shieldMesh.rotation.y -= delta * 0.3;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      timer.disconnect();
      timer.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('click', onClick);

      coreGeo.dispose();
      coreMat.dispose();
      shieldGeo.dispose();
      shieldMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      sphereGeo.dispose();
      for (const v of visuals) {
        v.line.geometry.dispose();
        v.line.material.dispose();
        v.mesh.material.dispose();
      }
      visualsRef.current = [];
      renderer.dispose();
      container.innerHTML = '';
    };
  }, [nodes]);

  return <div ref={containerRef} className="h-full w-full" />;
}
