// Tint each diode with the linear sample of the uploaded RGB artwork.
// Filter the lattice away before it can alias against the pixel grid.
void materialSurface(MaterialInput i, inout MaterialSurface s) {
    s.emissive = s.color * 1.55;
}
float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) {
    float2 cell = i.uv * float2(166.0, 58.0);
    float2 p = frac(cell) - .5;
    float coverage = 1.0 - smoothstep(.14,.25,dot(p,p));
    float2 stepSize = fwidth(cell);
    float fade = 1.0 - smoothstep(.21, .46, max(stepSize.x, stepSize.y));
    return lit * (1.0 + .62 * fade * (coverage - .61));
}
