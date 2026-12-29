// Высотный туман: дымка стелется по низинам. Правит общие fog-чанки, поэтому действует на все материалы.
import * as THREE from "three";

const C = THREE.ShaderChunk;
C.fog_pars_vertex = C.fog_pars_vertex.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying float vFogY;");
C.fog_vertex = C.fog_vertex.replace("vFogDepth = - mvPosition.z;", "vFogDepth = - mvPosition.z;\n\tvFogY = cameraPosition.y + dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );");
C.fog_pars_fragment = C.fog_pars_fragment.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying float vFogY;");
C.fog_fragment = C.fog_fragment.replace("gl_FragColor.rgb = mix(", `if ( vFogY > -6.0 ) {
\t\tfloat mist = ( 1.0 - smoothstep( -1.6, 2.6, vFogY ) ) * smoothstep( 7.0, 45.0, vFogDepth ) * 0.42;
\t\tfogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - mist );
\t}
\tgl_FragColor.rgb = mix(`);
