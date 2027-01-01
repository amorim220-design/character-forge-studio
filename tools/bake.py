import numpy as np
from scipy.spatial.transform import Rotation as R
def read(file):
 a,b=(folder/(file+".bvh")).read_text().split('MOTION')
 data=np.loadtxt(b.splitlines()[3:])
 p={};rot={};stack=[]
 for line in a.splitlines():
  parts=line.strip().split()
  if not parts:continue
  if parts[0] in ['ROOT','JOINT','End']: name=parts[1]
  if parts[0]=='{':stack.append(name)
  if parts[0]=='}':stack.pop()
  if parts[0]=='OFFSET': offset=np.array(parts[1:],float)
  if parts[0]=='CHANNELS':
   if len(stack)==1:p[name]=data[:,:3];data=data[:,3:]
   else:p[name]=p[stack[-2]]+rot[stack[-2]].apply(offset)
   r=R.from_euler(''.join(i[0] for i in parts[-3:]),data[:,:3],degrees=True);data=data[:,3:]
   rot[name]=r if len(stack)==1 else rot[stack[-2]]*r
 return p,rot
from pathlib import Path
import base64,json,hashlib,sys
from scipy.ndimage import gaussian_filter1d
folder=Path(sys.argv[1])
tracks=[]
# Zero-based frame numbers, skipping the synthetic T pose.
for key,start,end,step in [('02_01',70,206,2),('09_01',44,134,2),('16_01',32,272,2),('140_07',80,560,4),('02_07',958,1202,2)]:
 p,r=read(key)
 names=['Hips','Spine','Spine1','Neck','Head']+[s+k for s in ('Right','Left') for k in ['UpLeg','Leg','Foot','ToeBase','Arm','ForeArm','Hand','HandIndex1']]
 frames=np.stack([p[k] for k in names],axis=1)
 frames=gaussian_filter1d(frames,1.55,axis=0)[start:end+1:step]
 d=frames[:,17]-frames[:,9]
 direction=np.arctan2(-np.mean(d[:,2]),np.mean(d[:,0]))
 if key in ('02_01','09_01'):direction=np.arctan2(*(frames[-1,0]-frames[0,0])[[0,2]])
 if key=='02_07':direction=0
 frames=R.from_euler('y',-direction).apply(frames.reshape(-1,3)).reshape(frames.shape)
 frames[:,:,[0,2]]-=frames[0,0,[0,2]]
 travel=frames[-1,0,2] if key in ('02_01','09_01') else 0
 frames[:,:,2]-=np.linspace(0,travel,len(frames))[:,None]
 # Bring the two ends of a capture together while retaining measured motion.
 fade=max(3,int(len(frames)*.1))
 for i in range(fade):
  w=.5*(1+np.cos(np.pi*i/fade))
  diff=(frames[-1]-frames[0])*.5 if i==0 else diff
  frames[i]+=w*diff;frames[-1-i]-=w*diff
 frames[:,:,[0,2]]-=frames[:,0,[0,2]].mean(axis=0)
 print(key,len(frames),travel,frames[:,0].min(0),frames[:,0].max(0))
 tracks.append(dict(id=key,start=start,end=end,step=step,distance=round(float(travel),5),sha256=hashlib.sha256((folder/(key+'.bvh')).read_bytes()).hexdigest(),raw=base64.b64encode(np.rint(frames*1000).astype('<i2').tobytes()).decode()))
Path('captures.json').write_text(json.dumps(tracks,separators=(',',':')))
