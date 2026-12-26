/* ROBOT ASSET LOCATION — the PLUTO mascot lives here, separate from behaviour code (js/robot.js).
   To replace it: keep the class hooks below (rb-all, rb-head, rb-eyes, rb-eye, rb-pup, rb-mouth, rb-body, rb-chest, rb-halo)
   or swap js/robot.js's build/look/state for a WebGL/GLB renderer (see assets/robot/README.md). Eyes/accents use currentColor = state colour. */
(P=>{
P.ROBOT_DEFS=`<svg width="0" height="0" style="position:absolute"><defs>
<linearGradient id="rbWhite" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#ebebeb"/><stop offset="1" stop-color="#b1b1b1"/></linearGradient>
<linearGradient id="rbBlue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9bbce3"/><stop offset=".55" stop-color="#426992"/><stop offset="1" stop-color="#233b59"/></linearGradient>
<linearGradient id="rbRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#95c5fa"/><stop offset=".5" stop-color="#95c5fa" stop-opacity="0"/><stop offset="1" stop-color="#5a84b7"/></linearGradient>
<radialGradient id="rbVisor" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#2d2d2d"/><stop offset=".6" stop-color="#0b0b0b"/><stop offset="1" stop-color="#050505"/></radialGradient>
<radialGradient id="rbPlanet" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#a6cbf6"/><stop offset="1" stop-color="#345982"/></radialGradient>
<filter id="rbGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs></svg>`;
P.ROBOT_SVG=`<svg class="robot" viewBox="0 0 240 290" aria-hidden="true"><g class="rb-all">
<g class="rb-body">
 <g class="rb-leg rb-leg-left" transform="translate(103 202)"><g class="rb-leg-motion"><g transform="scale(-1 1)"><path d="M-7 7Q-9 12-7 20L-5 23H5L7 20Q9 12 7 7Z" fill="url(#rbWhite)" stroke="#758da8" stroke-width="1.2"/>
<circle cx="0" cy="0" r="8" fill="#182331" stroke="#7895b7" stroke-width="1.5"/>
<circle cx="0" cy="0" r="3" fill="url(#rbBlue)"/>
<circle cx="0" cy="25" r="6.5" fill="#172432" stroke="#819bb8" stroke-width="1.4"/>
<path d="M-5 31Q-7 37-5 43H5Q7 37 5 31Z" fill="url(#rbWhite)" stroke="#758da8" stroke-width="1.2"/>
<path d="M-6 42Q-8 45-8 50L-7 54H12Q15 53 13 49L7 44 4 42Z" fill="url(#rbBlue)" stroke="#607c9e" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M-7 52H13L12 55H-6Z" fill="#26374b"/>
<path d="M0 46l6 1" stroke="#d9f5ff" stroke-width="1.5" stroke-linecap="round"/></g></g></g>
<g class="rb-leg rb-leg-right" transform="translate(137 202)"><g class="rb-leg-motion"><g transform="scale(1 1)"><path d="M-7 7Q-9 12-7 20L-5 23H5L7 20Q9 12 7 7Z" fill="url(#rbWhite)" stroke="#758da8" stroke-width="1.2"/>
<circle cx="0" cy="0" r="8" fill="#182331" stroke="#7895b7" stroke-width="1.5"/>
<circle cx="0" cy="0" r="3" fill="url(#rbBlue)"/>
<circle cx="0" cy="25" r="6.5" fill="#172432" stroke="#819bb8" stroke-width="1.4"/>
<path d="M-5 31Q-7 37-5 43H5Q7 37 5 31Z" fill="url(#rbWhite)" stroke="#758da8" stroke-width="1.2"/>
<path d="M-6 42Q-8 45-8 50L-7 54H12Q15 53 13 49L7 44 4 42Z" fill="url(#rbBlue)" stroke="#607c9e" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M-7 52H13L12 55H-6Z" fill="#26374b"/>
<path d="M0 46l6 1" stroke="#d9f5ff" stroke-width="1.5" stroke-linecap="round"/></g></g></g>
 <path d="M64 168 Q52 190 50 206" stroke="url(#rbWhite)" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M176 168 Q190 188 196 204" stroke="url(#rbWhite)" stroke-width="13" stroke-linecap="round" fill="none"/>
 <circle cx="88" cy="164" r="9" fill="#121212"/><circle cx="152" cy="164" r="9" fill="#121212"/><circle cx="66" cy="184" r="6" fill="#121212"/><circle cx="174" cy="184" r="6" fill="#121212"/>
 <path d="M44 204l-8 8M52 208l-4 11M60 205l2 11" stroke="#121212" stroke-width="4" stroke-linecap="round"/><path d="M200 202l8 8M192 207l5 10M184 204l-1 11" stroke="#121212" stroke-width="4" stroke-linecap="round"/>
 <path d="M90 156Q120 146 150 156L154 200Q120 214 86 200Z" fill="url(#rbBlue)"/><path d="M90 156Q120 146 150 156L148 166Q120 158 92 166Z" fill="url(#rbWhite)" opacity=".9"/>
 <path d="M92 168Q104 162 112 166" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none" stroke-linecap="round"/>
 <circle cx="120" cy="184" r="13" fill="#121212" stroke="currentColor" stroke-opacity=".6"/>
 <circle class="rb-chest" cx="120" cy="184" r="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="4 4" filter="url(#rbGlow)"/>
 <circle cx="120" cy="184" r="6.5" fill="url(#rbPlanet)"/>
</g>
<g class="rb-head">
 <path d="M54 70Q120 -6 186 70" stroke="url(#rbBlue)" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M62 62Q120 6 178 62" stroke="#fff" stroke-opacity=".35" stroke-width="1.6" fill="none"/>
 <rect x="26" y="70" width="22" height="56" rx="11" fill="url(#rbBlue)"/><rect x="192" y="70" width="22" height="56" rx="11" fill="url(#rbBlue)"/>
 <circle cx="37" cy="98" r="7.5" fill="#111111" stroke="currentColor" stroke-width="2.4" filter="url(#rbGlow)"/><circle cx="203" cy="98" r="7.5" fill="#111111" stroke="currentColor" stroke-width="2.4" filter="url(#rbGlow)"/>
 <rect x="42" y="30" width="156" height="118" rx="56" fill="url(#rbWhite)"/>
 <rect x="42" y="30" width="156" height="118" rx="56" fill="none" stroke="url(#rbRim)" stroke-width="2.2"/>
 <ellipse cx="86" cy="50" rx="24" ry="7" fill="#fff" opacity=".55" transform="rotate(-24 86 50)"/>
 <rect x="56" y="52" width="128" height="82" rx="38" fill="url(#rbVisor)" stroke="currentColor" stroke-opacity=".35"/>
 <path d="M72 62Q96 54 120 58" stroke="#fff" stroke-opacity=".18" stroke-width="3" fill="none" stroke-linecap="round"/>
 <g class="rb-eyes"><ellipse class="rb-eye" cx="92" cy="92" rx="15" ry="17" fill="currentColor" fill-opacity=".1" stroke="currentColor" stroke-width="5"/><ellipse class="rb-eye" cx="148" cy="92" rx="15" ry="17" fill="currentColor" fill-opacity=".1" stroke="currentColor" stroke-width="5"/>
  <ellipse class="rb-pup" cx="92" cy="92" rx="4.5" ry="5.5" fill="#5a84b7"/><ellipse class="rb-pup" cx="148" cy="92" rx="4.5" ry="5.5" fill="#5a84b7"/></g>
 <path class="rb-mouth" d="M112 116Q120 123 128 116" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
</g></g></svg>`;
})(window.PLUTO);