// Slabrador, the mascot: every pose as plain SVG markup, so the app, the logo
// and the share image all draw the same dog. Movement lives in globals.css.

const I="#1d1b3a",COAT="#ffd98a",SHADE="#f3bf62",EAR="#c98a2b",CREAM="#fff4e6",P="#5b3fd9",Y="#ffd23f";
const st=(w=5)=>`stroke="${I}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

type Eye = "open" | "shut" | "unsure";
type Mouth = "smile" | "flat" | "closed" | "hold";
type Head = { eye?: Eye; m?: Mouth; perk?: number; held?: string; heldRot?: number };

const BURST="0,-13 2.94,-9.04 7.64,-10.52 7.69,-5.58 12.36,-4.02 9.5,0 12.36,4.02 7.69,5.58 7.64,10.52 2.94,9.04 0,13 -2.94,9.04 -7.64,10.52 -7.69,5.58 -12.36,4.02 -9.5,0 -12.36,-4.02 -7.69,-5.58 -7.64,-10.52 -2.94,-9.04";
const ten=()=>`<path d="M-5.6 -2.4 L-3.2 -4 V4" fill="none" stroke="${P}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="2.8" cy="0" rx="2.7" ry="4" fill="none" stroke="${P}" stroke-width="2.2"/>`;
// Objects are drawn around the middle of their top edge.
const slab=`<rect x="-31" y="0" width="70" height="98" rx="9" fill="${I}"/><rect x="-36" y="-5" width="70" height="98" rx="9" fill="${P}" ${st()}/><rect x="-27" y="19" width="52" height="64" rx="5" fill="#fff" ${st(3.5)}/><path d="M-13 51 l9 9 l17 -19" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
const raw=`<rect x="-31" y="0" width="66" height="92" rx="7" fill="${I}"/><rect x="-36" y="-5" width="66" height="92" rx="7" fill="#fff" ${st()}/><rect x="-28" y="18" width="50" height="34" rx="4" fill="#d9d0fb"/>`;
const rawText=`<path d="M-28 62 h40 M-28 73 h28" stroke="#c9c4d8" stroke-width="5" stroke-linecap="round"/>`;
// Red "no" stamp for the sell-raw card. The running dog carries the plain card: there's no verdict yet.
const RED="#d5341f";
const stamp=`<g transform="translate(13 66) rotate(-9) scale(.5)"><rect x="-25" y="-24" width="50" height="48" rx="7" fill="#fff" stroke="${RED}" stroke-width="5"/><g transform="translate(-17.5 -17) scale(1.44)"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3z" fill="${RED}" stroke="${RED}" stroke-width="1.5" stroke-linejoin="round"/><rect x="18.6" y="2" width="4" height="11" rx="1.2" fill="${RED}"/></g></g>`;
const ears=(perk: number)=>[1,-1].map(s=>`<g transform="scale(${s} 1) rotate(${perk} 30 -30)"><path d="M29 -34 C48 -38 57 -20 55 4 C54 22 42 26 36 12 C32 0 34 -14 26 -26 Z" fill="${EAR}" ${st()}/></g>`).join("");
const skull=`<path d="M0 -46 C27 -46 41 -31 41 -9 C41 4 36 10 34 21 C31 38 17 46 0 46 C-17 46 -31 38 -34 21 C-36 10 -41 4 -41 -9 C-41 -31 -27 -46 0 -46 Z" fill="${COAT}" ${st()}/><path d="M0 -42 C7 -30 7 -12 0 0 C-7 -12 -7 -30 0 -42 Z" fill="${CREAM}" opacity=".75"/>`;
const eyes=(k: Eye)=>k==="shut"?`<path d="M-23 -4 q7 6 14 0 M9 -4 q7 6 14 0" fill="none" ${st(4)}/>`
 :[-16,16].map((x)=>`<ellipse cx="${x}" cy="-6" rx="5" ry="5.8" fill="${I}"/><circle cx="${x+1.8}" cy="-8.2" r="1.7" fill="#fff"/>`).join("")
 +(k==="unsure"?`<path d="M-26 -15 q5 -7 13 -7 M26 -19 q-5 -7 -13 -6" fill="none" ${st(3.5)}/>`:"");
const nose=`<path d="M-11 9 C-11 5 11 5 11 9 C11 17 4 21 0 21 C-4 21 -11 17 -11 9 Z" fill="${I}"/><path d="M-5 10 h5" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/>`;
const mouth=(k: Mouth)=>k==="hold"?`<path d="M-25 27 C-25 14 -13 9 0 9 C13 9 25 14 25 27 C25 36 13 37 0 32 C-13 37 -25 36 -25 27 Z" fill="${CREAM}" ${st(4)}/>${nose}<path d="M0 20 v11" ${st(4)}/>`
 :`<ellipse cx="0" cy="24" rx="24" ry="17" fill="${CREAM}"/>${nose}${k==="smile"?`<path d="M-8 32 Q0 46 8 32 Z" fill="#e8705f" ${st(3)}/>`:""}<path d="M0 20 v9 ${k==="flat"?"M-9 31 q9 2 18 0":"M-13 27 q5 8 13 3 q8 5 13 -3"}" fill="none" ${st(4)}/>`;
const head=({eye="open",m="smile",perk=0,held="",heldRot=0}: Head = {})=>`${skull}${ears(perk)}${eyes(eye)}${held?`<g transform="translate(0 32) rotate(${heldRot})">${held}</g>`:""}${mouth(held?"hold":m)}`;
const collar=`<path d="M-36 -4 Q0 16 36 -4 L41 9 Q0 32 -41 9 Z" fill="${P}" ${st(4)}/>`;
const tag=`<g transform="translate(0 33) scale(1.25)"><polygon points="${BURST}" fill="${Y}" stroke="${I}" stroke-width="3" stroke-linejoin="round"/>${ten()}</g>`;
const sit=({tail="up",tilt=0,showTag=true,...h}: Head & {tail?: "up" | "down"; tilt?: number; showTag?: boolean} = {})=>`<g class="wag"><path d="${tail==="up"?"M146 214 C186 214 194 176 182 146 C178 136 166 141 168 151 C173 178 164 194 140 196 Z":"M146 220 C172 226 194 222 202 208 C207 198 195 193 189 199 C179 208 164 206 142 202 Z"}" fill="${COAT}" ${st()}/></g>
<path d="M70 92 C54 130 44 170 48 226 H152 C156 170 146 130 130 92 Z" fill="${COAT}" ${st()}/>
<path d="M50 226 C32 226 28 196 44 180 C58 168 76 180 76 200 V226 Z M150 226 C168 226 172 196 156 180 C142 168 124 180 124 200 V226 Z" fill="${SHADE}" ${st()}/>
<path d="M78 128 C84 162 92 172 100 172 C108 172 116 162 122 128 Z" fill="${CREAM}"/>
<path d="M72 160 V222 C72 230 96 230 97 222 V178 M128 160 V222 C128 230 104 230 103 222 V178" fill="${COAT}" ${st()}/>
<path d="M80 218 v8 M88 218 v8 M112 218 v8 M120 218 v8" ${st(3)}/>
<g transform="translate(100 112)">${collar}${showTag?tag:""}</g>
<g transform="translate(100 66) rotate(${tilt} 0 40)">${head(h)}</g>`;

// A leg is drawn twice, dark then coat colour, so the outline stays joined at the knee.
const leg=(cls: string,x: number,y: number,w: number,c: string)=>{const pass=(col: string,add: number)=>`<g class="${cls}-u"><path d="M0 0 V34" stroke="${col}" stroke-width="${w+add}"/><g transform="translate(0 34)"><g class="${cls}-l"><path d="M0 0 V30 q0 5 7 5" stroke="${col}" stroke-width="${14+add}"/></g></g></g>`;
 return `<g transform="translate(${x} ${y})" fill="none" stroke-linecap="round" stroke-linejoin="round">${pass(I,10)}${pass(c,0)}</g>`};
const run=`<g class="dust" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".35"><path d="M40 196 h34 M150 196 h22 M250 196 h38 M360 196 h34 M470 196 h22 M570 196 h38"/></g>
<ellipse class="shadow" cx="150" cy="190" rx="86" ry="6" fill="${I}" opacity=".16"/>
<g class="bob">
<g transform="translate(74 84)"><g class="tail"><path d="M4 4 C-18 0 -30 -18 -50 -22" fill="none" ${st(24)}/><path d="M4 4 C-18 0 -30 -18 -50 -22" fill="none" stroke="${COAT}" stroke-width="14" stroke-linecap="round"/></g></g>
${leg("hf",96,100,20,SHADE)}${leg("ff",196,104,16,SHADE)}
<path d="M78 72 C104 60 146 72 184 52 C210 56 220 88 208 114 C196 136 168 134 148 126 C130 118 114 114 98 118 C74 122 58 108 60 90 C61 80 68 76 78 72 Z" fill="${COAT}" ${st()}/>
${leg("hn",86,98,24,COAT)}${leg("fn",186,104,18,COAT)}
<circle cx="87" cy="94" r="18.500" fill="${COAT}"/><circle cx="186" cy="100" r="16" fill="${COAT}"/>
<g class="nod"><path d="M176 58 Q188 84 210 94 L220 82 Q202 70 193 46 Z" fill="${P}" ${st(4)}/>
<g transform="translate(264 78)"><g class="card"><g transform="scale(.62)">${raw}${rawText}</g></g></g>
<path d="M186 52 C184 26 204 10 226 14 C242 17 250 30 256 40 C268 44 282 46 285 56 C287 70 270 78 252 78 C232 82 218 88 206 80 C194 74 187 64 186 52 Z" fill="${COAT}" ${st()}/>
<path d="M246 61 C258 67 272 65 284 60" fill="none" ${st(4)}/><path d="M271 45 C280 41 290 46 289 53 C287 60 275 58 271 52 Z" fill="${I}"/>
<ellipse cx="236" cy="38" rx="4.600" ry="5.400" fill="${I}"/><circle cx="237.600" cy="36" r="1.600" fill="#fff"/>
<g transform="translate(212 24)"><g class="ear"><path d="M0 -4 C-20 -8 -38 6 -48 24 C-54 36 -42 46 -30 38 C-16 30 -4 22 4 8 Z" fill="${EAR}" ${st()}/></g></g></g>
</g>`;
const paw=(x: number)=>`<path d="M${x-17} 160 C${x-17} 144 ${x+17} 144 ${x+17} 160 C${x+17} 171 ${x-17} 171 ${x-17} 160 Z" fill="${COAT}" ${st()}/><path d="M${x-5} 161 v6 M${x+5} 161 v6" ${st(3)}/>`;
const z=(x: number,y: number,s: number,c: string)=>`<g class="${c}"><path transform="translate(${x} ${y}) scale(${s})" d="M0 0 h16 l-16 18 h16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const sleep=`<ellipse cx="142" cy="170" rx="116" ry="7" fill="${I}" opacity=".12"/>
<g class="breath">
<path d="M58 166 C48 120 74 76 130 70 C190 64 238 92 240 134 C241 156 230 167 210 167 Z" fill="${COAT}" ${st()}/>
<path d="M160 146 C154 118 178 98 204 106" fill="none" ${st()}/></g>
<path d="M233 140 C250 160 236 172 204 168" fill="none" ${st(25)}/><path d="M233 140 C250 160 236 172 204 168" fill="none" stroke="${COAT}" stroke-width="15" stroke-linecap="round"/>
<path d="M196 148 H164 C146 148 146 169 164 169 H200 C212 169 212 148 196 148 Z" fill="${COAT}" ${st()}/><path d="M158 157 v6 M167 157 v6" ${st(3)}/>
${paw(58)}${paw(100)}
<g class="rest"><g transform="translate(79 106)">${head({eye:"shut",m:"closed",perk:-6})}</g></g>
${z(134,40,.8,"z1")}${z(156,20,1,"z2")}${z(184,-2,1.250,"z3")}
`;

/** grade = carrying a slab, raw = carrying the bare card, unsure = too few sales. */
export type DogPose = "grade" | "raw" | "unsure" | "run" | "sleep";

export const DOG_POSES: Record<DogPose, { viewBox: string; art: string }> = {
  grade: { viewBox: "20 10 200 224", art: sit({ held: slab, heldRot: -5, showTag: false }) },
  raw: { viewBox: "20 10 200 224", art: sit({ held: raw + rawText + stamp, heldRot: 5, tail: "down", showTag: false }) },
  unsure: { viewBox: "20 10 200 224", art: sit({ eye: "unsure", m: "flat", tilt: 13, tail: "down" }) },
  run: { viewBox: "0 0 320 205", art: run },
  sleep: { viewBox: "0 -14 270 200", art: sleep },
};

/** The pose that matches a verdict: the amount is the average gain from grading, or null when there is no call. */
export function verdictPose(amount: number | null): DogPose {
  if (amount == null) return "unsure";
  return amount > 0 ? "grade" : "raw";
}

/** His face for the logo: thicker lines and fewer details, so it still reads at 16px. */
export const LOGO_FACE = `<g transform="translate(28 40) scale(.27)">
${[1,-1].map((s)=>`<g transform="scale(${s} 1)"><path d="M29 -34 C48 -38 57 -20 55 4 C54 22 42 26 36 12 C32 0 34 -14 26 -26 Z" fill="${EAR}" ${st(8)}/></g>`).join("")}
<path d="M0 -46 C27 -46 41 -31 41 -9 C41 4 36 10 34 21 C31 38 17 46 0 46 C-17 46 -31 38 -34 21 C-36 10 -41 4 -41 -9 C-41 -31 -27 -46 0 -46 Z" fill="${COAT}" ${st(8)}/>
<ellipse cx="0" cy="24" rx="24" ry="17" fill="${CREAM}"/><circle cx="-17" cy="-7" r="6.500" fill="${I}"/><circle cx="17" cy="-7" r="6.500" fill="${I}"/>
<path d="M-13 8 C-13 3 13 3 13 8 C13 17 5 22 0 22 C-5 22 -13 17 -13 8 Z" fill="${I}"/><path d="M0 20 v9 M-13 27 q5 8 13 3 q8 5 13 -3" fill="none" ${st(5)}/></g>`;
