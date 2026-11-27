// Cortes de custo nos shaders do Three.js, feitos antes de qualquer material compilar. Valem para o mundo e para todos os jogos.
// A imagem fica igual ou quase: o que sai é conta que não mudava o resultado (luz apagada, reflexo sem nada para refletir).
// Cada corte aqui foi medido numa Vega 8 em 1080p; o que não fez diferença na medida ficou de fora.
import * as THREE from 'three';

function swap(chunk, from, to) {
  const s = THREE.ShaderChunk[chunk];
  if (!s.includes(from)) { console.warn('[fastgl] não achei em', chunk, from.slice(0, 50)); return; }
  THREE.ShaderChunk[chunk] = s.replace(from, to);
}

const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

// Luzes pontuais em um laço de verdade, que para na primeira luz apagada. O Three desenrola o laço, e o compilador do D3D
// achata os "if" e calcula tudo em todo pixel: eram 6 luzes pagas por pixel, mesmo de dia com todas em zero.
// Por isso as luzes acesas precisam vir antes das apagadas na cena (quem pisca usa um valor bem baixo em vez de zero).
{
  const s = THREE.ShaderChunk.lights_fragment_begin;
  const a = s.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )');
  const b = s.indexOf('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )');
  if (a < 0 || b < 0) console.warn('[fastgl] laço de luzes não encontrado');
  else {
    THREE.ShaderChunk.lights_fragment_begin = s.slice(0, a) + `#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
${s.slice(a, b)}#elif ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	for ( int li = 0; li < NUM_POINT_LIGHTS; li ++ ) {
		PointLight pointLight = pointLights[ li ];
		if ( pointLight.color.r + pointLight.color.g + pointLight.color.b <= 0.0 ) break;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) ${RE}
	}
#endif
` + s.slice(b);
  }
}
swap('lights_fragment_begin',
  'getSpotLightInfo( spotLight, geometryPosition, directLight );',
  `directLight.visible = spotLight.color.r + spotLight.color.g + spotLight.color.b > 0.0;
		if ( directLight.visible ) getSpotLightInfo( spotLight, geometryPosition, directLight );`);

// Superfície de costas para o sol não recebe luz direta: não precisa olhar o mapa de sombra.
swap('lights_fragment_begin',
  'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
  'directLight.color *= ( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap[ i ]');

// textureLod não pede derivadas, então o D3D consegue pular a leitura quando o pixel está fora da área da sombra.
swap('shadowmap_pars_fragment',
  'return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );',
  'return step( compare, unpackRGBAToDepth( textureLod( depths, uv, 0.0 ) ) );');

// Sombra suave com 4 leituras em vez de 16: filtro bilinear, com a borda quase igual.
{
  const s = THREE.ShaderChunk.shadowmap_pars_fragment;
  const a = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
  const b = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )');
  if (a < 0 || b < 0) console.warn('[fastgl] sombra suave não encontrada');
  else {
    THREE.ShaderChunk.shadowmap_pars_fragment = s.slice(0, a) + `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			vec2 p = shadowCoord.xy * shadowMapSize - 0.5;
			vec2 f = fract( p );
			vec2 uv = ( p - f + 0.5 ) * texelSize;
			shadow = mix(
				mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( texelSize.x, 0.0 ), shadowCoord.z ), f.x ),
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, texelSize.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ), f.x ),
				f.y );
		` + s.slice(b);
  }
}

// Sem mapa de ambiente não há o que refletir: a conta do reflexo indireto dava sempre zero.
swap('lights_fragment_end', '#if defined( RE_IndirectSpecular )', '#if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )');

// Luz vinda de trás do pixel não soma nada, e o brilho de material bem áspero quase não aparece: fica só a parte difusa.
swap('lights_physical_pars_fragment',
  `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;`,
  `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	if ( dotNL <= 0.0 ) return;
	vec3 irradiance = dotNL * directLight.color;
	if ( material.roughness > 0.72 ) { reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ); return; }`);

// Desenha da frente para trás: o que fica escondido nem chega a ser calculado.
export function fastSort(renderer) {
  renderer.setOpaqueSort((a, b) => (a.groupOrder - b.groupOrder) || (a.renderOrder - b.renderOrder) || (a.z - b.z) || (a.id - b.id));
}
