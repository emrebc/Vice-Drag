// raysynapse: lobes
#include "panels.slang"
void materialSurface(MaterialInput i, inout MaterialSurface s) {}
float3 materialColor(MaterialInput i, MaterialSurface s, float3 view, float3 lit) {
    // The carbon weave has its own resin surface, unaffected by paint type.
    return lit+cards(i,normalize(i.normal),view,.51);
}
