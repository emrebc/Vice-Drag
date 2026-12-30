// Reflection cards in metres. The eye ray hits a pair of side walls and a
// canopy. Only their bright panels contribute, over RaySynapse's lit scene.
// Keep all calculations independent of frame time and camera speed.
float softPanel(float x, float halfSize, float blur) {
    return 1.0 - smoothstep(halfSize, halfSize + blur, abs(x));
}
float3 studioCards(float3 p, float3 ray) {
    float side = ray.x < 0.0 ? -1.0 : 1.0;
    float wall = (4.0 - side * p.x) / max(.08, abs(ray.x));
    float2 q = p.yz + ray.yz * wall;
    float strip = softPanel(q.y,4.1,.8) *
        (softPanel(q.x-2.0,.105,.245) + .25*softPanel(q.x-2.37,.02,.09));
    float3 tint = side<0 ? float3(1,.42,.63) : float3(.27,.78,1);
    float2 top = p.xz + ray.xz * ((4.6-p.y)/max(.06,ray.y));
    float key = softPanel(top.x+1.4,.63,.28)*softPanel(top.y+.5,3.8,.9);
    float rim = softPanel(top.x-2.5,.15,.15)*softPanel(top.y,4.3,.45);
    float kick = softPanel(q.x-1.4,.8,.46)*softPanel(q.y+2.9,.42,.4);
    return tint*(strip*2.9+kick*.64) + float3(.79,.9,1)*(key*1.55+rim*2.4);
}

float3 cityCards(float3 p, float3 ray, float d, float zone) {
    float side = ray.x < 0.0 ? -1.0 : 1.0;
    float wall = (15.0-side*p.x) / max(.12, abs(ray.x));
    float h = p.y + ray.y*wall;
    float street = d - (p.z + ray.z*wall);
    // Keep the cards local. Otherwise reflections from beyond an intersection
    // would appear on the opposite side of the district boundary.
    float fade = 1.0-smoothstep(24.0,55.0,wall);
    float rural = smoothstep(2250.0,2340.0,d)*(1.0-smoothstep(3230.0,3315.0,d));
    float bridge = smoothstep(3230.0,3315.0,d)*(1.0-smoothstep(5150.0,5220.0,d));
    float urban = 1.0-rural-bridge;
    float3 pink = float3(1,.105,.43);
    float3 ice = float3(.125,.76,1);
    float3 hue = side<0 ? pink : ice;
    float az = frac(d/192.0)*192.0;
    // Fade the venue accent all the way out before changing blocks.
    float center = zone==3 ? (side<0 ? 23.0 : 59.0) : (side<0 ? 72.0 : 120.0);
    float3 accent = zone==3 ? (side<0 ? float3(1,.48,.87) : float3(.82,.12,1)) :
        (side<0 ? float3(1,.18,.04) : float3(1,.64,.12));
    if(zone==1) { center=35.0; accent=float3(.14,1,.48); }
    float venue = softPanel(az-center,6.0,16.0)*smoothstep(0.0,14.0,az);
    if(zone>=1 && zone<=3) hue=lerp(hue,accent,venue);
    hue=lerp(hue,float3(.26,.63,1),bridge);
    float bay = abs(frac((street-20.0)/48.0+.5)-.5)*48.0;
    float neon = (softPanel(h-5.7,.37,.60)+.42*softPanel(h-7.4,.15,.4))*
        (.19+.81*softPanel(bay,11.0,7.0));
    float windows = softPanel(h-10.3,1.25,1.1)*softPanel(bay-5.0,2.8,1.35);
    float3 bank = (hue*neon*1.65 + float3(.54,.62,.73)*windows*.54)*fade*(urban+.28*bridge);

    // The alternating pools follow the same 48 m intervals as streetlights.ts.
    float ceiling=(8.79-p.y)/max(.11,ray.y);
    float2 top=p.xz+ray.xz*ceiling;
    float along=d-top.y;
    float lamp=round((along-12.0)/48.0);
    bool left=frac(lamp*.5)<.25;
    float z=along-(12.0+lamp*48.0);
    if(lamp==108.0) z-=17.0;
    float x=top.x-(left ? -8.727 : 8.727);
    float gain=softPanel(x,1.25,5.6)*softPanel(z,.64,2.85);
    float3 white=float3(.64,.82,1);
    float3 sodium=float3(1,.675,.38);
    float3 lampLight=(left ? sodium : white)*gain*3.85;
    // Cross beams on the overpass and bay towers. Soft approach at speed.
    float arch=min(abs(along-3744.0),min(abs(along-4128.0),abs(along-4704.0)));
    lampLight+=softPanel(top.x,9.2,2.2)*(white*softPanel(arch,1.35,1.6)*2.15+
        sodium*softPanel(along-2976.0,3.6,3.1)*1.45);
    // The long view down the carriageway catches low-angle light.
    // Project the opposing facades across a distant vertical plane. A gradual
    // falloff at the horizon avoids sharp pinpricks on the rear bumper.
    float reach=18.0/max(.28,abs(ray.z));
    float2 hit=p.xy + ray.xy*reach;
    float phase=.5+.5*cos((d-p.z)*.1308997 + ray.z*1.45);
    float glancing=smoothstep(.43,.88,abs(ray.z));
    float crown=softPanel(hit.y-5.2,1.15,3.6);
    float3 horizon=lerp(pink,ice,smoothstep(-5.5,5.5,hit.x));
    // Reflected colour follows the venue on that side of the road.
    if(zone>=1 && zone<=3) horizon=lerp(horizon,accent,venue*smoothstep(.0,4.0,abs(hit.x)));
    float3 sky=lerp(horizon,white,.56);
    float shoulder=softPanel(abs(hit.x)-9.0,1.0,3.2);
    float rake=cos((d-p.z)*.06544985 + side*1.6);
    float ribbon=softPanel(hit.y-4.3-1.85*rake-.086*abs(hit.x),.14,.86);
    float lane=softPanel(abs(hit.x)-7.3-3.0*rake,1.5,4.0);
    float3 skyline=sky*crown*(.25+.44*phase) + horizon*shoulder*
        softPanel(hit.y-3.45,.44,1.08)*1.36;
    float band=softPanel(hit.y+1.3,1.05,1.7)*softPanel(abs(hit.x)-6.7,1.55,2.9);
    skyline+=horizon*band*(.35+.78*phase);
    skyline+=lerp(horizon,white,.23)*ribbon*lane*1.34;
    skyline=lerp(skyline,white*crown*(.095+bridge*.34),1.0-urban);
    return glancing*skyline + bank + lampLight*(1.0-smoothstep(29.0,53.0,ceiling));
}

float3 cards(MaterialInput i, float3 n, float3 view, float amount) {
    float3 reflected=reflect(-view,n);
    float edge=1.0-saturate(dot(n,view));
    float F=.078+.48*edge*edge*edge*edge*edge;
    float3 light=i.parameters.y<0 ? studioCards(i.position,reflected) :
        cityCards(i.position,reflected,i.parameters.y,i.parameters.w);
    return light * (F*amount);
}
