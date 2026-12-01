'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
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

function AstCoreScene({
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
  const groupRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const shieldRef = useRef<THREE.Mesh>(null);

  const lineObjects = useMemo(() => {
    return nodes.map((node) => {
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(...node.position),
      ]);
      const material = new THREE.LineBasicMaterial({
        color: node.color,
        transparent: true,
        opacity: node.id === selectedId ? 0.9 : 0.42,
      });
      return new THREE.Line(geometry, material);
    });
  }, [nodes, selectedId]);

  useFrame((state, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.22;
      const targetX = state.pointer.y * 0.22;
      const targetZ = -state.pointer.x * 0.16;
      groupRef.current.rotation.x += (targetX - groupRef.current.rotation.x) * 0.06;
      groupRef.current.rotation.z += (targetZ - groupRef.current.rotation.z) * 0.06;
    }
    if (coreRef.current) {
      coreRef.current.rotation.x += delta * 0.35;
    }
    if (shieldRef.current) {
      shieldRef.current.rotation.y -= delta * 0.3;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Central TypeScript AST Core */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[0.72, 1]} />
        <meshStandardMaterial
          color="#10b981"
          emissive="#047857"
          emissiveIntensity={0.65}
          roughness={0.28}
          metalness={0.55}
        />
      </mesh>

      {/* Outer SemVer Shield Cage */}
      <mesh ref={shieldRef}>
        <icosahedronGeometry args={[1.15, 0]} />
        <meshBasicMaterial color="#3b82f6" wireframe transparent opacity={0.32} />
      </mesh>

      {/* Equatorial Orbital Ring */}
      <mesh rotation={[Math.PI / 2.4, 0.2, 0]}>
        <torusGeometry args={[1.95, 0.014, 12, 72]} />
        <meshBasicMaterial color="#64748b" transparent opacity={0.38} />
      </mesh>

      {/* Dependency Edge Beams */}
      {lineObjects.map((lineObj, i) => (
        <primitive key={nodes[i].id} object={lineObj} />
      ))}

      {/* Orbiting Package Nodes */}
      {nodes.map((node) => {
        const isSelected = node.id === selectedId;
        return (
          <mesh
            key={node.id}
            position={node.position}
            scale={isSelected ? 1.32 : 1}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
              onHoverNode(node.id);
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectNode(node);
            }}
          >
            <sphereGeometry args={[0.21, 20, 20]} />
            <meshStandardMaterial
              color={node.color}
              emissive={node.color}
              emissiveIntensity={isSelected ? 0.9 : 0.45}
              roughness={0.25}
              metalness={0.4}
            />
          </mesh>
        );
      })}
    </group>
  );
}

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
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.3, 5.2], fov: 44 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      style={{ width: '100%', height: '100%' }}
    >
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 5, 4]} intensity={1.15} color="#ffffff" />
      <pointLight position={[-4, -3, 2]} intensity={0.85} color="#3b82f6" />
      <AstCoreScene
        nodes={nodes}
        selectedId={selectedId}
        onHoverNode={onHoverNode}
        onSelectNode={onSelectNode}
      />
    </Canvas>
  );
}
