/* 同步观察模式、原生全屏和浏览器窗口内的全屏布局。 */
(() => {
  'use strict';

  function createSceneFullscreen(sceneCard, button, controls) {
    let hadNativeFullscreen = false;
    function setFullscreen(enabled) {
      sceneCard.classList.toggle('full-view',enabled);
      button.textContent=enabled?'退出全屏':'全屏';
      if (enabled && document.fullscreenElement!==sceneCard) {
        // 原生全屏不可用时，固定定位仍让观察区域铺满窗口。
        try { sceneCard.requestFullscreen?.()?.catch(()=>{}); } catch {}
      } else if (!enabled && document.fullscreenElement===sceneCard) {
        document.exitFullscreen().catch(()=>{});
      }
    }
    function leaveFullscreen() {
      if (controls.mode==='observe') controls.setMode('setup');
      else setFullscreen(false);
    }
    // 监听浏览器原生退出事件，确保按钮、CSS 布局与布置模式一并恢复。
    document.addEventListener('fullscreenchange',()=>{
      const native=document.fullscreenElement===sceneCard;
      const justExited=hadNativeFullscreen && !native;
      hadNativeFullscreen=native;
      if (justExited) leaveFullscreen();
      else if (native && !sceneCard.classList.contains('full-view')) setFullscreen(false);
    });
    button.onclick=()=>setFullscreen(!sceneCard.classList.contains('full-view'));
    document.addEventListener('keydown',e=>{
      if (e.key==='Escape' && sceneCard.classList.contains('full-view') &&
          !document.fullscreenElement && !controls.locked) leaveFullscreen();
    });

    return {setEnabled: setFullscreen};
  }

  window.MirrorLab.createSceneFullscreen = createSceneFullscreen;
})();
