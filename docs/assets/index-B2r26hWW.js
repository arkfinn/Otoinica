(function(){const o=document.createElement("link").relList;if(o&&o.supports&&o.supports("modulepreload"))return;for(const r of document.querySelectorAll('link[rel="modulepreload"]'))n(r);new MutationObserver(r=>{for(const i of r)if(i.type==="childList")for(const a of i.addedNodes)a.tagName==="LINK"&&a.rel==="modulepreload"&&n(a)}).observe(document,{childList:!0,subtree:!0});function t(r){const i={};return r.integrity&&(i.integrity=r.integrity),r.referrerPolicy&&(i.referrerPolicy=r.referrerPolicy),r.crossOrigin==="use-credentials"?i.credentials="include":r.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function n(r){if(r.ep)return;r.ep=!0;const i=t(r);fetch(r.href,i)}})();const At="v1.0.0",De={L:"ライト",G:"ブライト",F:"ディープ",B:"バランス",M:"リッチ"},Ye={1:"クリア",2:"パワフル",3:"エアリー",4:"個性派"};function se(e){const o=e.charAt(0),t=e.charAt(1),n=De[o],r=Ye[t];return n&&r?`${n}・${r}`:e}const He=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"],pt=["#0ea5e9","#f43f5e","#10b981","#f59e0b","#8b5cf6","#ec4899"];function N(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}function Ge(e,o){const t=Array.from(e);return t.length<=o?e:`${t.slice(0,o-1).join("")}…`}function W(e,o,t){return Math.min(t,Math.max(o,e))}function jt(e){if(!Number.isFinite(e)||e<=0)return"-";const o=Math.round(e),t=(o%12+12)%12,n=Math.floor(o/12)-1;return`${He[t]}${n}`}function Ze(e,o,t){const n=[];return e.pitchBand>=.45?n.push("軽やかで抜けの良い声質"):e.pitchBand<=-.3?n.push("深みと厚みのあるリッチな声質"):n.push("軽さと深みの扱いやすいバランス"),e.texture<=-.25?n.push("息成分多め（g/BRE調整と相性良）"):e.texture>=.35&&n.push("しっかりした芯（力強いフレーズ向け）"),e.clarity>=.35?n.push("澄んだクリアな音色"):e.clarity<=-.25&&n.push("ハスキーで味のある質感"),o.power>=.72?n.push("ハリと芯のある声質"):o.quirk>=.65&&n.push("個性が立ちやすい表現特化型"),`${se(t.primary)}（${t.primary}） / ${n.slice(0,2).join("・")}。`}function mt(e,o,t,n){return n.map((r,i)=>{const a=-Math.PI/2+i*2*Math.PI/n.length,l=t*W(r,.04,1);return`${(e+l*Math.cos(a)).toFixed(1)},${(o+l*Math.sin(a)).toFixed(1)}`}).join(" ")}function Ft(e){return[e.power,e.highRangeFit,e.expressionSpan,e.lowRangeFit,e.quirk]}function je(e){if(e.length===0)return{minMidi:55,maxMidi:74};let o=1/0,t=-1/0;for(const n of e)n.minMidi<o&&(o=n.minMidi),n.maxMidi>t&&(t=n.maxMidi);return{minMidi:Number.isFinite(o)?o:55,maxMidi:Number.isFinite(t)?t:74}}function Vt(e,o,t){if(o)return t;const n=pt[e%pt.length];return n.toLowerCase()===t.toLowerCase()?pt[(e+1)%pt.length]:n}function Ve(e){if(e.length<2)return"";let o=e[0];for(let t=1;t<e.length;t++){const n=e[t];let r=0;for(;r<o.length&&r<n.length&&o[r]===n[r];)r+=1;if(o=o.slice(0,r),!o)break}return o}function Xe(e,o,t){let n=e.trim();const r=o.split(/[\s\-_（(]|CVVC|VCV|CV/i)[0]?.trim(),i=[o,t,r].filter(a=>!!(a&&a.length>=2));i.sort((a,l)=>l.length-a.length);for(const a of i)if(n.startsWith(a)&&n.length>a.length){const l=n.slice(a.length).replace(/^[\s\-_・]+/,"");if(l.length>0){n=l;break}}return n=n.replace(/[\s\-_]*ver\.?\s*\d+(\.\d+)?$/i,"").trim(),n=n.replace(/^[\s\-_・]+|[\s\-_・]+$/g,""),Ge(n||e,12)}function Qe(e){const{output:o,palette:t,selectedEmotionName:n,showOverlay:r,cropImage:i=!0,imageZoom:a=1,imageOffsetY:l=.08,displayBipolar:c,displayRadar:u,baseBipolar:m,baseRadar:f,classification:d,standeeDataUrl:g,standeeMeta:b}=e,$=1200,M=675,y=je(o.emotions),p=o.emotions.find(h=>h.name===n),k=p?p.minMidi:y.minMidi,I=p?p.maxMidi:y.maxMidi,w=Math.max(0,I-k)<4,U=(k+I)/2,C=w?5:3,xt=w?U-C:k-C,Ut=w?U+C:I+C,ye=`${jt(xt)} – ${jt(Ut)}`,_t=!!g,K=b?.width??1,j=b?.height??1,bt=j>0?K/j:1,R=_t&&Math.max(K,j)>=200&&bt<=1.25,at=_t&&!R,J=100,tt=at?bt>1.25?Math.min(144,Math.round(J*bt)):J:0,lt=56,wt=33,zt=at?lt+tt+20:64,Ct=o.singerName||"Unnamed Singer",Wt=Ct.length,$e=Wt>24?26:Wt>16?32:at&&tt>110?38:42,xe=i?"xMidYMid slice":"xMidYMid meet",be=at?`
          <defs>
            <clipPath id="headerIconClip">
              <rect x="${lt}" y="${wt}" width="${tt}" height="${J}" rx="14" />
            </clipPath>
          </defs>
          <rect x="${lt}" y="${wt}" width="${tt}" height="${J}" rx="14" fill="${t.bgColor}" stroke="${t.secondaryColor}" stroke-opacity="0.72" stroke-width="1.8" />
          <image href="${g}" x="${lt}" y="${wt}" width="${tt}" height="${J}" preserveAspectRatio="${xe}" clip-path="url(#headerIconClip)" />
        `:"",Y=R?196:308,H=R?344:352,_=R?100:134,Dt=["ハリ","澄み","キレ","安定","個性"],we=[.25,.5,.75,1].map(h=>`<polygon points="${mt(Y,H,_,[h,h,h,h,h])}" fill="none" stroke="${t.borderColor}" stroke-width="${h===1?1.5:1}" />`).join(""),Ce=Dt.map((h,v)=>{const x=-Math.PI/2+v*2*Math.PI/Dt.length,F=Y+_*Math.cos(x),B=H+_*Math.sin(x),q=R?_+24:_+28,V=Y+q*Math.cos(x),X=H+(q-4)*Math.sin(x)+5,Z=Math.abs(Math.cos(x))<.25?"middle":Math.cos(x)>0?"start":"end";return`
        <line x1="${Y}" y1="${H}" x2="${F.toFixed(1)}" y2="${B.toFixed(1)}" stroke="${t.borderColor}" stroke-width="1" />
        <text x="${V.toFixed(1)}" y="${X.toFixed(1)}" text-anchor="${Z}" fill="${t.mutedInkColor}" font-size="${R?14.5:16}" font-weight="700">${h}</text>
      `}).join(""),et=o.emotions.length>=2,vt=[],Yt=[];if(et){const h=Ve(o.emotions.map(v=>v.name.trim()));o.emotions.forEach((v,x)=>{const F=!!(p&&v.name===p.name),B=Vt(x,F,t.accentColor),q=mt(Y,H,_,Ft(F?u:v.radar));F||vt.push(`<polygon points="${q}" fill="${B}" fill-opacity="0.13" stroke="${B}" stroke-width="1.8" stroke-opacity="0.78" />`),Yt.push({label:Xe(v.name,Ct,h),color:B,bold:F||!p})})}else{const h=mt(Y,H,_,Ft(f));vt.push(`<polygon points="${h}" fill="${t.mutedInkColor}" fill-opacity="0.12" stroke="${t.mutedInkColor}" stroke-width="1.6" stroke-dasharray="5 4" />`)}const ve=mt(Y,H,_,Ft(u)),ke=p?2.8:et&&r?2.4:2.6,Se=!p&&et&&r?'stroke-dasharray="6 3"':"",Me=!p&&et&&r?.16:.28,kt=R?56:68,Ie=R?342:560;let ot=kt,Ht=R?518:534;const Le=Yt.slice(0,6).map(h=>{const v=24+h.label.length*12;ot+v>Ie&&ot>kt&&(ot=kt,Ht+=22);const x=ot,F=Ht;return ot+=v,`
        <g>
          <circle cx="${x+5}" cy="${F-4}" r="4.5" fill="${h.color}" />
          <text x="${x+14}" y="${F}" fill="${h.bold?t.inkColor:t.mutedInkColor}" font-size="13" font-weight="${h.bold?700:600}">${N(h.label)}</text>
        </g>
      `}).join(""),Fe=R?(()=>{const B=W(a,1,2.2),q=W(l,0,1);let V=358,X=158,Z=282,it=414,ut="xMidYMid meet";if(i&&K>0&&j>0){const ht=Math.max(282/K,414/j)*B;Z=K*ht,it=j*ht,V=358+(282-Z)/2,X=158+(414-it)*q,ut="none"}return`
          <defs>
            <clipPath id="portraitClip">
              <rect x="358" y="158" width="282" height="414" rx="16" />
            </clipPath>
          </defs>
          <rect x="358" y="158" width="282" height="414" rx="16" fill="${t.bgColor}" stroke="${t.secondaryColor}" stroke-opacity="0.58" stroke-width="1.6" />
          <g clip-path="url(#portraitClip)">
            <image href="${g}" x="${V.toFixed(1)}" y="${X.toFixed(1)}" width="${Z.toFixed(1)}" height="${it.toFixed(1)}" preserveAspectRatio="${ut}" />
          </g>
          <rect x="378" y="569" width="242" height="3" rx="1.5" fill="${t.tertiaryColor}" />
        `})():"",Pe=[{key:"pitchBand",left:"リッチ / 深み",right:"ライト / 軽やか",title:"声の響き"},{key:"texture",left:"エアリー / 息",right:"ソリッド / 芯",title:"息 / 芯"},{key:"clarity",left:"ハスキー / ざらつき",right:"クリア / 澄み",title:"クリア度"},{key:"brightness",left:"ダーク",right:"ブライト",title:"明暗"},{key:"attack",left:"なめらか",right:"はきはき / 鋭い",title:"アタック"}],L=R?668:630,A=R?472:490,G=L+A/2,Re=212,Ee=62,Ae=Pe.map((h,v)=>{const x=Re+v*Ee,F=W(c[h.key],-1,1),B=W(m[h.key],-1,1),q=G+F*(A/2),V=G+B*(A/2),X=Math.min(G,q),Z=Math.abs(q-G),it=`${F>=0?"+":""}${F.toFixed(2)}`,ut=et?o.emotions.map((Lt,ht)=>{if(p&&Lt.name===p.name)return"";const _e=W(Lt.bipolar[h.key],-1,1),ze=G+_e*(A/2),We=Vt(ht,!1,t.accentColor);return`<circle cx="${ze.toFixed(1)}" cy="${x+7}" r="4.5" fill="${We}" fill-opacity="0.88" stroke="${t.surfaceColor}" stroke-width="1.2" />`}).join(""):`<circle cx="${V.toFixed(1)}" cy="${x+7}" r="5.5" fill="${t.surfaceColor}" stroke="${t.mutedInkColor}" stroke-width="2" />`;return`
        <g>
          <text x="${L}" y="${x-10}" fill="${t.inkColor}" font-size="16" font-weight="700">${h.title}</text>
          <text x="${L+A}" y="${x-10}" text-anchor="end" fill="${t.accentColor}" font-size="14.5" font-weight="700">${it}</text>
          <rect x="${L}" y="${x}" width="${A}" height="12" rx="6" fill="${t.bgColor}" stroke="${t.borderColor}" stroke-width="1" />
          <rect x="${X.toFixed(1)}" y="${x+1}" width="${Math.max(0,Z).toFixed(1)}" height="10" rx="5" fill="${t.accentColor}" fill-opacity="0.86" />
          <line x1="${G}" y1="${x-4}" x2="${G}" y2="${x+16}" stroke="${t.mutedInkColor}" stroke-width="1.5" stroke-opacity="0.7" />
          ${ut}
          <circle cx="${q.toFixed(1)}" cy="${x+6}" r="7.5" fill="${t.accentColor}" stroke="${t.surfaceColor}" stroke-width="2.2" />
          <text x="${L}" y="${x+27}" fill="${t.mutedInkColor}" font-size="13">${h.left}</text>
          <text x="${L+A}" y="${x+27}" text-anchor="end" fill="${t.mutedInkColor}" font-size="13">${h.right}</text>
        </g>
      `}).join(""),z=532,St=48,Gt=84,nt=h=>L+(W(h,St,Gt)-St)/(Gt-St)*A,ct=nt(k),Mt=nt(I),Zt=nt(xt),qe=nt(Ut),dt=Math.max(w?20:12,Mt-ct),Oe=Mt-ct<dt?W((ct+Mt)/2-dt/2,L,L+A-dt):ct,Be=`<rect x="${Zt.toFixed(1)}" y="${z+2}" width="${Math.max(24,qe-Zt).toFixed(1)}" height="14" rx="7" fill="${t.secondaryAccentColor}" fill-opacity="0.2" stroke="${t.secondaryAccentColor}" stroke-opacity="0.68" stroke-width="1.2" stroke-dasharray="4 3" />`,Ne=[{midi:48,label:"C3"},{midi:60,label:"C4"},{midi:72,label:"C5"},{midi:84,label:"C6"}].map(h=>{const v=nt(h.midi);return`
        <line x1="${v.toFixed(1)}" y1="${z-2}" x2="${v.toFixed(1)}" y2="${z+20}" stroke="${t.borderColor}" stroke-width="1" />
        <text x="${v.toFixed(1)}" y="${z+40}" text-anchor="middle" fill="${t.mutedInkColor}" font-size="14" font-weight="600">${h.label}</text>
      `}).join(""),rt=o.summary,Te=rt?`WAV ${rt.totalWavCount} 件 · DSP抜粋 ${rt.sampledWavCount} 件 · .frq ${rt.totalFrqCount} 件 · oto ${rt.totalOtoEntries} 件`:"静的・抜粋解析による参考値",Ue=e.memoText??Ze(c,u,d),It=p?`表情: ${N(p.name)}`:"";return`
<svg xmlns="http://www.w3.org/2000/svg" width="${$}" height="${M}" viewBox="0 0 ${$} ${M}" style="font-family: 'Segoe UI', 'Hiragino Sans', 'Yu Gothic UI', sans-serif;">
  <defs>
    <clipPath id="brandBarClip">
      <rect x="24" y="24" width="12" height="${M-48}" rx="6" />
    </clipPath>
  </defs>

  <!-- ベース（70%） -->
  <rect width="${$}" height="${M}" fill="${t.bgColor}" />
  <rect x="24" y="24" width="${$-48}" height="${M-48}" rx="24" fill="${t.surfaceColor}" stroke="${t.borderColor}" stroke-width="1.5" />

  <!-- 左端カラーバー: 1位（メイン）/ 2位（サブ）/ 3位（差し色）の比率配分 -->
  <g clip-path="url(#brandBarClip)">
    <rect x="24" y="24" width="12" height="440" fill="${t.primaryColor}" />
    <rect x="24" y="464" width="12" height="147" fill="${t.secondaryColor}" />
    <rect x="24" y="611" width="12" height="40" fill="${t.tertiaryColor}" />
  </g>

  <!-- ヘッダー -->
  <g>
    ${be}
    <text x="${zt}" y="${It?84:94}" fill="${t.inkColor}" font-size="${$e}" font-weight="800" letter-spacing="-0.02em">${N(Ct)}</text>
    ${It?`<text x="${zt}" y="112" fill="${t.mutedInkColor}" font-size="13.5" font-weight="600">${It}</text>`:""}

    <!-- Primary / Secondary バッジ（1位: メイン） -->
    <rect x="708" y="52" width="236" height="62" rx="14" fill="${t.accentColor}" fill-opacity="0.14" stroke="${t.accentColor}" stroke-width="1.5" />
    <text x="726" y="74" fill="${t.mutedInkColor}" font-size="12.5" font-weight="700">${N(d.primary)} / ${N(d.secondary)} · CONF ${Math.round(d.confidence*100)}%</text>
    <text x="726" y="102" fill="${t.accentColor}" font-size="21.5" font-weight="800">${N(se(d.primary))}</text>

    <!-- 推奨音域バッジ（2位: サブ） -->
    <rect x="958" y="52" width="166" height="62" rx="14" fill="${t.secondaryAccentColor}" fill-opacity="0.12" stroke="${t.secondaryAccentColor}" stroke-opacity="0.65" stroke-width="1.4" />
    <text x="974" y="75" fill="${t.mutedInkColor}" font-size="12" font-weight="700">${w?"RANGE · 単音階目安":"RANGE · 実用目安"}</text>
    <text x="974" y="102" fill="${t.inkColor}" font-size="22" font-weight="800">${N(ye)}</text>

    <!-- 抽出カラーチップ 3個（1位 / 2位 / 3位） -->
    <circle cx="1142" cy="64" r="9" fill="${t.primaryColor}" stroke="${t.borderColor}" stroke-width="1"><title>1位 メインカラー: ${t.primaryColor}</title></circle>
    <circle cx="1142" cy="84" r="9" fill="${t.secondaryColor}" stroke="${t.borderColor}" stroke-width="1"><title>2位 サブカラー: ${t.secondaryColor}</title></circle>
    <circle cx="1142" cy="104" r="9" fill="${t.tertiaryColor}" stroke="${t.borderColor}" stroke-width="1"><title>3位 差し色: ${t.tertiaryColor}</title></circle>

    <!-- ヘッダー下仕切り線（2位: サブ） -->
    <rect x="60" y="141" width="1088" height="2" rx="1" fill="${t.secondaryAccentColor}" fill-opacity="0.45" />
  </g>

  <!-- 左カラム: 5軸レーダー（1位: メイン）+ 縦長/高解像度サムネイルがある場合ポートレート枠 -->
  <g>
    <rect x="64" y="160" width="4" height="18" rx="2" fill="${t.primaryColor}" />
    <text x="76" y="176" fill="${t.inkColor}" font-size="18" font-weight="700">キャラクター特性</text>
    ${we}
    ${Ce}
    ${vt.join("")}
    <polygon points="${ve}" fill="${t.accentColor}" fill-opacity="${Me}" stroke="${t.accentColor}" stroke-width="${ke}" ${Se} />
    ${Le}
    ${Fe}
  </g>

  <!-- 右カラム: バイポーラバー 4本（1位: メイン）+ 音域レンジ（2位: サブ） -->
  <g>
    <rect x="${L}" y="160" width="4" height="18" rx="2" fill="${t.primaryColor}" />
    <text x="${L+12}" y="176" fill="${t.inkColor}" font-size="18" font-weight="700">声質プロファイル</text>
    ${Ae}

    <rect x="${L}" y="${z-28}" width="4" height="16" rx="2" fill="${t.secondaryAccentColor}" />
    <text x="${L+12}" y="${z-14}" fill="${t.inkColor}" font-size="17" font-weight="700">音域レンジ（C3 – C6） <tspan font-size="12.5" font-weight="600" fill="${t.mutedInkColor}">破線: 実用目安 (±${C}半音)</tspan></text>
    <rect x="${L}" y="${z}" width="${A}" height="18" rx="9" fill="${t.bgColor}" stroke="${t.borderColor}" stroke-width="1" />
    ${Be}
    <rect x="${Oe.toFixed(1)}" y="${z+2}" width="${dt.toFixed(1)}" height="14" rx="7" fill="${t.secondaryAccentColor}" fill-opacity="0.92" />
    ${Ne}
  </g>

  <!-- フッター -->
  <g>
    <line x1="60" y1="586" x2="1148" y2="586" stroke="${t.borderColor}" stroke-width="1" />
    <text x="64" y="616" fill="${t.inkColor}" font-size="15.5" font-weight="600">${N(Ue)}</text>
    <text x="64" y="639" fill="${t.mutedInkColor}" font-size="13">${N(Te)}</text>
    <circle cx="998" cy="622" r="3.5" fill="${t.tertiaryColor}" />
    <text x="1146" y="627" text-anchor="end" fill="${t.mutedInkColor}" font-size="13.5" font-weight="800" letter-spacing="0.06em">OTOINICA ${At}</text>
  </g>
</svg>`.trim()}async function Ke(e,o){const t=new Blob([e],{type:"image/svg+xml;charset=utf-8"}),n=URL.createObjectURL(t);try{const r=new Image;r.decoding="sync",await new Promise((u,m)=>{r.onload=()=>u(),r.onerror=()=>m(new Error("SVGの画像変換に失敗しました")),r.src=n});const i=document.createElement("canvas");i.width=1200,i.height=675;const a=i.getContext("2d");if(!a)throw new Error("Canvas 2D コンテキストを取得できませんでした");a.drawImage(r,0,0,1200,675);const l=i.toDataURL("image/png"),c=document.createElement("a");c.href=l,c.download=o,document.body.appendChild(c),c.click(),document.body.removeChild(c)}finally{URL.revokeObjectURL(n)}}function S(e,o,t){return Math.min(t,Math.max(o,e))}function P({r:e,g:o,b:t}){const n=r=>S(Math.round(r),0,255).toString(16).padStart(2,"0");return`#${n(e)}${n(o)}${n(t)}`}function st(e){const o=e.replace("#",""),t=parseInt(o,16);return{r:t>>16&255,g:t>>8&255,b:t&255}}function yt({r:e,g:o,b:t}){const n=e/255,r=o/255,i=t/255,a=Math.max(n,r,i),l=Math.min(n,r,i),c=(a+l)/2;let u=0,m=0;if(a!==l){const f=a-l;switch(m=c>.5?f/(2-a-l):f/(a+l),a){case n:u=(r-i)/f+(r<i?6:0);break;case r:u=(i-n)/f+2;break;default:u=(n-r)/f+4;break}u*=60}return{h:u,s:m,l:c}}function E({h:e,s:o,l:t}){const n=(e%360+360)%360/360;if(o===0){const l=t*255;return{r:l,g:l,b:l}}const r=t<.5?t*(1+o):t+o-t*o,i=2*t-r,a=l=>{let c=l;return c<0&&(c+=1),c>1&&(c-=1),c<1/6?i+(r-i)*6*c:c<1/2?r:c<2/3?i+(r-i)*(2/3-c)*6:i};return{r:a(n+1/3)*255,g:a(n)*255,b:a(n-1/3)*255}}function Xt({r:e,g:o,b:t}){const n=r=>{const i=r/255;return i<=.03928?i/12.92:Math.pow((i+.055)/1.055,2.4)};return .2126*n(e)+.7152*n(o)+.0722*n(t)}function ae(e,o){const t=Xt(st(e)),n=Xt(st(o)),r=Math.max(t,n),i=Math.min(t,n);return(r+.05)/(i+.05)}function Qt(e,o){const t=o?["#111827","#0b0f19","#000000"]:["#f8fafc","#f1f5f9","#ffffff"];for(const n of t)if(ae(e,n)>=4.5)return n;return o?"#000000":"#ffffff"}const Je={L:"#5b8def",G:"#3db4a4",F:"#7b6fe0",B:"#e28a58",M:"#5d6f89"};function to(e,o){const t=Math.abs(e-o)%360;return t>180?360-t:t}function qt(e){const o=yt(st(e)),t=P(E({h:(o.h+36)%360,s:S(o.s*.85,.35,.78),l:S(o.l+.08,.35,.68)})),n=P(E({h:(o.h+195)%360,s:S(o.s*.9,.45,.85),l:S(o.l,.42,.62)}));return{primary:e,secondary:t,tertiary:n}}function gt(e,o,t,n=3.6){const r=yt(st(e));let i=S(r.s,.38,.85),a=t==="dark"?S(r.l,.56,.78):S(r.l,.28,.52),l=P(E({h:r.h,s:i,l:a}));for(let c=0;c<12;c++){if(ae(o,l)>=n)return l;a=t==="dark"?S(a+.04,.1,.92):S(a-.04,.12,.9),i=S(i+.02,.38,.9),l=P(E({h:r.h,s:i,l:a}))}return l}function le(e,o){const t=e.primary,n=yt(st(t));if(o==="dark"){const f=P(E({h:n.h,s:S(n.s*.28,.1,.26),l:.12})),d=P(E({h:n.h,s:S(n.s*.25,.08,.22),l:.17})),g=P(E({h:n.h,s:S(n.s*.22,.08,.2),l:.27})),b=gt(t,d,o,3.8),$=gt(e.secondary,d,o,3.2),M=Qt(f,!1),y=P(E({h:n.h,s:.14,l:.72}));return{primaryColor:t,secondaryColor:e.secondary,tertiaryColor:e.tertiary,accentColor:b,secondaryAccentColor:$,bgColor:f,inkColor:M,mutedInkColor:y,surfaceColor:d,borderColor:g}}const r=P(E({h:n.h,s:S(n.s*.35,.08,.28),l:.96})),i=P(E({h:n.h,s:S(n.s*.2,.04,.16),l:.99})),a=P(E({h:n.h,s:S(n.s*.24,.08,.2),l:.85})),l=gt(t,i,o,3.8),c=gt(e.secondary,i,o,3.2),u=Qt(r,!0),m=P(E({h:n.h,s:.15,l:.38}));return{primaryColor:t,secondaryColor:e.secondary,tertiaryColor:e.tertiary,accentColor:l,secondaryAccentColor:c,bgColor:r,inkColor:u,mutedInkColor:m,surfaceColor:i,borderColor:a}}function ce(e,o){return le(qt(e),o)}function eo(e,o){const t=Je[e]??"#5b8def";return ce(t,o)}function oo(e){const o=qt("#5b8def"),t=64,n=document.createElement("canvas");n.width=t,n.height=t;const r=n.getContext("2d");if(!r)return o;r.clearRect(0,0,t,t),r.drawImage(e,0,0,t,t);const{data:i}=r.getImageData(0,0,t,t),a=24,l=Array.from({length:a},(d,g)=>({idx:g,weight:0,count:0,rSum:0,gSum:0,bSum:0}));for(let d=0;d<i.length;d+=4){const g=i[d],b=i[d+1],$=i[d+2];if(i[d+3]<128)continue;const y=yt({r:g,g:b,b:$});if(y.l>.92||y.l<.03||y.s<.16||y.l<.08&&y.s<.22)continue;const p=y.h>=8&&y.h<=52&&y.l>=.58&&g>b&&b>$,k=.75+y.s*1.25,I=y.l>.85||y.l<.06?.55:1,D=p?.1:1,w=k*I*D,U=Math.floor(y.h/(360/a))%a,C=l[U];C.weight+=w,C.count+=1,C.rSum+=g*w,C.gSum+=b*w,C.bSum+=$*w}const c=l.map((d,g)=>{const b=l[(g-1+a)%a],$=l[(g+1)%a],M=d.weight+b.weight*.45+$.weight*.45,y=d.weight>=b.weight&&d.weight>=$.weight,p=d.weight,k=p>0?d.rSum/p:0,I=p>0?d.gSum/p:0,D=p>0?d.bSum/p:0,w=P({r:k,g:I,b:D}),U=(g+.5)*(360/a);return{idx:g,hue:U,weight:M,rawWeight:d.weight,isPeak:y,hex:w}});c.sort((d,g)=>d.isPeak!==g.isPeak?d.isPeak?-1:1:g.weight-d.weight);const u=[],m=(d,g)=>{for(const b of c){if(u.length>=3)break;b.rawWeight<=0||b.weight<g||u.some($=>to($.hue,b.hue)<d)||u.push(b)}};if(m(38,.5),u.length<3&&m(22,.5),u.length===0)return o;const f=qt(u[0].hex);return{primary:u[0].hex,secondary:u[1]?.hex??f.secondary,tertiary:u[2]?.hex??f.tertiary}}const no=[{hex:"#3d7a8a",label:"ティールブルー"},{hex:"#5b8def",label:"スカイブルー"},{hex:"#7b6fe0",label:"ラベンダー"},{hex:"#d96b83",label:"ローズピンク"},{hex:"#e28a58",label:"コーラルオレンジ"},{hex:"#3fa37c",label:"ミントグリーン"}],ro={singerName:"サンプル音源",emotions:[{name:"通常",minMidi:55,maxMidi:76,medianHz:330,entryCount:120,bipolar:{pitchBand:.18,texture:.25,clarity:.42,brightness:.15,attack:.12},radar:{power:.56,quirk:.34,highRangeFit:.68,lowRangeFit:.55,expressionSpan:.62},recommendedRange:"G3 – E5"},{name:"強",minMidi:58,maxMidi:79,medianHz:392,entryCount:96,bipolar:{pitchBand:.38,texture:.48,clarity:.35,brightness:.42,attack:.46},radar:{power:.84,quirk:.42,highRangeFit:.81,lowRangeFit:.42,expressionSpan:.62},recommendedRange:"A#3 – G5"},{name:"ウィスパー",minMidi:53,maxMidi:72,medianHz:294,entryCount:84,bipolar:{pitchBand:.02,texture:-.62,clarity:.52,brightness:-.24,attack:-.45},radar:{power:.3,quirk:.48,highRangeFit:.54,lowRangeFit:.66,expressionSpan:.62},recommendedRange:"F3 – C5"}],classification:{primary:"G1",secondary:"B1",confidence:.72},anomalies:[],warnings:["現在はサンプル表示中です。右上の「1. 音源をよみこむ」からフォルダや ZIP を選ぶと、あなたの音源でカードを作れます。"],summary:{totalWavCount:0,sampledWavCount:0,totalFrqCount:0,totalOtoEntries:0,encodingFallbacks:[]}};function io(e,o){const t=[["L",.72,.45,.25],["G",.35,.3,.2],["F",-.05,-.15,.05],["B",.15,.05,0],["M",-.45,-.25,.1]],n=(m,f,d)=>Math.min(d,Math.max(f,m)),r=[];for(const[m,f,d,g]of t){const b=[{s:1,tex:n(g+.3,-1,1),bri:d,pwr:.55,qrk:.28},{s:2,tex:n(g+.4,-1,1),bri:n(d+.15,-1,1),pwr:.85,qrk:.35},{s:3,tex:-.45,bri:n(d-.15,-1,1),pwr:.28,qrk:.32},{s:4,tex:g,bri:d,pwr:.58,qrk:.78}];for(const $ of b){const M=(e.pitchBand-f)*1.45,y=(e.texture-$.tex)*.95,p=(e.brightness-$.bri)*.85,k=(o.power-$.pwr)*1.25,I=(o.quirk-$.qrk)*1.35;r.push({dist:Math.sqrt(M*M+y*y+p*p+k*k+I*I),code:`${m}${$.s}`})}}r.sort((m,f)=>m.dist-f.dist);const i=r[0].dist,a=r[1].dist,l=n((a-i)/(i+a+1e-6),0,1),c=n(1/(1+i*.9),0,1),u=n(l*.45+c*.55,.15,.98);return{primary:r[0].code,secondary:r[1].code,confidence:Math.round(u*1e3)/1e3}}function so(e){if(e.emotions.length===0)return{pitchBand:0,texture:0,clarity:0,brightness:0,attack:0};const o=e.emotions.length;return{pitchBand:e.emotions.reduce((t,n)=>t+n.bipolar.pitchBand,0)/o,texture:e.emotions.reduce((t,n)=>t+n.bipolar.texture,0)/o,clarity:e.emotions.reduce((t,n)=>t+n.bipolar.clarity,0)/o,brightness:e.emotions.reduce((t,n)=>t+n.bipolar.brightness,0)/o,attack:e.emotions.reduce((t,n)=>t+n.bipolar.attack,0)/o}}function ao(e){if(e.emotions.length===0)return{power:.5,quirk:.3,highRangeFit:.5,lowRangeFit:.5,expressionSpan:.3};const o=e.emotions.length;return{power:e.emotions.reduce((t,n)=>t+n.radar.power,0)/o,quirk:e.emotions.reduce((t,n)=>t+n.radar.quirk,0)/o,highRangeFit:e.emotions.reduce((t,n)=>t+n.radar.highRangeFit,0)/o,lowRangeFit:e.emotions.reduce((t,n)=>t+n.radar.lowRangeFit,0)/o,expressionSpan:e.emotions.reduce((t,n)=>t+n.radar.expressionSpan,0)/o}}const s={output:ro,cropImage:!0,imageZoom:1,imageOffsetY:.08,theme:"light",extractedColors:null,customPrimaryColor:null,standeeDataUrl:void 0,standeeMeta:void 0,isCustomImage:!1,lastFolderFiles:[],hasLoadedSource:!1,anomalyFilter:"ALL",currentSvg:"",busy:!1},lo=document.querySelector("#app");lo.innerHTML=`
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">♪</span>
        <div>
          <div class="title-row">
            <h1>オトイニカ</h1>
            <span class="version-badge">${At}</span>
          </div>
          <p class="subtitle">UTAU音源の声質を、配布・紹介にすぐ使える1枚のカードに。</p>
        </div>
      </div>
      <div class="privacy-pill">サーバー送信なし・ブラウザ完結</div>
    </header>

    <section class="highlights" aria-label="オトイニカの特長">
      <div class="highlight-item">
        <strong>配布前の音源がそのまま使える</strong>
        <span>フォルダでも ZIP でも読み込みOK。元ファイルは変更せず、外部へも送りません。</span>
      </div>
      <div class="highlight-item">
        <strong>声質と音域を自動でカード化</strong>
        <span>立ち絵の色に合う1200×675のPNGを作成。色や画像のトリミングもその場で調整できます。</span>
      </div>
      <div class="highlight-item">
        <strong>うっかりミスも一緒にチェック</strong>
        <span><code>oto.ini</code> の重複やリンク切れ、<code>.frq</code> の周波数飛びを配布前にまとめて確認できます。</span>
      </div>
    </section>

    <div id="statusBar" class="status-bar" data-mode="idle">
      準備OK — 右上の「1. 音源をよみこむ」から音源フォルダまたは ZIP を選んでください。
    </div>

    <main class="workspace">
      <section class="preview-panel">
        <div id="cardPreview" class="card-preview"></div>
        <div class="summary-strip" id="summaryStrip"></div>
      </section>

      <aside class="control-panel" id="controlPanel">
        <div class="panel-card" id="dropZone">
          <div class="step-head">
            <span class="step-num">1</span>
            <h2>音源をよみこむ</h2>
          </div>
          <div class="input-row">
            <label class="btn secondary file-btn">
              フォルダを選択
              <input id="folderInput" type="file" webkitdirectory directory multiple hidden />
            </label>
            <label class="btn secondary file-btn">
              ZIP を選択
              <input id="zipInput" type="file" accept=".zip,.uar,application/zip" hidden />
            </label>
          </div>
          <p class="hint">
            ZIP のドラッグ＆ドロップにも対応しています。<br />
            複数フォルダに分かれた統合音源（表情・音階別）もまとめて解析できます。
          </p>
        </div>

        <details class="panel-card collapsible">
          <summary class="step-head collapsible-head">
            <span class="step-num">2</span>
            <h2>立ち絵・アイコン</h2>
            <span class="step-meta">変えたい時だけ</span>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="collapsible-body">
            <label class="btn ghost file-btn full-width">
              画像を差し替える
              <input id="imageInput" type="file" accept="image/*" hidden />
            </label>
            <p id="imageNote" class="hint">音源内の画像は自動で読み込みます。別の立ち絵やアイコンに変更したいときに使ってください。</p>
            <label class="checkbox-row">
              <input id="cropImageToggle" type="checkbox" checked />
              <span>枠いっぱいに大きく切り抜く</span>
            </label>
            <div class="slider-group">
              <label class="slider-row">
                <span>ズーム</span>
                <input id="imageZoomSlider" type="range" min="1" max="2.2" step="0.02" value="1.00" />
                <code id="val-imageZoom">1.00x</code>
              </label>
              <label class="slider-row">
                <span>上下位置</span>
                <input id="imageOffsetYSlider" type="range" min="0" max="1" step="0.02" value="0.08" />
                <code id="val-imageOffsetY">8%</code>
              </label>
            </div>
          </div>
        </details>

        <details class="panel-card collapsible">
          <summary class="step-head collapsible-head">
            <span class="step-num">3</span>
            <h2>テーマカラー</h2>
            <span class="step-meta">変えたい時だけ</span>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="collapsible-body">
            <div class="segmented" role="group" aria-label="カードの明るさ">
              <button id="themeLightBtn" class="seg-btn active" type="button">ライトカード</button>
              <button id="themeDarkBtn" class="seg-btn" type="button">ダークカード</button>
            </div>
            <div class="color-picker-row">
              <label class="field-inline" for="customColorInput">
                <span>メイン色</span>
                <input id="customColorInput" type="color" value="#3d7a8a" />
              </label>
              <button id="resetColorBtn" class="btn tiny ghost" type="button">自動に戻す</button>
            </div>
            <div class="swatches" id="colorSwatches" aria-label="おすすめカラー">
              ${no.map(e=>`<button type="button" class="swatch" data-hex="${e.hex}" title="${e.label}" style="background:${e.hex};"></button>`).join("")}
            </div>
            <p class="hint">サブカラー・差し色はメイン色に合わせて自動で調和させます。</p>
          </div>
        </details>

        <div class="panel-card save-card">
          <div class="step-head">
            <span class="step-num">4</span>
            <h2>カードを保存</h2>
          </div>
          <button id="exportPngBtn" class="btn primary full-width" type="button">
            PNGを保存 (1200×675)
          </button>
          <p class="hint">配布ページのサムネイルやSNSでの音源紹介にそのまま使えるサイズです。</p>
        </div>
      </aside>
    </main>

    <section class="diagnostics-panel">
      <div class="panel-head-row">
        <div>
          <h2>配布前チェック（構造・<code>.frq</code> 検査レポート）</h2>
          <p class="section-sub">設定ミスや周波数ファイルの異常を自動で拾い上げます。配布前の最終確認にどうぞ。</p>
        </div>
        <select id="anomalyFilter" class="select compact" aria-label="異常コードで絞り込み">
          <option value="ALL">すべて表示</option>
          <option value="error">エラーのみ</option>
          <option value="DUP_ALIAS">エイリアス重複 (DUP_ALIAS)</option>
          <option value="MISSING_FILE">ファイル欠落 (MISSING_FILE)</option>
          <option value="WAV_MISMATCH">WAV形式不一致 (WAV_MISMATCH)</option>
          <option value="FRQ_OCTAVE">オクターブ誤認 (FRQ_OCTAVE)</option>
          <option value="FRQ_JUMP">急な周波数飛び (FRQ_JUMP)</option>
          <option value="FRQ_SILENCE">無音・欠損 (FRQ_SILENCE)</option>
        </select>
      </div>
      <div id="warningsList" class="warnings-list"></div>
      <div id="anomalyTableWrap" class="anomaly-table-wrap"></div>
    </section>

    <footer class="site-footer">
      <span>オトイニカ ${At}</span>
      <span>UTAU音源制作者のための、静かでやさしいカード作成・検査ツール</span>
    </footer>
  </div>
`;const Kt=document.querySelector("#statusBar"),co=document.querySelector("#cardPreview"),uo=document.querySelector("#summaryStrip"),Q=document.querySelector("#dropZone"),Pt=document.querySelector("#folderInput"),Rt=document.querySelector("#zipInput"),Et=document.querySelector("#imageInput"),$t=document.querySelector("#imageNote"),Jt=document.querySelector("#cropImageToggle"),te=document.querySelector("#imageZoomSlider"),ee=document.querySelector("#imageOffsetYSlider"),de=document.querySelector("#themeLightBtn"),ue=document.querySelector("#themeDarkBtn"),Ot=document.querySelector("#customColorInput"),ho=document.querySelector("#resetColorBtn"),he=document.querySelector("#colorSwatches"),po=document.querySelector("#exportPngBtn"),oe=document.querySelector("#anomalyFilter"),ne=document.querySelector("#warningsList"),re=document.querySelector("#anomalyTableWrap");function mo(){const e=globalThis.__OTOINICA_WORKER_CODE__;if(e&&e.length>0){const o=new Blob([e],{type:"text/javascript"}),t=URL.createObjectURL(o);return new Worker(t)}return new Worker(new URL(""+new URL("worker-CIpptuY1.js",import.meta.url).href,import.meta.url),{type:"module"})}const Bt=mo();function T(e,o="idle"){Kt.textContent=e,Kt.dataset.mode=o}function pe(){const e=s.output.summary,o=s.output.anomalies.filter(n=>n.severity==="error").length,t=s.output.anomalies.filter(n=>n.severity==="warn").length;uo.innerHTML=`
    <div class="stat"><span class="stat-label">WAV ファイル</span><strong>${e?.totalWavCount??0}</strong></div>
    <div class="stat"><span class="stat-label">解析サンプル</span><strong>${e?.sampledWavCount??0}</strong></div>
    <div class="stat"><span class="stat-label">.frq ファイル</span><strong>${e?.totalFrqCount??0}</strong></div>
    <div class="stat"><span class="stat-label">oto エントリ</span><strong>${e?.totalOtoEntries??0}</strong></div>
    <div class="stat"><span class="stat-label">エラー / 警告</span><strong>${o} / ${t}</strong></div>
  `}function Nt(){s.output.warnings.length>0?ne.innerHTML=s.output.warnings.map(t=>`<div class="warn-chip">${ft(t)}</div>`).join(""):ne.innerHTML="";const e=s.anomalyFilter,o=s.output.anomalies.filter(t=>e==="ALL"?!0:e==="error"?t.severity==="error":t.code===e);if(o.length===0){const t=s.hasLoadedSource?"該当するエラーや警告は見つかりませんでした。":"音源を読み込むと、ここに検査結果が表示されます。";re.innerHTML=`<p class="empty-msg">${t}</p>`;return}re.innerHTML=`
    <table class="anomaly-table">
      <thead>
        <tr>
          <th>種別</th>
          <th>コード</th>
          <th>ファイル</th>
          <th>エイリアス</th>
          <th>内容</th>
        </tr>
      </thead>
      <tbody>
        ${o.slice(0,200).map(t=>`
          <tr>
            <td><span class="sev sev-${t.severity}">${t.severity==="error"?"ERROR":"WARN"}</span></td>
            <td><code>${t.code}</code></td>
            <td class="path-cell">${ft(t.path)}</td>
            <td>${t.alias?ft(t.alias):"-"}</td>
            <td>${ft(t.detail)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
    ${o.length>200?`<p class="hint">先頭 200 件を表示しています（全 ${o.length} 件）。</p>`:""}
  `}function ft(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function go(e){return s.customPrimaryColor?ce(s.customPrimaryColor,s.theme):s.extractedColors?le(s.extractedColors,s.theme):eo(e,s.theme)}function fo(e){/^#[0-9a-fA-F]{6}$/.test(e)&&(Ot.value=e.toLowerCase());const o=s.customPrimaryColor?.toLowerCase()??"";he.querySelectorAll(".swatch").forEach(t=>{t.classList.toggle("active",(t.dataset.hex??"").toLowerCase()===o)})}function O(){const e=so(s.output),o=ao(s.output),t=io(e,o),n=t.primary[0],r=go(n);fo(r.primaryColor),s.currentSvg=Qe({output:s.output,palette:r,showOverlay:!0,cropImage:s.cropImage,imageZoom:s.imageZoom,imageOffsetY:s.imageOffsetY,displayBipolar:e,displayRadar:o,baseBipolar:e,baseRadar:o,classification:t,standeeDataUrl:s.standeeDataUrl,standeeMeta:s.standeeMeta}),co.innerHTML=s.currentSvg}function ie(e){const o=e.webkitRelativePath;return(o&&o.length>0?o:e.name).replace(/\\/g,"/").replace(/^\/+/,"")}function yo(e,o,t){if(e.length===0)return;const n=l=>/\.(png|jpe?g|webp|bmp)$/i.test(l);if(o){const l=o.replace(/\\/g,"/").replace(/^\/+/,"").toLowerCase(),c=e.find(m=>ie(m).toLowerCase()===l);if(c)return c;const u=l.split("/").pop();if(u){const m=e.find(f=>f.name.toLowerCase()===u);if(m)return m}}const r=e.map(l=>{const c=ie(l);return{file:l,rel:c,depth:c.split("/").length}}).filter(l=>n(l.rel));if(r.length===0)return;const i=Math.min(...r.map(l=>l.depth)),a=r.filter(l=>l.depth===i);return a.sort((l,c)=>{const u=(l.file.name.includes(t)?2:0)+(l.file.name.includes("透過")?0:1),m=(c.file.name.includes(t)?2:0)+(c.file.name.includes("透過")?0:1);return u!==m?m-u:l.rel.localeCompare(c.rel)}),a[0].file}function $o(e,o){const t=e.naturalWidth,n=e.naturalHeight;if(t<4||n<4)return{dataUrl:o,width:t,height:n,trimmed:!1};try{const r=document.createElement("canvas");r.width=t,r.height=n;const i=r.getContext("2d",{willReadFrequently:!0});if(!i)return{dataUrl:o,width:t,height:n,trimmed:!1};i.drawImage(e,0,0);const{data:a}=i.getImageData(0,0,t,n),l=16;let c=t,u=n,m=-1,f=-1,d=!1;const g=t*n>6e5?2:1;for(let w=0;w<n;w+=g){const U=w*t*4;for(let C=0;C<t;C+=g)a[U+C*4+3]<=l?d=!0:(C<c&&(c=C),C>m&&(m=C),w<u&&(u=w),w>f&&(f=w))}if(!d||m<=c||f<=u)return{dataUrl:o,width:t,height:n,trimmed:!1};const b=Math.round((m-c)*.02),$=Math.round((f-u)*.02),M=Math.max(0,c-b),y=Math.max(0,u-$),p=Math.min(t-M,m-c+1+b*2),k=Math.min(n-y,f-u+1+$*2);if(p*k>=t*n*.95)return{dataUrl:o,width:t,height:n,trimmed:!1};const I=document.createElement("canvas");I.width=p,I.height=k;const D=I.getContext("2d");return D?(D.drawImage(e,M,y,p,k,0,0,p,k),{dataUrl:I.toDataURL("image/png"),width:p,height:k,trimmed:!0}):{dataUrl:o,width:t,height:n,trimmed:!1}}catch{return{dataUrl:o,width:t,height:n,trimmed:!1}}}function me(e,o){const t=new FileReader;t.onload=()=>{const n=typeof t.result=="string"?t.result:void 0;if(!n)return;const r=new Image;r.onload=()=>{const i=$o(r,n);s.standeeDataUrl=i.dataUrl,s.standeeMeta={width:i.width,height:i.height},s.extractedColors=oo(r),o&&(s.customPrimaryColor=null),s.isCustomImage=o,O(),$t.textContent=`表示中の画像: ${e.name}${i.trimmed?"（余白を自動トリミング）":""}`;const a=o?"立ち絵・アイコンを差し替えました":`音源内の画像（${e.name}）を自動で読み込みました`;T(a,"ok")},r.src=n},t.readAsDataURL(e)}function ge(e,o){e.length!==0&&(s.lastFolderFiles=e,s.isCustomImage=!1,s.standeeDataUrl=void 0,s.standeeMeta=void 0,s.extractedColors=null,s.customPrimaryColor=null,s.busy=!0,$t.textContent="音源内の画像を探しています…",T(`${o}: ${e.length} 件のファイルをスキャン中…`,"busy"),Bt.postMessage({type:"analyze",files:e,wavSampleLimitPerEmotion:6}))}async function xo(e){if(!e||e.length===0)return;const o=Array.from(e);if(!o.some(n=>{const r=n.name.toLowerCase();return r.endsWith(".wav")||r==="oto.ini"})){const n=o.filter(r=>/\.uar$/i.test(r.name));if(n.length>=1){await Tt(n[0]);return}}ge(o,"フォルダ読込")}function Tt(e){if(!e)return;const o=/\.uar$/i.test(e.name)?"UAR":"ZIP";s.lastFolderFiles=[],s.isCustomImage=!1,s.standeeDataUrl=void 0,s.standeeMeta=void 0,s.extractedColors=null,s.customPrimaryColor=null,s.busy=!0,$t.textContent="音源内の画像を探しています…",T(`${o} を解析中: ${e.name}…`,"busy"),Bt.postMessage({type:"analyzeZip",zipFile:e,wavSampleLimitPerEmotion:6})}Bt.onmessage=e=>{const o=e.data;if(o.type==="progress"){const t=o.current!=null&&o.total!=null?` (${o.current} / ${o.total})`:"";T(`${o.stage}${t}`,"busy")}else if(o.type==="result"){if(s.busy=!1,s.hasLoadedSource=!0,s.output=o.output,o.imageFiles&&(s.lastFolderFiles=o.imageFiles),pe(),Nt(),O(),!s.isCustomImage){const n=yo(s.lastFolderFiles,o.output.mainImagePath,o.output.singerName);n?me(n,!1):$t.textContent="音源内に画像が見つかりませんでした。ここから立ち絵やアイコンを追加できます。"}const t=(o.elapsedMs/1e3).toFixed(1);T(`カード完成！（${t}秒） — ${o.output.singerName} / 音源・表情 ${o.output.emotions.length} 種。右側から画像や色を差し替えて PNG で保存できます。`,"ok")}else o.type==="error"&&(s.busy=!1,T(`解析エラー: ${o.message}`,"error"))};Pt.addEventListener("change",()=>{xo(Pt.files),Pt.value=""});Rt.addEventListener("change",()=>{Tt(Rt.files?.[0]),Rt.value=""});Q.addEventListener("dragover",e=>{e.preventDefault(),Q.classList.add("drag-over")});Q.addEventListener("dragleave",()=>{Q.classList.remove("drag-over")});Q.addEventListener("drop",e=>{e.preventDefault(),Q.classList.remove("drag-over");const o=e.dataTransfer?.files;if(!(!o||o.length===0)){if(o.length===1&&/\.(zip|uar)$/i.test(o[0].name)){Tt(o[0]);return}ge(Array.from(o),"ドロップ読込")}});Et.addEventListener("change",()=>{const e=Et.files?.[0];e&&(me(e,!0),Et.value="")});Jt.addEventListener("change",()=>{s.cropImage=Jt.checked,O()});te.addEventListener("input",()=>{const e=parseFloat(te.value);if(Number.isNaN(e))return;s.imageZoom=e;const o=document.querySelector("#val-imageZoom");o&&(o.textContent=`${e.toFixed(2)}x`),O()});ee.addEventListener("input",()=>{const e=parseFloat(ee.value);if(Number.isNaN(e))return;s.imageOffsetY=e;const o=document.querySelector("#val-imageOffsetY");o&&(o.textContent=`${Math.round(e*100)}%`),O()});function fe(e){s.theme=e,de.classList.toggle("active",e==="light"),ue.classList.toggle("active",e==="dark"),O()}de.addEventListener("click",()=>fe("light"));ue.addEventListener("click",()=>fe("dark"));Ot.addEventListener("input",()=>{s.customPrimaryColor=Ot.value,O()});he.addEventListener("click",e=>{const o=e.target;if(!(o instanceof HTMLButtonElement))return;const t=o.dataset.hex;t&&(s.customPrimaryColor=t,O())});ho.addEventListener("click",()=>{s.customPrimaryColor=null,O(),T(s.extractedColors?"立ち絵から自動抽出したテーマカラーに戻しました。":"声質タイプに合わせたデフォルトカラーに戻しました。","ok")});oe.addEventListener("change",()=>{s.anomalyFilter=oe.value,Nt()});po.addEventListener("click",async()=>{if(!s.currentSvg)return;const e=(s.output.singerName||"otoinica").replace(/[\\/:*?"<>|]/g,"_").trim();try{await Ke(s.currentSvg,`${e}_card.png`),T(`PNG を保存しました: ${e}_card.png`,"ok")}catch(o){T(`PNG 保存に失敗しました: ${o instanceof Error?o.message:String(o)}`,"error")}});pe();Nt();O();
