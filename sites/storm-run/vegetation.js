import * as THREE from 'three';

const { floor, sin, cos, max, min, abs } = Math;
const segment = 100;
const forestAt = z => 1 - THREE.MathUtils.smoothstep(min(z, 3 - z), .04, .84);
const sprites = [
  [[65, 0, 375, 936], [380, 0, 879, 936], [879, 4, 1241, 936]],
  [[15, 4, 626, 401], [650, 4, 1241, 404], [13, 405, 616, 820],
   [628, 410, 1236, 820], [10, 828, 617, 1242], [623, 828, 1238, 1242]],
  [[12, 32, 612, 387], [642, 41, 1240, 395], [10, 412, 617, 800],
   [639, 421, 1242, 800], [8, 830, 610, 1209], [639, 858, 1240, 1214]],
].map(sheet => sheet.map(([l,t,r,b]) => [l/1254, 1-b/1254, (r-l)/1254, (b-t)/1254]));

// Seven overlapping 3.2 km strips span -200 to 22,200 m. The 0.4 m grid
// uses 17.5 MiB in R8 and fits in 24 MiB including the GPU mip chain.
function groundShadows() {
  const data = new Uint8Array(2240 * 8192).fill(255);
  const texture = new THREE.DataTexture(data, 2240, 8192, THREE.RedFormat);
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  function stamp(s, x, radius, strength) {
    if (abs(x) > 62) return;
    const first = max(0, floor((s + 200 - 38.4 - radius) / 3200));
    const last = min(6, floor((s + 200 + 38.4 + radius) / 3200));
    for (let band = first; band <= last; band++) draw(band, s, x, radius, strength);
  }
  function draw(band, s, x, radius, strength) {
    const u = (x + 64) * 2.5 - .5, v = (s + 200 - band * 3200) * 2.5 + 95.5;
    const r = max(1.15, radius * 2.5), inv = 1 / (r * r);
    const fade = min(1, (62 - abs(x)) * .2) * strength;
    const x0 = max(4, Math.ceil(u-r)), x1 = min(315, floor(u+r));
    for (let y = max(0, Math.ceil(v-r)); y <= min(8191, v+r); y++) {
      const row = y * 2240 + band * 320;
      const value = 1 - (y - v) ** 2 * inv;
      for (let j = x0; j <= x1; j++) {
        const w = value - (j-u) ** 2 * inv;
        if (w > 0) data[row+j] -= (data[row+j] - 49) * fade * w * w;
      }
    }
  }
  texture.userData.stamp = stamp;
  return { stamp, texture };
}

// Interpolate the actual terrain triangles and their local gradients. The
// groundcover follows each slope at its roots even as the camera moves.
export function groundSampler(track, start) {
  const cols = [...track.cols.map(x => -x).reverse(), ...track.cols];
  const step = track.rowStep;
  const cache = [];
  const sample = { point: new THREE.Vector3(), normal: new THREE.Vector3(), sunlight: 1 };
  const sun = new THREE.Vector3(70, 54, -41).normalize();
  const across = new THREE.Vector3(), along = new THREE.Vector3();
  function vertex(row, col) {
    const id = row * cols.length + col;
    return cache[id] ??= track.point(start + row * step, cols[col]);
  }
  return (s, x) => {
    const row = floor((s - start) / step);
    const u = (s - start) / step - row;
    let col = 0;
    while (cols[col + 1] < x) col++;
    const v = (x - cols[col]) / (cols[col + 1] - cols[col]);
    const a = vertex(row, col), c = vertex(row + 1, col + 1);
    const corner = u > v ? vertex(row + 1, col) : vertex(row, col + 1);
    sample.point.copy(a).multiplyScalar(1 - max(u, v))
      .addScaledVector(corner, abs(u - v)).addScaledVector(c, min(u, v));
    across.subVectors(u > v ? c : corner, u > v ? corner : a);
    along.subVectors(u > v ? corner : c, u > v ? a : corner);
    sample.normal.crossVectors(across, along).normalize();
    sample.sunlight = .32 + .76 * THREE.MathUtils.smoothstep(sample.normal.dot(sun), -.16, .8);
    return sample;
  };
}

// The planted roots and wind field are identical in the light and camera passes.
function materials(map, weather, layer) {
  const blades = layer === 3;
  const alphaTest = [.4, .35, .26, 0][layer];
  const foliage = new THREE.MeshBasicMaterial({
    map: map ?? null, alphaTest, shadowSide: THREE.DoubleSide, side: THREE.DoubleSide,
    vertexColors: blades,
  });
  const depth = new THREE.MeshDepthMaterial({map: map ?? null, alphaTest, depthPacking: THREE.RGBADepthPacking});
  foliage.customProgramCacheKey = depth.customProgramCacheKey = () => 'trees-' + layer;
  foliage.onBeforeCompile = depth.onBeforeCompile = shader => {
    shader.uniforms.treeWeather = weather;
    shader.vertexShader = /* glsl */`
      attribute vec3 root;
      attribute vec4 spriteUV;
      attribute vec3 plantSize;
      attribute vec3 shade;
      attribute vec2 slope;
      uniform vec3 treeWeather;
      varying vec4 plantLight;
      varying vec2 cutout;
    ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      vec3 toEye = cameraPosition - root;
      vec3 right = isOrthographic ? vec3(viewMatrix[0][0], 0., viewMatrix[2][0]) : vec3(toEye.z, 0., -toEye.x);
      float distanceXZ = length(toEye.xz);
      float storm = treeWeather.y, t = treeWeather.x;
      float gust = .64 * sin(t * 1.85 + root.z * .116 + root.x * .28)
                 + .36 * sin(t * 3.31 + root.z * .112 + root.x * .6);
      float bend = (gust * (.044 + storm * .084) + storm * .18) * ${[.09,.35,1.,1.32][layer].toFixed(2)};
      vec3 offset = ${blades ? 'position * vec3(plantSize.x, 0., plantSize.x)' : 'normalize(right) * position.x * plantSize.x'};
      vec3 transformed = root + offset;
      transformed.y += uv.y * plantSize.y + dot(offset.xz, slope) * (1. - .52 * uv.y);
      transformed.x += bend * plantSize.y * uv.y * uv.y;
      cutout = uv;
      ${blades ? '' : 'vMapUv = spriteUV.xy + spriteUV.zw * uv;'}
      vec3 light = mix(vec3(1.), vec3(.32, .42, .59), storm) * treeWeather.z;
      float ao = mix(.11, 1.06, smoothstep(.07, ${layer === 0 ? '.72' : '.55'}, uv.y));
      float fade = smoothstep(.67, 1., distanceXZ / plantSize.z);
      plantLight = vec4(shade * light * ao, isOrthographic ? 0. : fade);
      ${blades ? 'transformed.y -= plantSize.y * fade;' : ''}
    `);
    shader.fragmentShader = 'varying vec4 plantLight; varying vec2 cutout;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', blades ?
        'diffuseColor.rgb *= plantLight.rgb;' : /* glsl */`
        vec4 leaves = texture2D(map, vMapUv, -.45);
        float rim = min(cutout.x, 1. - cutout.x);
        float edge = smoothstep(0., ${layer === 2 ? '.16' : '.033'}, rim);
        diffuseColor.rgb *= leaves.rgb * plantLight.rgb * mix(.42, 1., smoothstep(.2, .86, leaves.a));
        diffuseColor.a *= leaves.a * edge - .8 * plantLight.a;
      `);
  };
  return { foliage, depth };
}

// Curved, tapered stalks and oat seed heads catch the light above the grass
// cards in the first few metres beside the shoulder.
function stems() {
  const pos = [], uv = [], rgb = [], idx = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, dx = cos(a), dz = sin(a);
    const height = .55 + .39 * sin(i * 7.15) ** 2;
    const seed = i % 3 === 0;
    function pair(t, w, light, gold) {
      const len = .035 * (i % 6) + t * t * .21;
      for (const sign of [-1, 1]) {
        pos.push(dx * len + dz * w * sign, 0, dz * len - dx * w * sign);
        uv.push(0, t * height);
        rgb.push(light, light * (gold ? .77 : 1), light * (gold ? .55 : .92));
      }
    }
    const base = pos.length / 3;
    pair(0,.022,.46,false);
    pair(.55,.014,.88,false);
    pair(.85,seed ? .018 : .007,seed ? 1.56 : 1.05,seed);
    pair(1,0,seed ? 2.2 : 1.4,seed);
    for (let j = base; j < base + 6; j += 2) {
      idx.push(j,j+1,j+2);
      if (j < base + 4) idx.push(j+1,j+3,j+2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  return geo;
}

export async function makeVegetation(scene, track) {
  const maps = await Promise.all(['vegetation','scrub','verge'].map(async name => {
    const map = await new THREE.TextureLoader().loadAsync(new URL('./assets/'+name+'.webp', import.meta.url).href);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }));
  const weather = { value: new THREE.Vector3(0,0,1) };
  const mats = [0,1,2,3].map(n => materials(maps[n],weather,n));
  const groups = new Map(), shadows = groundShadows();
  const quad = new THREE.PlaneGeometry(1, 1, 1, 2);
  const bases = [quad, quad, quad, stems()];

  function batch(start, surface, layer, range, populate) {
    const positions = [], sizes = [], rects = [], colors = [], slopes = [];
    let seed = ((start + 2207) * 53 + range) >>> 0;
    const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    function add(s, x, kind, h, width, r, g, b) {
      if (abs(x) < 6.84 || s < start || s >= start + segment) return;
      const trees = layer === 0;
      const mirror = random() < .45;
      const lightScale = .76 + .46 * random();
      const distance = range * (.88 + .12 * random());
      const green = layer >= 2;
      const patch = sin(s*.34 - x*.49) * cos(x*.33 + s*.17);
      if (green) {
        const shoulder = THREE.MathUtils.smoothstep(abs(x),6.85,10.25);
        h *= (.7 + .3*shoulder) * (.98 + .21*patch);
        width *= .83 + .09*patch;
      }
      // The shadow pass shares the exact seed and consumes the same random
      // numbers, but never evaluates terrain or allocates instance attributes.
      if (!surface) {
        if (trees) {
          shadows.stamp(s, x, width * .5, .86);
          shadows.stamp(s - h*.13, x - h*.21, width * 1.14, .56);
        } else if (layer === 1) {
          shadows.stamp(s - h*.1, x - h*.16, .3 + width*.74, .81);
        } else if (layer === 2) {
          shadows.stamp(s, x, .26 + width*.53, .46);
        } else {
          shadows.stamp(s, x, .29 + width*.35, .47);
        }
        return;
      }
      const { point: p, sunlight, normal } = surface(s, x);
      const light = lightScale * (trees ? .47 + .56 * sunlight :
        sunlight * (green ? .78 + .19*patch : .87));
      const tilt = trees ? 0 : -.64 / max(.81, normal.y);
      const inset = trees ? .055 : layer === 1 ? .16 : .107;
      positions.push(p.x, p.y - h * inset, p.z);
      sizes.push(width, h, distance);
      if (layer !== 3) {
        const [u,v,du,dv] = sprites[layer][kind];
        rects.push(mirror ? u + du : u, v, mirror ? -du : du, dv);
      }
      colors.push(r * light, g * light, b * light);
      slopes.push(normal.x * tilt, normal.z * tilt);
    }
    for (const side of [-1, 1]) populate(side, random, add);
    if (!positions.length) return;
    const geom = new THREE.InstancedBufferGeometry();
    geom.index = bases[layer].index.clone();
    for (const [name, attr] of Object.entries(bases[layer].attributes)) geom.setAttribute(name, attr.clone());
    for (const [name, size, src] of [
      ['root', 3, positions], ['plantSize', 3, sizes], ['spriteUV', 4, rects],
      ['shade', 3, colors], ['slope', 2, slopes],
    ]) {
      if (src.length) geom.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(src), size));
    }
    geom.instanceCount = positions.length / 3;
    const bounds = new THREE.Box3().setFromBufferAttribute(geom.attributes.root);
    geom.boundingSphere = bounds.expandByScalar(layer ? 4 : 22).getBoundingSphere(new THREE.Sphere());
    const plants = new THREE.Mesh(geom, mats[layer].foliage);
    plants.name = ['Conifers','Brush','Ground cover','Grass blades'][layer];
    plants.customDepthMaterial = mats[layer].depth;
    plants.visible = false;
    plants.matrixAutoUpdate = false;
    scene.add(plants);
    groups.get(start).push({ plants, range, layer });
  }

  function populateSegment(start, surface) {
    batch(start, surface, 0, 800, (side, random, add) => {
      // Openings in the trees reveal the peaks. A lower tier of saplings
      // fills the gaps between the old trunks on the forested slopes.
      for (let i = 0; i < 690; i++) {
        const s = start + random() * segment;
        const x = 10.2 + random() ** 1.45 * 148;
        const z = track.zone(s);
        const forest = forestAt(z);
        const grove = .69 + .25 * sin(s * .021 + side * 2.2 + x * .03) + .2 * sin(s * .082 - x * .052);
        const nearby = THREE.MathUtils.smoothstep(x, 10, side > 0 ? 48 : 29);
        if (random() > forest * grove * (.13 + .87 * nearby) * (z > 2 ? .64 : 1)) continue;
        const kind = random() < .12 ? 2 : random() < .55 ? 0 : 1;
        const h = (4.4 + 14 * random()) * (.6 + nearby * .48);
        const width = h * (.78 + random() * .49) * (kind === 0 ? .33 : kind === 1 ? .52 : .4);
        add(s, x * side, kind, h, width, .82, 1.04, 1.39 + .6 * random());
        if (x < 58 && random() < .85) {
          const young = 1.4 + random() * 3.1;
          add(s + 2.9 * random(), side * (x - 1.2), 1, young, young*.55, 1.,1.24,1.22);
        }
      }
    });
    batch(start, surface, 1, 295, (side, random, add) => {
      for (let i = 0; i < 156; i++) {
        const s = start + random() * segment, x = 7.5 + 70 * random() ** 1.64;
        const z = track.zone(s);
        const forest = forestAt(z), dry = max(0, 1-abs(z-1));
        const grove = .48 + .23 * sin(s*.21 + x*.45) + .24 * sin(x*.16 - s*.107);
        if (random() > grove * (.64 + dry*.53)) continue;
        const size = .48 + random() ** 1.4 * (1.2 + .64 * dry);
        const q = random();
        const dominant = forest>.4 ? (q < .62 ? 4 : 0) : dry>.5 ?
          (q < .25 ? 3 : q < .41 ? 1 : q < .6 ? 2 : q < .69 ? 4 : 0) : q < .5 ? 2 : 0;
        for (let j = 0; j < 2 + random()*5; j++) {
          const kind = random()<.62 ? dominant : random()<.4 ? 2 : 0;
          const h = size * (j===0 ? 1 : .25 + .56 * random());
          const w = h * (1.16 + .81 * random());
          const offset = j ? random()*5 : 0;
          add(s + (random()-.5)*offset*2, side*(x + (random()-.5)*offset), kind, h, w,
            1.1 - .62 * forest, .96 + .18 * forest, .86 + .47 * forest);
        }
      }
    });
    batch(start, surface, 2, 174, (side, random, add) => {
      // Several scales of clumps form continuous verges, meadows and dry riverbeds.
      for (let i = 0; i < 910; i++) {
        const s = start + random() * segment;
        const x = 6.88 + random() ** 1.81 * 42;
        const z = track.zone(s), forest = forestAt(z), dry = max(0,1-abs(z-1));
        const patch = .66 + .24*sin(s*.17+x*.34+side) + .19*cos(x*.65-s*.43);
        if (random() > patch * (.93 - dry*.78)) continue;
        const bloom = random();
        const kind = forest > .45 ? (bloom < .1 ? 5 : bloom < .27 ? 1 : bloom < .55 ? 4 : 0) :
          (bloom < .36 ? 2 : bloom < .8 ? 3 : 0);
        const h0 = (.48 + random()*.72) * (x < 7.6 ? .5 : x < 12 ? .86 : x < 23 ? 1 : 1.17);
        const size = h0 * (1.04 - dry*.31);
        const count = 3 + floor(5 * random());
        for (let j = 0; j < count; j++) {
          const h = size * (.52 + random()*.74);
          const a = random()*6.28, d = random() * (1.2 + .1*x);
          const warmth = .72 + random()*.45;
          add(s + sin(a)*d*1.5, (x + cos(a)*d)*side, random()<.8 ? kind : 3, h, h*(.9+random()*.94),
            (.86 - .24*forest)*warmth, .82 + .03*forest, .8 + .32*forest);
        }
      }
    });
    batch(start, surface, 3, 58, (side, random, add) => {
      for (let i = 0; i < 530; i++) {
        const s = start + random()*segment, x = 6.85 + random()**1.52 * 5.7;
        const z = track.zone(s), forest = forestAt(z), dry = max(0,1-abs(z-1));
        if (random() < dry*.63 + .21*sin(s*.26+x)) continue;
        const h = (.32 + .61*random()) * (x < 7.35 ? .58 : 1);
        add(s,x*side,0,h,h*(.6+random()),.41-.22*forest,.28,.097);
      }
    });
  }

  for (let start = -segment; start < track.length + 600; start += segment) {
    populateSegment(start, null);
  }

  let previous = NaN;
  function update(s, time, storm) {
    const t = (time + 2.3) % 5.6;
    const flash = storm * (Math.exp(-t*12) + .68 * Math.exp(-abs(t-.245)*24));
    weather.value.set(time, storm, 1 + flash*1.5);
    const current = floor(s / segment) * segment;
    if (current !== previous) {
      previous = current;
      for (const [start, meshes] of groups) {
        if (start >= current - 2*segment && start <= current + 1000) continue;
        for (const { plants } of meshes) {
          scene.remove(plants);
          plants.geometry.dispose();
        }
        groups.delete(start);
      }
      for (let start = max(-segment, current - 2*segment);
           start <= current + 900 && start < track.length + 600; start += segment) {
        if (groups.has(start)) continue;
        groups.set(start, []);
        populateSegment(start, groundSampler(track, start));
      }
    }
    for (const [start, meshes] of groups) {
      const d = start - s;
      for (const { plants, range, layer } of meshes) {
        plants.visible = d < range + 20 && d > -segment - min(range, 158);
        plants.castShadow = layer < 2 && d < 90 && d > -segment - 50;
      }
    }
  }
  update.ao = shadows.texture;
  return update;
}
