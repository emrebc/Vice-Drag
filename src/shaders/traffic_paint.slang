// Applied only to the paint group on near and distant traffic models.
// The brake shader uses x. The other components carry linear pigment RGB.
// A negative red component selects the contrast roof finish.
void materialSurface(MaterialInput i, inout MaterialSurface s) {
    float3 pigment = abs(i.parameters.yzw);
    float pearl = smoothstep(.24, .81, max(pigment.x, max(pigment.y, pigment.z)));
    float roof = i.parameters.y < 0.0 ? smoothstep(1.217,1.225,i.local.y) : 0.0;
    float3 graphite = float3(.022,.028,.042);
    s.color *= lerp(pigment,graphite,roof);
    s.roughness *= lerp(1.04, .82, max(roof,pearl));
    s.metallic = saturate(s.metallic * (1.05 - .36 * pearl + .18 * roof));
}

float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) {
    return lit;
}
