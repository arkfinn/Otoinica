(function(){const o=document.createElement("link").relList;if(o&&o.supports&&o.supports("modulepreload"))return;for(const r of document.querySelectorAll('link[rel="modulepreload"]'))n(r);new MutationObserver(r=>{for(const i of r)if(i.type==="childList")for(const a of i.addedNodes)a.tagName==="LINK"&&a.rel==="modulepreload"&&n(a)}).observe(document,{childList:!0,subtree:!0});function t(r){const i={};return r.integrity&&(i.integrity=r.integrity),r.referrerPolicy&&(i.referrerPolicy=r.referrerPolicy),r.crossOrigin==="use-credentials"?i.credentials="include":r.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function n(r){if(r.ep)return;r.ep=!0;const i=t(r);fetch(r.href,i)}})();const At="v1.0.0",He={L:"ライト",G:"ブライト",F:"ディープ",B:"バランス",M:"リッチ"},Ye={1:"クリア",2:"パワフル",3:"エアリー",4:"個性派"};function ae(e){const o=e.charAt(0),t=e.charAt(1),n=He[o],r=Ye[t];return n&&r?`${n}・${r}`:e}const Ge=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"],pt=["#0ea5e9","#f43f5e","#10b981","#f59e0b","#8b5cf6","#ec4899"];function T(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}function Ze(e,o){const t=Array.from(e);return t.length<=o?e:`${t.slice(0,o-1).join("")}…`}function D(e,o,t){return Math.min(t,Math.max(o,e))}function Vt(e){if(!Number.isFinite(e)||e<=0)return"-";const o=Math.round(e),t=(o%12+12)%12,n=Math.floor(o/12)-1;return`${Ge[t]}${n}`}function je(e,o,t){const n=[];return e.pitchBand>=.45?n.push("軽やかで抜けの良い声質"):e.pitchBand<=-.3?n.push("深みと厚みのあるリッチな声質"):n.push("軽さと深みの扱いやすいバランス"),e.texture<=-.25?n.push("息成分多め（g/BRE調整と相性良）"):e.texture>=.35&&n.push("しっかりした芯（力強いフレーズ向け）"),e.clarity>=.35?n.push("澄んだクリアな音色"):e.clarity<=-.25&&n.push("ハスキーで味のある質感"),o.power>=.72?n.push("ハリと芯のある声質"):o.quirk>=.65&&n.push("個性が立ちやすい表現特化型"),`${ae(t.primary)}（${t.primary}） / ${n.slice(0,2).join("・")}。`}function mt(e,o,t,n){return n.map((r,i)=>{const a=-Math.PI/2+i*2*Math.PI/n.length,s=t*D(r,.04,1);return`${(e+s*Math.cos(a)).toFixed(1)},${(o+s*Math.sin(a)).toFixed(1)}`}).join(" ")}function Ft(e){return[e.power,e.highRangeFit,e.expressionSpan,e.lowRangeFit,e.quirk]}function Ve(e){if(e.length===0)return{minMidi:55,maxMidi:74};let o=1/0,t=-1/0;for(const n of e)n.minMidi<o&&(o=n.minMidi),n.maxMidi>t&&(t=n.maxMidi);return{minMidi:Number.isFinite(o)?o:55,maxMidi:Number.isFinite(t)?t:74}}function Xt(e,o,t){if(o)return t;const n=pt[e%pt.length];return n.toLowerCase()===t.toLowerCase()?pt[(e+1)%pt.length]:n}function Xe(e){if(e.length<2)return"";let o=e[0];for(let t=1;t<e.length;t++){const n=e[t];let r=0;for(;r<o.length&&r<n.length&&o[r]===n[r];)r+=1;if(o=o.slice(0,r),!o)break}return o}function Qe(e,o,t){let n=e.trim();const r=o.split(/[\s\-_（(]|CVVC|VCV|CV/i)[0]?.trim(),i=[o,t,r].filter(a=>!!(a&&a.length>=2));i.sort((a,s)=>s.length-a.length);for(const a of i)if(n.startsWith(a)&&n.length>a.length){const s=n.slice(a.length).replace(/^[\s\-_・]+/,"");if(s.length>0){n=s;break}}return n=n.replace(/[\s\-_]*ver\.?\s*\d+(\.\d+)?$/i,"").trim(),n=n.replace(/^[\s\-_・]+|[\s\-_・]+$/g,""),Ze(n||e,12)}function Ke(e){const{output:o,palette:t,selectedEmotionName:n,showOverlay:r,cropImage:i=!0,imageZoom:a=1,imageOffsetY:s=.08,displayBipolar:l,displayRadar:d,baseBipolar:f,baseRadar:h,classification:u,standeeDataUrl:m,standeeMeta:x}=e,$=1200,v=675,y=Ve(o.emotions),p=o.emotions.find(g=>g.name===n),b=p?p.minMidi:y.minMidi,M=p?p.maxMidi:y.maxMidi,C=Math.max(0,M-b)<4,_=(b+M)/2,k=C?5:3,xt=C?_-k:b-k,_t=C?_+k:M+k,$e=`${Vt(xt)} – ${Vt(_t)}`,Wt=!!m,K=x?.width??1,j=x?.height??1,wt=j>0?K/j:1,E=Wt&&Math.max(K,j)>=200&&wt<=1.25,at=Wt&&!E,J=100,tt=at?wt>1.25?Math.min(144,Math.round(J*wt)):J:0,ct=56,bt=33,zt=at?ct+tt+20:64,vt=o.singerName||"Unnamed Singer",Dt=vt.length,xe=Dt>24?26:Dt>16?32:at&&tt>110?38:42,we=i?"xMidYMid slice":"xMidYMid meet",be=at?`
          <defs>
            <clipPath id="headerIconClip">
              <rect x="${ct}" y="${bt}" width="${tt}" height="${J}" rx="14" />
            </clipPath>
          </defs>
          <rect x="${ct}" y="${bt}" width="${tt}" height="${J}" rx="14" fill="${t.bgColor}" stroke="${t.secondaryColor}" stroke-opacity="0.72" stroke-width="1.8" />
          <image href="${m}" x="${ct}" y="${bt}" width="${tt}" height="${J}" preserveAspectRatio="${we}" clip-path="url(#headerIconClip)" />
        `:"",H=E?196:308,Y=E?344:352,W=E?100:134,Ht=["ハリ","澄み","キレ","安定","個性"],ve=[.25,.5,.75,1].map(g=>`<polygon points="${mt(H,Y,W,[g,g,g,g,g])}" fill="none" stroke="${t.borderColor}" stroke-width="${g===1?1.5:1}" />`).join(""),Ce=Ht.map((g,S)=>{const w=-Math.PI/2+S*2*Math.PI/Ht.length,F=H+W*Math.cos(w),N=Y+W*Math.sin(w),U=E?W+24:W+28,V=H+U*Math.cos(w),X=Y+(U-4)*Math.sin(w)+5,Z=Math.abs(Math.cos(w))<.25?"middle":Math.cos(w)>0?"start":"end";return`
        <line x1="${H}" y1="${Y}" x2="${F.toFixed(1)}" y2="${N.toFixed(1)}" stroke="${t.borderColor}" stroke-width="1" />
        <text x="${V.toFixed(1)}" y="${X.toFixed(1)}" text-anchor="${Z}" fill="${t.mutedInkColor}" font-size="${E?14.5:16}" font-weight="700">${g}</text>
      `}).join(""),et=o.emotions.length>=2,Ct=[],Yt=[];if(et){const g=Xe(o.emotions.map(S=>S.name.trim()));o.emotions.forEach((S,w)=>{const F=!!(p&&S.name===p.name),N=Xt(w,F,t.accentColor),U=mt(H,Y,W,Ft(F?d:S.radar));F||Ct.push(`<polygon points="${U}" fill="${N}" fill-opacity="0.13" stroke="${N}" stroke-width="1.8" stroke-opacity="0.78" />`),Yt.push({label:Qe(S.name,vt,g),color:N,bold:F||!p})})}else{const g=mt(H,Y,W,Ft(h));Ct.push(`<polygon points="${g}" fill="${t.mutedInkColor}" fill-opacity="0.12" stroke="${t.mutedInkColor}" stroke-width="1.6" stroke-dasharray="5 4" />`)}const ke=mt(H,Y,W,Ft(d)),Se=p?2.8:et&&r?2.4:2.6,Me=!p&&et&&r?'stroke-dasharray="6 3"':"",Le=!p&&et&&r?.16:.28,kt=E?56:68,Ie=E?342:560;let ot=kt,Gt=E?518:534;const Fe=Yt.slice(0,6).map(g=>{const S=24+g.label.length*12;ot+S>Ie&&ot>kt&&(ot=kt,Gt+=22);const w=ot,F=Gt;return ot+=S,`
        <g>
          <circle cx="${w+5}" cy="${F-4}" r="4.5" fill="${g.color}" />
          <text x="${w+14}" y="${F}" fill="${g.bold?t.inkColor:t.mutedInkColor}" font-size="13" font-weight="${g.bold?700:600}">${T(g.label)}</text>
        </g>
      `}).join(""),Pe=E?(()=>{const N=D(a,1,2.2),U=D(s,0,1);let V=358,X=158,Z=282,it=414,ut="xMidYMid meet";if(i&&K>0&&j>0){const ht=Math.max(282/K,414/j)*N;Z=K*ht,it=j*ht,V=358+(282-Z)/2,X=158+(414-it)*U,ut="none"}return`
          <defs>
            <clipPath id="portraitClip">
              <rect x="358" y="158" width="282" height="414" rx="16" />
            </clipPath>
          </defs>
          <rect x="358" y="158" width="282" height="414" rx="16" fill="${t.bgColor}" stroke="${t.secondaryColor}" stroke-opacity="0.58" stroke-width="1.6" />
          <g clip-path="url(#portraitClip)">
            <image href="${m}" x="${V.toFixed(1)}" y="${X.toFixed(1)}" width="${Z.toFixed(1)}" height="${it.toFixed(1)}" preserveAspectRatio="${ut}" />
          </g>
          <rect x="378" y="569" width="242" height="3" rx="1.5" fill="${t.tertiaryColor}" />
        `})():"",Ee=[{key:"pitchBand",left:"リッチ / 深み",right:"ライト / 軽やか",title:"声の響き"},{key:"texture",left:"エアリー / 息",right:"ソリッド / 芯",title:"息 / 芯"},{key:"clarity",left:"ハスキー / ざらつき",right:"クリア / 澄み",title:"クリア度"},{key:"brightness",left:"ダーク",right:"ブライト",title:"明暗"},{key:"attack",left:"なめらか",right:"はきはき / 鋭い",title:"アタック"}],I=E?668:630,B=E?472:490,G=I+B/2,Re=212,Ae=62,Oe=Ee.map((g,S)=>{const w=Re+S*Ae,F=D(l[g.key],-1,1),N=D(f[g.key],-1,1),U=G+F*(B/2),V=G+N*(B/2),X=Math.min(G,U),Z=Math.abs(U-G),it=`${F>=0?"+":""}${F.toFixed(2)}`,ut=et?o.emotions.map((It,ht)=>{if(p&&It.name===p.name)return"";const We=D(It.bipolar[g.key],-1,1),ze=G+We*(B/2),De=Xt(ht,!1,t.accentColor);return`<circle cx="${ze.toFixed(1)}" cy="${w+7}" r="4.5" fill="${De}" fill-opacity="0.88" stroke="${t.surfaceColor}" stroke-width="1.2" />`}).join(""):`<circle cx="${V.toFixed(1)}" cy="${w+7}" r="5.5" fill="${t.surfaceColor}" stroke="${t.mutedInkColor}" stroke-width="2" />`;return`
        <g>
          <text x="${I}" y="${w-10}" fill="${t.inkColor}" font-size="16" font-weight="700">${g.title}</text>
          <text x="${I+B}" y="${w-10}" text-anchor="end" fill="${t.accentColor}" font-size="14.5" font-weight="700">${it}</text>
          <rect x="${I}" y="${w}" width="${B}" height="12" rx="6" fill="${t.bgColor}" stroke="${t.borderColor}" stroke-width="1" />
          <rect x="${X.toFixed(1)}" y="${w+1}" width="${Math.max(0,Z).toFixed(1)}" height="10" rx="5" fill="${t.accentColor}" fill-opacity="0.86" />
          <line x1="${G}" y1="${w-4}" x2="${G}" y2="${w+16}" stroke="${t.mutedInkColor}" stroke-width="1.5" stroke-opacity="0.7" />
          ${ut}
          <circle cx="${U.toFixed(1)}" cy="${w+6}" r="7.5" fill="${t.accentColor}" stroke="${t.surfaceColor}" stroke-width="2.2" />
          <text x="${I}" y="${w+27}" fill="${t.mutedInkColor}" font-size="13">${g.left}</text>
          <text x="${I+B}" y="${w+27}" text-anchor="end" fill="${t.mutedInkColor}" font-size="13">${g.right}</text>
        </g>
      `}).join(""),z=532,St=48,Zt=84,nt=g=>I+(D(g,St,Zt)-St)/(Zt-St)*B,lt=nt(b),Mt=nt(M),jt=nt(xt),Be=nt(_t),dt=Math.max(C?20:12,Mt-lt),Ue=Mt-lt<dt?D((lt+Mt)/2-dt/2,I,I+B-dt):lt,qe=`<rect x="${jt.toFixed(1)}" y="${z+2}" width="${Math.max(24,Be-jt).toFixed(1)}" height="14" rx="7" fill="${t.secondaryAccentColor}" fill-opacity="0.2" stroke="${t.secondaryAccentColor}" stroke-opacity="0.68" stroke-width="1.2" stroke-dasharray="4 3" />`,Ne=[{midi:48,label:"C3"},{midi:60,label:"C4"},{midi:72,label:"C5"},{midi:84,label:"C6"}].map(g=>{const S=nt(g.midi);return`
        <line x1="${S.toFixed(1)}" y1="${z-2}" x2="${S.toFixed(1)}" y2="${z+20}" stroke="${t.borderColor}" stroke-width="1" />
        <text x="${S.toFixed(1)}" y="${z+40}" text-anchor="middle" fill="${t.mutedInkColor}" font-size="14" font-weight="600">${g.label}</text>
      `}).join(""),rt=o.summary,Te=rt?`WAV ${rt.totalWavCount} 件 · DSP抜粋 ${rt.sampledWavCount} 件 · .frq ${rt.totalFrqCount} 件 · oto ${rt.totalOtoEntries} 件`:"静的・抜粋解析による参考値",_e=e.memoText??je(l,d,u),Lt=p?`表情: ${T(p.name)}`:"";return`
<svg xmlns="http://www.w3.org/2000/svg" width="${$}" height="${v}" viewBox="0 0 ${$} ${v}" style="font-family: 'Segoe UI', 'Hiragino Sans', 'Yu Gothic UI', sans-serif;">
  <defs>
    <clipPath id="brandBarClip">
      <rect x="24" y="24" width="12" height="${v-48}" rx="6" />
    </clipPath>
  </defs>

  <!-- ベース（70%） -->
  <rect width="${$}" height="${v}" fill="${t.bgColor}" />
  <rect x="24" y="24" width="${$-48}" height="${v-48}" rx="24" fill="${t.surfaceColor}" stroke="${t.borderColor}" stroke-width="1.5" />

  <!-- 左端カラーバー: 1位（メイン）/ 2位（サブ）/ 3位（差し色）の比率配分 -->
  <g clip-path="url(#brandBarClip)">
    <rect x="24" y="24" width="12" height="440" fill="${t.primaryColor}" />
    <rect x="24" y="464" width="12" height="147" fill="${t.secondaryColor}" />
    <rect x="24" y="611" width="12" height="40" fill="${t.tertiaryColor}" />
  </g>

  <!-- ヘッダー -->
  <g>
    ${be}
    <text x="${zt}" y="${Lt?84:94}" fill="${t.inkColor}" font-size="${xe}" font-weight="800" letter-spacing="-0.02em">${T(vt)}</text>
    ${Lt?`<text x="${zt}" y="112" fill="${t.mutedInkColor}" font-size="13.5" font-weight="600">${Lt}</text>`:""}

    <!-- Primary / Secondary バッジ（1位: メイン） -->
    <rect x="708" y="52" width="236" height="62" rx="14" fill="${t.accentColor}" fill-opacity="0.14" stroke="${t.accentColor}" stroke-width="1.5" />
    <text x="726" y="74" fill="${t.mutedInkColor}" font-size="12.5" font-weight="700">${T(u.primary)} / ${T(u.secondary)} · CONF ${Math.round(u.confidence*100)}%</text>
    <text x="726" y="102" fill="${t.accentColor}" font-size="21.5" font-weight="800">${T(ae(u.primary))}</text>

    <!-- 推奨音域バッジ（2位: サブ） -->
    <rect x="958" y="52" width="166" height="62" rx="14" fill="${t.secondaryAccentColor}" fill-opacity="0.12" stroke="${t.secondaryAccentColor}" stroke-opacity="0.65" stroke-width="1.4" />
    <text x="974" y="75" fill="${t.mutedInkColor}" font-size="12" font-weight="700">${C?"RANGE · 単音階目安":"RANGE · 実用目安"}</text>
    <text x="974" y="102" fill="${t.inkColor}" font-size="22" font-weight="800">${T($e)}</text>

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
    ${ve}
    ${Ce}
    ${Ct.join("")}
    <polygon points="${ke}" fill="${t.accentColor}" fill-opacity="${Le}" stroke="${t.accentColor}" stroke-width="${Se}" ${Me} />
    ${Fe}
    ${Pe}
  </g>

  <!-- 右カラム: バイポーラバー 4本（1位: メイン）+ 音域レンジ（2位: サブ） -->
  <g>
    <rect x="${I}" y="160" width="4" height="18" rx="2" fill="${t.primaryColor}" />
    <text x="${I+12}" y="176" fill="${t.inkColor}" font-size="18" font-weight="700">声質プロファイル</text>
    ${Oe}

    <rect x="${I}" y="${z-28}" width="4" height="16" rx="2" fill="${t.secondaryAccentColor}" />
    <text x="${I+12}" y="${z-14}" fill="${t.inkColor}" font-size="17" font-weight="700">音域レンジ（C3 – C6） <tspan font-size="12.5" font-weight="600" fill="${t.mutedInkColor}">破線: 実用目安 (±${k}半音)</tspan></text>
    <rect x="${I}" y="${z}" width="${B}" height="18" rx="9" fill="${t.bgColor}" stroke="${t.borderColor}" stroke-width="1" />
    ${qe}
    <rect x="${Ue.toFixed(1)}" y="${z+2}" width="${dt.toFixed(1)}" height="14" rx="7" fill="${t.secondaryAccentColor}" fill-opacity="0.92" />
    ${Ne}
  </g>

  <!-- フッター -->
  <g>
    <line x1="60" y1="586" x2="1148" y2="586" stroke="${t.borderColor}" stroke-width="1" />
    <text x="64" y="616" fill="${t.inkColor}" font-size="15.5" font-weight="600">${T(_e)}</text>
    <text x="64" y="639" fill="${t.mutedInkColor}" font-size="13">${T(Te)}</text>
    <circle cx="998" cy="622" r="3.5" fill="${t.tertiaryColor}" />
    <text x="1146" y="627" text-anchor="end" fill="${t.mutedInkColor}" font-size="13.5" font-weight="800" letter-spacing="0.06em">OTOINICA ${At}</text>
  </g>
</svg>`.trim()}async function Je(e,o){const t=new Blob([e],{type:"image/svg+xml;charset=utf-8"}),n=URL.createObjectURL(t);try{const r=new Image;r.decoding="sync",await new Promise((d,f)=>{r.onload=()=>d(),r.onerror=()=>f(new Error("SVGの画像変換に失敗しました")),r.src=n});const i=document.createElement("canvas");i.width=1200,i.height=675;const a=i.getContext("2d");if(!a)throw new Error("Canvas 2D コンテキストを取得できませんでした");a.drawImage(r,0,0,1200,675);const s=i.toDataURL("image/png"),l=document.createElement("a");l.href=s,l.download=o,document.body.appendChild(l),l.click(),document.body.removeChild(l)}finally{URL.revokeObjectURL(n)}}function L(e,o,t){return Math.min(t,Math.max(o,e))}function P({r:e,g:o,b:t}){const n=r=>L(Math.round(r),0,255).toString(16).padStart(2,"0");return`#${n(e)}${n(o)}${n(t)}`}function st(e){const o=e.replace("#",""),t=parseInt(o,16);return{r:t>>16&255,g:t>>8&255,b:t&255}}function $t({r:e,g:o,b:t}){const n=e/255,r=o/255,i=t/255,a=Math.max(n,r,i),s=Math.min(n,r,i),l=(a+s)/2;let d=0,f=0;if(a!==s){const h=a-s;switch(f=l>.5?h/(2-a-s):h/(a+s),a){case n:d=(r-i)/h+(r<i?6:0);break;case r:d=(i-n)/h+2;break;default:d=(n-r)/h+4;break}d*=60}return{h:d,s:f,l}}function R({h:e,s:o,l:t}){const n=(e%360+360)%360/360;if(o===0){const s=t*255;return{r:s,g:s,b:s}}const r=t<.5?t*(1+o):t+o-t*o,i=2*t-r,a=s=>{let l=s;return l<0&&(l+=1),l>1&&(l-=1),l<1/6?i+(r-i)*6*l:l<1/2?r:l<2/3?i+(r-i)*(2/3-l)*6:i};return{r:a(n+1/3)*255,g:a(n)*255,b:a(n-1/3)*255}}function Qt({r:e,g:o,b:t}){const n=r=>{const i=r/255;return i<=.03928?i/12.92:Math.pow((i+.055)/1.055,2.4)};return .2126*n(e)+.7152*n(o)+.0722*n(t)}function ce(e,o){const t=Qt(st(e)),n=Qt(st(o)),r=Math.max(t,n),i=Math.min(t,n);return(r+.05)/(i+.05)}function Kt(e,o){const t=o?["#111827","#0b0f19","#000000"]:["#f8fafc","#f1f5f9","#ffffff"];for(const n of t)if(ce(e,n)>=4.5)return n;return o?"#000000":"#ffffff"}const to={L:"#5b8def",G:"#3db4a4",F:"#7b6fe0",B:"#e28a58",M:"#5d6f89"};function eo(e,o){const t=Math.abs(e-o)%360;return t>180?360-t:t}function Ot(e){const o=$t(st(e)),t=P(R({h:(o.h+36)%360,s:L(o.s*.85,.35,.78),l:L(o.l+.08,.35,.68)})),n=P(R({h:(o.h+195)%360,s:L(o.s*.9,.45,.85),l:L(o.l,.42,.62)}));return{primary:e,secondary:t,tertiary:n}}function ft(e,o,t,n=3.6){const r=$t(st(e));let i=L(r.s,.38,.85),a=t==="dark"?L(r.l,.56,.78):L(r.l,.28,.52),s=P(R({h:r.h,s:i,l:a}));for(let l=0;l<12;l++){if(ce(o,s)>=n)return s;a=t==="dark"?L(a+.04,.1,.92):L(a-.04,.12,.9),i=L(i+.02,.38,.9),s=P(R({h:r.h,s:i,l:a}))}return s}function le(e,o){const t=e.primary,n=$t(st(t));if(o==="dark"){const h=P(R({h:n.h,s:L(n.s*.28,.1,.26),l:.12})),u=P(R({h:n.h,s:L(n.s*.25,.08,.22),l:.17})),m=P(R({h:n.h,s:L(n.s*.22,.08,.2),l:.27})),x=ft(t,u,o,3.8),$=ft(e.secondary,u,o,3.2),v=Kt(h,!1),y=P(R({h:n.h,s:.14,l:.72}));return{primaryColor:t,secondaryColor:e.secondary,tertiaryColor:e.tertiary,accentColor:x,secondaryAccentColor:$,bgColor:h,inkColor:v,mutedInkColor:y,surfaceColor:u,borderColor:m}}const r=P(R({h:n.h,s:L(n.s*.35,.08,.28),l:.96})),i=P(R({h:n.h,s:L(n.s*.2,.04,.16),l:.99})),a=P(R({h:n.h,s:L(n.s*.24,.08,.2),l:.85})),s=ft(t,i,o,3.8),l=ft(e.secondary,i,o,3.2),d=Kt(r,!0),f=P(R({h:n.h,s:.15,l:.38}));return{primaryColor:t,secondaryColor:e.secondary,tertiaryColor:e.tertiary,accentColor:s,secondaryAccentColor:l,bgColor:r,inkColor:d,mutedInkColor:f,surfaceColor:i,borderColor:a}}function de(e,o){return le(Ot(e),o)}function oo(e,o){const t=to[e]??"#5b8def";return de(t,o)}function no(e){const o=Ot("#5b8def"),t=64,n=document.createElement("canvas");n.width=t,n.height=t;const r=n.getContext("2d");if(!r)return o;r.clearRect(0,0,t,t),r.drawImage(e,0,0,t,t);const{data:i}=r.getImageData(0,0,t,t),a=24,s=Array.from({length:a},(u,m)=>({idx:m,weight:0,count:0,rSum:0,gSum:0,bSum:0}));for(let u=0;u<i.length;u+=4){const m=i[u],x=i[u+1],$=i[u+2];if(i[u+3]<128)continue;const y=$t({r:m,g:x,b:$});if(y.l>.92||y.l<.03||y.s<.16||y.l<.08&&y.s<.22)continue;const p=y.h>=8&&y.h<=52&&y.l>=.58&&m>x&&x>$,b=.75+y.s*1.25,M=y.l>.85||y.l<.06?.55:1,O=p?.1:1,C=b*M*O,_=Math.floor(y.h/(360/a))%a,k=s[_];k.weight+=C,k.count+=1,k.rSum+=m*C,k.gSum+=x*C,k.bSum+=$*C}const l=s.map((u,m)=>{const x=s[(m-1+a)%a],$=s[(m+1)%a],v=u.weight+x.weight*.45+$.weight*.45,y=u.weight>=x.weight&&u.weight>=$.weight,p=u.weight,b=p>0?u.rSum/p:0,M=p>0?u.gSum/p:0,O=p>0?u.bSum/p:0,C=P({r:b,g:M,b:O}),_=(m+.5)*(360/a);return{idx:m,hue:_,weight:v,rawWeight:u.weight,isPeak:y,hex:C}});l.sort((u,m)=>u.isPeak!==m.isPeak?u.isPeak?-1:1:m.weight-u.weight);const d=[],f=(u,m)=>{for(const x of l){if(d.length>=3)break;x.rawWeight<=0||x.weight<m||d.some($=>eo($.hue,x.hue)<u)||d.push(x)}};if(f(38,.5),d.length<3&&f(22,.5),d.length===0)return o;const h=Ot(d[0].hex);return{primary:d[0].hex,secondary:d[1]?.hex??h.secondary,tertiary:d[2]?.hex??h.tertiary}}const ro=101010256,io=33639248,so=67324752,ao=new TextDecoder("utf-8",{fatal:!1});let yt=null;try{yt=new TextDecoder("shift_jis",{fatal:!1})}catch{yt=null}function co(e,o){return o||!yt?ao.decode(e):yt.decode(e)}function lo(e){const o=e.toLowerCase();if(!o||o.endsWith("/")||o.startsWith("__macosx/")||o.includes("/__macosx/"))return!1;const t=o.split("/").pop()??o;return t==="oto.ini"||t==="prefix.map"||t==="character.yaml"||t==="character.yml"||t==="character.txt"||o.endsWith(".frq")||o.endsWith(".wav")||/\.(png|jpe?g|webp|bmp)$/i.test(o)}function uo(e,o){const t=Math.max(0,o-65557);for(let n=o-22;n>=t;n--)if(e.getUint32(n,!0)===ro)return n;return-1}async function ho(e){if(typeof DecompressionStream>"u")throw new Error("このブラウザは ZIP の自動展開（DecompressionStream）に対応していません。フォルダを解凍して読み込んでください。");const o=new Uint8Array(e.byteLength);o.set(e);const t=new Blob([o]).stream().pipeThrough(new DecompressionStream("deflate-raw")),n=await new Response(t).arrayBuffer();return new Uint8Array(n)}function po(e,o){const t=e.split("/").pop()??e,n=new ArrayBuffer(o.byteLength);new Uint8Array(n).set(o);const r=new File([n],t);return Object.defineProperty(r,"webkitRelativePath",{value:e,enumerable:!0,configurable:!0}),r}async function mo(e,o){const t=await e.arrayBuffer(),n=new Uint8Array(t),r=new DataView(t),i=uo(r,n.byteLength);if(i<0)throw new Error("有効な ZIP ファイルとして読み込めませんでした。");const a=r.getUint16(i+10,!0),s=r.getUint32(i+16,!0);if(s===4294967295)throw new Error("ZIP64（大容量ZIP）にはまだ対応していません。解凍してフォルダから読み込んでください。");const l=[];let d=s;for(let h=0;h<a&&!(d+46>n.byteLength||r.getUint32(d,!0)!==io);h++){const u=r.getUint16(d+8,!0),m=r.getUint16(d+10,!0),x=r.getUint32(d+20,!0),$=r.getUint16(d+28,!0),v=r.getUint16(d+30,!0),y=r.getUint16(d+32,!0),p=r.getUint32(d+42,!0),b=n.subarray(d+46,d+46+$),O=co(b,(u&2048)!==0).replace(/\\/g,"/").replace(/^\/+/,"");lo(O)&&l.push({path:O,method:m,compressedSize:x,localHeaderOffset:p}),d+=46+$+v+y}const f=[];for(let h=0;h<l.length;h++){const u=l[h];o&&(h%25===0||h===l.length-1)&&o(h+1,l.length);const m=u.localHeaderOffset;if(m+30>n.byteLength||r.getUint32(m,!0)!==so)continue;const x=r.getUint16(m+26,!0),$=r.getUint16(m+28,!0),v=m+30+x+$,y=v+u.compressedSize;if(y>n.byteLength)continue;const p=n.subarray(v,y);let b;if(u.method===0)b=p;else if(u.method===8)b=await ho(p);else continue;f.push(po(u.path,b))}if(f.length===0)throw new Error("ZIP 内に読み込める音源ファイル（oto.ini / .wav / .frq など）が見つかりませんでした。");return f}const fo=[{hex:"#3d7a8a",label:"ティールブルー"},{hex:"#5b8def",label:"スカイブルー"},{hex:"#7b6fe0",label:"ラベンダー"},{hex:"#d96b83",label:"ローズピンク"},{hex:"#e28a58",label:"コーラルオレンジ"},{hex:"#3fa37c",label:"ミントグリーン"}],go={singerName:"サンプル音源",emotions:[{name:"通常",minMidi:55,maxMidi:76,medianHz:330,entryCount:120,bipolar:{pitchBand:.18,texture:.25,clarity:.42,brightness:.15,attack:.12},radar:{power:.56,quirk:.34,highRangeFit:.68,lowRangeFit:.55,expressionSpan:.62},recommendedRange:"G3 – E5"},{name:"強",minMidi:58,maxMidi:79,medianHz:392,entryCount:96,bipolar:{pitchBand:.38,texture:.48,clarity:.35,brightness:.42,attack:.46},radar:{power:.84,quirk:.42,highRangeFit:.81,lowRangeFit:.42,expressionSpan:.62},recommendedRange:"A#3 – G5"},{name:"ウィスパー",minMidi:53,maxMidi:72,medianHz:294,entryCount:84,bipolar:{pitchBand:.02,texture:-.62,clarity:.52,brightness:-.24,attack:-.45},radar:{power:.3,quirk:.48,highRangeFit:.54,lowRangeFit:.66,expressionSpan:.62},recommendedRange:"F3 – C5"}],classification:{primary:"G1",secondary:"B1",confidence:.72},anomalies:[],warnings:["現在はサンプル表示中です。右上の「1. 音源をよみこむ」からフォルダや ZIP を選ぶと、あなたの音源でカードを作れます。"],summary:{totalWavCount:0,sampledWavCount:0,totalFrqCount:0,totalOtoEntries:0,encodingFallbacks:[]}};function yo(e,o){const t=[["L",.72,.45,.25],["G",.35,.3,.2],["F",-.05,-.15,.05],["B",.15,.05,0],["M",-.45,-.25,.1]],n=(f,h,u)=>Math.min(u,Math.max(h,f)),r=[];for(const[f,h,u,m]of t){const x=[{s:1,tex:n(m+.3,-1,1),bri:u,pwr:.55,qrk:.28},{s:2,tex:n(m+.4,-1,1),bri:n(u+.15,-1,1),pwr:.85,qrk:.35},{s:3,tex:-.45,bri:n(u-.15,-1,1),pwr:.28,qrk:.32},{s:4,tex:m,bri:u,pwr:.58,qrk:.78}];for(const $ of x){const v=(e.pitchBand-h)*1.45,y=(e.texture-$.tex)*.95,p=(e.brightness-$.bri)*.85,b=(o.power-$.pwr)*1.25,M=(o.quirk-$.qrk)*1.35;r.push({dist:Math.sqrt(v*v+y*y+p*p+b*b+M*M),code:`${f}${$.s}`})}}r.sort((f,h)=>f.dist-h.dist);const i=r[0].dist,a=r[1].dist,s=n((a-i)/(i+a+1e-6),0,1),l=n(1/(1+i*.9),0,1),d=n(s*.45+l*.55,.15,.98);return{primary:r[0].code,secondary:r[1].code,confidence:Math.round(d*1e3)/1e3}}function $o(e){if(e.emotions.length===0)return{pitchBand:0,texture:0,clarity:0,brightness:0,attack:0};const o=e.emotions.length;return{pitchBand:e.emotions.reduce((t,n)=>t+n.bipolar.pitchBand,0)/o,texture:e.emotions.reduce((t,n)=>t+n.bipolar.texture,0)/o,clarity:e.emotions.reduce((t,n)=>t+n.bipolar.clarity,0)/o,brightness:e.emotions.reduce((t,n)=>t+n.bipolar.brightness,0)/o,attack:e.emotions.reduce((t,n)=>t+n.bipolar.attack,0)/o}}function xo(e){if(e.emotions.length===0)return{power:.5,quirk:.3,highRangeFit:.5,lowRangeFit:.5,expressionSpan:.3};const o=e.emotions.length;return{power:e.emotions.reduce((t,n)=>t+n.radar.power,0)/o,quirk:e.emotions.reduce((t,n)=>t+n.radar.quirk,0)/o,highRangeFit:e.emotions.reduce((t,n)=>t+n.radar.highRangeFit,0)/o,lowRangeFit:e.emotions.reduce((t,n)=>t+n.radar.lowRangeFit,0)/o,expressionSpan:e.emotions.reduce((t,n)=>t+n.radar.expressionSpan,0)/o}}const c={output:go,cropImage:!0,imageZoom:1,imageOffsetY:.08,theme:"light",extractedColors:null,customPrimaryColor:null,standeeDataUrl:void 0,standeeMeta:void 0,isCustomImage:!1,lastFolderFiles:[],hasLoadedSource:!1,anomalyFilter:"ALL",currentSvg:"",busy:!1},wo=document.querySelector("#app");wo.innerHTML=`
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
              ${fo.map(e=>`<button type="button" class="swatch" data-hex="${e.hex}" title="${e.label}" style="background:${e.hex};"></button>`).join("")}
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
`;const Jt=document.querySelector("#statusBar"),bo=document.querySelector("#cardPreview"),vo=document.querySelector("#summaryStrip"),Q=document.querySelector("#dropZone"),Pt=document.querySelector("#folderInput"),Et=document.querySelector("#zipInput"),Rt=document.querySelector("#imageInput"),Ut=document.querySelector("#imageNote"),te=document.querySelector("#cropImageToggle"),ee=document.querySelector("#imageZoomSlider"),oe=document.querySelector("#imageOffsetYSlider"),ue=document.querySelector("#themeLightBtn"),he=document.querySelector("#themeDarkBtn"),Bt=document.querySelector("#customColorInput"),Co=document.querySelector("#resetColorBtn"),pe=document.querySelector("#colorSwatches"),ko=document.querySelector("#exportPngBtn"),ne=document.querySelector("#anomalyFilter"),re=document.querySelector("#warningsList"),ie=document.querySelector("#anomalyTableWrap");function So(){const e=globalThis.__OTOINICA_WORKER_CODE__;if(e&&e.length>0){const o=new Blob([e],{type:"text/javascript"}),t=URL.createObjectURL(o);return new Worker(t)}return new Worker(new URL(""+new URL("worker-sWGBWV_3.js",import.meta.url).href,import.meta.url),{type:"module"})}const me=So();function A(e,o="idle"){Jt.textContent=e,Jt.dataset.mode=o}function fe(){const e=c.output.summary,o=c.output.anomalies.filter(n=>n.severity==="error").length,t=c.output.anomalies.filter(n=>n.severity==="warn").length;vo.innerHTML=`
    <div class="stat"><span class="stat-label">WAV ファイル</span><strong>${e?.totalWavCount??0}</strong></div>
    <div class="stat"><span class="stat-label">解析サンプル</span><strong>${e?.sampledWavCount??0}</strong></div>
    <div class="stat"><span class="stat-label">.frq ファイル</span><strong>${e?.totalFrqCount??0}</strong></div>
    <div class="stat"><span class="stat-label">oto エントリ</span><strong>${e?.totalOtoEntries??0}</strong></div>
    <div class="stat"><span class="stat-label">エラー / 警告</span><strong>${o} / ${t}</strong></div>
  `}function qt(){c.output.warnings.length>0?re.innerHTML=c.output.warnings.map(t=>`<div class="warn-chip">${gt(t)}</div>`).join(""):re.innerHTML="";const e=c.anomalyFilter,o=c.output.anomalies.filter(t=>e==="ALL"?!0:e==="error"?t.severity==="error":t.code===e);if(o.length===0){const t=c.hasLoadedSource?"該当するエラーや警告は見つかりませんでした。":"音源を読み込むと、ここに検査結果が表示されます。";ie.innerHTML=`<p class="empty-msg">${t}</p>`;return}ie.innerHTML=`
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
            <td class="path-cell">${gt(t.path)}</td>
            <td>${t.alias?gt(t.alias):"-"}</td>
            <td>${gt(t.detail)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
    ${o.length>200?`<p class="hint">先頭 200 件を表示しています（全 ${o.length} 件）。</p>`:""}
  `}function gt(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function Mo(e){return c.customPrimaryColor?de(c.customPrimaryColor,c.theme):c.extractedColors?le(c.extractedColors,c.theme):oo(e,c.theme)}function Lo(e){/^#[0-9a-fA-F]{6}$/.test(e)&&(Bt.value=e.toLowerCase());const o=c.customPrimaryColor?.toLowerCase()??"";pe.querySelectorAll(".swatch").forEach(t=>{t.classList.toggle("active",(t.dataset.hex??"").toLowerCase()===o)})}function q(){const e=$o(c.output),o=xo(c.output),t=yo(e,o),n=t.primary[0],r=Mo(n);Lo(r.primaryColor),c.currentSvg=Ke({output:c.output,palette:r,showOverlay:!0,cropImage:c.cropImage,imageZoom:c.imageZoom,imageOffsetY:c.imageOffsetY,displayBipolar:e,displayRadar:o,baseBipolar:e,baseRadar:o,classification:t,standeeDataUrl:c.standeeDataUrl,standeeMeta:c.standeeMeta}),bo.innerHTML=c.currentSvg}function se(e){const o=e.webkitRelativePath;return(o&&o.length>0?o:e.name).replace(/\\/g,"/").replace(/^\/+/,"")}function Io(e,o,t){if(e.length===0)return;const n=s=>/\.(png|jpe?g|webp|bmp)$/i.test(s);if(o){const s=o.replace(/\\/g,"/").replace(/^\/+/,"").toLowerCase(),l=e.find(f=>se(f).toLowerCase()===s);if(l)return l;const d=s.split("/").pop();if(d){const f=e.find(h=>h.name.toLowerCase()===d);if(f)return f}}const r=e.map(s=>{const l=se(s);return{file:s,rel:l,depth:l.split("/").length}}).filter(s=>n(s.rel));if(r.length===0)return;const i=Math.min(...r.map(s=>s.depth)),a=r.filter(s=>s.depth===i);return a.sort((s,l)=>{const d=(s.file.name.includes(t)?2:0)+(s.file.name.includes("透過")?0:1),f=(l.file.name.includes(t)?2:0)+(l.file.name.includes("透過")?0:1);return d!==f?f-d:s.rel.localeCompare(l.rel)}),a[0].file}function Fo(e,o){const t=e.naturalWidth,n=e.naturalHeight;if(t<4||n<4)return{dataUrl:o,width:t,height:n,trimmed:!1};try{const r=document.createElement("canvas");r.width=t,r.height=n;const i=r.getContext("2d",{willReadFrequently:!0});if(!i)return{dataUrl:o,width:t,height:n,trimmed:!1};i.drawImage(e,0,0);const{data:a}=i.getImageData(0,0,t,n),s=16;let l=t,d=n,f=-1,h=-1,u=!1;const m=t*n>6e5?2:1;for(let C=0;C<n;C+=m){const _=C*t*4;for(let k=0;k<t;k+=m)a[_+k*4+3]<=s?u=!0:(k<l&&(l=k),k>f&&(f=k),C<d&&(d=C),C>h&&(h=C))}if(!u||f<=l||h<=d)return{dataUrl:o,width:t,height:n,trimmed:!1};const x=Math.round((f-l)*.02),$=Math.round((h-d)*.02),v=Math.max(0,l-x),y=Math.max(0,d-$),p=Math.min(t-v,f-l+1+x*2),b=Math.min(n-y,h-d+1+$*2);if(p*b>=t*n*.95)return{dataUrl:o,width:t,height:n,trimmed:!1};const M=document.createElement("canvas");M.width=p,M.height=b;const O=M.getContext("2d");return O?(O.drawImage(e,v,y,p,b,0,0,p,b),{dataUrl:M.toDataURL("image/png"),width:p,height:b,trimmed:!0}):{dataUrl:o,width:t,height:n,trimmed:!1}}catch{return{dataUrl:o,width:t,height:n,trimmed:!1}}}function ge(e,o){const t=new FileReader;t.onload=()=>{const n=typeof t.result=="string"?t.result:void 0;if(!n)return;const r=new Image;r.onload=()=>{const i=Fo(r,n);c.standeeDataUrl=i.dataUrl,c.standeeMeta={width:i.width,height:i.height},c.extractedColors=no(r),o&&(c.customPrimaryColor=null),c.isCustomImage=o,q(),Ut.textContent=`表示中の画像: ${e.name}${i.trimmed?"（余白を自動トリミング）":""}`;const a=o?"立ち絵・アイコンを差し替えました":`音源内の画像（${e.name}）を自動で読み込みました`;A(a,"ok")},r.src=n},t.readAsDataURL(e)}function Nt(e,o){e.length!==0&&(c.lastFolderFiles=e,c.isCustomImage=!1,c.standeeDataUrl=void 0,c.standeeMeta=void 0,c.extractedColors=null,c.customPrimaryColor=null,c.busy=!0,Ut.textContent="音源内の画像を探しています…",A(`${o}: ${e.length} 件のファイルをスキャン中…`,"busy"),me.postMessage({type:"analyze",files:e,wavSampleLimitPerEmotion:6}))}async function Po(e){if(!e||e.length===0)return;const o=Array.from(e);if(!o.some(n=>{const r=n.name.toLowerCase();return r.endsWith(".wav")||r==="oto.ini"})){const n=o.filter(r=>/\.uar$/i.test(r.name));if(n.length>=1){await Tt(n[0]);return}}Nt(o,"フォルダ読込")}async function Tt(e){if(!e)return;const o=/\.uar$/i.test(e.name)?"UAR":"ZIP";c.busy=!0,A(`${o} を展開中: ${e.name}…`,"busy");try{const t=await mo(e,(n,r)=>{A(`${o} を展開中 (${n} / ${r})…`,"busy")});Nt(t,`${o}読込 (${e.name})`)}catch(t){c.busy=!1,A(`${o} 読み込みエラー: ${t instanceof Error?t.message:String(t)}`,"error")}}me.onmessage=e=>{const o=e.data;if(o.type==="progress"){const t=o.current!=null&&o.total!=null?` (${o.current} / ${o.total})`:"";A(`${o.stage}${t}`,"busy")}else if(o.type==="result"){if(c.busy=!1,c.hasLoadedSource=!0,c.output=o.output,fe(),qt(),q(),!c.isCustomImage){const n=Io(c.lastFolderFiles,o.output.mainImagePath,o.output.singerName);n?ge(n,!1):Ut.textContent="音源内に画像が見つかりませんでした。ここから立ち絵やアイコンを追加できます。"}const t=(o.elapsedMs/1e3).toFixed(1);A(`カード完成！（${t}秒） — ${o.output.singerName} / 音源・表情 ${o.output.emotions.length} 種。右側から画像や色を差し替えて PNG で保存できます。`,"ok")}else o.type==="error"&&(c.busy=!1,A(`解析エラー: ${o.message}`,"error"))};Pt.addEventListener("change",()=>{Po(Pt.files),Pt.value=""});Et.addEventListener("change",()=>{Tt(Et.files?.[0]),Et.value=""});Q.addEventListener("dragover",e=>{e.preventDefault(),Q.classList.add("drag-over")});Q.addEventListener("dragleave",()=>{Q.classList.remove("drag-over")});Q.addEventListener("drop",e=>{e.preventDefault(),Q.classList.remove("drag-over");const o=e.dataTransfer?.files;if(!(!o||o.length===0)){if(o.length===1&&/\.(zip|uar)$/i.test(o[0].name)){Tt(o[0]);return}Nt(Array.from(o),"ドロップ読込")}});Rt.addEventListener("change",()=>{const e=Rt.files?.[0];e&&(ge(e,!0),Rt.value="")});te.addEventListener("change",()=>{c.cropImage=te.checked,q()});ee.addEventListener("input",()=>{const e=parseFloat(ee.value);if(Number.isNaN(e))return;c.imageZoom=e;const o=document.querySelector("#val-imageZoom");o&&(o.textContent=`${e.toFixed(2)}x`),q()});oe.addEventListener("input",()=>{const e=parseFloat(oe.value);if(Number.isNaN(e))return;c.imageOffsetY=e;const o=document.querySelector("#val-imageOffsetY");o&&(o.textContent=`${Math.round(e*100)}%`),q()});function ye(e){c.theme=e,ue.classList.toggle("active",e==="light"),he.classList.toggle("active",e==="dark"),q()}ue.addEventListener("click",()=>ye("light"));he.addEventListener("click",()=>ye("dark"));Bt.addEventListener("input",()=>{c.customPrimaryColor=Bt.value,q()});pe.addEventListener("click",e=>{const o=e.target;if(!(o instanceof HTMLButtonElement))return;const t=o.dataset.hex;t&&(c.customPrimaryColor=t,q())});Co.addEventListener("click",()=>{c.customPrimaryColor=null,q(),A(c.extractedColors?"立ち絵から自動抽出したテーマカラーに戻しました。":"声質タイプに合わせたデフォルトカラーに戻しました。","ok")});ne.addEventListener("change",()=>{c.anomalyFilter=ne.value,qt()});ko.addEventListener("click",async()=>{if(!c.currentSvg)return;const e=(c.output.singerName||"otoinica").replace(/[\\/:*?"<>|]/g,"_").trim();try{await Je(c.currentSvg,`${e}_card.png`),A(`PNG を保存しました: ${e}_card.png`,"ok")}catch(o){A(`PNG 保存に失敗しました: ${o instanceof Error?o.message:String(o)}`,"error")}});fe();qt();q();
