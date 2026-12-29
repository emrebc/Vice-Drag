// RaySynapse uses one emission mask. The linear blue channel of the ORM
// texture carries a second mask, brake sockets behind or warm reflectors
// ahead. Restore the physical metal factor after decoding the packed mask.
void materialSurface(MaterialInput i, inout MaterialSurface s) {
    if (i.local.z > 0.0) {
        float running = s.emissive.r;
        float stop = s.metallic * (11.8 * i.parameters.x);
        s.metallic = .24;
        float peak = max(0.0, stop - 5.0);
        s.emissive = float3(running + stop, running * .004 + stop * .007 + peak * .009,
                            running * .006 + stop * .005);
    } else {
        float silver = s.metallic;
        s.metallic = .38 + .43 * silver;
        // The lens returns a cooler penumbra, the arc itself tends to white.
        float light = s.emissive.b;
        float3 arc = lerp(float3(.43,.66,1.0),float3(.91,.965,1.0),saturate(light * .18));
        // Reflector ribs receive scene light. Only the bulb mask emits.
        // Keep the metal dark in profile, where the cup shields the arc.
        s.emissive = arc * light;
    }
}

// A focused source flashes close to its optical axis. The silver bezel
// retains sky reflections and the dipped beam keeps its shape off-axis.
float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) {
    float aim = saturate(dot(normalize(i.normal), view));
    float glint = aim * aim;
    glint *= glint;
    if (i.local.z < 0.0) {
        float focused = saturate(s.emissive.b - .56);
        float fresnel = 1.0 - saturate(dot(normalize(s.normal), view));
        return lit + s.emissive * (.12 * glint + focused * .89 * glint * glint)
                   + float3(.017,.045,.078) * fresnel * fresnel;
    }
    return lit + s.emissive * (.20 * glint);
}
