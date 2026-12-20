import {animateYumi} from './motion.mjs'
﻿import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {VRMLoaderPlugin,VRMUtils} from '@pixiv/three-vrm'
window.attach=async(canvas,bytes)=>{
 const loader=new GLTFLoader()
 loader.register(p=>new VRMLoaderPlugin(p))
 const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 const vrm=gltf.userData.vrm
 if(!vrm)throw Error('Choose a rigged VRM file.')
 const credit=document.getElementById('avatar-credit'); if(credit)credit.textContent=[vrm.meta?.title||vrm.meta?.name,vrm.meta?.author||vrm.meta?.authors?.join(', ')].filter(Boolean).join(' · '); const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.01,100)
 VRMUtils.rotateVRM0(vrm)
 scene.add(vrm.scene,new T.HemisphereLight(0xfffaff,0xdac0ff,2))
 const light=new T.DirectionalLight(0xffffff,1.8);light.position.set(1,2,3);scene.add(light)
 const bone=n=>vrm.humanoid.getNormalizedBoneNode(n)
 const angle=vrm.meta?.metaVersion==='0'?1.28:-1.28
 bone('leftUpperArm').rotation.z=angle;bone('rightUpperArm').rotation.z=-angle
 vrm.humanoid.update()
 vrm.scene.updateMatrixWorld(true)
 vrm.springBoneManager?.setInitState()
 vrm.springBoneManager?.reset()
 const h=bone('head').getWorldPosition(new T.Vector3()).y||1.5
 camera.position.set(0,h+.03,.84)
 const controls=new OrbitControls(camera,canvas);controls.target.set(0,h+.03,0);controls.update()
 controls.minDistance=.5;controls.maxDistance=5.5
 window.reframe=n=>{
 const [y,d]=[[h+.03,.84],[h-.145,1.65],[h*.56,h*2.18]][n]
 camera.position.set(0,y,d);controls.target.set(0,y,0);controls.update()
 }
 const motion=animateYumi(vrm);let t=0,last=0,width=0,height=0
 r.setPixelRatio(Math.min(2,devicePixelRatio))
 r.setAnimationLoop(ms=>{
 if(ms-last<(document.body.classList.contains("mini")?33:15)||document.hidden&&!window.motionCheck)return
 const dt=Math.min(.08,(ms-last)/1000);last=ms;t+=dt
 if(canvas.clientWidth&&canvas.clientHeight&&(width!==canvas.clientWidth||height!==canvas.clientHeight)){width=canvas.clientWidth;height=canvas.clientHeight;camera.aspect=canvas.clientWidth/canvas.clientHeight;camera.updateProjectionMatrix();r.setSize(canvas.clientWidth,canvas.clientHeight,false)}
 motion.tick(dt)
 vrm.update(dt);motion.applyFace();r.render(scene,camera)
 })
 return ()=>{motion.dispose();r.setAnimationLoop(null);controls.dispose();VRMUtils.deepDispose(vrm.scene);r.dispose()}
}
