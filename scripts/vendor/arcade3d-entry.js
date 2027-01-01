// Source for site/arcade3d.js — the 3D toolkit the midway games load (three.js + cannon-es physics).
// Rebuild with: node scripts/vendor/build-arcade3d.mjs   (needs: npm i three cannon-es esbuild)
export {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Mesh, InstancedMesh, Sprite, SpriteMaterial, Points, PointsMaterial,
  BoxGeometry, SphereGeometry, CylinderGeometry, PlaneGeometry, TorusGeometry, RingGeometry, CircleGeometry, CapsuleGeometry, ConeGeometry, LatheGeometry, ExtrudeGeometry, ShapeGeometry, TubeGeometry, BufferGeometry, BufferAttribute, Float32BufferAttribute,
  Shape, Path, Vector2, Vector3, Quaternion, Euler, Matrix4, Color, Object3D, Raycaster, Plane, MathUtils, Clock, CatmullRomCurve3, QuadraticBezierCurve3,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, MeshLambertMaterial, LineBasicMaterial, LineSegments, EdgesGeometry, ShaderMaterial,
  AmbientLight, HemisphereLight, DirectionalLight, SpotLight, PointLight, CanvasTexture, Texture, DataTexture, PMREMGenerator, Fog, FogExp2,
  SRGBColorSpace, ACESFilmicToneMapping, AgXToneMapping, PCFSoftShadowMap, PCFShadowMap, RepeatWrapping, ClampToEdgeWrapping, DoubleSide, BackSide, FrontSide, AdditiveBlending, NormalBlending, LinearFilter, LinearMipmapLinearFilter,
} from 'three';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export * as CANNON from 'cannon-es';
