import cv2, numpy as np
SS=4  # supersample for smooth polygon edges
def polymask(shape, pts, feather=1.2):
    h,w=shape[:2]
    m=np.zeros((h*SS,w*SS),np.uint8)
    cv2.fillPoly(m,[np.int32(np.array(pts)*SS)],255,lineType=cv2.LINE_AA)
    m=cv2.resize(m,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    if feather: m=cv2.GaussianBlur(m,(0,0),feather)
    return m[...,None]
def clone(img, pts, dx, dy, feather=1.2):
    m=polymask(img.shape,pts,feather)
    M=np.float32([[1,0,dx],[0,1,dy]])          # dst(x,y)=src(x+dx,y+dy)
    src=cv2.warpAffine(img,M,(img.shape[1],img.shape[0]),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
    return img*(1-m)+src*m
def fill(img, pts, col, feather=0.8):
    m=polymask(img.shape,pts,feather)
    return img*(1-m)+np.float32(col)[None,None,::-1]*m   # col given as RGB
def edge_strip(img):
    """Washed-out wedge along the front-left edge: refill it with the tabletop
    colour from just above it, ending in a soft highlight at the band."""
    h,w=img.shape[:2]
    U=np.array([(706,560),(712,553),(720,549),(728,546),(746,561),(770,571),(802,586),(828,598)],float)  # upper border (tabletop side)
    B=np.array([(706,562),(712,563),(746,575),(770,583),(802,593),(828,600)],float)                      # band top
    xs=np.arange(708,828)
    up=np.interp(xs,U[:,0],U[:,1]); bt=np.interp(xs,B[:,0],B[:,1])
    # tabletop colour per column, sampled just above the strip (or further in at the tip)
    ref=[]
    for x,u in zip(xs,up):
        sx=max(x,734); su=np.interp(sx,U[:,0],U[:,1])
        ref.append(img[int(su)-9:int(su)-5, sx-1:sx+2].reshape(-1,3).mean(0))
    ref=np.array(ref,np.float32); ref=cv2.GaussianBlur(ref[None],(0,0),sigmaX=4,sigmaY=0.1)[0]
    out=img.copy(); m=np.zeros((h,w),np.float32)
    for i,x in enumerate(xs):
        y0=up[i]-1.5 if x<728 else up[i]-0.5
        if x<728: y0=up[i]          # tip: the tabletop silhouette itself
        for y in range(int(np.floor(y0)),int(np.ceil(bt[i]))):
            d=bt[i]-y                         # distance above the band
            c=ref[i].copy()
            if d<2.5: c=c+ (6 if d>1.2 else 3)  # rounded-edge highlight right above the band
            out[y,x]=np.clip(c,0,255)
            # antialias the top boundary
            a=np.clip((y+1-y0)/3.0,0,1) if x>=728 else np.clip(y+1-y0,0,1)
            m[y,x]=a
    m=cv2.GaussianBlur(m,(0,0),0.5)[...,None]
    return img*(1-m)+out*m

def paint(img, T=lambda p:p):
    img=img.astype(np.float32)
    t=lambda pts:[T(p) for p in pts]
    # --- chair: extend the seat's lower-right rim over the gap above the leg
    chair=[(1096,671),(1103,665),(1110,656),(1115,646),(1117,646),(1119,654),(1122,662),(1125,669),(1124,677),(1116,681),(1106,685),(1095,689)]
    img=clone(img,t(chair),-16,4)
    # --- desk: fill the blown-out white strip along the front-left edge
    img=edge_strip(img)
    # --- desk: carry the front edge band across the washed-out corner
    left =[(858,612),(866,615),(881,621),(884,629),(870,625),(858,620)]
    right=[(879,620),(893,614),(907,607),(907,616),(893,622),(884,629)]
    img=fill(img,t(left),(219,203,191))
    img=fill(img,t(right),(207,180,163))
    # underside shadow line along the band's bottom edge
    img=fill(img,t([(860,620),(884,628),(884,630),(860,621.5)]),(214,196,184),0.7)
    # leg: extend upward to meet the band
    leg=[(880,623),(884,628),(892,624),(900,619),(900,636),(880,636)]
    m=polymask(img.shape,t(leg),0.8)
    x0,x1=876,904
    col=np.repeat(img[637:638],img.shape[0],axis=0)   # leg row at y=637 stretched up
    sh=np.ones_like(img); yy=np.arange(img.shape[0])[:,None,None]
    sh=np.clip(0.94+0.06*(yy-622)/12,0.94,1.0)          # slight shade right under the top
    legsrc=img.copy()
    if T is not None:
        pass
    img=img*(1-m)+col*sh*m
    return img
if __name__=="__main__":
    import sys
    a=cv2.imread(sys.argv[1]); out=paint(a)
    cv2.imwrite(sys.argv[2],np.clip(out+0.5,0,255).astype(np.uint8))
