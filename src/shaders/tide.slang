// Metres along the bay are continuous across 192 m sections. The reflection
// atlas locates the boats and windows, short wind ripples break up the image.
float bayHash(float2 p) {
 float3 k=frac(float3(p.xyx)*float3(.1031,.103,.0973));
 k+=dot(k,k.yzx+33.33);
 return frac((k.x+k.y)*k.z);
}
float swell(float2 p){
 float2 cell=floor(p);
 float2 u=frac(p);
 u=u*u*(3.0-2.0*u);
 float a=lerp(bayHash(cell),bayHash(cell+float2(1,0)),u.x);
 float b=lerp(bayHash(cell+float2(0,1)),bayHash(cell+1.0),u.x);
 return lerp(a,b,u.y);
}
void materialSurface(MaterialInput i,inout MaterialSurface s){}
float3 materialColor(MaterialInput i,MaterialSurface s,float3 view,float3 lit){
 float t=i.parameters.z;
 float2 p=float2(i.local.x,i.local.z-i.parameters.y);
 float2 q=float2(.88*p.x-.47*p.y,.47*p.x+.88*p.y);
 float a=swell(q*float2(.19,.56)+float2(.03*t,.17*t));
 float b=swell((q+float2(a,1.4*a))*float2(.42,1.46)-float2(.19*t,.25*t));
 float r=swell(p*float2(.66,.85)+float2(.21*t,.23*t));
 float range=saturate((160.0-abs(i.position.z))*.008);
 float ripple=.58*a+.42*lerp(.5,.65*b+.35*r,range);
 float shine=smoothstep(.42,.86,ripple);
 float3 sea=lerp(float3(.002,.014,.038),float3(.014,.085,.12),ripple);
 float3 reflected=min(s.color,float3(.56,.56,.56));
 float glint=smoothstep(.55,.95,.65*b+.35*r)*range;
 float moon=pow(saturate(1.-abs(view.x-.384)),7.0);
 return sea+reflected*(.04+.21*shine*shine+glint*.64)
  +float3(.47,.66,.92)*moon*(shine*.084+glint*.41);
}
