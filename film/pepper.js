import * as T from 'three'

const { sin, cos, PI, sqrt, exp } = Math
const { smoothstep, lerp } = T.MathUtils
const v = (x, y, z) => new T.Vector3(x, y, z)

// A periodic field sampled in skin coordinates. The first octaves make fine
// folds with sharp valleys, the last two break up the specular highlights.
let skin
function skinMaps() {
  if (skin) return skin
  const w = 2048, h = 1024
  const relief = new Float32Array(w * h)
  let seed = 4173
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (const [nx, ny, strength] of [[48, 14, 2.7], [81, 32, 1.35], [50, 75, .83], [170, 78, .56], [382, 196, .19], [820, 427, .067]]) {
    const src = Float32Array.from({length:nx * ny}, () => random() - .5)
    for (let j = 0; j < h; j++) {
      const y = j * ny / h, a = Math.floor(y)
      const fy = smoothstep(y - a, 0, 1), b = (a + 1) % ny
      for (let i = 0; i < w; i++) {
        const x = i * nx / w, c = Math.floor(x), d = (c + 1) % nx
        const fx = smoothstep(x - c, 0, 1)
        const z = lerp(lerp(src[a*nx+c], src[a*nx+d], fx), lerp(src[b*nx+c], src[b*nx+d], fx), fy)
        relief[j*w+i] += strength * (nx < 100 ? sqrt(Math.abs(z) + .004) - .4 : z)
      }
    }
  }
  const normals = new Uint8ClampedArray(w*h*4), roughness = new Uint8ClampedArray(w*h*4)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j*w+i
      const dx = (relief[j*w+((i+w-1)%w)] - relief[j*w+((i+1)%w)]) * .70
      const dy = (relief[((j+h-1)%h)*w+i] - relief[((j+1)%h)*w+i]) * .76
      const norm = 127.5 / sqrt(1+dx*dx+dy*dy)
      normals.set([127.5+norm*dx,127.5+norm*dy,127.5+norm,255], k*4)
      roughness.set([0,181-40*relief[k]+random()*13,0,255], k*4)
    }
  }
  function map(buffer) {
    const t = new T.DataTexture(new Uint8Array(buffer.buffer), w, h)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 2
    t.needsUpdate = true
    return t
  }
  skin = {normalMap:map(normals), roughnessMap:map(roughness)}
  return skin
}

export function chilliMaterial() {
  return new T.MeshStandardMaterial({
    vertexColors:true, metalness:.025, roughness:.424, ...skinMaps()
  })
}

// The skin and the stalk are separate continuous sweeps in a single indexed
// buffer. Circumferential UVs wrap, so average normals across the seam.
export function podGeometry(variant = 0, hero = false) {
  const phase = variant * 1.81, sign = variant%2 ? -1 : 1
  const length = .882 + .034*sin(phase), left = -length/2
  const xyz=[], colors=[], uv=[], indices=[], seams=[]
  function loft(rows, sides, axis, surface, uScale) {
    for (let j = 0; j <= rows; j++) {
      const s = j/rows, center = axis(s)
      const tangent = axis(s+.0001).sub(axis(s-.0001)).normalize()
      const across = v(0,1,0).crossVectors(tangent, v(0,1,0)).normalize()
      const up = across.clone().cross(tangent)
      const first = xyz.length/3
      seams.push([first, first+sides])
      for (let k = 0; k <= sides; k++) {
        const a = 2*PI*k/sides
        const [r, tint, shift=0] = surface(s, a)
        const p = center.clone().addScaledVector(up, r*cos(a)).addScaledVector(across, r*sin(a)).addScaledVector(tangent, shift)
        xyz.push(p.x, p.y, p.z)
        colors.push(tint.r, tint.g, tint.b)
        uv.push(s*uScale+.231*variant, k/sides+.37*variant)
        if (j < rows && k < sides) {
          const i = first+k, n = i+sides+1
          indices.push(i, i+1, n, i+1, n+1, n)
        }
      }
    }
  }

  // Hooked tip, flattened shoulder and a gently twisting three-lobed section.
  function pod(s) {
    const y = -.063*sin(PI*s) + .056*s*s + .078*s**10 + .012*sin(8*s+phase) + .006*sin(16*s+phase)*sin(PI*s)
    const z = .018*sin(6*s+phase)+.015*sin(2.5*s+phase*.41)
    const bend = smoothstep(s,0,.22)
    return v(left+length*s, sign*lerp(.012*sin(phase)-.09*s,y,bend), lerp(.018*sin(phase)+.015*sin(phase*.41),z,bend))
  }
  const red = new T.Color([0xb7040f,0xa40609,0xcd1706,0xa6050b][variant%4])
  const orange = new T.Color(0xff2106)
  loft(hero ? 210 : 48, hero ? 92 : 18, pod, (s,a) => {
    const u = s*length, twist = a+1.8*s+.17*sin(13*s+phase)+phase
    const angle = twist+.11*sin(31*s+3*a)+.065*sin(63*s-2*a)
    const lobe = .059*cos(3*twist)+.093*sin(2*twist+.61)
    const groove = exp(-8*(1+cos(4*angle+.85*sin(12*s+phase))))
    const curl = 1.75*sin(3*a+17*s+phase)+1.18*sin(5*a-22*s)+.64*sin(2*a+46*s)
    const ridges = sin(79*u+curl+phase)+.57*sin(118*u-3*a+.73*curl)
    const pleat = exp(-3.5*(1+cos(67*u+1.1*curl+phase)))
    const crinkle = hero ? .016*sin(157*u+2*curl+4*a)+.009*cos(225*u+3*curl-2*a) : 0
    const wrinkles = (.062*ridges-.117*pleat-.125*groove+.024*cos(7*angle)+crinkle) * (1-.72*smoothstep(s,.68,1))
    const shoulder = sqrt(1-(1-smoothstep(s,-.021,.123))**2)
    const radius = .100*(1+.066*sin(phase))*shoulder*(1-s)**.53*(1-.48*smoothstep(s,.63,.99))
    const r = radius*(1+(lobe+wrinkles)*smoothstep(s,0,.092))
    const fire = .065 + .064*sin(7*a+6*s+phase) + .12*s**3
    const shade = .88+.073*sin(21*s+phase+2*a)+1.72*wrinkles-.28*(1-smoothstep(s,.01,.07))
    const tint = red.clone().lerp(orange,fire).multiplyScalar(Math.max(.24,shade))
    if (s === 0) return [.0001,tint,-.006]
    return [Math.max(.00015,r),tint]
  },1)

  // Bent dried stem ending in a fluted, ochre calyx. Vary the length of
  // each pointed sepal so the edge overlaps the shoulder irregularly.
  const base = pod(0)
  const axis = s => {
    const q = 1-s
    return base.clone().add(v(-(.226+.022*sin(phase))*q,sign*(.025*q+.049*sin(PI*q)*q+.013*sin(4*q)),.029*q*sin(3*q+phase)))
  }
  const straw = new T.Color(0xce9d4c), olive = new T.Color(0x806528)
  loft(hero ? 77 : 16,hero ? 60 : 14,axis,(s,a)=>{
    const crown = smoothstep(s,.65,1)
    const flute = .5+.5*cos(6*a+.75*sin(3*s+phase)+.37*sin(3*a+phase))
    const tooth = flute**2*(.85+.15*cos(3*a+phase))
    const tip = smoothstep(s,.89,.985)
    const taper = .0085+.0048*s+.006*(1-smoothstep(s,0,.18))
    const r = (taper+.043*crown**2+.014*tip*tooth)*(1+.16*(flute-.5)+.04*sin(12*a-7*s))
    const tint = olive.clone().lerp(straw, .24+.54*flute+.12*sin(13*a+5*s))
    tint.multiplyScalar((.86+.15*cos(21*a+5*s)+.065*sin(32*s-2*a))*(1-.4*tip))
    if(s===0 || s===1) return [.0001,tint.multiplyScalar(.53),.05*s]
    return [r,tint,tip*(.029+.019*tooth)]
  },.32)

  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const normals = geometry.attributes.normal
  for (const [i,j] of seams) {
    const n = v().fromBufferAttribute(normals,i).add(v().fromBufferAttribute(normals,j)).normalize()
    normals.setXYZ(i,n.x,n.y,n.z)
    normals.setXYZ(j,n.x,n.y,n.z)
  }
  return geometry
}
