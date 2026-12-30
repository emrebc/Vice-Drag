// raysynapse: lobes
#include "panels.slang"
// x carries braking, z the garage finish. Chrome keeps part of the selected pigment.
void materialSurface(MaterialInput i, inout MaterialSurface s) {
    uint code=uint(i.parameters.z);
    if(code==4) {
        s.color=lerp(s.color,float3(.68,.71,.74),.46);
        s.metallic=.985;
    }
}

float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) {
    uint kind=uint(i.parameters.z);
    float3 n=normalize(i.normal);
    float facing=saturate(dot(n,view));
    float3 radiance=lit;
    // Texture coordinates are physical on the imported cars, 25 cm/repeat.
    // The baked flake mask stays below the smooth, independently lit coat.
    float2 uv=i.uv;
    float footprint=max(length(ddx(uv)),length(ddy(uv)));
    float closeUp=1.0-smoothstep(.006,.024,footprint);
    if(kind<3) {
        float2 ripple=sin(uv*float2(113,139)+sin(uv.yx*93.0));
        n=normalize(n+float3(ripple.x,ripple.y,ripple.x-ripple.y)*(.0022*closeUp));
        float3 base=max(s.color,float3(.035,.035,.035));
        float luma=dot(lit,float3(.21,.72,.07));
        float fleck=smoothstep(.29,.38,1.0-s.roughness/.32);
        // Each fleck has its own tilt. Subpixel flecks merge into the
        // smoother base response before they become moving pinpoints.
        float2 cell=floor(uv*112.0);
        float seed=dot(cell,float2(2.915,7.123));
        float2 tilt=frac(sin(float2(seed,seed+4.1))*731.123)-.5;
        float blink=saturate(1.0-abs(dot(tilt,view.xz)+facing-.62)*4.0);
        float sparkle=blink*blink*(1.0-smoothstep(.002,.009,footprint));
        float metallic=kind==1 ? .70+sparkle*2.8 : .17+sparkle*.78;
        radiance+=sqrt(base)*min(luma,.6)*fleck*metallic*closeUp;
        if(kind==2) {
            float shift=1.0-facing;
            float3 pearl=lerp(float3(.24,.72,1),float3(1,.055,.62),smoothstep(.14,.68,shift));
            radiance+=pearl*(.058+.98*luma)*shift;
        }
    }
    float gloss=kind==3 ? .08 : (kind==4 ? 2.1 : 1.0);
    radiance+=cards(i,n,view,gloss);
    return radiance;
}
