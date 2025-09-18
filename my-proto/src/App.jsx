/*
3D Floorplan Prototype (single-file React + react-three-fiber app)

How to run:
1. Create a new Vite React project (recommended):
   npm create vite@latest my-proto -- --template react
   cd my-proto
2. Install dependencies:
   npm install three @react-three/fiber @react-three/drei
3. Replace src/App.jsx with the contents of this file.
4. Replace src/main.jsx to render <App /> if needed.
5. Run: npm install && npm run dev

This demo shows:
- textured floorplane (use your blueprint as a texture by replacing FLOOR_IMG_URL)
- simple 3D asset symbols for: fire extinguisher, fire hydrant, electrical pump, control panel
- asset health visualized as a vertical fill inside each asset
- click to open a side panel with details
- a fake "WebSocket" that updates health values every few seconds

Note: For production, switch to instanced meshes for hundreds of assets and use precise coordinates.
*/

import React, { useRef, useState, useEffect, useMemo } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import './App.css'

// Use our new floorplan SVG as the floor texture
const FLOOR_IMG_URL = '/images/floorplan.svg'

// Define room data for the floor plan
const roomData = [
  { id: 101, label: 'Room 101', x: -4, z: -4, width: 3, depth: 3 },
  { id: 102, label: 'Room 102', x: 0, z: -4, width: 3, depth: 3 },
  { id: 103, label: 'Room 103', x: 4, z: -4, width: 3, depth: 3 },
  { id: 104, label: 'Room 104', x: -4, z: 0, width: 3, depth: 3 },
  { id: 105, label: 'Room 105', x: 0, z: 0, width: 3, depth: 3 },
  { id: 106, label: 'Room 106', x: 4, z: 0, width: 3, depth: 3 },
  { id: 107, label: 'Room 107', x: -4, z: 4, width: 3, depth: 3 },
  { id: 108, label: 'Room 108', x: 0, z: 4, width: 3, depth: 3 },
  { id: 109, label: 'Room 109', x: 4, z: 4, width: 3, depth: 3 },
]

// Define asset types
const assetTypes = {
  'fire-extinguisher': {
    model: (props) => (
      <group>
        {/* outer cylinder */}
        <mesh position={[0, props.height/2, 0]}>
          <cylinderGeometry args={[0.18, 0.18, props.height, 16]} />
          <meshStandardMaterial color={'#b91c1c'} metalness={0.3} roughness={0.6} />
        </mesh>
        {/* inner fill gizmo */}
        <mesh ref={props.innerRef} position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.135, 0.135, 1, 16]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.12} transparent opacity={0.95} />
        </mesh>
        {/* nozzle */}
        <mesh position={[0.15, props.height - 0.05, 0.02]}>
          <boxGeometry args={[0.08, 0.03, 0.03]} />
          <meshStandardMaterial color={'#374151'} />
        </mesh>
      </group>
    ),
    label: 'Fire Extinguisher'
  },
  'fire-hydrant': {
    model: (props) => (
      <group>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.25, 0.25, 0.5, 12]} />
          <meshStandardMaterial color={'#ef4444'} />
        </mesh>
        <mesh position={[0, 0.6, 0]}>
          <sphereGeometry args={[0.14, 12, 8]} />
          <meshStandardMaterial color={'#ef4444'} />
        </mesh>
        <mesh ref={props.innerRef} position={[0, 0.01, 0]}>
          <boxGeometry args={[0.16, 0.32, 0.16]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.08} transparent opacity={0.95} />
        </mesh>
      </group>
    ),
    label: 'Fire Hydrant'
  },
  'electrical-pump': {
    model: (props) => (
      <group>
        <mesh position={[0, 0.25, 0]}>
          <boxGeometry args={[0.6, 0.4, 0.4]} />
          <meshStandardMaterial color={'#0ea5e9'} />
        </mesh>
        <mesh ref={props.innerRef} position={[0, 0.03, 0]}>
          <boxGeometry args={[0.48, 0.28, 0.28]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.05} transparent opacity={0.95} />
        </mesh>
      </group>
    ),
    label: 'Electrical Pump'
  },
  'control-panel': {
    model: (props) => (
      <group>
        <mesh position={[0, 0.3, 0]}>
          <boxGeometry args={[0.5, 0.6, 0.14]} />
          <meshStandardMaterial color={'#111827'} metalness={0.2} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.15, 0.075]} rotation={[-0.35,0,0]}>
          <planeGeometry args={[0.42, 0.24]} />
          <meshStandardMaterial color={'#0f172a'} />
        </mesh>
        <mesh ref={props.innerRef} position={[0, 0.02, 0.08]}>
          <planeGeometry args={[0.42, 0.08]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.1} transparent opacity={0.95} />
        </mesh>
      </group>
    ),
    label: 'Control Panel'
  },
  'security-camera': {
    model: (props) => (
      <group>
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[0.2, 0.1, 0.3]} />
          <meshStandardMaterial color={'#111827'} metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.05, 0.1]}>
          <cylinderGeometry args={[0.08, 0.08, 0.12, 12]} rotation={[Math.PI/2, 0, 0]} />
          <meshStandardMaterial color={'#1e293b'} metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh ref={props.innerRef} position={[0, 0, 0]}>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.1} transparent opacity={0.95} />
        </mesh>
      </group>
    ),
    label: 'Security Camera'
  },
  'wifi-router': {
    model: (props) => (
      <group>
        <mesh position={[0, 0.15, 0]}>
          <boxGeometry args={[0.3, 0.05, 0.2]} />
          <meshStandardMaterial color={'#1e293b'} metalness={0.3} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[0.28, 0.1, 0.18]} />
          <meshStandardMaterial color={'#0f172a'} metalness={0.2} roughness={0.5} />
        </mesh>
        <mesh ref={props.innerRef} position={[0, 0.2, 0]}>
          <boxGeometry args={[0.28, 0.05, 0.18]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.2} transparent opacity={0.7} />
        </mesh>
        <mesh position={[-0.1, 0.3, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.2, 8]} />
          <meshStandardMaterial color={'#64748b'} />
        </mesh>
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.2, 8]} />
          <meshStandardMaterial color={'#64748b'} />
        </mesh>
        <mesh position={[0.1, 0.3, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.2, 8]} />
          <meshStandardMaterial color={'#64748b'} />
        </mesh>
      </group>
    ),
    label: 'WiFi Router'
  },
  'smoke-detector': {
    model: (props) => (
      <group>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.15, 0.15, 0.05, 16]} />
          <meshStandardMaterial color={'#e5e7eb'} metalness={0.1} roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 0.02, 16]} />
          <meshStandardMaterial color={'#d1d5db'} metalness={0.1} roughness={0.7} />
        </mesh>
        <mesh ref={props.innerRef} position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.01, 16]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.1} transparent opacity={0.9} />
        </mesh>
      </group>
    ),
    label: 'Smoke Detector'
  },
  'server-rack': {
    model: (props) => (
      <group>
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[0.6, 1.2, 0.8]} />
          <meshStandardMaterial color={'#1e293b'} metalness={0.4} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.6, 0.41]}>
          <boxGeometry args={[0.54, 1.1, 0.02]} />
          <meshStandardMaterial color={'#0f172a'} metalness={0.2} roughness={0.4} />
        </mesh>
        <mesh ref={props.innerRef} position={[0, 0.01, 0.41]}>
          <boxGeometry args={[0.54, 0.5, 0.01]} />
          <meshStandardMaterial color={props.col} emissive={props.col} emissiveIntensity={0.1} transparent opacity={0.7} />
        </mesh>
      </group>
    ),
    label: 'Server Rack'
  }
};

// Function to generate random assets confined within room boundaries
const generateRandomAssets = (count = 30) => {
  const assets = [];
  const types = Object.keys(assetTypes);
  
  // Calculate how many assets per room (distribute evenly)
  const assetsPerRoom = Math.ceil(count / roomData.length);
  let assetCount = 0;
  
  // For each room, place some assets
  roomData.forEach(room => {
    const roomAssetsCount = Math.min(assetsPerRoom, count - assetCount);
    
    for (let i = 0; i < roomAssetsCount; i++) {
      // Place assets within room boundaries with some margin
      const margin = 0.3; // Margin from room edges
      const x = room.x + (Math.random() * (room.width - margin * 2) - (room.width / 2 - margin));
      const z = room.z + (Math.random() * (room.depth - margin * 2) - (room.depth / 2 - margin));
      
      // Random asset type
      const type = types[Math.floor(Math.random() * types.length)];
      
      // Random health level
      const health = Math.floor(Math.random() * 100);
      
      // Create the asset
      assets.push({
        id: `${type.substring(0, 2).toUpperCase()}-${(assetCount + 1).toString().padStart(3, '0')}`,
        type,
        roomId: room.id,
        x,
        z,
        health,
        meta: { location: room.label }
      });
      
      assetCount++;
    }
  });
  
  return assets;
};

// Sample assets (local coordinates in meters)
const initialAssets = [
  {
    id: 'FE-001',
    type: 'fire-extinguisher',
    roomId: 101,
    x: -4.5,
    z: -4.5,
    health: 92,
    meta: { location: 'Room 101' }
  },
  {
    id: 'FH-001',
    type: 'fire-hydrant',
    roomId: 105,
    x: 0,
    z: 0,
    health: 68,
    meta: { location: 'Room 105' }
  },
  {
    id: 'PUMP-01',
    type: 'electrical-pump',
    roomId: 103,
    x: 4.5,
    z: -4.5,
    health: 44,
    meta: { location: 'Room 103' }
  },
  {
    id: 'CP-01',
    type: 'control-panel',
    roomId: 106,
    x: 4.5,
    z: 0.5,
    health: 13,
    meta: { location: 'Room 106' }
  },
  {
    id: 'SC-001',
    type: 'security-camera',
    roomId: 107,
    x: -4.5,
    z: 4.5,
    health: 87,
    meta: { location: 'Room 107' }
  },
  {
    id: 'WR-001',
    type: 'wifi-router',
    roomId: 104,
    x: -4,
    z: 0,
    health: 76,
    meta: { location: 'Room 104' }
  },
  {
    id: 'SD-001',
    type: 'smoke-detector',
    roomId: 102,
    x: 0,
    z: -4,
    health: 95,
    meta: { location: 'Room 102' }
  },
  {
    id: 'SR-001',
    type: 'server-rack',
    roomId: 108,
    x: 0,
    z: 4.5,
    health: 62,
    meta: { location: 'Room 108' }
  }
].concat(generateRandomAssets(22)) // Add 22 more random assets for a total of 30

function clamp(v, a = 0, b = 100) { return Math.max(a, Math.min(b, v)) }

function useMockWebSocket(setAssets) {
  // Simulate receiving updates every 2-4 seconds
  useEffect(() => {
    let mounted = true
    const ids = initialAssets.map(a => a.id)
    function tick() {
      if (!mounted) return
      setAssets(prev => prev.map(a => {
        // randomly nudge health
        if (Math.random() < 0.6) return a
        const change = (Math.random() - 0.45) * 18 // -8..+10
        return { ...a, health: clamp(Math.round(a.health + change)) }
      }))
      schedule()
    }
    function schedule() { setTimeout(tick, 1200 + Math.random()*2000) }
    schedule()
    return () => { mounted = false }
  }, [setAssets])
}

// Color mapping for health
function healthColor(health) {
  if (health > 70) return '#16a34a' // green
  if (health > 30) return '#f59e0b' // amber
  return '#dc2626' // red
}

// A simple pulsing animation for critical items
function usePulse(isCritical) {
  const ref = useRef(0)
  useFrame((state, delta) => {
    if (!isCritical) return
    ref.current += delta
  })
  return ref
}

function Room({ room, isSelected, onSelectRoom, isHighlighted }) {
  return (
    <mesh 
      position={[room.x, 0.01, room.z]} 
      rotation={[-Math.PI/2, 0, 0]} 
      onClick={(e) => { e.stopPropagation(); onSelectRoom(room.id); }}
    >
      <planeGeometry args={[room.width, room.depth]} />
      <meshStandardMaterial 
        color={isSelected ? '#8884' : (isHighlighted ? '#8882' : '#8881')} 
        transparent={true}
        opacity={isSelected ? 0.5 : (isHighlighted ? 0.3 : 0.1)}
      />
      <Html center position={[0, 0.1, 0]}>
        <div style={{ 
          padding: '3px 8px', 
          background: isSelected ? 'rgba(59, 130, 246, 0.8)' : 'rgba(255,255,255,0.8)', 
          color: isSelected ? '#fff' : '#000',
          borderRadius: 4,
          fontSize: 14,
          fontWeight: 500,
          transform: 'translateY(-10px)',
          visibility: isSelected || isHighlighted ? 'visible' : 'hidden'
        }}>
          {room.label}
        </div>
      </Html>
    </mesh>
  );
}

function Floor({ size = 12, selectedRoom, setSelectedRoom, hoveredRoom, setHoveredRoom }) {
  // Only try to load texture if URL is provided
  const texture = FLOOR_IMG_URL ? useTexture(FLOOR_IMG_URL) : null
  
  if (texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  }
  
  return (
    <group>
      <mesh rotation={[-Math.PI/2, 0, 0]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial map={texture} color={texture ? 0xFFFFFF : 0xf3f4f6} metalness={0.2} roughness={0.9} />
      </mesh>
      
      {/* Clickable Room Areas */}
      {roomData.map(room => (
        <Room 
          key={room.id}
          room={room}
          isSelected={selectedRoom === room.id}
          isHighlighted={hoveredRoom === room.id}
          onSelectRoom={setSelectedRoom}
        />
      ))}
    </group>
  )
}

function AssetBattery({ asset, onClick, selected, isVisible = true }) {
  const group = useRef()
  const innerRef = useRef()
  const outlineRef = useRef()
  const isCritical = asset.health < 25
  const pulse = usePulse(isCritical)
  // Height scale for visualizing health (0.1..1.0)
  const height = 0.5 + (asset.health / 100) * 1.2
  // color
  const col = healthColor(asset.health)
  
  // Determine asset visibility based on selected room
  const opacity = isVisible ? 1 : 0.2

  useFrame(({ clock }) => {
    if (!innerRef.current) return
    
    // smooth lerp the inner fill y-scale to represent health
    const target = 0.1 + (asset.health / 100) * 0.9
    innerRef.current.scale.y += (target - innerRef.current.scale.y) * 0.18
    
    // Pulsing animation for critical assets
    if (isCritical) {
      const s = 1 + 0.05 * Math.sin(clock.elapsedTime * 6)
      group.current.scale.set(s, s, s)
      
      // Also animate emissive intensity for better visibility
      if (innerRef.current.material) {
        innerRef.current.material.emissiveIntensity = 0.3 + 0.2 * Math.sin(clock.elapsedTime * 8)
      }
    } else {
      group.current.scale.set(1, 1, 1)
      if (innerRef.current.material) {
        innerRef.current.material.emissiveIntensity = 0.15
      }
    }
    
    // Add outline effect when selected
    if (outlineRef.current) {
      if (selected) {
        outlineRef.current.visible = true
        const pulseScale = 1 + 0.1 * Math.sin(clock.elapsedTime * 3)
        outlineRef.current.scale.set(pulseScale, pulseScale, pulseScale)
      } else {
        outlineRef.current.visible = false
      }
    }
  })

  // Use our asset type models
  function TypeModel() {
    const assetType = assetTypes[asset.type];
    
    if (assetType && typeof assetType.model === 'function') {
      return assetType.model({ 
        innerRef, 
        col, 
        height,
        opacity,
        selected
      });
    }
    
    // Fallback if no model is found
    return (
      <group>
        <mesh position={[0, 0.25, 0]}>
          <boxGeometry args={[0.4, 0.5, 0.4]} />
          <meshStandardMaterial color={'#6b7280'} transparent opacity={opacity} />
        </mesh>
        <mesh ref={innerRef} position={[0, 0.02, 0]}>
          <boxGeometry args={[0.3, 0.3, 0.3]} />
          <meshStandardMaterial 
            color={col} 
            emissive={col} 
            emissiveIntensity={0.15} 
            transparent 
            opacity={opacity * 0.9} 
          />
        </mesh>
      </group>
    );
  }
  
  // Selection outline effect
  const SelectionOutline = () => (
    <mesh ref={outlineRef} visible={selected} scale={[1.1, 1.1, 1.1]}>
      <sphereGeometry args={[0.5, 16, 16]} />
      <meshBasicMaterial color="#3b82f6" wireframe={true} transparent opacity={0.6} />
    </mesh>
  )

  return (
    <group ref={group} position={[asset.x, 0, asset.z]} onClick={(e)=>{ e.stopPropagation(); onClick(asset) }}>
      <TypeModel />
      <SelectionOutline />
      
      {/* Label floating above - only show when visible or selected */}
      {(isVisible || selected) && (
        <Html center distanceFactor={6} position={[0, height+0.2, 0]}>
          <div style={{ 
            padding: '4px 8px', 
            background: selected ? '#111827' : 'rgba(255,255,255,0.9)', 
            color: selected ? '#fff' : '#000', 
            borderRadius: 6, 
            fontSize: 12, 
            boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
            opacity: isVisible ? 1 : 0.6,
            border: isCritical ? '1px solid #dc2626' : 'none'
          }}>
            <div style={{ fontWeight: 700 }}>{asset.id}</div>
            <div style={{ 
              fontSize: 11,
              color: asset.health < 30 ? '#dc2626' : (asset.health < 70 ? '#f59e0b' : '#16a34a')
            }}>
              {asset.health}%
            </div>
          </div>
        </Html>
      )}
    </group>
  )
}

export default function App() {
  const [assets, setAssets] = useState(initialAssets)
  const [selected, setSelected] = useState(null)
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [hoveredRoom, setHoveredRoom] = useState(null)

  useMockWebSocket(setAssets)
  
  // Handle room selection
  const handleRoomSelect = (roomId) => {
    if (selectedRoom === roomId) {
      setSelectedRoom(null); // Deselect if already selected
    } else {
      setSelectedRoom(roomId);
      setSelected(null); // Clear selected asset when changing rooms
    }
  };
  
  // Filter assets by selected room
  const visibleAssets = useMemo(() => {
    if (!selectedRoom) return assets; // Show all if no room selected
    return assets.filter(asset => asset.roomId === selectedRoom);
  }, [assets, selectedRoom]);
  
  // Find the currently selected room data
  const selectedRoomData = useMemo(() => {
    if (!selectedRoom) return null;
    return roomData.find(room => room.id === selectedRoom);
  }, [selectedRoom]);
  
  // Get count of assets by room
  const assetCountByRoom = useMemo(() => {
    const counts = {};
    assets.forEach(asset => {
      if (!counts[asset.roomId]) counts[asset.roomId] = 0;
      counts[asset.roomId]++;
    });
    return counts;
  }, [assets]);
  
  // Get average health by room
  const healthByRoom = useMemo(() => {
    const healthSums = {};
    const counts = {};
    
    assets.forEach(asset => {
      if (!healthSums[asset.roomId]) {
        healthSums[asset.roomId] = 0;
        counts[asset.roomId] = 0;
      }
      healthSums[asset.roomId] += asset.health;
      counts[asset.roomId]++;
    });
    
    const averages = {};
    Object.keys(healthSums).forEach(roomId => {
      averages[roomId] = Math.round(healthSums[roomId] / counts[roomId]);
    });
    
    return averages;
  }, [assets]);

  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', overflow: 'hidden' }}>
      <div style={{ flex: 1 }}>
        <Canvas shadows camera={{ position: [0, 8, 9], fov: 50 }}>
          <hemisphereLight intensity={0.6} skyColor={0xeeeeff} groundColor={0x888888} />
          <directionalLight castShadow position={[5, 10, 5]} intensity={0.9} shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
          <ambientLight intensity={0.15} />

          <Floor 
            size={12} 
            selectedRoom={selectedRoom} 
            setSelectedRoom={handleRoomSelect}
            hoveredRoom={hoveredRoom}
            setHoveredRoom={setHoveredRoom}
          />

          {assets.map(a => (
            <AssetBattery 
              key={a.id} 
              asset={a} 
              onClick={(asset) => setSelected(asset)} 
              selected={selected && selected.id === a.id}
              isVisible={!selectedRoom || a.roomId === selectedRoom}
            />
          ))}

          <OrbitControls target={[0,0,0]} maxPolarAngle={Math.PI/2.05} />
        </Canvas>
      </div>

      <aside style={{ width: 360, borderLeft: '1px solid rgba(0,0,0,0.06)', padding: 18, boxSizing: 'border-box', background: '#ffffff', display: 'flex', flexDirection: 'column' }}>
        <h2 style={{ margin: 0, marginBottom: 4 }}>Asset Dashboard</h2>
        
        {selectedRoomData ? (
          <div style={{ 
            marginBottom: 12, 
            padding: '4px 8px', 
            background: '#f3f4f6', 
            borderRadius: 4,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div>
              <div style={{ fontWeight: 600 }}>{selectedRoomData.label}</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>
                {assetCountByRoom[selectedRoomData.id] || 0} assets
              </div>
            </div>
            <div>
              <button 
                onClick={() => setSelectedRoom(null)} 
                style={{ padding: '2px 8px', fontSize: 12 }}
              >
                Show All Rooms
              </button>
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: 12, color: '#6b7280' }}>
            Click on a room in the floor plan to view its assets
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button onClick={() => { setAssets(prev => prev.map(a => ({ ...a, health: clamp(a.health + 5) })) ) }}>Boost +5%</button>
          <button onClick={() => { setAssets(prev => prev.map(a => ({ ...a, health: clamp(a.health - 10) })) ) }}>Drain -10%</button>
          <button onClick={() => { setAssets(initialAssets) }}>Reset</button>
        </div>

        <div style={{ flex: 1, overflow: 'auto' }}>
          {selected ? (
            <div>
              <h3 style={{ marginTop: 0 }}>
                {selected.id}
                <span style={{ 
                  fontSize: '0.6em', 
                  padding: '3px 6px', 
                  marginLeft: 8, 
                  backgroundColor: '#f3f4f6', 
                  color: '#4b5563',
                  borderRadius: '4px',
                  verticalAlign: 'middle'
                }}>
                  {assetTypes[selected.type]?.label || selected.type}
                </span>
              </h3>
              
              <p style={{ margin: 0, fontWeight: 500 }}>{selected.meta?.location}</p>
              
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Health Status</div>
                <div style={{ 
                  fontWeight: 700, 
                  fontSize: 22,
                  color: selected.health < 30 ? '#dc2626' : (selected.health < 70 ? '#f59e0b' : '#16a34a')
                }}>{selected.health}%</div>
                <div style={{ height: 10, background: '#e6e7ea', borderRadius: 6, marginTop: 8 }}>
                  <div style={{ 
                    width: `${selected.health}%`, 
                    height: '100%', 
                    background: healthColor(selected.health),
                    borderRadius: 6,
                    transition: 'width 0.5s ease-in-out'
                  }} />
                </div>
              </div>

              <div style={{ marginTop: 18, display: 'flex', gap: 8 }}>
                <button 
                  style={{ 
                    marginRight: 8, 
                    backgroundColor: selected.health < 30 ? '#fee2e2' : '#f9fafb',
                    color: selected.health < 30 ? '#b91c1c' : '#374151'
                  }} 
                  onClick={() => alert(`Create maintenance ticket for ${selected.id} (${assetTypes[selected.type]?.label || selected.type})`)}>
                  {selected.health < 30 ? '⚠️ Urgent Repair' : 'Create Ticket'}
                </button>
                <button onClick={() => alert(`Navigate to logs for ${selected.id}`)}>View Logs</button>
              </div>

              <div style={{ marginTop: 18 }}>
                <h4 style={{ marginBottom: 6 }}>
                  {selectedRoom ? `Other Assets in ${selectedRoomData?.label}` : 'Nearby Assets'}
                </h4>
                <ul>
                  {visibleAssets
                    .filter(a => a.id !== selected.id)
                    .slice(0, 6)
                    .map(a => (
                      <li 
                        key={a.id} 
                        style={{ 
                          marginBottom: 6, 
                          display: 'flex', 
                          justifyContent: 'space-between',
                          padding: '3px 5px',
                          cursor: 'pointer',
                          borderRadius: 4,
                          backgroundColor: 'transparent',
                          transition: 'background-color 0.2s'
                        }}
                        onClick={() => setSelected(a)}
                        onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                        onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <div>{a.id} · {assetTypes[a.type]?.label}</div>
                        <div style={{ 
                          color: a.health < 30 ? '#dc2626' : (a.health < 70 ? '#f59e0b' : '#16a34a'),
                          fontWeight: 600
                        }}>{a.health}%</div>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          ) : selectedRoom ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h4 style={{ marginTop: 0, marginBottom: 0 }}>
                  Assets in {selectedRoomData?.label}
                </h4>
                <div style={{
                  padding: '2px 8px',
                  borderRadius: 12,
                  fontSize: 12,
                  fontWeight: 600,
                  backgroundColor: healthColor(healthByRoom[selectedRoom] || 0),
                  color: 'white'
                }}>
                  Avg: {healthByRoom[selectedRoom] || 0}%
                </div>
              </div>
              
              {visibleAssets.length > 0 ? (
                <ul style={{ paddingLeft: 0, listStyle: 'none' }}>
                  {visibleAssets.map(a => (
                    <li 
                      key={a.id} 
                      style={{ 
                        marginBottom: 8, 
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: '1px solid #e5e7eb',
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }} 
                      onClick={() => setSelected(a)}
                      onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f9fafb'}
                      onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {a.id} · {assetTypes[a.type]?.label || a.type}
                        </div>
                        <div style={{ fontSize: '0.8em', color: '#6b7280' }}>
                          {a.type === 'fire-extinguisher' ? 'Required inspection' : 
                           a.type === 'control-panel' && a.health < 30 ? 'Critical system' : 
                           a.type === 'server-rack' ? 'Network equipment' : ''}
                        </div>
                      </div>
                      <div style={{ 
                        fontWeight: 700, 
                        color: a.health < 30 ? '#dc2626' : (a.health < 70 ? '#f59e0b' : '#16a34a'),
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        justifyContent: 'center'
                      }}>
                        {a.health}%
                        {a.health < 30 && <span style={{ fontSize: 10 }}>⚠️ Low</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div style={{ color: '#6b7280', padding: '20px 0', textAlign: 'center' }}>
                  No assets in this room
                </div>
              )}
            </div>
          ) : (
            <div>
              <h4 style={{ marginTop: 0 }}>All Rooms</h4>
              <ul style={{ paddingLeft: 0, listStyle: 'none' }}>
                {roomData.map(room => (
                  <li 
                    key={room.id} 
                    style={{ 
                      marginBottom: 8, 
                      padding: '8px',
                      borderRadius: 6,
                      backgroundColor: hoveredRoom === room.id ? '#f3f4f6' : 'transparent',
                      border: '1px solid #e5e7eb',
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      cursor: 'pointer' 
                    }} 
                    onClick={() => handleRoomSelect(room.id)}
                    onMouseOver={() => setHoveredRoom(room.id)}
                    onMouseOut={() => setHoveredRoom(null)}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{room.label}</div>
                      <div style={{ fontSize: '0.8em', color: '#6b7280' }}>
                        {assetCountByRoom[room.id] || 0} assets
                      </div>
                    </div>
                    {healthByRoom[room.id] !== undefined && (
                      <div style={{ 
                        padding: '2px 8px',
                        borderRadius: 12,
                        fontSize: 12,
                        fontWeight: 600,
                        backgroundColor: healthColor(healthByRoom[room.id]),
                        color: 'white'
                      }}>
                        {healthByRoom[room.id]}%
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <footer style={{ marginTop: 12, fontSize: 12, color: '#9ca3af', display: 'flex', justifyContent: 'space-between' }}>
          <div>3D Floorplan Prototype</div>
          <div>Click rooms or assets to inspect</div>
        </footer>
      </aside>
    </div>
  )
}