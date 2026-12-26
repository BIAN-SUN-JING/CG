(() => {
  'use strict';
  const lab = window.MirrorLab;
  const el = id => document.getElementById(id);
  const scene = el('scene');
  const sceneCard = el('sceneCard');
  const map = el('map');
  const coarse = window.matchMedia('(pointer: coarse)');
  let controls, renderer, frame, lastTime = 0;
  let placement, fullscreen;

  function showCoordinates({x,z}) {
    const number = v => (v < 0 ? '−' : '+')+Math.abs(v).toFixed(2);
    el('coordX').value=number(x);el('coordZ').value=number(z);
    placement.invalidate();
  }
  function setInterface(mode) {
    const observing=mode==='observe';
    sceneCard.classList.toggle('observing',observing);
    fullscreen.setEnabled(observing);
    el('reticle').hidden=!observing;
    el('touchNav').hidden=!observing || !coarse.matches;
    el('mainAction').textContent=observing?'返回场景布置':'开始自由观察';
    el('resetPosition').textContent=observing?'准心对准魔方':'重置魔方';
    placement.setEnabled(!observing);
  }
  function updateHUD(view) {
    const centerY=view.cube.centerY.toFixed(3);
    if(el('coordY').value!==centerY)el('coordY').value=centerY;
    for(const [id,point] of [
      ['tagMirror',[1.65,3.82,0]],
      ['tagCube',[view.cube.x,view.cube.centerY+lab.Config.HALF*(Math.abs(view.cube.rotation[1])+Math.abs(view.cube.rotation[5])+Math.abs(view.cube.rotation[9])),view.cube.z]]
    ]) {
      const tag=el(id), p=view.mode==='setup'?renderer.project(point):null;
      tag.hidden=!p?.visible || p.x<24 || p.x>scene.clientWidth-24 || p.y<46 || p.y>scene.clientHeight-5;
      if(!tag.hidden) {tag.style.left=p.x+'px';tag.style.top=p.y+'px';}
    }
  }
  function render(time) {
    const view=controls.update(lastTime?(time-lastTime)/1000:0);
    lastTime=time;
    try {renderer.render(view);}
    catch(error) {showError(error);return;}
    placement.draw(view.cube);
    updateHUD(view);
    frame=requestAnimationFrame(render);
  }
  function showError(error) {
    console.error(error);
    el('errorText').textContent='请使用支持 WebGL 的浏览器，并确认已开启图形加速。';
    el('errorPane').hidden=false;el('mainAction').disabled=true;
  }
  el('mainAction').onclick=()=>controls?.setMode(controls.mode==='observe'?'setup':'observe');
  el('resetPosition').onclick=()=>{
    if(controls?.mode==='observe'){controls.aimAtCube();if(!coarse.matches)controls.requestLook();}
    else controls?.resetPlacement();
  };
  for(const b of el('touchNav').querySelectorAll('button')) {
    b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);controls?.setMotion(b.dataset.motion,true);};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>controls?.setMotion(b.dataset.motion,false);
  }
  // 上下文恢复后重新创建 GPU 资源，保留控制器中的相机与魔方状态。
  scene.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);el('errorPane').hidden=false;el('errorText').textContent='图形设备连接中断，正在等待浏览器恢复。';});
  scene.addEventListener('webglcontextrestored',()=>{
    try {renderer=new MirrorRenderer(scene);el('errorPane').hidden=true;lastTime=0;frame=requestAnimationFrame(render);}
    catch(error){showError(error);}
  });
  try {
    controls=new MirrorControls(scene,{
      onPlace:showCoordinates,onMode:setInterface,
      onPointerLock:locked=>sceneCard.classList.toggle('pointer-locked',locked)
    });
    placement=lab.createPlacementMap(map,controls);
    fullscreen=lab.createSceneFullscreen(sceneCard,el('fullscreen'),controls);
    showCoordinates(controls.cube);placement.draw(controls.cube);
    renderer=new MirrorRenderer(scene);
    setInterface('setup');
    frame=requestAnimationFrame(render);
  } catch(error) {showError(error);}
})();
