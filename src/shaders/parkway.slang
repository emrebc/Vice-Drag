// Same tangent and integrated centre line as route.ts. A draw with zero
// bend reuses the exact city mesh, textures, and wet pavement normals.
void materialVertex(MaterialVertexInput i, inout MaterialVertex v) {
    float a = i.parameters.x;
    if (a==0) return;
    // On the arrival deck, move the complete first pole behind the sign.
    // It is the only elevated assembly on this side at the 12 m mark.
    if (a < -1.0) {
        if (i.position.x < 0 && i.position.y > 1 && abs(i.position.z+12.0)<.5)
            v.position.z += a;
        return;
    }
    // Same cubic as bridgeHeight. The first and last three tiles are ramps.
    if (a>=2.0) {
        float d=(a-2.0)*192.0-i.position.z;
        float t=saturate(min(d,1920.0-d)/576.0);
        float grade=(d<960.0?1.0:-1.0)*t*(1.0-t)/6.0;
        v.position.y+=16.0*t*t*(3.0-2.0*t);
        v.normal.z+=v.normal.y*grade;
        v.normal=normalize(v.normal);
        v.tangent.y-=v.tangent.z*grade;
        v.tangent.xyz=normalize(v.tangent.xyz);
        return;
    }
    float u = saturate(-i.position.z/192.0);
    float u2=u*u, u4=u2*u2, k=a*a;
    float sn=a*u2*(3.0-2.0*u);
    float cs=sqrt(1.0-sn*sn);
    float i2=u4*u*(1.8+u*(-2.0+u*(4.0/7.0)));
    float i4=u4*u4*u*(9.0+u*(-21.6+u*(216.0/11.0+u*(-8.0+u*16.0/13.0))));
    float i6=u4*u4*u4*u*(729.0/13.0+u*(-1458.0/7.0+u*(324.0+u*(-270.0+u*(2160.0/17.0+u*(-32.0+u*64.0/19.0))))));
    float dx=192.0*a*u2*u*(1.0-.5*u);
    float dz=192.0*k*(.5*i2+k*(.125*i4+.0625*k*i6));
    float extra = max(0.0,-i.position.z-192.0);
    v.position.x=dx+i.position.x*cs+sn*extra;
    v.position.z=i.position.z+dz+i.position.x*sn+(1.0-cs)*extra;
    v.normal.xz=float2(cs*i.normal.x-sn*i.normal.z,sn*i.normal.x+cs*i.normal.z);
    v.tangent.xz=float2(cs*i.tangent.x-sn*i.tangent.z,sn*i.tangent.x+cs*i.tangent.z);
}
void materialSurface(MaterialInput i, inout MaterialSurface s) {}
float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) {
    if(i.parameters.w < 1.0 || abs(i.position.y)>.18) return lit;
    float2 offset=i.position.xz-i.parameters.yz;
    if(dot(offset,offset)>11.0) return lit;
    float yaw=frac(i.parameters.w)-.5;
    float2 axis=float2(cos(yaw),-sin(yaw));
    float2 p=abs(float2(dot(offset,axis),dot(offset,float2(-axis.y,axis.x))));
    uint code=uint(i.parameters.w);
    float width=1.7+float((code>>3)&15)/40.0;
    float lengthM=4.2+float(code>>7)/32.0;
    // Emitters sit inboard of the rocker panels and bumpers. Leave the four wheel wells black.
    float2 side=float2(p.x-.431*width,max(0.0,p.y-.185*lengthM));
    float2 end=float2(max(0.0,p.x-.27*width),p.y-.443*lengthM);
    float d2=min(dot(side,side),dot(end,end));
    if(d2>.68) return lit;
    uint preset=code&7;
    float3 hue=preset==1?float3(0,.86,1):preset==2?float3(.018,.064,1):
        preset==3?float3(.4,.01,1):preset==4?float3(1,.003,.216):
        preset==5?float3(1,.006,.005):preset==6?float3(1,.28,0):float3(.07,1,.04);
    float spread=.048/(d2+.048);
    float grit=clamp(dot(s.color,float3(2.8,4.8,2.4)),.16,1.55);
    float3 reflected=reflect(-view,s.normal);
    float sheen=pow(saturate(reflected.y+dot(reflected.xz,reflected.xz)*.34),4.0);
    float light=(1.35*grit+.58*sheen*(1.0-s.roughness))*spread*sqrt(spread);
    return lit+hue*light*(1.0-smoothstep(.34,.68,d2));
}
