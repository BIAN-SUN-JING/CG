"""Generate two simple illustrative 2:1 textures; no external content."""
import math
from pathlib import Path
from PIL import Image
import numpy as np
out=Path(__file__).resolve().parent
w,h=1024,512
lon,lat=np.meshgrid(np.linspace(0,2*math.pi,w,endpoint=False),np.linspace(-math.pi/2,math.pi/2,h))
v=(np.sin(2*lon+0.6*np.sin(5*lat))+0.65*np.sin(3*lon-3*lat)+0.4*np.cos(7*lon+4*lat)+0.2*np.cos(13*lon-9*lat))
land=(v>0.35)&(np.abs(lat)<1.34)
elev=np.where(land,np.maximum(v-0.35,0),0)
color=np.empty((h,w,3),dtype=np.uint8)
color[:]=[22,68,131]
color[land]=[83,125,52]
color[(land)&(v>1.25)]=[142,122,87]
color[np.abs(lat)>1.33]=[225,235,239]
dy,dx=np.gradient(elev)
n=np.stack([-5*dx,-5*dy,np.ones_like(dx)],axis=-1)
n=n/np.linalg.norm(n,axis=-1,keepdims=True)
Image.fromarray(color).save(out/'EarthTexture.jpg',quality=95)
Image.fromarray(np.uint8(np.clip(n*127.5+127.5,0,255))).save(out/'EarthNormTexture.png')