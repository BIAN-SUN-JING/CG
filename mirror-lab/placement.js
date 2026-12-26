/* 俯视布置图与三维场景使用相同的 X、Z 世界坐标。 */
(() => {
  'use strict';
  const lab = window.MirrorLab;
  const {PLACEMENT, MIRROR_MIN, MIRROR_MAX} = lab.Config;
  const {minX, maxX, minZ, maxZ} = PLACEMENT;
  const {clamp} = lab.Math3D;
  const mapBounds = {left:-5.15, right:5.15, top:-1.25, bottom:5.95};

  function createPlacementMap(map, controls) {
    const ctx = map.getContext('2d');
    let mapDirty = true;
    let mapDrag = null;

    function mapTransform() {
      const width = map.clientWidth;
      const height = map.clientHeight;
      const scale = Math.min(width / (mapBounds.right - mapBounds.left),
                             height / (mapBounds.bottom - mapBounds.top));
      const ox = width / 2;
      const oy = height / 2 - (mapBounds.top + mapBounds.bottom) / 2 * scale;
      return { width, height, scale, ox, oy };
    }

    function drawMap(cube) {
      if (!mapDirty) return;
      const { width, height, scale, ox, oy } = mapTransform();
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      map.width = Math.round(width*dpr);
      map.height = Math.round(height*dpr);
      ctx.setTransform(map.width/width,0,0,map.height/height,0,0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,width,height);
      function line(x1,y1,x2,y2,color,thickness=1) {
        ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2);
        ctx.lineWidth=thickness;ctx.strokeStyle=color;ctx.stroke();
      }
      for (let i = Math.ceil(-ox/scale); ox+i*scale<width; i++) {
        const x=ox+i*scale;
        line(x,0,x,height,'#ddd');
      }
      for (let i = Math.ceil(-oy/scale); oy+i*scale<height; i++) {
        const y=oy+i*scale;
        line(0,y,width,y,'#ddd');
      }
      // 用虚线显示三维场景允许的放置范围，水平线表示镜面。
      ctx.setLineDash([4,3]);
      ctx.lineWidth=1;ctx.strokeStyle='#777';
      ctx.strokeRect(ox + minX*scale, oy + minZ*scale,
                     (maxX-minX)*scale, (maxZ-minZ)*scale);
      ctx.setLineDash([]);
      line(ox+MIRROR_MIN[0]*scale,oy,ox+MIRROR_MAX[0]*scale,oy,'#111',3);
      ctx.font='12px sans-serif';ctx.fillStyle='#111';
      ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText('镜子',ox,oy-3);
      const x=ox+cube.x*scale, y=oy+cube.z*scale;
      ctx.fillRect(x-3,y-3,6,6);
      const labelOnLeft=x>width-40;
      ctx.textAlign=labelOnLeft?'right':'left';ctx.textBaseline='middle';
      ctx.fillText('魔方',x+(labelOnLeft?-7:7),y);
      ctx.font='11px sans-serif';ctx.textAlign='right';
      ctx.fillText('X',width-4,oy-5);ctx.fillText('Z',ox-4,height-8);
      mapDirty=false;
    }

    function selectOnMap(event) {
      if (controls.mode !== 'setup') return;
      const rect = map.getBoundingClientRect();
      const {scale,ox,oy} = mapTransform();
      const x=(event.clientX-rect.left-ox)/scale, z=(event.clientY-rect.top-oy)/scale;
      controls.setCubePosition(Math.round(x*100)/100,Math.round(z*100)/100);
    }
    map.addEventListener('pointerdown', e => {
      if (e.button !== 0 || controls.mode !== 'setup') return;
      mapDrag=e.pointerId;map.setPointerCapture(e.pointerId);map.focus({preventScroll:true});selectOnMap(e);
    });
    map.addEventListener('pointermove', e => { if(e.pointerId===mapDrag) selectOnMap(e); });
    const stopMap = () => { mapDrag=null; };
    map.addEventListener('pointerup',stopMap);map.addEventListener('pointercancel',stopMap);
    map.addEventListener('keydown', e => {
      if (controls.mode !== 'setup') return;
      const deltas={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]};
      const d=deltas[e.key];if(!d)return;
      e.preventDefault();
      controls.setCubePosition(clamp(controls.cube.x+d[0], minX, maxX),
        clamp(controls.cube.z+d[1], minZ, maxZ));
    });

    function invalidate() { mapDirty = true; }
    new ResizeObserver(invalidate).observe(map);

    function setEnabled(enabled) {
      map.style.cursor = enabled ? 'crosshair' : 'default';
      map.tabIndex = enabled ? 0 : -1;
    }

    return {draw: drawMap, invalidate, setEnabled};
  }

  lab.createPlacementMap = createPlacementMap;
})();
