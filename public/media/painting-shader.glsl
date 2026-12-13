#ifdef VERTEX
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main(){
   v_uv = .5 + a_position * vec2(.5,-.5);
   gl_Position = vec4(a_position, 0.0, 1.0);
  }
#else
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_image;
  // xy = parallax in source UV, z = motion enabled, w = elapsed seconds.
  uniform vec4 u_frame;
  #define u_time u_frame.w
  #define u_motion u_frame.z
  uniform vec3 u_pointer;
  uniform vec4 u_pulse;
  uniform sampler2D u_depth;
  uniform vec2 u_texel;
  const vec3 luma = vec3(.2126, .7152, .0722);
  vec2 depthOffset(vec2 uv){
    vec2 rim = min(uv, 1.0 - uv);
    float safeRim = smoothstep(.018, .077, min(rim.x, rim.y));
    float disparity = texture2D(u_depth, uv).r - .24;
    return u_frame.xy * disparity * safeRim;
  }
  vec3 surfaceLight(vec3 colour, vec2 uv){
    if (u_motion == 0.0) return colour;
    vec2 light = vec2(.84, -.54);
    light += vec2(sin(u_time * .21) * .24, (u_pointer.y - .35) * .5 * u_pointer.z);
    vec2 offset = normalize(light) * u_texel * 1.2;
    float slope = dot(texture2D(u_image, uv + offset).rgb - texture2D(u_image, uv - offset).rgb, luma);
    float brush = slope * (1.0 - smoothstep(.10, .31, abs(slope)));
    vec2 rim = min(uv, 1.0 - uv);
    float surface = smoothstep(.028, .048, min(rim.x, rim.y));
    return colour * (1.0 + clamp(brush * 1.55, -.085, .085) * .35 * u_motion * surface);
  }

  float glowAt(vec2 uv, vec2 origin, vec2 scale){
    vec2 p = (uv - origin) / scale;
    float bloom = 1.0 - smoothstep(.05, 1.0, dot(p, p));
    return bloom * bloom;
  }

  float windowLight(vec2 uv, vec2 centre, vec2 size, float phase){
    float held = .69 + .20 * sin(u_time * .76 + phase);
    float flicker = .28 * smoothstep(.72, 1.0, sin(u_time * 2.1 + phase * 4.5));
    return glowAt(uv, centre, size) * (held + flicker);
  }

  vec3 villageLight(vec3 colour, vec2 uv){
    if (uv.y < .78 || uv.y > .94) return colour;
    float light = windowLight(uv, vec2(.4902,.8425), vec2(.009,.012), .2);
    light += windowLight(uv, vec2(.6831,.8386), vec2(.009,.013), 2.8);
    light += windowLight(uv, vec2(.7259,.8064), vec2(.010,.011), 5.6);
    light += windowLight(uv, vec2(.7821,.8489), vec2(.009,.012), 7.5);
    light += windowLight(uv, vec2(.8073,.8888), vec2(.011,.012), 10.2);
    light += windowLight(uv, vec2(.5855,.9022), vec2(.011,.015), 13.8);
    light += windowLight(uv, vec2(.6047,.9016), vec2(.010,.014), 16.0);
    float pigment = smoothstep(.055,.29,colour.r-colour.b) * smoothstep(.13,.47,colour.g);
    return colour + vec3(.36,.18,.041) * light * mix(.10,1.0,pigment) * u_motion;
  }

  vec3 celestialLight(vec3 colour, vec2 uv, float hover){
    if (uv.y > .60) return colour;
    float light = glowAt(uv, vec2(.902,.185), vec2(.142,.160)) * (.78 + .19*sin(u_time*.64));
    light += glowAt(uv, vec2(.614,.092), vec2(.071,.083)) * (.62 + .24*sin(u_time*1.01+1.2));
    light += glowAt(uv, vec2(.700,.245), vec2(.064,.077)) * (.72 + .22*sin(u_time*1.18+2.9));
    light += glowAt(uv, vec2(.357,.534), vec2(.074,.092)) * (.62 + .22*sin(u_time*.92+1.7));
    light += glowAt(uv, vec2(.122,.071), vec2(.055,.069)) * (.52 + .26*sin(u_time*1.31+4.0));
    light += glowAt(uv, vec2(.246,.193), vec2(.051,.061)) * (.56 + .25*sin(u_time*1.09+5.2));
    float pigment = smoothstep(.015,.42,colour.r-colour.b);
    return colour + vec3(.105,.066,.019) * light * mix(.55,1.0,pigment)
      * (1.0 + hover * pigment * .66) * u_motion;
  }


  vec2 bend(vec2 uv, vec2 centre, float radius, float angle){
   vec2 aspect = vec2(1.253, 1.0);
   vec2 d = (uv - centre) * aspect;
   float weight = 1.0 - smoothstep(radius * .15, radius, length(d));
   float a = angle * weight * weight;
   mat2 rotation = mat2(cos(a), -sin(a), sin(a), cos(a));
   return (rotation * d - d) / aspect;
  }
  void main(){
   vec2 uv = v_uv;
   vec3 original = texture2D(u_image, uv).rgb;
   float sky = 1.0 - smoothstep(.61, .77, uv.y);
   float treeCentre = .205 + .105 * uv.y;
   float treeWidth = .009 + .135 * uv.y;
   float tree = (1.0 - smoothstep(treeWidth, treeWidth + .035, abs(uv.x - treeCentre))) * smoothstep(.065, .16, uv.y);
   float moon = 1.0 - smoothstep(.075, .135, length((uv - vec2(.897,.182)) * vec2(1.253,1.0)));
   float blue = smoothstep(.015, .17, original.b - max(original.r,original.g) * .88);
   float mask = sky * (1.0 - tree) * (1.0 - moon) * (.3 + .7 * blue);

   // The two fields follow the painting's existing large and small sky curls.
   vec2 flow = bend(uv, vec2(.476,.355), .285, sin(u_time * .28) * .065);
   flow += bend(uv, vec2(.675,.485), .18, sin(u_time * .33 + 1.7) * -.085);
   flow += vec2(sin(uv.y * 17.0 + u_time * .38), cos(uv.x * 14.0 - u_time * .3)) * .0013;
   vec2 d = (uv - u_pointer.xy) * vec2(1.253, 1.0);
   float proximity = exp(-dot(d,d) * 84.0);
   flow += vec2(-d.y, d.x) * proximity * u_pointer.z * .22;

   float age = u_time - u_pulse.z;
   vec2 fromPulse = (uv - u_pulse.xy) * vec2(1.253,1.0);
   float distanceFromPulse = length(fromPulse);
   float ring = exp(-pow((distanceFromPulse - age * .115) * 34.0, 2.0));
   float pulseLife = (1.0 - smoothstep(1.3, 3.3, age)) * step(0.0, age);
   flow += normalize(fromPulse + vec2(.00001)) * ring * pulseLife * .012 * (1.0 - u_pulse.w);
   // Bend a passing wave along the painted arcs around the crescent, leaving its shape intact.
   float lunarWake = ring * pulseLife * u_pulse.w * smoothstep(.06, .13, distanceFromPulse);
   vec2 moonWind = vec2(-fromPulse.y / 1.253, fromPulse.x) * lunarWake * .18;


    // Stay tangent to the existing large curl, secondary curl and rising ridge strokes.
    flow += bend(uv, vec2(.476,.355), .333, sin(u_time * .68 + .45) * .104);
    flow += bend(uv, vec2(.675,.485), .218, sin(u_time * .74 + 1.9) * -.099);
    vec2 tangent = vec2(.89, -.46);
    float ridgeSky = glowAt(uv, vec2(.72,.64), vec2(.39,.19));
    flow += tangent * (.0036 + .0064 * sin(dot(uv, tangent) * 23.0 - u_time*.88)) * ridgeSky;
   vec2 displaced = clamp(uv + depthOffset(uv) + (flow * mask + moonWind) * u_motion, vec2(.002), vec2(.998));
   vec3 colour = texture2D(u_image, displaced).rgb;
   colour = surfaceLight(colour, displaced);
   colour = villageLight(celestialLight(colour, displaced, proximity * proximity * u_pointer.z), displaced);
   colour += vec3(.033,.025,.011) * lunarWake * u_motion;
   colour += vec3(.035,.026,.008) * ring * pulseLife * mask * (1.0 - u_pulse.w) * u_motion;
   gl_FragColor = vec4(colour, 1.0);
  }
#endif
