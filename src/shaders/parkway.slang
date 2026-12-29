// Same tangent and integrated centre line as route.ts. A draw with zero
// bend reuses the exact city mesh, textures, and wet pavement normals.
void materialVertex(MaterialVertexInput i, inout MaterialVertex v) {
    float a = i.parameters.x;
    if (a==0) return;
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
float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) { return lit; }
