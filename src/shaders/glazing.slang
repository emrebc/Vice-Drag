// Near vehicles only. Use the cabin's actual depth and the reflections
// from the night lighting. Darken rear quarter glass progressively.
void materialSurface(MaterialInput i, inout MaterialSurface s) {
    float rear = smoothstep(.42, 1.26, i.local.z);
    s.alpha = saturate(s.alpha + .14 * rear);
    s.metallic = .09;
    s.roughness = .135;
}

float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) {
    float facing = saturate(abs(dot(normalize(s.normal), view)));
    float edge = 1.0 - facing;
    float fresnel = edge * edge * edge * edge;
    float sky = saturate(reflect(-view, normalize(s.normal)).y * 1.45 + .25);
    float3 tint = lerp(float3(.0025,.005,.009),float3(.018,.033,.065),sky);
    return lit * (.94 + fresnel) + tint * (.46 + 1.65 * fresnel);
}
