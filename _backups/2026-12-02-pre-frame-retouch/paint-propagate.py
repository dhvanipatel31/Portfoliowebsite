import cv2, numpy as np, sys
sys.path.insert(0, sys.argv[1]); from paint import paint
SRC="_backups/2026-12-02-pre-frame-retouch/lg/"; OUT=sys.argv[2]
ld=lambda k: cv2.imread(SRC+f"{k:03d}.webp")
f0=ld(0); g0=cv2.cvtColor(f0,cv2.COLOR_BGR2GRAY).astype(np.float32)
# one alignment per region; frames beyond `end` untouched, linear fade between `fade` and `end`
REG={'chair':dict(roi=(1020,590,1200,760),fade=3,end=4),'desk':dict(roi=(680,525,960,700),fade=3,end=4)}
h,w=f0.shape[:2]
sift=cv2.SIFT_create(12000); bf=cv2.BFMatcher()
k0,d0=sift.detectAndCompute(g0.astype(np.uint8),None); p0=np.float32([q.pt for q in k0])
def region_mask(name):
    m=np.zeros((h,w),np.float32); x0,y0,x1,y1=REG[name]['roi']; m[y0+25:y1-25,x0+25:x1-25]=1
    return cv2.GaussianBlur(m,(0,0),6)
# paint delta in frame-0 coordinates, split by region
def deltas(img0):
    p=paint(img0); d=p-img0.astype(np.float32)
    return {n:d*region_mask(n)[...,None] for n in REG}
for k in range(12):
    fk=ld(k).astype(np.float32); gk=cv2.cvtColor(ld(k),cv2.COLOR_BGR2GRAY).astype(np.float32)
    out=fk.copy()
    for n,r in REG.items():
        if k>=r['end']: continue
        a=1.0 if k<r['fade'] else 1-(k-r['fade']+1)/(r['end']-r['fade']+1)
        x0,y0,x1,y1=r['roi']; M=np.eye(2,3,dtype=np.float32)
        tm=np.zeros((h,w),np.uint8); tm[y0:y1,x0:x1]=1
        if k>0:
            E=170
            sel0=(p0[:,0]>x0-E)&(p0[:,0]<x1+E)&(p0[:,1]>y0-E)&(p0[:,1]<y1+E)
            kk,dk_=sift.detectAndCompute(gk.astype(np.uint8),None); pk=np.float32([q.pt for q in kk])
            mm=[a_ for a_,b_ in bf.knnMatch(d0[sel0],dk_,k=2) if a_.distance<0.75*b_.distance]
            s_=p0[sel0][[q.queryIdx for q in mm]]; t_=pk[[q.trainIdx for q in mm]]
            M,inl=cv2.estimateAffinePartial2D(s_,t_,method=cv2.RANSAC,ransacReprojThreshold=1.5)
            M=M.astype(np.float32)
            print('  matches',len(mm),int(inl.sum()),file=sys.stderr)
            if n=='chair':
                # refine on the seat silhouette itself (beige vs white), translation only
                def seat(img):
                    hsv=cv2.cvtColor(img,cv2.COLOR_BGR2HSV).astype(np.float32)
                    return cv2.GaussianBlur(np.clip((hsv[...,1]-30)/25,0,1),(0,0),1.5)
                kin0=cv2.warpAffine(ld(k),M,(w,h),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
                s0=seat(f0); sk=seat(kin0)
                rm=np.zeros((h,w),np.uint8); rm[630:700,1070:1135]=1
                T=np.eye(2,3,dtype=np.float32)
                try:
                    _,T=cv2.findTransformECC(s0,sk,T,cv2.MOTION_TRANSLATION,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,300,1e-6),rm,1)
                except cv2.error: pass
                print('  seat shift',np.round(T[:,2],2).tolist(),file=sys.stderr)
                # compose: frame0 -> (shift T) -> frame0' -> M -> frame k
                A=np.vstack([M,[0,0,1]]); B=np.vstack([T,[0,0,1]]); M=(A@B)[:2].astype(np.float32)
        # M maps frame-0 coords -> frame-k coords (ECC: template g0, input gk warped by M)
        # bring frame k into frame-0 coords, paint there, push the delta back
        k_in0=cv2.warpAffine(ld(k),M,(w,h),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
        d=deltas(k_in0)[n]
        dk=cv2.warpAffine(d,M,(w,h),flags=cv2.INTER_LINEAR)
        out+=dk*a
        if n=='chair' or n=='desk': print(k,n,round(a,2),np.round(M,3).tolist(),file=sys.stderr)
    cv2.imwrite(OUT+f"/{k:03d}.png",np.clip(out+0.5,0,255).astype(np.uint8))


